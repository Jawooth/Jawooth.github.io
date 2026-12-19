#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""把友链的站点图标下载到本地（source/images/friends/），页面不再直接热链对方域名。

为什么需要它：友链卡片图标如果直接写对方的 favicon 地址，等于每次访客打开
/links/ 都去请求一次第三方域名，对方站点挂了、换域名或限流，图标就变成裂图。
下载到本地后页面只请求站内文件，图标缺失时页面会自动用「首字母」兜底。

用法（在仓库根目录；注意是 py -3，本机 python 是系统商店的占位程序）：
  py -3 tools/fetch/fetch-friend-icons.py
  py -3 tools/fetch/fetch-friend-icons.py --force      # 已下载的也重新下
  py -3 tools/fetch/fetch-friend-icons.py --timeout 15 # 调整单站超时秒数

读的是 source/_data/friends.yml 的 friends 列表：
  - 每条有 icon 且是 http(s) 地址 -> 下载那个地址
  - icon 留空或不是 http(s) -> 尝试对方站点的 /favicon.ico
  - 下载成功保存为 source/images/friends/<站点 slug>.<扩展名>
  - 失败只打印原因，不中断其它条目；页面那边会自动回落到首字母
本脚本**只写 source/images/friends/**，不会改动 friends.yml。
"""
import argparse
import os
import re
import sys
import urllib.parse
import urllib.request

try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except (AttributeError, ValueError):
    pass

try:
    import yaml
except ImportError:
    print("× 缺少 PyYAML，请先执行：py -3 -m pip install pyyaml")
    sys.exit(1)

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA = os.path.join(ROOT, "source", "_data", "friends.yml")
OUT_DIR = os.path.join(ROOT, "source", "images", "friends")
EXTS = (".ico", ".png", ".svg", ".jpg", ".jpeg", ".webp", ".gif")
MAX_BYTES = 2 * 1024 * 1024


def slugify(url):
    """网址 -> 本地文件名主干。与 scripts/xp-content.js 的 friendSlug() 保持同一算法：
    取主机名，小写，非 [a-z0-9] 一律折成 -，去掉首尾 -。"""
    host = urllib.parse.urlparse(url).netloc.lower()
    host = host.split("@")[-1].split(":")[0]
    s = re.sub(r"[^a-z0-9]+", "-", host).strip("-")
    return s or "friend"


def guess_ext(url, ctype):
    path = urllib.parse.urlparse(url).path.lower()
    for e in EXTS:
        if path.endswith(e):
            return e
    ct = (ctype or "").lower()
    if "svg" in ct:
        return ".svg"
    if "png" in ct:
        return ".png"
    if "jpeg" in ct or "jpg" in ct:
        return ".jpg"
    if "webp" in ct:
        return ".webp"
    if "gif" in ct:
        return ".gif"
    return ".ico"


def find_existing(stem):
    for e in EXTS:
        p = os.path.join(OUT_DIR, stem + e)
        if os.path.exists(p):
            return p
    return None


def icon_url_of(friend):
    raw = str(friend.get("icon") or "").strip()
    if raw.lower().startswith(("http://", "https://")):
        return raw
    site = str(friend.get("url") or "").strip()
    if site.lower().startswith(("http://", "https://")):
        u = urllib.parse.urlparse(site)
        return "%s://%s/favicon.ico" % (u.scheme, u.netloc)
    return ""


def fetch(url, timeout):
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (compatible; JawooFriendIconFetcher/1.0)",
        "Accept": "image/*,*/*;q=0.8",
    })
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read(MAX_BYTES + 1)
        ctype = resp.headers.get("Content-Type", "")
    if len(data) > MAX_BYTES:
        raise ValueError("文件超过 %d KB" % (MAX_BYTES // 1024))
    if not data:
        raise ValueError("响应为空")
    return data, ctype


def main():
    ap = argparse.ArgumentParser(description="下载友链图标到 source/images/friends/")
    ap.add_argument("--force", action="store_true", help="已存在的图标也重新下载")
    ap.add_argument("--timeout", type=int, default=20, help="单站请求超时秒数（默认 20）")
    args = ap.parse_args()

    if not os.path.exists(DATA):
        print("× 找不到 %s" % DATA)
        return 1
    with open(DATA, encoding="utf-8") as f:
        data = yaml.safe_load(f) or {}
    friends = data.get("friends") or []
    if not isinstance(friends, list) or not friends:
        print("friends.yml 里还没有友链条目（friends: 为空）—— 填好再跑一次。")
        return 0

    os.makedirs(OUT_DIR, exist_ok=True)
    ok, skip, fail = 0, 0, 0
    for i, fr in enumerate(friends, 1):
        if not isinstance(fr, dict):
            continue
        name = str(fr.get("name") or ("第 %d 条" % i)).strip()
        site = str(fr.get("url") or "").strip()
        if not site:
            print("跳过 [%s]：没有 url" % name)
            skip += 1
            continue
        stem = slugify(site)
        old = find_existing(stem)
        if old and not args.force:
            print("已存在 [%s] -> %s（--force 可重下）" % (name, os.path.relpath(old, ROOT)))
            skip += 1
            continue
        url = icon_url_of(fr)
        if not url:
            print("跳过 [%s]：既没有 http(s) 的 icon，也没有可用 url" % name)
            skip += 1
            continue
        try:
            data_bytes, ctype = fetch(url, args.timeout)
            ext = guess_ext(url, ctype)
            dest = os.path.join(OUT_DIR, stem + ext)
            if old and old != dest:
                os.remove(old)
            with open(dest, "wb") as f:
                f.write(data_bytes)
            print("√ [%s] %s -> %s (%d B)" % (name, url, os.path.relpath(dest, ROOT), len(data_bytes)))
            ok += 1
        except Exception as exc:      # 单条失败不影响其它
            print("× [%s] %s 下载失败：%s" % (name, url, exc))
            fail += 1

    print("\n完成：成功 %d，跳过 %d，失败 %d。失败条目页面会自动用首字母兜底。" % (ok, skip, fail))
    return 0


if __name__ == "__main__":
    sys.exit(main())
