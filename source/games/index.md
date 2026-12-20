---
title: 工具
layout: xp-page
---

<div class="app-page xp-page-fullwidth">
<div class="xp-bento">

<!-- 2026-12-18 站主要求：工具页改成 XP 桌面风格，撤掉「小游戏 / 小工具」分类。
     apps.yml 的每一项渲染成一个桌面图标，双击 / 键盘 Enter 打开 XP 小窗。
     窗口行为由 /js/xp-window-manager.js 统一提供（footer.ejs 注入）。
     数据仍然只在 source/_data/apps.yml，增删改卡片不用动这个文件。 -->
<div class="app-item app-header">
<div class="xp-window">
<%- include('./includes/xp-window-title', { title='工具', icon='controller' }) %>
<div class="xp-window-body header-body">
<p>桌面小工具与摸鱼程序都摆在这儿。图标双击即可打开一个 XP 小窗；标记「开发中」的还不能用。</p>
</div>
</div>
</div>

<div class="app-item app-row">
{% xp_desktop_apps %}
</div>

<!-- 底部 XP 任务栏：左侧站内导航 + 右侧媒体播放器，合成一条蓝底任务栏。 -->
<div class="xp-desktop-taskbar">
<div class="xp-desktop-taskbar-nav">{% xp_browse_bar %}</div>
<div class="xp-desktop-taskbar-player">{% xp_music bar %}</div>
</div>

</div>
</div>
