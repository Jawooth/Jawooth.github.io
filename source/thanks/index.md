---
title: 致谢
layout: xp-page
sitemap: true
---

<!-- 致谢页：列出本站用到与参考的第三方项目。
     规则：每个条目写清「是什么 / 用在哪 / 什么协议」。
     MIT / OFL 都允许再分发，但要求保留版权声明 —— 页面里的
     「协议」链接就是为这个服务的；vendor 目录里也都附了 LICENSE 文件。
     加新依赖时记得同步更新这一页。 -->

<div class="thanks-page xp-page-fullwidth">

<div class="xp-window">
  <div class="xp-window-title">
    <span class="xp-window-title-text">致谢 · Credits</span>
    <span class="xp-window-btns" role="group" aria-label="窗口操作"><i class="xp-window-btn" data-action="min" role="button" tabindex="0" aria-label="最小化"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="7" width="8" height="2" fill="currentColor"/></svg></i><i class="xp-window-btn" data-action="max" role="button" tabindex="0" aria-label="最大化"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="1" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></i><i class="xp-window-btn close" data-action="close" role="button" tabindex="0" aria-label="关闭"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg></i></span>
  </div>
  <div class="xp-window-body">
    <p>这个站在下面这些开源项目的肩膀上搭起来。全部为 MIT / OFL 协议，
    均已自托管在 <code>source\vendor\</code> 与 <code>source\fonts\</code>（不请求任何第三方域名）。
    感谢这些项目的作者。</p>
  </div>
</div>

<div class="xp-window">
  <div class="xp-window-title">
    <span class="xp-window-title-text">前端库（source\vendor\）</span>
    <span class="xp-window-btns" role="group" aria-label="窗口操作"><i class="xp-window-btn" data-action="min" role="button" tabindex="0" aria-label="最小化"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="7" width="8" height="2" fill="currentColor"/></svg></i><i class="xp-window-btn" data-action="max" role="button" tabindex="0" aria-label="最大化"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="1" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></i><i class="xp-window-btn close" data-action="close" role="button" tabindex="0" aria-label="关闭"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg></i></span>
  </div>
  <div class="xp-window-body">
    <ul class="thanks-list">
      <li>
        <a href="https://botoxparty.github.io/XP.css/" target="_blank" rel="noopener">XP.css</a>
        <span class="thanks-use">全站 UI 基础——窗口、标题栏、按钮的 XP 观感都从它来，本站在其上做了兼容层</span>
        <span class="thanks-license">MIT · botoxparty</span>
      </li>
      <li>
        <a href="https://github.com/DIYgod/APlayer" target="_blank" rel="noopener">APlayer</a>
        <span class="thanks-use">页面内的音乐播放器（歌单由本站的 fetch-netease.py 从网易云同步后静态注入）</span>
        <span class="thanks-license">MIT · DIYgod</span>
      </li>
      <li>
        <a href="https://github.com/simple-icons/simple-icons" target="_blank" rel="noopener">Simple Icons</a>
        <span class="thanks-use">社交图标（GitHub / B 站 / 小红书 / Pixiv / X 等）的品牌图形</span>
        <span class="thanks-license">CC0 1.0</span>
      </li>
      <li>
        <a href="https://iconpark.oceanengine.com/" target="_blank" rel="noopener">IconPark</a>
        <span class="thanks-use">播放器控制图标（播放 / 暂停 / 上一首 / 下一首 / 随机 / 列表等，平面蓝色线条版）与少量中性图形（icon-user 兔子站标、社交邮箱 / 个人网站），按本站配色重新上色</span>
        <span class="thanks-license">Apache-2.0 · 字节跳动</span>
      </li>
      <li>
        <a href="https://github.com/SimonPistache/famfamfam-silk-svg" target="_blank" rel="noopener">FamFamFam Silk SVG（重绘版）</a>
        <span class="thanks-use">42 个界面图标：导航、时钟、指南针、任务栏托盘等（Mark James 原作的 SVG 重绘版，SVG 源本地缓存，修复矩形缺 fill 导致的黑块后按站内配色重着色；播放器图标另有安排）</span>
        <span class="thanks-license">CC BY 4.0 · Simon Pistache；原作 CC BY 2.5 · Mark James</span>
      </li>
      <li>
        <span>FamFamFam Silk Icon Set（原版）</span>
        <span class="thanks-use">上述重绘版所依据的经典 16×16 像素图标集，本站图标设计的基础</span>
        <span class="thanks-license">CC BY 2.5 · Mark James</span>
      </li>
    </ul>
  </div>
</div>

<div class="xp-window">
  <div class="xp-window-title">
    <span class="xp-window-title-text">字体（source\fonts\ 与 vendor 内置）</span>
    <span class="xp-window-btns" role="group" aria-label="窗口操作"><i class="xp-window-btn" data-action="min" role="button" tabindex="0" aria-label="最小化"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="7" width="8" height="2" fill="currentColor"/></svg></i><i class="xp-window-btn" data-action="max" role="button" tabindex="0" aria-label="最大化"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="1" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></i><i class="xp-window-btn close" data-action="close" role="button" tabindex="0" aria-label="关闭"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg></i></span>
  </div>
  <div class="xp-window-body">
    <ul class="thanks-list">
      <li>
        <a href="https://github.com/TakWolf/fusion-pixel-font" target="_blank" rel="noopener">缝合像素字体 Fusion Pixel Font 12px</a>
        <span class="thanks-use">正文像素字体（按站内用字裁剪成子集，OFL 授权文本随字体附带）</span>
        <span class="thanks-license">OFL · TakWolf</span>
      </li>
      <li>
        <span>MS Sans Serif（像素化重制版）与 Perfect DOS VGA 437 Win</span>
        <span class="thanks-use">XP.css 内置的两套拉丁像素字体，随 XP.css 一并分发</span>
        <span class="thanks-license">随 XP.css · 见其仓库</span>
      </li>
    </ul>
  </div>
</div>

<div class="xp-window">
  <div class="xp-window-title">
    <span class="xp-window-title-text">站点引擎（package.json 依赖）</span>
    <span class="xp-window-btns" role="group" aria-label="窗口操作"><i class="xp-window-btn" data-action="min" role="button" tabindex="0" aria-label="最小化"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="7" width="8" height="2" fill="currentColor"/></svg></i><i class="xp-window-btn" data-action="max" role="button" tabindex="0" aria-label="最大化"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="1" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></i><i class="xp-window-btn close" data-action="close" role="button" tabindex="0" aria-label="关闭"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg></i></span>
  </div>
  <div class="xp-window-body">
    <ul class="thanks-list">
      <li>
        <a href="https://hexo.io/" target="_blank" rel="noopener">Hexo</a>
        <span class="thanks-use">静态站生成引擎（v8.1.2，全部生成器与渲染器插件见 package.json，均 MIT）</span>
        <span class="thanks-license">MIT · hexojs</span>
      </li>
      <li>
        <a href="https://npmjs.com/package/hexo-theme-minimalism" target="_blank" rel="noopener">hexo-theme-minimalism</a>
        <span class="thanks-use">主题基础框架（页面模板与整体布局由此改造而来）</span>
        <span class="thanks-license">MIT · f-dong</span>
      </li>
      <li>
        <a href="https://github.com/walterlv/hexo-blog-encrypt" target="_blank" rel="noopener">hexo-blog-encrypt</a>
        <span class="thanks-use">文章加密（锁定版本 4.1.0，AES-256-GCM）</span>
        <span class="thanks-license">MIT · walterlv / MikeMcl</span>
      </li>
    </ul>
  </div>
</div>

<div class="xp-window">
  <div class="xp-window-title">
    <span class="xp-window-title-text">参考过设计与思路的项目</span>
    <span class="xp-window-btns" role="group" aria-label="窗口操作"><i class="xp-window-btn" data-action="min" role="button" tabindex="0" aria-label="最小化"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="7" width="8" height="2" fill="currentColor"/></svg></i><i class="xp-window-btn" data-action="max" role="button" tabindex="0" aria-label="最大化"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="1" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></i><i class="xp-window-btn close" data-action="close" role="button" tabindex="0" aria-label="关闭"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg></i></span>
  </div>
  <div class="xp-window-body">
    <ul class="thanks-list">
      <li>
        <a href="https://98.js.org/" target="_blank" rel="noopener">98.js.org</a>
        <span class="thanks-use">浏览器里复刻 Windows 98 桌面的项目——「把博客做成操作系统」这条路的前辈</span>
        <span class="thanks-license">MIT · 参考其桌面隐喻的组织方式</span>
      </li>
      <li>
        <span>Microsoft Windows XP</span>
        <span class="thanks-use">整体视觉隐喻的来源。本站是爱好者致敬，未使用任何微软版权素材（图标、壁纸均为自制或开源替代）</span>
        <span class="thanks-license">— 致敬对象</span>
      </li>
    </ul>
  </div>
</div>

</div>

<!-- 2026-11-04：单栏页没有侧栏，播放器放页面底部一条（横排 bar 变体）。 -->
<!-- 2026-11-08：单栏页的页面内出口（xp_browse_bar，构建期渲染成「浏览」条）。这些页面没有侧栏，也就
     没有侧栏最后那张「浏览」卡 —— 改前实测页面内指向站内其它分区的链接数是 0，
     唯一出口是任务栏的「开始」菜单。补在播放器上方，与它同宽对齐。 -->
{% xp_browse_bar %}

<div class="xp-page-player">{% xp_music bar %}</div>

<style>
/* 致谢页排版：条目一行三段（名称 / 用途 / 协议），窄屏折行 */
.thanks-page .xp-window { margin: 0 0 16px; }
.thanks-list { list-style: none; margin: 0; padding: 0; }
.thanks-list li {
  display: grid;
  grid-template-columns: minmax(120px, auto) 1fr auto;
  gap: 4px 12px;
  align-items: baseline;
  padding: 7px 0;
  border-bottom: 1px dashed var(--border);
  font-size: 16px;
}
.thanks-list li:last-child { border-bottom: none; }
.thanks-list a { color: var(--link); font-weight: bold; }
.thanks-use { color: var(--text-muted); }
.thanks-license {
  color: var(--text-muted); font-size: 14px; white-space: nowrap;
  padding: 1px 8px; border-radius: 8px;
  background: rgba(53, 144, 243, 0.10); border: 1px solid rgba(53, 144, 243, 0.28);
}
@media (max-width: 640px) {
  .thanks-list li { grid-template-columns: 1fr; }
  .thanks-license { justify-self: start; }
}
</style>
