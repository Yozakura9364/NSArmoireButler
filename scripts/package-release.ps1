param(
  [string]$Version = "0.5.2",
  [string]$Runtime = "win-x64",
  [string]$V2Root = ""
)

$ErrorActionPreference = "Stop"
$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$projectPath = Join-Path $repoRoot "NSArmoireButler.csproj"
$publishRoot = Join-Path $repoRoot "publish"
$distRoot = Join-Path $repoRoot "dist"
$releaseName = "NSArmoireButler-v$Version-$Runtime"
$publishDir = Join-Path $publishRoot $releaseName
$zipPath = Join-Path $distRoot "$releaseName.zip"
$webRoot = Join-Path $repoRoot "public/web"

if (-not $V2Root) {
  $V2Root = Join-Path (Split-Path $repoRoot -Parent) "NightingaleSilenceWebV2"
}

$V2Root = Resolve-Path $V2Root

Push-Location $V2Root
try {
  & npm.cmd run build:armoire-local -- --outDir $webRoot --emptyOutDir
  if ($LASTEXITCODE -ne 0) {
    throw "Failed to build the local NSArmoire workbench."
  }
}
finally {
  Pop-Location
}

if (-not (Test-Path (Join-Path $webRoot "index.html"))) {
  throw "The local NSArmoire workbench is missing index.html."
}

New-Item -ItemType Directory -Force -Path $publishRoot, $distRoot | Out-Null
if (Test-Path $publishDir) {
  Remove-Item -LiteralPath $publishDir -Recurse -Force
}
if (Test-Path $zipPath) {
  Remove-Item -LiteralPath $zipPath -Force
}

dotnet publish $projectPath `
  -c Release `
  -r $Runtime `
  --self-contained true `
  -p:PublishSingleFile=true `
  -p:IncludeNativeLibrariesForSelfExtract=true `
  -p:Version=$Version `
  -o $publishDir

Get-ChildItem -LiteralPath $publishDir -Filter "*.pdb" -File -ErrorAction SilentlyContinue |
  Remove-Item -Force

Copy-Item -LiteralPath (Join-Path $repoRoot "README.md") -Destination $publishDir -Force
Copy-Item -LiteralPath (Join-Path $repoRoot "THIRD_PARTY_NOTICES.md") -Destination $publishDir -Force
Compress-Archive -Path (Join-Path $publishDir "*") -DestinationPath $zipPath -Force

Write-Host "Release zip: $zipPath"
