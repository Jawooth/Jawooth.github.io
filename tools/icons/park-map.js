// 站点 73 图标 → IconPark 映射表（按功能语义挑选）
// 每条：[站内 id, IconPark 名, 用途说明]，IconPark 名 = @iconify-json/icon-park/icons.json 的 key
// 凡加 ☆ 的表示 IconPark 无品牌/语义精确项，用近似形，预览页会标注「近似」
module.exports = {
  // ─── 内容 / 页面图标 ───
  'icon-clipboard':   ['clipboard', '剪贴板'],
  'icon-post':        ['notes', '文章/笔记'],
  'icon-tag':         ['label', '标签'],
  'icon-chart':       ['chart-histogram', '统计柱状图'],
  'icon-compass':     ['compass', '探索/指南针'],
  'icon-search':      ['search', '搜索（放大镜）'],
  'icon-clock':       ['time', '时钟/时间轴'],
  'icon-lock':        ['lock-one', '锁（文章加密）'],
  'icon-calendar':    ['calendar', '日历'],
  'icon-copy':        ['copy', '复制代码'],
  'icon-warn':        ['caution', '警告（黄三角）'],
  'icon-critical':    ['attention', '严重错误（圆叹号）'],
  'icon-fallback':    ['file-question', '未知文件/兜底'],
  'icon-notepad':     ['notepad', '记事本'],
  'icon-pencil':      ['pencil', '写作'],
  'icon-palette':     ['color-card', '调色板/美化'],
  // ─── 导航 ───
  'nav-home':         ['home', '首页'],
  'nav-archives':     ['box', '归档（收纳箱）'],
  'nav-thanks':       ['like', '感谢/点赞'],
  'nav-folder':       ['folder-close', '分类文件夹'],
  // ─── 托盘 ───
  'tray-start':       ['all-application', '开始菜单（应用格）'],
  'tray-vol-on':      ['volume-notice', '音量开'],
  'tray-vol-off':     ['volume-mute', '静音'],
  'tray-sun':         ['sun-one', '亮度/日间'],
  'tray-moon':        ['moon', '夜间模式'],
  'tray-power':       ['power', '电源'],
  // ─── 播放器 ───
  // 2026-11-05 站主要求「看看有没有更合适的图标」：把「方向箭头」换成播放器语义的
  // 传送键（竖线 + 三角），三角由 play-one 的实心改线条后与传送键同形；
  // 列表换成 music-list（带播放符，比原来的勾选清单更像「播放列表」）。
  'icon-media-note':  ['music', '当前曲目'],
  'icon-media-prev':  ['go-start', '上一首'],
  'icon-media-play':  ['play-one', '播放'],
  'icon-media-pause': ['pause', '暂停'],
  'icon-media-next':  ['go-end', '下一首'],
  'icon-media-list':  ['music-list', '播放列表'],
  'icon-media-link':  ['link-one', '外链'],
  'icon-media-dice':  ['shuffle-one', '随机（打乱箭头）'],
  // ─── 社交 ───
  'icon-social-github':   ['github', 'GitHub（品牌黑）'],
  'icon-social-email':    ['mail', '邮件'],
  'icon-social-bilibili': ['tv', 'B站（电视）'],
  'icon-social-pixiv':    ['pencil', 'Pixiv（画笔）'],
  'icon-social-web':      ['globe', '个人网站'],
  'icon-social-bluesky':  ['butterfly', 'Bluesky（蝴蝶）'],
  'icon-social-twitter':  ['twitter', 'Twitter（用 twitter 顶替）'],
  'icon-social-x':        ['twitter', 'X（用 twitter 鸟形顶替）'],
  'icon-social-facebook': ['facebook', 'Facebook'],
  'icon-social-rss':      ['rss', 'RSS'],
  'icon-social-weibo':    ['weibo', '微博（品牌）'],
  'icon-social-zhihu':    ['comments', '知乎（问答气泡）'],
  'icon-social-redbook':  ['book', '小红书（笔记）'],
  // ─── 点赞 / 待办 ───
  'icon-like-off':    ['unlike', '未赞（空心）'],
  'icon-like-on':     ['like', '已赞（实心）'],
  'icon-todo-done':   ['check-one', '已完成'],
  'icon-todo-doing':  ['time', '进行中（时钟）'],
  'icon-todo-pending':['checkbox', '待办（空框）'],
  // ─── 游戏 / 工具卡片 ───
  'icon-brick':       ['block-eight', '俄罗斯方块（T形四格块）'],
  'icon-snake':       ['snake-zodiac', '贪吃蛇（生肖蛇）'],
  'icon-puzzle':      ['puzzle', '拼图'],
  'icon-calc':        ['calculator', '计算器'],
  'icon-gamepad':     ['game-handle', '游戏手柄'],
  'icon-duck':        ['duck', '汁本鸭（计数器窗口标题）'],
  'icon-wrench':      ['tool', '工具（扳手锤子）'],
  'icon-menu':        ['hamburger-button', '菜单（汉堡线）'],
  'icon-close':       ['close', '关闭'],
  'icon-arrow-left':  ['arrow-left', '左箭头（翻页/上一首）'],
  'icon-arrow-right': ['arrow-right', '右箭头（翻页/下一首）'],
};