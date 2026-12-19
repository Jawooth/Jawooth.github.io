<#
  验证评论自定义域名是否就绪（NS 生效 + Custom Domain 绑定完成后运行）。
  纯读取，不修改任何文件。ASCII-only（Windows PowerShell 5.1 无 BOM 兼容）。
#>
$ErrorActionPreference = 'Continue'
$domain = 'comment.jawooth.de5.net'

# 清掉本机代理，避免掩盖真实解析
$env:HTTP_PROXY = ''; $env:HTTPS_PROXY = ''
$env:http_proxy = ''; $env:https_proxy = ''

Write-Output "== 1. DNS 解析（本机） =="
Resolve-DnsName -Name $domain -Type A -ErrorAction SilentlyContinue |
  Where-Object { $_.Type -eq 'A' } |
  Select-Object Name, IPAddress | Format-Table -AutoSize

Write-Output "== 2. 国内 DoH 解析（阿里 223.5.5.5） =="
try {
  $doh = Invoke-RestMethod -Uri "https://223.5.5.5/resolve?name=$domain&type=A" -TimeoutSec 12
  $doh.Answer | Select-Object name, data | Format-Table -AutoSize
} catch { Write-Output "DoH 失败: $($_.Exception.Message)" }

Write-Output "== 3. HTTPS 自检响应 =="
try {
  $r = Invoke-WebRequest -Uri "https://$domain/" -UseBasicParsing -TimeoutSec 20
  Write-Output "status=$($r.StatusCode)"
  Write-Output $r.Content
} catch { Write-Output "HTTPS 失败: $($_.Exception.Message)" }
