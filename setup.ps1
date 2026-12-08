# Mango Deliverables - one-time setup, then first launch.
# Installs only what's missing: C++ Build Tools, Rust, Node.js, pnpm.
$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot

function Step($t) { Write-Host ""; Write-Host "== $t" -ForegroundColor Yellow }
function Ok($t)   { Write-Host "   OK  $t" -ForegroundColor Green }
function RefreshPath {
  $m = [Environment]::GetEnvironmentVariable("Path", "Machine")
  $u = [Environment]::GetEnvironmentVariable("Path", "User")
  $env:Path = "$m;$u;$env:USERPROFILE\.cargo\bin;$env:APPDATA\npm"
}
function Has($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

if (-not (Has "winget")) {
  Write-Host "winget (App Installer) is missing. Install 'App Installer' from the Microsoft Store, then run this again." -ForegroundColor Red
  exit 1
}

# 1. C++ Build Tools (the compiler Rust needs; not the Visual Studio editor)
Step "C++ Build Tools"
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
$hasVC = $false
if (Test-Path $vswhere) {
  $found = & $vswhere -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
  $hasVC = [bool]$found
}
if ($hasVC) { Ok "already installed" } else {
  Write-Host "   Installing (large download, ~10-20 min). Click YES if Windows asks." 
  winget install --id Microsoft.VisualStudio.2022.BuildTools -e --accept-source-agreements --accept-package-agreements `
    --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
  Ok "installed"
}

# 2. Rust
Step "Rust"
RefreshPath
if (Has "cargo") { Ok (cargo --version) } else {
  winget install --id Rustlang.Rustup -e --accept-source-agreements --accept-package-agreements
  RefreshPath
  rustup default stable
  Ok (cargo --version)
}

# 3. Node.js
Step "Node.js"
if (Has "node") { Ok ("node " + (node --version)) } else {
  winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
  RefreshPath
  Ok ("node " + (node --version))
}

# 4. pnpm
Step "pnpm"
if (Has "pnpm") { Ok ("pnpm " + (pnpm --version)) } else {
  npm install -g pnpm
  RefreshPath
  Ok ("pnpm " + (pnpm --version))
}

# 5. App packages
Step "App packages (pnpm install)"
pnpm install
Ok "done"

# 6. Launch
Step "Starting Mango Deliverables"
Write-Host "   First launch compiles everything: allow 5-10 minutes. Next time it takes seconds."
Write-Host "   Keep this window open while you use the app. Close it to quit."
pnpm tauri dev
