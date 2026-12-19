# 用 Obsidian + Syncthing 在手机上写博客

这套方案的目标：**在手机上用 Obsidian 写文章，保存后自动同步到 Windows，Hexo 直接就能构建**。全程不走云盘，设备之间点对点同步。

## 一、这套方案是怎么工作的

```
手机 Obsidian（vault 直接指向同步文件夹）
        │  Syncthing 点对点同步（同一 Wi-Fi / 互联网）
        ▼
Windows  D:\tools\hexo\source\_posts   ← 文章同步到这里
         D:\tools\hexo\source\images   ← 配图同步到这里（可选）
        │  hexo g
        ▼
        公开博客
```

要点：

1. **手机上 Obsidian 的库（vault）根目录**就选同步文件夹里的文章目录，这样保存的 `.md` 直接落在 Hexo 的文章目录结构里，不需要额外导出。
2. Windows 端 Syncthing 已经配置好，把 `D:\tools\hexo\source\_posts`（文章）和 `D:\tools\hexo\source\images`（配图）共享出去。
3. 手机端也装 Syncthing，把这两个文件夹「接收」到本机，再用 Obsidian 打开那个文章目录当库。

## 二、Windows 端（已配置完成）

- Syncthing 程序：`D:\tools\Syncthing\syncthing-windows-amd64-v1.29.4\syncthing.exe`
- 配置/密钥/日志：`D:\tools\Syncthing\config\`
- 便捷启动：双击 `D:\tools\Syncthing\启动Syncthing.bat`（也可设开机自启，见下）
- 管理界面：浏览器打开 <http://127.0.0.1:8384>（GUI 只监听本机，API key 在 `config\config.xml` 里）
- Windows 设备 ID（用来让手机添加本机）：

  ```
  Y456NAF-HZ655GB-UEX7FZO-MPPT336-PLAZGQM-WXNRLXZ-M6FF3K3-2WGH2AL
  ```

- 已共享的文件夹（Syncthing 界面里能看到）：
  - `Hexo 文章` → `D:\tools\hexo\source\_posts`
  - `Hexo 图片` → `D:\tools\hexo\source\images`
- 已设置：仅在这两台设备间同步；新文章按 60 秒或文件变动即时扫描。
- **开机自启（可选）**：`Win+R` 输入 `shell:startup` 回车，把 `启动Syncthing.bat` 的快捷方式放进去。

> Syncthing 界面第一次进入可能会提示设置 GUI 密码，建议设一个，防止同机其他用户误操作。

## 三、手机端：纯血鸿蒙 HarmonyOS NEXT

先说结论：**Obsidian 官方没有鸿蒙原生版**，官方论坛仍停留在「希望支持鸿蒙」的 feature request 阶段。Syncthing 也没有鸿蒙原生版。可行的两条路：

- **路线 1（推荐先试）：Google Play**
  你的手机能用 Google Play，直接在 Play 商店搜 `Obsidian` 和 `Syncthing-Fork` 安装。Play 版通常更新更及时、签名校验更可靠。
- **路线 2：卓易通（droidong）装安卓 APK**
  卓易通是鸿蒙 NEXT 的轻量子系统，能侧载安卓 APK。用它装：
  - Obsidian：从 [obsidian.md/download](https://obsidian.md/download) 下 Windows/Android 安装包，Android 的 `.apk` 可放进卓易通安装。
  - Syncthing 安卓端建议用 **Syncthing-Fork**（第三方维护、更新活跃），可在 [GitHub releases](https://github.com/Catfriend1/syncthing-android/releases) 下载 APK。
  注意：部分应用若已在鸿蒙原生商店上架，卓易通可能因黑名单拒绝侧载，这时换 Google Play 那条路。
  
  > 现实提醒：安卓 APK 在卓易通里能否完整运行（尤其后台常驻同步）取决于鸿蒙子系统的权限策略，若 Syncthing 无法后台运行，就只能「打开 App 时同步」，体验会打折。

## 四、手机端 Syncthing 配对（Google Play / 卓易通装好后操作）

1. 打开手机 Syncthing，记下它自己显示的**设备 ID**（一长串大写字母）。
2. 在 Windows 浏览器打开 <http://127.0.0.1:8384>，点右上角「添加远程设备」：
   - Device ID 填手机那串；
   - 设备名随意（如「我的手机」）；
   - 保存。
3. 手机端也要把 Windows 加进设备列表（填电脑的设备 ID `Y456NAF-...`）。Syncthing 添加设备是**双向各自添加**的，不会弹窗等你点「接受」——两边都添加好就会自动连接；设备名填 `全自动烧烤架` 便于识别。
4. Windows 端进入 `Hexo 文章` 文件夹设置 → 勾选刚添加的设备（共享给它）。
5. 手机上进入「添加文件夹」：
   - 文件夹路径/标签随意（例如 `hexo-posts`）；
   - 在「共享对象」里选 Windows 那台设备；
   - 文件夹 ID **必须填 `posts`**（和 Windows 端一致，否则不会互相同步）；
   - 保存后，等待首次同步完成。
6. 配图同理：再共享 `Hexo 图片`，手机端文件夹 ID 填 `images`。
7. 两边状态都显示「Up to date / 同步完成」即可。

> 首次同步会按网络情况花一点时间，文章都是几 KB 的纯文本，很快。确保手机和电脑在同一 Wi-Fi 下会走局域网直连，最快。

## 五、手机端 Obsidian 配置

1. 打开 Obsidian → 「打开库 / Open folder as vault」→ 选刚才同步下来的文章目录（含那些 `.md` 的文件夹）。
2. 设置 → 编辑器：
   - **New link format** 设为 `Relative path to file` 或 `Markdown`，**不要用 Wikilink `[[...]]`**——Hexo 的 marked 不解析 wikilink，会原样输出到网页上。
   - 自动换行、拼写检查按喜好开。
3. 写新文章：
   - 在库根目录新建 `.md`，文件名即Hexo文章文件名（如 `我的新文章.md`）。
   - front matter（文章属性）照已有文章写。字段说明见 `README.md` 2.4 节，模板在 `source\_posts\_obsidian-template.md`。
   - **摘要字段是 `desc`**，不是 `excerpt`。
   - 正文图片：先放到同步的 `images` 文件夹，再用 `/images/xxx.jpg` 引用；或用 Hexo 的 `{% asset_img %}` 标签。
4. 写完保存，Syncthing 自动同步；Windows 上 `hexo g` 构建即可看到新文章。

## 六、重要提醒（避免踩坑）

- **post_link 标签**：正文里链其他文章用 `{% post_link 文件名 %}`，参数填去掉 `.md` 的文件名或标题，别填 permalink 的值，否则构建报 `Post not found`。
- **不要改 permalink**：发布过的文章改短网址会让旧链接失效。
- **正文每行顶格**：粘贴的文字常带 4 空格缩进，会被 Markdown 当成代码块。
- **`#` 只留给文章标题**，正文内的小标题从 `##` 起。
- **Obsidian 的 `.obsidian` 配置目录**已在 Windows 仓库 `.gitignore` 中忽略，不会进站点产物；手机端 vault 里它会作为普通文件夹被同步，建议在 Syncthing 的 `posts` 忽略规则里加一行 `.obsidian/`（见下）。

