# ============================================================
#  Jawoo —— 操作界面（唯一需要关心的引擎）
#
#  这个文件由仓库根目录的「1 开始使用.cmd」启动。
#  平时不需要打开它，双击那个 .cmd 就能看到中文菜单。
#
#  【给维护者的话 · 非常重要】
#  1) 本文件必须保存为「UTF-8 带 BOM」(EF BB BF)。
#     Windows PowerShell 5.1 会把没有 BOM 的 UTF-8 当成 ANSI(GBK) 读，
#     中文于是变成乱码并产生真正的语法错误（实测：脚本直接报错退出）。
#     改写后请补 BOM：
#       py -3 -c "import io;p=r'tools\hexo-ui.ps1';d=io.open(p,encoding='utf-8').read();io.open(p,'w',encoding='utf-8-sig',newline='\r\n').write(d)"
#  2) 根目录的「1 开始使用.cmd」必须保持纯 ASCII（一个非 ASCII 字节都不能有）：
#     cmd.exe 在 chcp 65001 之后遇到非 ASCII 字节会错位解析后面的行。
#     所以：所有中文只允许出现在本文件里。
#  3) 只用 Windows PowerShell 5.1 支持的语法。本机没有 pwsh（实测为空），
#     不要用 `??`、三元 `? :`、`-Parallel` 这类 PS7 才有的写法。
#  4) 读取带中文的文件请显式写 -Encoding UTF8；写文件请用
#     Set-Content -Encoding UTF8 / Out-File -Encoding UTF8。
# ============================================================

# 让中文能在 cmd 窗口里正确显示（不写 BOM 的 UTF-8 编码器）
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$ErrorActionPreference = 'Continue'

$Root        = Split-Path -Parent $PSScriptRoot   # 仓库根目录 = D:\tools\hexo
$LocalPort   = 4010      # 本脚本启动的本地预览端口（= npm run server）
$SiteUrl     = 'https://jawooth.de5.net/'

# ------------------------------------------------------------
#  小工具
# ------------------------------------------------------------

function Write-Line { param([string]$Text = '') Write-Host $Text }

function Write-Rule {
  Write-Host ('=' * 60) -ForegroundColor DarkCyan
}

function Write-Head {
  param([string]$Text)
  Write-Line
  Write-Host ('-' * 60) -ForegroundColor DarkCyan
  Write-Host ("  " + $Text) -ForegroundColor Cyan
  Write-Host ('-' * 60) -ForegroundColor DarkCyan
  Write-Line
}

function Write-OK   { param([string]$Text) Write-Host ("  [OK] "   + $Text) -ForegroundColor Green }
function Write-Warn { param([string]$Text) Write-Host ("  [!] "    + $Text) -ForegroundColor Yellow }
function Write-Bad  { param([string]$Text) Write-Host ("  [X] "    + $Text) -ForegroundColor Red }

function Read-Text {
  param([string]$Prompt)
  Write-Line
  Write-Host ("  " + $Prompt) -ForegroundColor White
  return (Read-Host "  > ")
}

function Wait-Key {
  Write-Line
  Read-Host "  看完按回车回到菜单" | Out-Null
}

# 端口占用检测：返回占用该端口的进程 Id（没有占用则返回空）
function Get-PortOwner {
  param([int]$Port)
  try {
    $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop
    foreach ($c in $conns) {
      if ($c.OwningProcess -gt 0) { return [int]$c.OwningProcess }
    }
    return $null
  } catch {
    # 老系统上没有这个 cmdlet 时，退回 netstat 解析
    $lines = (netstat -ano | Select-String -SimpleMatch (":" + $Port + " ")) 
    foreach ($l in $lines) {
      $parts = ($l.ToString().Trim() -split '\s+')
      $pidText = $parts[$parts.Length - 1]
      if ($pidText -match '^\d+$') { return [int]$pidText }
    }
    return $null
  }
}

function Get-ProcessLabel {
  param([int]$ProcessId)
  try {
    $p = Get-Process -Id $ProcessId -ErrorAction Stop
    return ($p.ProcessName + " (PID " + $ProcessId + ")")
  } catch {
    return ("PID " + $ProcessId)
  }
}

