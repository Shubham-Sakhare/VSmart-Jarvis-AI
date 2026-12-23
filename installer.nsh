; VSmart AI — Custom NSIS Installer Script
; Handles: old installation cleanup, process kill before install/uninstall

; ─── Kill running VSmart AI before installing ───────────────────────────────
!macro customInstall
  ; Kill any running VSmart AI process
  nsExec::ExecToLog 'taskkill /F /IM "VSmart AI.exe" /T'
  Sleep 1500

  ; Clean up old D:\testing install if present
  IfFileExists "D:\testing\VSmart AI\VSmart AI.exe" 0 +3
    nsExec::ExecToLog 'taskkill /F /IM "VSmart AI.exe" /T'
    RMDir /r "D:\testing\VSmart AI"

  ; Clean leftover AppData server data (optional — keep user data)
  ; RMDir /r "$APPDATA\VSmart AI"
!macroend

; ─── Kill running VSmart AI before uninstalling ─────────────────────────────
!macro customUnInstall
  nsExec::ExecToLog 'taskkill /F /IM "VSmart AI.exe" /T'
  Sleep 1500
!macroend
