$ErrorActionPreference = "Stop"
$TaskName = "Internkontroll bildesynk"
$Existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if (-not $Existing) {
  Write-Output "Oppgaven «$TaskName» finnes ikke."
  exit 0
}
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
Write-Output "Oppgaven «$TaskName» er fjernet."