function Stop-PortOwner {
  param([int]$Port)
  $owner = Get-PortOwner -Port $Port
  if (-not $owner) { return }
  Write-Line ("  正在关闭：" + (Get-ProcessLabel -ProcessId $owner) + " ...")
  & taskkill /F /PID $owner *> $null
  Start-Sleep -Seconds 1
  $still = Get-PortOwner -Port $Port
  if ($still) {
    Write-Warn ("端口 " + $Port + " 仍然被占用，请手动关闭它。")
  } else {
    Write-OK ("端口 " + $Port + " 已经空出来了。")
  }
}

# 找一个能用的 Python 3。本机「python」是 Microsoft Store 的假入口，
# 真正的解释器要用「py -3」，所以先试 py -3，再退回 python。
$script:PyExe = $null
function Get-PythonExe {
  if ($script:PyExe) { return $script:PyExe }
  if (Get-Command py -ErrorAction SilentlyContinue) {
    # 用「-3」明确要 Python 3；写成数组是为了调用时逐段展开（PS 5.1 安全做法）
    $script:PyExe = @('py', '-3')
    return $script:PyExe
  }
  if (Get-Command python -ErrorAction SilentlyContinue) {
    $script:PyExe = @('python')
    return $script:PyExe
  }
  return $null
}

# 调用 python 脚本（避免 PS 5.1 里 $arr[1..0] 这种会倒着取值的坑）
function Invoke-Python {
  param(
    [string[]]$Py,
    [string]$Script
  )
  $exe  = $Py[0]
  $argv = @()
  if ($Py.Length -gt 1) { $argv = $Py[1..($Py.Length - 1)] }
  & $exe @argv $Script
}

# 在一个新窗口里跑 npm run server（预览服务器必须一直开着）
# 返回 $true 表示端口真的起来了，$false 表示等了 20 秒还没监听。
# 以前是固定 Start-Sleep 6：冷启动有时 7~8 秒才好，会误报「启动失败」；
# 机器快的时候又白等。改成轮询端口，起来就走。
function Start-PreviewWindow {
  $node = (Get-Command node -ErrorAction SilentlyContinue).Source
  if ($node) {
    $npmCli = Join-Path (Split-Path -Parent $node) 'node_modules\npm\bin\npm-cli.js'
  } else {
    $npmCli = ''
  }

  if ($node -and (Test-Path $npmCli)) {
    Start-Process -FilePath $node -ArgumentList @($npmCli, 'run', 'server') -WorkingDirectory $Root
  } else {
    # 兜底：让 cmd 来跑（.cmd 文件必须显式用 cmd.exe 启动）
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', 'npm run server' -WorkingDirectory $Root
  }

  for ($i = 0; $i -lt 40; $i++) {
    if (Get-PortOwner -Port $LocalPort) { return $true }
    Start-Sleep -Milliseconds 500
  }
  return $false
}

