; Adds LineCopy to the "Open with" list for .txt files WITHOUT taking over as
; the default app (Tauri's built-in fileAssociations would claim the extension).

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "Software\Classes\LineCopy.txt" "" "Text Document"
  WriteRegStr SHCTX "Software\Classes\LineCopy.txt\DefaultIcon" "" "$INSTDIR\${MAINBINARYNAME}.exe,0"
  WriteRegStr SHCTX "Software\Classes\LineCopy.txt\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  WriteRegStr SHCTX "Software\Classes\.txt\OpenWithProgids" "LineCopy.txt" ""
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey SHCTX "Software\Classes\LineCopy.txt"
  DeleteRegValue SHCTX "Software\Classes\.txt\OpenWithProgids" "LineCopy.txt"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend
