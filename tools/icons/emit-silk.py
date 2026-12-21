# -*- coding: utf-8 -*-
"""生成站点根目录的 silk-glyphs.js —— 站点图标的 Silk SVG 矢量源。

数据源：famfamfam-silk-svg (Simon Pistache, CC BY 4.0)
        https://github.com/SimonPistache/famfamfam-silk-svg
原作：FamFamFam Silk Icon Set (Mark James, CC BY 2.5)

输出为 16×16 坐标的 SVG body；xp-icons.js 会预包一层 <g transform="scale(3)">
把 Silk 放大到 48 空间，再与 IconPark 一起套外层 scale(1/3) 缩回 16，
这样同一套管线下 Silk 图标保持原尺寸（否则会被缩成 1/3 大小）。
社交图标与兔子站标 (icon-user) 不在表内，继续走原 smooth-glyphs.js。

每个 SVG 的内部 id（渐变/裁剪/滤镜）都加唯一前缀，避免多图标内联到
同一文档后 <use> / url(#id) 互相串色。

用法：python tools/icons/emit-silk.py
"""
import hashlib
import json
import os
import re
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'silk-glyphs.js')
CACHE = os.path.join(ROOT, 'docs', '_silk-download-cache')
API = 'https://api.github.com/repos/SimonPistache/famfamfam-silk-svg/contents/icons/'
RAW = 'https://raw.githubusercontent.com/SimonPistache/famfamfam-silk-svg/master/icons/'

# 站点 id -> Silk SVG 名称（不含 .svg）
# 社交图标（icon-social-*）与 icon-user 有意不在此表：保持原样。
# 2026-12-17 站主要求：播放器图标（icon-media-*）回退到 IconPark 平面蓝色线条版，
# 故从 Silk 表移除，让它们回落到 smooth-glyphs.js。
MAPPING = {
    # 2026-12-21 站主要求：工具页三枚系统/播放器图标改用 famfamfam-silk-svg 现成图，
    # 不再手绘。CD.svg 原件的 conic-gradient 高光靠 foreignObject 实现，在 sprite
    # 的 <symbol>/<use> 管线里不渲染，故缓存里放的是剔除高光后的 sprite-safe 版本。
    'icon-cd': 'CD (sprite-safe)',
    'icon-computer': 'Computer',
    'icon-bin': 'Bin',
    'icon-arrow-left': 'Arrow Left',
    'icon-arrow-right': 'Arrow Right',
    'icon-brick': 'Bricks',
    'icon-calc': 'Calculator',
    'icon-calendar': 'Calendar',
    'icon-chart': 'Chart bar',
    'icon-clipboard': 'Note',
    'icon-clock': 'Clock',
    'icon-close': 'Cross',
    'icon-compass': 'Map',
    'icon-controller': 'Controller',
    'icon-copy': 'Page copy',
    'icon-critical': 'Error',
    'icon-duck': 'Cup',
    'icon-fallback': 'Page white',
    'icon-friends': 'Group',     # 友链页：两个人像（与 famfamfam-silk-svg 图示一致）。
    'icon-gamepad': 'Joystick',
    'icon-like-off': 'Heart delete',
    'icon-like-on': 'Heart',
    'icon-lock': 'Lock',
    'icon-menu': 'Text list bullets',
    'icon-music': 'Music',       # 随心一听播放器图标：双音符（2026-12-20）
    'icon-notepad': 'Note edit',
    'icon-palette': 'Palette',
    'icon-pencil': 'Pencil',
    'icon-post': 'Page',
    'icon-puzzle': 'Brick',
    'icon-search': 'Zoom',
    'icon-snake': 'Bug',
    'icon-tag': 'Tag blue',
    'icon-warn': 'Exclamation',   # 形状在 xp-icons.js 里被手绘覆盖
    'icon-wrench': 'Wrench',
    'nav-archives': 'Disk',
    'nav-folder': 'Folder',
    'nav-home': 'House',
    'nav-thanks': 'Heart',
    'tray-moon': 'Lightbulb off',
    # 2026-12-17 站主要求：关机图标回滚到先前的平面样式（IconPark power 线条，见 smooth-glyphs.js）。
    # tray-power 从 Silk 表移除后会自动回落 smooth-glyphs 里那枚。
    'tray-start': 'Application',
    'tray-sun': 'Weather sun',
    'tray-vol-off': 'Sound mute',
    'tray-vol-on': 'Sound',
}