# ------------------------------------------------------------
#  [1] 写 / 改文章 —— 打开 Obsidian（库 = source\_posts）
# ------------------------------------------------------------
function Get-ObsidianPath {
  # 顺序：① 卸载注册表记录 ② 常见安装位置
  # 注册表里按「显示名称包含 Obsidian」过滤，避免抓错别的软件。
  foreach ($hive in @('HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
                      'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall')) {
    try {
      $hits = Get-ChildItem -Path $hive -ErrorAction Stop |
              Get-ItemProperty -ErrorAction SilentlyContinue |
              Where-Object {
                $_.PSObject.Properties.Name -contains 'DisplayIcon' -and
                $_.DisplayIcon -and
                (([string]$_.DisplayName) -like '*Obsidian*')
              }
      foreach ($h in $hits) {
        $icon = ([string]$h.DisplayIcon).Trim()
        if ($icon -match '^"([^"]+)"') { $icon = $Matches[1] } else { $icon = ($icon -split ',')[0] }
        $icon = $icon.Trim()
        if ($icon -and (Test-Path -LiteralPath $icon)) { return $icon }
      }
    } catch {
      # 某些机器上不允许读 HKLM，忽略继续找下一个位置
    }
  }

  $candidates = @(
    (Join-Path $env:LOCALAPPDATA 'Programs\Obsidian\Obsidian.exe'),
    (Join-Path $env:ProgramFiles 'Obsidian\Obsidian.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'Obsidian\Obsidian.exe')
  )
  foreach ($c in $candidates) {
    if ($c -and (Test-Path -LiteralPath $c)) { return $c }
  }
  return $null
}

function Invoke-WritePost {
  $obsidian = Get-ObsidianPath
  $vault = Join-Path $Root 'source\_posts'

  if (-not $obsidian) {
    Write-Line
    Write-Bad "没有在这台电脑上找到 Obsidian。"
    Write-Line
    Write-Line "      请到 https://obsidian.md/download 下载安装（免费），"
    Write-Line "      装好后再双击一次这个菜单的 [1]。"
    Write-Line
    Write-Line "      也可以直接用资源管理器打开文章目录自己写："
    Write-Host ("        " + $vault) -ForegroundColor Cyan
    Write-Line
    return
  }

  Write-Line
  Write-Line ("  正在打开 Obsidian：" + $obsidian)
  # obsidian://open?path=... 用绝对路径直接打开该目录作为库
  $uri = 'obsidian://open?path=' + [uri]::EscapeDataString($vault)
  Start-Process -FilePath $obsidian -ArgumentList $uri
  Write-Line
  Write-OK  "Obsidian 已启动。"
  Write-Line "      它应把「" + $vault + "」当作库打开；"
  Write-Line "      每次保存的 .md 就是一篇 Hexo 文章。"
  Write-Line "      注意：Obsidian 的 [[双链]] 本站不解析，链接要用 Markdown 格式。"
  Write-Line "      保存完回到这里，选 [2] 看效果。"
}

# ------------------------------------------------------------
#  [2] 看效果 —— 重新生成 + 打开浏览器预览
# ------------------------------------------------------------
function Open-PreviewBrowser {
  param([string]$Url)
  try { Start-Process $Url | Out-Null } catch { Write-Warn ("没能自动打开浏览器，请手动访问：" + $Url) }
}

# ------------------------------------------------------------
#  预览的公共逻辑（[2] 看效果 与 [6] 菜单里的「开预览」共用）
# ------------------------------------------------------------
# 为什么要抽出来：这两处原本各写了一份「查端口、没有就起一个」的近 30 行重复代码。
# 本项目吃过「改一处忘一处」的亏，所以只留这一份。
#
# 返回值：'local' 表示用的是 4010；'missing' 表示 4010 没起；
#         'failed' 表示尝试启动失败。调用方据此决定提示语。
function Resolve-PreviewTarget {
  param([switch]$StartIfMissing)

  if (-not (Get-PortOwner -Port $LocalPort)) {
    if (-not $StartIfMissing) { return 'missing' }

    Write-Line ("  正在新开一个窗口启动预览服务器（端口 " + $LocalPort + "）...")
    Write-Line
    Write-Warn "新开的那个窗口（写着 Hexo server is running）要一直开着，"
    Write-Line "      关掉它预览就停了。这个菜单窗口可以留着。"
    Write-Line
    $ok = Start-PreviewWindow

    if (-not $ok -or -not (Get-PortOwner -Port $LocalPort)) {
      Write-Bad ("启动失败：端口 " + $LocalPort + " 上没有监听到服务。")
      Write-Line "      请把新窗口里红色/报错的文字发给帮你维护网站的人。"
      return 'failed'
    }
  }
  return 'local'
}

function Open-ResolvedPreview {
  param([string]$Target)

  $url = "http://127.0.0.1:" + $LocalPort + "/"
  Write-Host ("  正在打开浏览器：" + $url) -ForegroundColor Cyan
  Open-PreviewBrowser -Url $url
  return $url
}

# ------------------------------------------------------------
#  [2] 看效果 —— 完整流程：重新生成 + 打开预览
# ------------------------------------------------------------
function Invoke-Look {
  Write-Head "看效果：重新生成，然后打开本地预览"

  Write-Line "  生成网站（hexo clean + hexo generate）..."
  Write-Line
  & npm run build
  $rc = $LASTEXITCODE
  Write-Line
  if ($rc -ne 0) {
    Write-Bad ("生成失败（退出码 " + $rc + "）。请把上面红色/报错的文字发给帮你维护网站的人。")
    Write-Line "      也可以先跑一次在线自检：菜单里的 [6] 全面自检。"
    return
  }
  Write-OK "网站已重新生成。"

  Write-Line
  Write-Line "  打开本地预览..."
  Write-Line

  $target = Resolve-PreviewTarget -StartIfMissing
  if ($target -eq 'failed') { return }

  Open-ResolvedPreview -Target $target | Out-Null
}

# ------------------------------------------------------------
#  [6] -> [1] 开预览 —— 只启动服务器，不重新生成（写文章时用这个）
# ------------------------------------------------------------
# 为什么单独做一个：写文章时需要反复「保存 md -> 看网页对不对」。
# 走 [2] 每次都要 hexo clean + generate（好几秒），而且会先把预览关掉；
# 这里只保证 4010 上有一个 hexo server 常驻 —— 省掉反复关停预览。
#
# 【给维护者：不要把这里写成「热重载」】2026-10 实测：本机 hexo server 改完
# source\_posts\*.md 后，盯着服务器日志等 30 秒一行新增都没有，页面始终是旧
# 内容（只服务启动那一刻生成的快照）。所以这里的价值是「把站点挂起来、
# 省掉反复关停」，内容更新仍然必须按 [2]。
function Invoke-OpenPreview {
  Write-Head "开预览：启动本地预览服务器（不重新生成）"

  $target = Resolve-PreviewTarget -StartIfMissing
  if ($target -eq 'failed') { return }

  if (Get-PortOwner -Port $LocalPort) {
    Write-OK ("本地预览（端口 " + $LocalPort + "）已经在跑了。")
  } else {
    Write-OK "预览服务器已启动。"
  }

  Write-Line
  Write-Line "  ⚠ 实测：它【没有】热重载 —— 改完文章必须回菜单按 [2] 重新生成，"
  Write-Line "    否则浏览器刷新看到的还是旧内容（这里只服务启动时的那份快照）。"
  Write-Line "    它的价值是省掉反复关停预览，不是省掉重新生成。"
  Write-Line

  $url = Open-ResolvedPreview -Target $target
  Write-Line
  Write-Line ("  建议把 " + $url + " 加进浏览器收藏夹，")
  Write-Line "  以后写文章就直接点收藏夹，不用再回来按菜单。"
}

# ------------------------------------------------------------
#  [3] 发布上线
# ------------------------------------------------------------
function Invoke-DeploySteps {
  param([bool]$CommitFirst)

  # 发布走 CI：提交 + 推送 master，GitHub Actions 自动构建、自检、部署 gh-pages。
  # 不再用 hexo deploy 直推 gh-pages —— 该分支受保护，会被仓库规则拒绝
  # （报错 push declined due to repository rule violations，2026-12 实测）。

  $branch = (& git branch --show-current).Trim()
  if ($branch -ne 'master') {
    Write-Bad "当前不在 master 分支（在 $branch），CI 只监听 master。"
    Write-Line "      请先切回 master 再发布。"
    return $false
  }

  if ($CommitFirst) {
    $st = (& git status --porcelain)
    if ($st) {
      Write-Line
      Write-Line "  第 1/3 步：暂存所有改动..."
      & git add -A
      if ($LASTEXITCODE -ne 0) { Write-Bad "暂存失败。"; return $false }

      Write-Line
      Write-Line "  第 2/3 步：提交..."
      $msg = "site: 更新站点内容 $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
      & git commit -m $msg
      if ($LASTEXITCODE -ne 0) { Write-Bad "提交失败。"; return $false }
    } else {
      Write-Line
      Write-Line "  第 1/3 步：暂存 —— 没有新改动，跳过"
      Write-Line "  第 2/3 步：提交 —— 没有新改动，跳过"
    }
  }

  # 检查是否有尚未推送的提交（git status -sb 首行形如 ## master...origin/master [ahead 2]）
  $sb = (& git status -sb | Select-Object -First 1)
  if ($sb -notmatch 'ahead') {
    Write-Warn "本地没有需要推送的提交，也没有新改动。"
    Write-Line "      如果只是想重新触发 CI，去 GitHub Actions 页面点 Run workflow。"
    return $true
  }

  Write-Line
  Write-Line "  第 3/3 步：推送 master，触发 CI 部署..."
  & git push origin master
  if ($LASTEXITCODE -ne 0) {
    Write-Bad "推送失败。"
    Write-Line "      常见原因是本机代理（Clash Verge）掉线或 TLS 报错。"
    Write-Line "      改动已提交在本地，网络恢复后再选 [3] 发布上线、"
    Write-Line "      [1] 只推送即可，不会重复提交。"
    return $false
  }
  return $true
}

function Invoke-Publish {
  Write-Head "发布上线：提交并推送，CI 自动构建部署"

  Write-Line "  发布走 GitHub Actions：推送 master 后自动构建、自检、部署。"
  Write-Line "  不再直推 gh-pages（该分支受保护，会被仓库规则拒绝）。"
  Write-Line
  Write-Line "    [1] 只推送        改动已提交、上次卡在推送那一步时选这个。"
  Write-Line "    [2] 提交并推送    平时正常发布，选这个（暂存+提交+推送）。"
  Write-Line "    [3] 算了，退出"
  Write-Line
  $choice = Read-Host "  输入 1、2 或 3，然后按回车"

  switch ($choice) {
    '1' { $commitFirst = $false }
    '2' { $commitFirst = $true }
    '3' { Write-Line; Write-Host "  已取消，什么都没有改动。" -ForegroundColor Yellow; return }
    default {
      Write-Line
      Write-Warn "请输入 1、2 或 3。"
      return
    }
  }

  Write-Line
  if ($commitFirst) {
    Write-Line "  == 提交并推送：暂存 → 提交 → 推送 master =="
  } else {
    Write-Line "  == 只推送：把已有的提交推到 master =="
  }

  $ok = Invoke-DeploySteps -CommitFirst $commitFirst
  Write-Line
  Write-Host ('-' * 60) -ForegroundColor DarkCyan
  if ($ok) {
    Write-Host "  ✓ 已推送" -ForegroundColor Green
    Write-Line
    Write-Line "  CI 正在构建部署，去 GitHub 仓库的 Actions 页看进度。"
    Write-Line "  部署完成后打开 " + $SiteUrl
    Write-Line "  然后按 Ctrl+F5（强制刷新，不然浏览器会给你看旧页面）。"
    Write-Line
    Write-Warn "CI 构建约 1～2 分钟，GitHub Pages 再需 30～120 秒同步，等两分钟再刷。"
  } else {
    Write-Line "  发布没有完成，请看上面的提示。"
  }
  Write-Host ('-' * 60) -ForegroundColor DarkCyan
}

# ------------------------------------------------------------
#  [4] 先备份
# ------------------------------------------------------------
function Invoke-Backup {
  Write-Head "先备份：动手删东西 / 换图片之前，先留个底"

  $stamp = Get-Date -Format 'yyyy-MM-dd_HHmm'
  $dest  = Join-Path $Root ('backup\' + $stamp)
  New-Item -ItemType Directory -Force -Path $dest | Out-Null

  $items = @(
    @{ rel = 'source\_posts';            name = '_posts'      },
    @{ rel = 'source\images';            name = 'images'      },
    @{ rel = 'source\_data';             name = '_data'       },
    @{ rel = 'source\_css';              name = '_css'        },
    @{ rel = '_config.yml';              name = '_config.yml' },
    @{ rel = '_config.minimalism.yml';   name = '_config.minimalism.yml' }
  )

  $missing = 0
  foreach ($it in $items) {
    $src = Join-Path $Root $it.rel
    if (-not (Test-Path -LiteralPath $src)) {
      Write-Warn ($it.name.PadRight(9) + " 没找到，跳过了 —— 备份路径可能不对。")
      $missing++
      continue
    }
    if (Test-Path -LiteralPath $src -PathType Container) {
      $target = Join-Path $dest $it.name
      Copy-Item -LiteralPath $src -Destination $target -Recurse -Force
      $n = (Get-ChildItem -LiteralPath $target -Recurse -File | Measure-Object).Count
      Write-Line ("    " + $it.name.PadRight(20) + " 已经备份 " + $n + " 个文件")
    } else {
      # 单文件（两份站点配置）：直接复制到备份目录根部
      Copy-Item -LiteralPath $src -Destination (Join-Path $dest $it.name) -Force
      Write-Line ("    " + $it.name.PadRight(20) + " 已经备份 1 个文件")
    }
  }

  Write-Line
  Write-Line "  备份放在："
  Write-Host ("    " + $dest) -ForegroundColor Cyan
  Write-Line "  backup\ 这个文件夹不会被上传到网上，也不会进 git，放心用。"

  # 只留最新一份：定时命名的备份夹（yyyy-MM-dd_HHmm）超过一份就删旧的。
  # backup\images-original\（图片脚本备份原图的地方）名字不符合这个格式，不会被误删。
  $old = @(Get-ChildItem -LiteralPath (Join-Path $Root 'backup') -Directory -ErrorAction SilentlyContinue |
           Where-Object { $_.Name -match '^\d{4}-\d{2}-\d{2}_\d{4}$' -and $_.FullName -ne $dest })
  if ($old.Count -gt 0) {
    foreach ($d in $old) { Remove-Item -LiteralPath $d.FullName -Recurse -Force -ErrorAction SilentlyContinue }
    Write-Line ("  已清掉 " + $old.Count + " 份更早的备份（只保留最新一份，省磁盘）。")
  }

  if ($missing -gt 0) {
    Write-Line
    Write-Warn ("有 " + $missing + " 个来源文件夹没找到，请把上面这句话发给帮你维护网站的人。")
  } else {
    Write-Line
    Write-OK "备份完成。现在可以放心删东西 / 换图片了。"
  }
}

# ------------------------------------------------------------
#  [5] 撤回改动 —— 改坏了就回到上次能用的样子
# ------------------------------------------------------------
function Invoke-Undo {
  Write-Head "撤回改动：改坏了？回到上次能用的样子"

  Write-Line "  看看哪些文件被改过、删过（git status）..."
  Write-Line
  $status = & git -C $Root status --short
  if (-not $status) {
    Write-OK "没有发现任何改动，网站本来就和上次保存的样子一模一样。"
    Write-Line "      不用撤回，直接去 [2] 看效果 或 [3] 发布上线 就行。"
    return
  }

  $status | ForEach-Object { Write-Host ("    " + $_) -ForegroundColor Yellow }
  Write-Line

  # git checkout 只能把「已被 git 记录的文件」退回原样，新建出来、还没提交的文件
  # 它不动 —— 这些会留在原地。必须说清楚，否则用户以为已经全部复原。
  $untracked = @($status | Where-Object { $_ -match '^\?\?' })
  if ($untracked.Count -gt 0) {
    Write-Warn ("上面有 " + $untracked.Count + " 项是新建的文件（前面标着 ??），")
    Write-Line "      撤回【不会】删掉它们，会继续留在文件夹里。"
    Write-Line "      如果这些是不要的（比如试出来的图、草稿），请到 windows 资源管理器里手动删掉。"
    Write-Line
  }

  Write-Warn "再往下走，上面这些改动会被【全部丢掉】，而且是没法撤销的。"
  Write-Line  "      上次保存的那份（可靠版本）会回来。"
  Write-Line  "      只是看看不想丢的话，现在就按回车。"
  Write-Line
  $ans = Read-Host "  确实要全部丢掉吗？确定请输入 y 再按回车"
  if ($ans -notmatch '^[yY]') {
    Write-Line
    Write-Host "  已取消，什么都没有改动。" -ForegroundColor Yellow
    return
  }

  Write-Line
  Write-Line "  正在撤回..."
  & git -C $Root checkout -- .
  if ($LASTEXITCODE -ne 0) {
    Write-Line
    Write-Bad "撤回失败，请把上面的报错发给帮你维护网站的人。"
    return
  }

  Write-Line
  Write-OK "已经回到上次保存的样子（可靠版本）。"
  Write-Line
  Write-Line "  两点说明："
  Write-Line "    1. backup\ 里的备份完全没有被动过，还在原地。"
  Write-Line "    2. 撤回的是源文件，网站页面还没重新生成 —— 请接着选 [2] 看效果。"
}

# ------------------------------------------------------------
#  [7] → [2] 更新歌单
# ------------------------------------------------------------
function Invoke-Music {
  Write-Head "更新歌单：换了网易云歌单之后跑一次"

  $py = Get-PythonExe
  if (-not $py) {
    Write-Line
    Write-Bad "没有找到 Python 3，无法更新歌单。"
    Write-Line "      请先安装 Python 3（安装时勾选 Add to PATH），装完再试。"
    Write-Line "      说明：这台电脑直接输入 python 是打不开的（微软商店的假入口），"
    Write-Line "      真正的解释器要用 py -3，脚本会自己找，你不用管。"
    return
  }

  $pyLabel = ($py -join ' ')
  Write-Line ("  使用的 Python：" + $pyLabel)
  Write-Line
  Write-Line "  正在按 source\_data\music.yml 里的歌单编号重新抓取曲目..."
  Write-Line
  Invoke-Python -Py $py -Script (Join-Path $PSScriptRoot 'fetch\fetch-netease.py')
  $rc = $LASTEXITCODE
  Write-Line
  Write-Host ('-' * 60) -ForegroundColor DarkCyan
  if ($rc -eq 0) {
    Write-OK "歌单已经更新，曲目写进了 source\_data\music-tracks.yml"
    Write-Line
    Write-Line "  接下来：回到菜单选 [2] 看效果，确认播放器里的歌对得上。"
    Write-Line "  满意了再选 [3] 发布上线。"
  } else {
    Write-Bad "更新歌单失败。"
    Write-Line "      常见原因：网络不通、代理没开、歌单设成了私密、或者全是 VIP 歌曲。"
    Write-Line "      检查一下网络/代理，然后再试一次。"
  }
  Write-Host ('-' * 60) -ForegroundColor DarkCyan
}

# ------------------------------------------------------------
#  [6] 全面自检
# ------------------------------------------------------------
function Invoke-SelfCheck {
  Write-Head "全面自检：检查断链、没渲染的标签、图片大小"

  $py = Get-PythonExe
  if (-not $py) {
    Write-Line
    Write-Bad "没有找到 Python 3，无法自检。请先安装 Python 3。"
    return
  }

  Write-Line "  正在检查网站内容，可能要十几秒..."
  Write-Line
  Invoke-Python -Py $py -Script (Join-Path $PSScriptRoot 'check\verify-site.py')
  $rc = $LASTEXITCODE
  Write-Line
  Write-Host ('-' * 60) -ForegroundColor DarkCyan
  if ($rc -eq 0) {
    Write-OK "自检全部通过，网站内容是健康的。"
  } else {
    Write-Bad "自检发现了问题，请看上面的提示。"
    Write-Line "      看不懂没关系：把上面的整段内容发给帮你维护网站的人或 AI。"
    Write-Line "      如果刚才改坏了东西，可以选 [5] 撤回改动，回到上次能用的样子。"
  }
  Write-Host ('-' * 60) -ForegroundColor DarkCyan
}

# ------------------------------------------------------------
#  菜单
# ------------------------------------------------------------
function Show-Menu {
  Write-Line
  Write-Rule
  Write-Host  "  Jawoo —— 只双击这一个文件" -ForegroundColor Cyan
  Write-Rule
  Write-Line
  Write-Host  "  ── 日常 ──────────────────────────────────" -ForegroundColor DarkGray
  Write-Host  "  [1] " -ForegroundColor Yellow -NoNewline; Write-Host "写 / 改文章     打开 Obsidian 编辑 source\_posts"
  Write-Host  "  [2] " -ForegroundColor Yellow -NoNewline; Write-Host "看效果          重新生成，然后用浏览器打开本地预览"
  Write-Host  "  [3] " -ForegroundColor Yellow -NoNewline; Write-Host "发布上线        提交并推送 master，CI 自动构建部署上线"
  Write-Line
  Write-Host  "  ── 改错了 / 不放心 ───────────────────────" -ForegroundColor DarkGray
  Write-Host  "  [4] " -ForegroundColor Yellow -NoNewline; Write-Host "先备份          动手删东西/换图片之前，先留个底"
  Write-Host  "  [5] " -ForegroundColor Yellow -NoNewline; Write-Host "撤回改动        改坏了？回到上次能用的样子"
  Write-Host  "  [6] " -ForegroundColor Yellow -NoNewline; Write-Host "全面自检        检查断链、没渲染的标签、图片大小"
  Write-Line
  Write-Host  "  ── 更多功能 ──────────────────────────────" -ForegroundColor DarkGray
  Write-Host  "  [7] " -ForegroundColor Yellow -NoNewline; Write-Host "其他功能        开预览、更新歌单"
  Write-Line
  Write-Host  "  [0] " -ForegroundColor Yellow -NoNewline; Write-Host "退出"
  Write-Line
  Write-Rule
}

# 「其他功能」二级菜单：把不常用、或需要额外知识的操作收到这里，
# 让主菜单只留日常三件事 + 出错时三件事。
function Show-MoreMenu {
  Write-Line
  Write-Rule
  Write-Host  "  其他功能" -ForegroundColor Cyan
  Write-Rule
  Write-Line
  Write-Host  "  [1] " -ForegroundColor Yellow -NoNewline; Write-Host "开预览          启动预览服务器（不重新生成）；改完内容仍需按 [2]"
  Write-Host  "  [2] " -ForegroundColor Yellow -NoNewline; Write-Host "更新歌单        换了网易云歌单之后（需要联网）"
  Write-Line
  Write-Host  "  [0] " -ForegroundColor Yellow -NoNewline; Write-Host "返回主菜单"
  Write-Line
  Write-Rule
}

function Invoke-MoreMenu {
  while ($true) {
    Show-MoreMenu
    $choice = Read-Host "  输入数字后按回车"

    if ([string]::IsNullOrWhiteSpace($choice) -and [Console]::IsInputRedirected) { return }

    switch ($choice) {
      '1' { Invoke-OpenPreview; Wait-Key }
      '2' { Invoke-Music;       Wait-Key }
      '0' { return }
      default {
        Write-Line
        Write-Warn "看不懂这个输入，请输入 0、1 或 2，然后按回车。"
        continue
      }
    }
  }
}

Write-Line
Write-Host "  正在准备（请稍等）..." -ForegroundColor DarkGray

$running = $true
while ($running) {
  Show-Menu
  $choice = Read-Host "  输入数字后按回车"

  # 输入已经被关掉的情况（例如用管道把输入喂完、或从没有输入的地方启动）：
  # Read-Host 会一直返回空，再往下走就变成死循环空转，所以这里直接退出。
  # 双击运行时 IsInputRedirected 是 false，不受影响。
  if ([string]::IsNullOrWhiteSpace($choice) -and [Console]::IsInputRedirected) {
    Write-Line
    Write-Line "  没有更多输入了，退出。"
    break
  }

  switch ($choice) {
    '1' { Invoke-WritePost }
    '2' { Invoke-Look }
    '3' { Invoke-Publish }
    '4' { Invoke-Backup }
    '5' { Invoke-Undo }
    '6' { Invoke-SelfCheck }
    '7' { Invoke-MoreMenu; continue }
    '0' {
      Write-Line
      Write-Host "  再见！有需要就再双击一次「1 开始使用.cmd」。" -ForegroundColor Cyan
      Write-Line
      $running = $false
      continue
    }
    default {
      Write-Line
      Write-Warn "看不懂这个输入，请输入 0 到 7 之间的数字，然后按回车。"
      continue
    }
  }

  if ($running) { Wait-Key }
}
