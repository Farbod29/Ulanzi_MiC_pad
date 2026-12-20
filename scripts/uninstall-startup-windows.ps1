$startup = [Environment]::GetFolderPath("Startup")
$shortcutPath = Join-Path $startup "Ulanzi Mic Pad.lnk"
if (Test-Path $shortcutPath) { Remove-Item $shortcutPath }
Write-Host "Windows startup shortcut removed"