## 七、可选优化

- **同步忽略 Obsidian 配置**：Windows 端 Syncthing 管理界面 → `Hexo 文章` → Ignore Patterns，加：

  ```
  .obsidian/
  .trash/
  .DS_Store
  ```

  这样 Obsidian 自己生成的配置不会在设备间来回覆盖。（想让两设备共享同一套 Obsidian 配置的话就不加。）
- **冲突处理**：同一篇文章在两端同时改会产生 `xxx.sync-conflict-...md` 副本，手动合并后删掉副本即可。
- **安全**：Syncthing 默认开启全球发现和中继；若只在家用，可在 Syncthing 设置里关掉全球发现、只保留本地发现，进一步减少暴露面。

## 八、故障排查

| 现象 | 排查方向 |
| --- | --- |
| 手机连不上 Windows | 确认两边**都把对方的设备 ID 加进了设备列表**（Syncthing 不会弹窗求确认）；设备没暂停；先同一 Wi-Fi 试；看 Syncthing 界面的「连接」状态 |
| 手机显示「已断开连接（未使用）」 | 「未使用」= 两边没有互相同步的文件夹：电脑端在 `Hexo 文章`/`Hexo 图片` 的**共享**标签勾选手机，手机端也把对应文件夹共享给电脑 |
| 手机连上后秒断（电脑日志反复出现 `Failed to exchange Hello`、`forcibly closed by the remote host`） | 多半是 **Syncthing-Fork 被安卓/鸿蒙后台杀掉**：保持 App 前台测试，能连上即可确认；再去系统设置把 Syncthing-Fork 设为无限制后台、允许自启动/后台运行 |
| 手机端地址列表出现 `192.168.1.x`（手机自己的 IP） | 那不是电脑地址；手机端电脑设备的地址用 `dynamic`，或明确写电脑的局域网 IP（当前 `tcp://192.168.1.238:22000`，以实际为准） |
| 文件不同步 | 检查文件夹 ID 是否一致（`posts`/`images`）；共享设备是否勾选；看「最近更改」 |
| Obsidian 里看不到文章 | 确认 vault 开的是同步下来的文章目录；等首次同步完成 |
| 文章里出现 `[[...]]` 原样文本 | Obsidian 的链接格式没改，按第五节设置 |
| 构建报 Post not found | front matter 的 title/文件名不匹配，或 post_link 参数填错 |
