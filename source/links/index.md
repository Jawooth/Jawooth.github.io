---
title: 友链
layout: xp-page
sitemap: true
---

<!-- 友链页：卡片墙 + 申请友链模板 + 搞笑广告位。
     注意：本页正文是整块原始 HTML，所有 xp_ 标签必须顶格书写，
     否则 markdown 会把它当代码块；正文（含注释）里不要出现字面的模板定界符。
     数据真源是 source/_data/friends.yml：友链条目、右侧广告、页下广告都在那里改。
     图标由 tools/fetch/fetch-friend-icons.py 下载到 source/images/friends/，
     没有本地图标时卡片自动用站名首字母兜底，不请求任何第三方域名。 -->

<div class="links-page xp-page-fullwidth">
<div class="xp-bento">

<!-- 标题窗口 -->
<div class="links-item links-header">
<div class="xp-window">
<%- include('./includes/xp-window-title', { title='友情链接', icon='friends' }) %>
<div class="xp-window-body header-body">
<div class="header-stats">
<span class="header-chip"><strong>{% xp_num friends %}</strong> 个朋友</span>
</div>
<p class="links-note">逛得来的都是朋友，点卡片去串门（新窗口打开）。想交换友链？右边有模板。</p>
</div>
</div>
</div>

<!-- 友链卡片墙 -->
<div class="links-item links-main">
<div class="xp-window">
<%- include('./includes/xp-window-title', { title='朋友们', icon='friends' }) %>
<div class="xp-window-body">
{% xp_friend_gallery %}
</div>
</div>
</div>

<!-- 右侧栏：搞笑广告位（竖排） -->
<div class="links-item links-aside">
<div class="xp-window">
<%- include('./includes/xp-window-title', { title='赞助商', icon='friends', compact=true, buttons=false }) %>
<div class="xp-window-body compact-body">
{% xp_friend_ads right %}
</div>
</div>
</div>

<!-- 申请友链 -->
<div class="links-item links-apply">
<div class="xp-window">
<%- include('./includes/xp-window-title', { title='申请友链', icon='friends' }) %>
<div class="xp-window-body">
{% xp_friend_apply %}
</div>
</div>
</div>

<!-- 页面下方：搞笑广告位（横排） -->
<div class="links-item links-bottom-ads">
<div class="xp-window">
<%- include('./includes/xp-window-title', { title='广告位', icon='friends', compact=true, buttons=false }) %>
<div class="xp-window-body compact-body">
{% xp_friend_ads bottom %}
</div>
</div>
</div>

</div>
</div>

{% xp_browse_bar %}

<div class="xp-page-player">{% xp_music bar %}</div>

<style>
.links-note { margin: 4px 0 0; font-size: var(--fs-note); color: var(--text-muted); }
.links-header,
.links-main,
.links-apply,
.links-bottom-ads { grid-column: 1 / -1; grid-row: span 1; }
.links-aside { grid-column: 10 / 13; grid-row: span 1; }
.links-main { grid-column: 1 / 10; }

@media (max-width: 900px) {
  /* 900px 断点下 .xp-bento 是 6 栏，1/10 与 10/13 会越界，
     所以这里全改成按列跨度分配：右侧栏挪到下方，占满整行。 */
  .links-main,
  .links-apply,
  .links-aside { grid-column: 1 / -1; }
}
</style>
