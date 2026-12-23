# Only run on GitHub's disposable Windows runner. Never replace an owner's installed app.
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') { throw 'Hosted Windows CI only' }
$dir = Join-Path $env:RUNNER_TEMP 'desktop-update-qa'
$old = Join-Path $env:RUNNER_TEMP 'previous-installer.exe'
$exe = Join-Path $dir 'Vexona Screen Recorder.exe'
if (Test-Path -LiteralPath $dir) { throw 'Test directory in use' }
if ((Get-FileHash -LiteralPath $old).Hash -ne '14b9989a9d9baafd0f1a411b9986ce3437483ddc7e2d5f8e5dc2b22c26094e93') { throw 'Previous installer hash mismatch' }
function Install-TestVersion([string]$Installer, [string]$Version) {
  $proc = Start-Process -FilePath $Installer -ArgumentList @('/S', "/D=$dir") -WindowStyle Hidden -PassThru -Wait
  if ($proc.ExitCode -notin @(0,3010)) { throw "Installer error $($proc.ExitCode)" }
  if ((Get-Item -LiteralPath $exe).VersionInfo.ProductVersion -notlike "$Version*") { throw "Version mismatch $Version" }
  Write-Output "Verified installed version $Version"
}
Install-TestVersion $old '1.0.8'
$profile = Join-Path $env:APPDATA 'Vexona Screen Recorder'
New-Item -ItemType Directory -Path $profile -Force | Out-Null
$marker = Join-Path $profile 'migration-check.txt'
Set-Content -LiteralPath $marker -Value 'retained'
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
Install-TestVersion (Resolve-Path 'dist/*Setup*.exe').Path $version
if ((Get-Content -LiteralPath $marker) -ne 'retained') { throw 'Profile lost' }
if (!(Test-Path -LiteralPath (Join-Path $dir 'resources/app.asar'))) { throw 'Missing application' }
if (!(Select-String -LiteralPath (Join-Path $dir 'resources/app-update.yml') -Pattern 'provider: generic' -Quiet)) { throw 'Old updater remains' }
$uninstaller = Join-Path $dir 'Uninstall Vexona Screen Recorder.exe'
$uninstall = Start-Process -FilePath $uninstaller -ArgumentList '/S' -WindowStyle Hidden -Wait -PassThru
if ($uninstall.ExitCode -ne 0) { throw 'Uninstall failed' }
