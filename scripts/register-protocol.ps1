$ErrorActionPreference = "Stop"

$scriptDir = Resolve-Path $PSScriptRoot
$candidateRoots = @(
  $scriptDir,
  (Join-Path $scriptDir "..")
)
$exePath = $null

foreach ($root in $candidateRoots) {
  $candidate = Join-Path $root "NSArmoireButler.exe"
  if (Test-Path $candidate) {
    $exePath = Resolve-Path $candidate
    break
  }

  $candidate = Join-Path $root "bin/Release/net7.0/win-x64/publish/NSArmoireButler.exe"
  if (Test-Path $candidate) {
    $exePath = Resolve-Path $candidate
    break
  }
}

if (-not $exePath) {
  throw "找不到 NSArmoireButler.exe。请在 Release 包目录内运行本脚本。"
}

$protocolRoot = "HKCU:\Software\Classes\nsarmoire-butler"
$commandRoot = Join-Path $protocolRoot "shell\open\command"

New-Item -Path $commandRoot -Force | Out-Null
Set-Item -Path $protocolRoot -Value "URL:NSArmoire Butler"
Set-ItemProperty -Path $protocolRoot -Name "URL Protocol" -Value ""
Set-Item -Path $commandRoot -Value "`"$exePath`" `"%1`""

Write-Host "已注册 nsarmoire-butler:// 协议。"
