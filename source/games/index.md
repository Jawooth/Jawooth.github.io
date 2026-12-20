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
<!-- 2026-12-20 站主要求⑥：移除右侧「桌面备忘」便签，画面更干净。 -->

<div class="app-item app-row">
{% xp_desktop_apps %}
</div>

<!-- 2026-12-20 站主要求：整条底部导航状态栏移除，桌面更干净。 -->

<!-- 播放器本体：不再占任务栏，作为桌面图标「随心一听」打开独立窗口。
     平时藏在隐藏宿主里（同一套 DOM/ID，避免重复初始化 APlayer），
     点图标时整个节点被搬进弹窗，关闭时再搬回来。 -->
<div class="xp-player-host" hidden>{% xp_music bar %}</div>

</div>
</div>
