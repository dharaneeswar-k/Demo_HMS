<#
.SYNOPSIS
  Creates the new Nallam HMS repository from this production kit and the demo.
.EXAMPLE
  .\setup-new-repo.ps1 -Target "D:\CODING STUFFS\nallam-hms"
#>
param(
  [Parameter(Mandatory = $true)][string]$Target
)

$ErrorActionPreference = 'Stop'
$kit = $PSScriptRoot
$demo = Split-Path $kit -Parent

if (Test-Path $Target) {
  if ((Get-ChildItem -Force $Target | Measure-Object).Count -gt 0) {
    throw "Target folder '$Target' is not empty. Pick a new folder."
  }
} else {
  New-Item -ItemType Directory -Path $Target | Out-Null
}

Write-Host "Copying the kit..."
Get-ChildItem -Force $kit | Where-Object { $_.Name -ne 'setup-new-repo.ps1' } |
  ForEach-Object { Copy-Item $_.FullName -Destination $Target -Recurse -Force }

Write-Host "Copying the demo into reference/prototype..."
$proto = Join-Path $Target 'reference\prototype'
New-Item -ItemType Directory -Force -Path $proto | Out-Null
Get-ChildItem -Force $demo | Where-Object { $_.Name -notin @('.git', 'production-kit', '.claude') } |
  ForEach-Object { Copy-Item $_.FullName -Destination $proto -Recurse -Force }

Write-Host "Creating the git repository..."
$ErrorActionPreference = 'Continue'   # git writes harmless warnings to stderr
git -C $Target init -q -b main 2>$null
git -C $Target -c core.safecrlf=false add -A 2>$null
git -C $Target commit -q -m "Start Nallam HMS from the production kit and the approved prototype" 2>$null
if ($LASTEXITCODE -ne 0) { throw "git commit failed. Check that git is installed and user.name / user.email are set." }

Write-Host ""
Write-Host "Done: $Target"
Write-Host "Next: create an empty GitHub repo, then:"
Write-Host "  git -C `"$Target`" remote add origin https://github.com/<you>/nallam-hms.git"
Write-Host "  git -C `"$Target`" push -u origin main"
Write-Host "Then open the folder in Claude Code and type: /start-session Phase 1 project setup"
