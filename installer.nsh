; VSmart AI — Custom NSIS Installer Script
; Ensures any running VSmart AI process is closed cleanly before install/upgrade or uninstall.

; ─── Kill running VSmart AI before installing / upgrading ───────────────────
!macro customInit
  nsExec::ExecToLog 'taskkill /F /IM "VSmart AI.exe" /T'
  Sleep 1000
!macroend

; ─── Kill running VSmart AI before uninstalling ─────────────────────────────
!macro customUnInstall
  nsExec::ExecToLog 'taskkill /F /IM "VSmart AI.exe" /T'
  Sleep 1000
!macroend
