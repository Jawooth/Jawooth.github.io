---
title: 标签
layout: xp-page
---

<div class="xp-index-page">
<div class="xp-window">
<div class="xp-window-title">
<span class="xp-window-title-text">
<svg class="inline-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><g shape-rendering="crispEdges">{% xp_pixel_rects icon-tag %}</g></svg>
全部标签
</span>
<span class="xp-window-btns" role="group" aria-label="窗口操作"><i class="xp-window-btn" data-action="min" role="button" tabindex="0" aria-label="最小化"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="7" width="8" height="2" fill="currentColor"/></svg></i><i class="xp-window-btn" data-action="max" role="button" tabindex="0" aria-label="最大化"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="1" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></i><i class="xp-window-btn close" data-action="close" role="button" tabindex="0" aria-label="关闭"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg></i></span>
</div>
<div class="xp-window-body">
<p class="contact-desc">共 {% xp_num tags %} 个标签，点进去看该标签下的全部文章。</p>
{% xp_tag_index %}
</div>
</div>
</div>
<!-- 2026-11-04：单栏页没有侧栏，播放器放页面底部一条（横排 bar 变体）。 -->
<!-- 2026-11-08：单栏页的页面内出口（xp_browse_bar，构建期渲染成「浏览」条）。这些页面没有侧栏，也就
     没有侧栏最后那张「浏览」卡 —— 改前实测页面内指向站内其它分区的链接数是 0，
     唯一出口是任务栏的「开始」菜单。补在播放器上方，与它同宽对齐。 -->
{% xp_browse_bar %}

<div class="xp-page-player">{% xp_music bar %}</div>
