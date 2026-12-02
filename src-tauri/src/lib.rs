use std::path::Path;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Emitter, Manager, State, WebviewWindowBuilder};
use tauri_plugin_window_state::StateFlags;

/// Files passed on the command line (e.g. via "Open with").
struct StartupFiles(Mutex<Vec<String>>);

static WINDOW_COUNTER: AtomicU32 = AtomicU32::new(0);

fn file_args(args: &[String], cwd: &Path) -> Vec<String> {
    args.iter()
        .skip(1)
        .filter(|arg| !arg.starts_with('-'))
        .map(|arg| cwd.join(arg))
        .filter(|path| path.is_file())
        .map(|path| path.to_string_lossy().into_owned())
        .collect()
}

/// Opens another window with the same configuration as the main one. Labels
/// are unique across runs so a window never overwrites another's session file.
fn open_window(app: &AppHandle) -> tauri::Result<()> {
    let Some(mut config) = app.config().app.windows.first().cloned() else {
        return Ok(());
    };
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_millis())
        .unwrap_or_default();
    let count = WINDOW_COUNTER.fetch_add(1, Ordering::Relaxed);
    config.label = format!("win-{millis}-{count}");
    if let Some(main) = app.get_webview_window("main") {
        // A maximized or minimized window's size isn't one to copy.
        let normal = !main.is_maximized()? && !main.is_minimized()?;
        if normal {
            let size = main.inner_size()?.to_logical::<f64>(main.scale_factor()?);
            config.width = size.width;
            config.height = size.height;
        }
    }
    WebviewWindowBuilder::from_config(app, &config)?.build()?;
    Ok(())
}

/// Must be async: creating a window from a sync command deadlocks on Windows.
#[tauri::command]
async fn new_window(app: AppHandle) -> Result<(), String> {
    open_window(&app).map_err(|error| error.to_string())
}

#[tauri::command]
fn take_startup_files(state: State<'_, StartupFiles>) -> Vec<String> {
    state
        .0
        .lock()
        .map(|mut files| std::mem::take(&mut *files))
        .unwrap_or_default()
}

/// The exe was started again while already running.
fn on_second_instance(app: &AppHandle, args: Vec<String>, cwd: String) {
    let files = file_args(&args, Path::new(&cwd));
    if files.is_empty() {
        let app = app.clone();
        std::thread::spawn(move || {
            let _ = open_window(&app);
        });
        return;
    }
    let windows = app.webview_windows();
    let target = windows
        .values()
        .find(|window| window.is_focused().unwrap_or(false))
        .or_else(|| windows.get("main"))
        .or_else(|| windows.values().next());
    if let Some(window) = target {
        let _ = app.emit_to(window.label(), "open-files", files);
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();
    // Must be the first plugin. Off in dev so `tauri dev` isn't swallowed by an
    // installed copy that is already running.
    if !cfg!(debug_assertions) {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            on_second_instance(app, args, cwd)
        }));
    }

    let args: Vec<String> = std::env::args().collect();
    let cwd = std::env::current_dir().unwrap_or_default();

    builder
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        // Only the main window is remembered; extra windows copy its size.
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED,
                )
                .with_filter(|label| label == "main")
                .build(),
        )
        .manage(StartupFiles(Mutex::new(file_args(&args, &cwd))))
        .invoke_handler(tauri::generate_handler![new_window, take_startup_files])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
