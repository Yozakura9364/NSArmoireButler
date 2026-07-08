param(
  [string]$Version = "0.5.0",
  [string]$Runtime = "win-x64"
)

$ErrorActionPreference = "Stop"
$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$projectPath = Join-Path $repoRoot "NSArmoireButler.csproj"
$publishRoot = Join-Path $repoRoot "publish"
$distRoot = Join-Path $repoRoot "dist"
$releaseName = "NSArmoireButler-v$Version-$Runtime"
$publishDir = Join-Path $publishRoot $releaseName
$zipPath = Join-Path $distRoot "$releaseName.zip"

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

Copy-Item -LiteralPath (Join-Path $repoRoot "README.md") -Destination $publishDir -Force
Copy-Item -LiteralPath (Join-Path $repoRoot "THIRD_PARTY_NOTICES.md") -Destination $publishDir -Force
Copy-Item -LiteralPath (Join-Path $repoRoot "scripts/register-protocol.ps1") -Destination $publishDir -Force
Copy-Item -LiteralPath (Join-Path $repoRoot "scripts/unregister-protocol.ps1") -Destination $publishDir -Force

Compress-Archive -Path (Join-Path $publishDir "*") -DestinationPath $zipPath -Force

$hash = Get-FileHash -Algorithm SHA256 -LiteralPath $zipPath
$hashLine = "$($hash.Hash)  $(Split-Path $zipPath -Leaf)"
Set-Content -LiteralPath "$zipPath.sha256.txt" -Encoding UTF8 -Value $hashLine

Write-Host "Release zip: $zipPath"
Write-Host "SHA256: $($hash.Hash)"
