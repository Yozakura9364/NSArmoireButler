$ErrorActionPreference = "Stop"

$protocolRoot = "HKCU:\Software\Classes\nsarmoire-butler"

if (Test-Path $protocolRoot) {
  Remove-Item -LiteralPath $protocolRoot -Recurse -Force
  Write-Host "已移除 nsarmoire-butler:// 协议。"
} else {
  Write-Host "nsarmoire-butler:// 协议未注册。"
}