def fetch(name):
    """优先读缓存，其次 GitHub API，最后 raw.githubusercontent.com。"""
    os.makedirs(CACHE, exist_ok=True)
    cache_file = os.path.join(CACHE, name.replace('/', '_') + '.svg')
    if os.path.exists(cache_file):
        with open(cache_file, encoding='utf-8') as f:
            return f.read()
    last = None
    for url in [RAW + urllib.parse.quote(name + '.svg'),
                API + urllib.parse.quote(name + '.svg')]:
        try:
            with urllib.request.urlopen(url, timeout=30) as resp:
                data = resp.read().decode('utf-8')
            with open(cache_file, 'w', encoding='utf-8') as f:
                f.write(data)
            return data
        except Exception as exc:      # raw 失败退 GitHub API
            last = exc
    raise RuntimeError('无法下载 %s: %s' % (name, last))


def namespace_ids(site_id, name, svg):
    """去掉外层 <svg>，并给内部 id 加唯一前缀。"""
    body = re.sub(r'^\s*<svg[^>]*>', '', svg).strip()
    body = re.sub(r'</svg>\s*$', '', body).strip()
    # 少数图标的 viewBox 不是 16×16（例如 Controller 是 17×16）。站点图标壳统一按
    # 16×16 裁切，等比缩进 16 框里，免得右边那一列被切掉。
    vb = re.search(r'viewBox="([^"]+)"', svg)
    if vb:
        parts = [float(p) for p in vb.group(1).split()]
        if len(parts) == 4 and (parts[2] > 16 or parts[3] > 16):
            k = 16.0 / max(parts[2], parts[3])
            body = '<g transform="scale(%s)">%s</g>' % (('%.6f' % k).rstrip('0').rstrip('.'), body)
            svg = svg  # keep original for anything below
    # Prefix derived from BOTH the Silk asset name and the site id so two
    # site ids reusing the same asset (e.g. icon-clock / icon-todo-doing)
    # never share inline <defs> ids when both sprites land on one page.
    token = 's' + hashlib.md5((site_id + '|' + name).encode('utf-8')).hexdigest()[:10] + '-'
    # Source SVGs declare fill="none" on the root <svg>. namespace_ids() strips
    # that root, so restore the inheritance here: without it, any stroke-only
    # shape (e.g. Map.svg's full-canvas border rects) falls back to SVG's
    # default black fill and paints a solid black block over the artwork.
    body = '<g fill="none">' + body + '</g>'
    for ident in set(re.findall(r'\bid="([^"]+)"', body)):
        body = body.replace('id="' + ident + '"', 'id="' + token + ident + '"')
        # 注意：re.sub 的替换串里反斜杠会被当作转义，不能用 re.escape(ident)
        # 直接拼替换串（Silk 的 id 含连字符，会留下字面的 "path\-1"，
        # 导致 url(#…) 引用对不上真实 id，遮罩/渐变失效甚至回退成黑块）。
        # 用回调返回字面量，避免二次转义。
        body = re.sub(r'url\(#' + re.escape(ident) + r'\)',
                      lambda m: 'url(#' + token + ident + ')', body)
        body = re.sub(r'(<use[^>]*\bhref="#)' + re.escape(ident) + r'"',
                      lambda m: m.group(1) + token + ident + '"', body)
    return body


def js_string(value):
    """输出安全的 JS 单引号字符串字面量。"""
    escaped = value.replace('\\', '\\\\').replace("'", "\\'").replace('\r', '').replace('\n', '')
    return "'" + escaped + "'"


def main():
    entries = []
    for site_id, silk_name in MAPPING.items():
        body = namespace_ids(site_id, silk_name, fetch(silk_name))
        entries.append((site_id, silk_name, body))
    lines = [
        '// AUTO-GENERATED by tools/icons/emit-silk.py — 请勿手改。',
        '// 源：famfamfam-silk-svg (Simon Pistache, CC BY 4.0) / Silk (Mark James, CC BY 2.5)',
        '// 值 = 16×16 viewBox 空间的 SVG body；xp-icons.js 统一包 scale(3) 接入 48 空间管线。',
        '// 社交图标与 icon-user 保留原 smooth-glyphs.js 来源。',
        'module.exports = {',
    ]
    for site_id, silk_name, body in entries:
        lines.append('  %s: %s,  // %s' % (
            json.dumps(site_id), js_string(body), silk_name))
    lines.append('};')
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    print('wrote %s (%d glyphs, %d bytes)' % (OUT, len(entries), os.path.getsize(OUT)))


if __name__ == '__main__':
    main()
