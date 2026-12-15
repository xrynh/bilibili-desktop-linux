<div align="center">

<img src="assets/icon.png" alt="Bilibili Desktop for Linux Logo" width="108" height="108" />

# Bilibili Desktop for Linux — 哔哩哔哩 Linux 客户端（B站电脑版）

**开源透明的 Linux 哔哩哔哩桌面客户端：仿新版 Windows B 站客户端布局，基于官方 Electron 运行时，直接加载官方网页源，无需 Wine，零第三方改包。**

[![Release](https://img.shields.io/github/v/release/xrynh/bilibili-desktop-linux?style=flat-square&label=Release&color=fb7299)](https://github.com/xrynh/bilibili-desktop-linux/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue?style=flat-square)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Linux%20%7C%20Ubuntu%20%7C%20Debian-2ea44f?style=flat-square)](#-安装方式)
[![Electron](https://img.shields.io/badge/Electron-45.7.0-47848f?style=flat-square)](package.json)
[![Display](https://img.shields.io/badge/Display-Wayland%20%7C%20X11-6f42c1?style=flat-square)](#-常见问题-faq)
[![CI](https://img.shields.io/github/actions/workflow/status/xrynh/bilibili-desktop-linux/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/xrynh/bilibili-desktop-linux/actions/workflows/ci.yml)

**中文（当前）** · [English](README_EN.md) · [项目官网](https://xrynh.github.io/bilibili-desktop-linux/) · [更新日志](CHANGELOG.md) · [安全政策](SECURITY.md)

[⬇️ 下载 Debian / Ubuntu `.deb` 安装包](https://github.com/xrynh/bilibili-desktop-linux/releases/latest) · [📦 下载 Linux `x86_64` AppImage 便携版](https://github.com/xrynh/bilibili-desktop-linux/releases/latest) · [🐛 反馈问题](https://github.com/xrynh/bilibili-desktop-linux/issues)

</div>

---

## 项目定位与核心优势

如果你在 Ubuntu、Debian 或其他 Linux 桌面上寻找一款**像 Windows 官方客户端一样顺手、源码完全公开可审计、且不需要 Wine** 的 B 站电脑版，**Bilibili Desktop for Linux** 正是为此而打造：

- **基于官方 Electron 运行时，直接加载 B 站官方网页**：无第三方中转服务器、无接口劫持、无需提供第三方账号服务。
- **纯自研桌面客户端外壳，无需解包或修改官方客户端**：仅依赖单一官方 `electron` 运行时包，源码精简透明，便于任何人逐行审查。
- **仿新版 Windows B 站客户端布局**：`68px` 左侧深灰窄导航栏 + `60px` 无缝融合顶栏 + 全局搜索框（`Ctrl+K`）+ 右下角悬浮刷新按钮。
- **Linux 原生运行，无需 Wine**：原生支持 **Wayland** 与 **X11**，开箱适配 **IBus / Fcitx5** Wayland 中文输入法。
- **原生深浅色主题切换**：自动同步 B 站官方 `theme_style` Cookie 与全站深色样式变量，不反色视频、封面与弹幕。
- **独立视频播放窗口**：在主窗口浏览首页、搜索、动态、消息与历史，点击视频/番剧/直播/稍后再看/合集自动弹出独立播放窗，支持 `640×380` 置顶迷你小窗与按需多开（`Ctrl + 点击`）。
- **简介与评论双栏布局 + 首帧预排版**：左侧铺满视频，右侧固定「简介 / 评论」双栏（支持一键折叠），查看评论时不中断播放；首帧预排版避免先闪现网页布局再跳变。
- **稍后再看与合集播单完整适配**：支持 `/list/watchlater` 稍后再看与合集/播单双栏队列连播，点击列表原地切播不跳回网页壳。
- **非全屏滚轮音量调节**：非系统全屏状态下在视频播放区上下滚动滚轮（兼容鼠标滚轮与 Wayland 触控板），按 `5%` 步进平滑调音量并居中显示毛玻璃 HUD。
- **二维码登录显示优化**：`passport.bilibili.com` 扫码登录页自动保持纯白高对比背景，并按 `devicePixelRatio` 整数物理像素对齐二维码，避免 HiDPI 缩放导致手机 B 站 App 扫码识别失败。
- **完整保留安全沙盒与上下文隔离**：所有页面保持 `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`；`.deb` 安装包在 Ubuntu 24.04 / 26.04 下自动配置 AppArmor `userns`（兼容 `abi/4.0` 与 `abi/5.0`），不默认关闭沙盒。

> **非官方声明**：本项目为独立开源的非官方 Linux 桌面封装工具，与上海宽娱数码科技有限公司（哔哩哔哩 / Bilibili）无任何隶属或官方合作关系，相关商标及网站内容版权归原权利人所有。

---

## 界面预览

> 以下首页与独立播放页截图均在**匿名无登录状态**下采集自当前最新客户端，不含任何个人账号或隐私数据；**稍后再看**因 B 站官方要求登录访问，采用**匿名演示数据**展示真实双栏布局效果。

### 深色首页 & 浅色首页（原生主题一键切换）

| 深色模式主窗口 | 浅色模式主窗口 |
| :---: | :---: |
| ![Bilibili Desktop 深色首页](docs/screenshots/home-dark.png) | ![Bilibili Desktop 浅色首页](docs/screenshots/home-light.png) |

### 独立播放窗口（简介 / 合集 / 评论双栏）

| 独立播放页 · 简介与合集双栏 | 独立播放页 · 边看视频边刷评论 |
| :---: | :---: |
| ![独立播放页与合集](docs/screenshots/player-intro.png) | ![独立播放页评论区](docs/screenshots/player-comments.png) |

### 稍后再看双栏播单（演示数据）

![稍后再看双栏布局（演示数据）](docs/screenshots/player-watchlater.png)

---

## 与网页版及其他 Linux B 站客户端的区别

以下对比仅基于公开项目架构与本仓库实际代码，客观呈现设计取向差异，方便按需选择：

| 维度 | 直接用浏览器打开 B 站网页 | **Bilibili Desktop for Linux（本项目）** | 基于官方客户端解包/转制的方案（如 `msojocs/bilibili-linux`） |
| --- | --- | --- | --- |
| **实现原理** | 普通浏览器标签页 | 纯自研开源 Electron 外壳 + 直接加载 B 站官方网页源 | 提取/适配 B 站官方客户端资源并移植到 Linux Electron 运行 |
| **是否需要 Wine** | 否 | **否（Linux 原生运行）** | 否（Linux 原生运行） |
| **源码透明度** | 浏览器本身 | **100% 明文源码（仅 7 个 JS 文件），易于逐行审计** | 依赖上游官方闭源前端包（ASAR 资源） |
| **独立播放窗与桌面体验** | 需手动拖标签页，网页顶栏重复占位 | **仿新版 Windows 客户端双栏布局、独立播放窗、置顶迷你小窗、滚轮调音量** | 接近官方桌面客户端原生界面与功能集 |
| **登录与账号链路** | 直连 B 站官方 | **直连 B 站官方 `passport.bilibili.com`，含 HiDPI 扫码白底对齐优化** | 对接 B 站官方登录 |
| **维护与安全边界** | 随浏览器更新 | **完整保留 Electron 沙盒与上下文隔离，随 B 站网页自然兼容更新** | 随上游官方客户端版本迭代跟进适配 |

---

## 支持平台

| 平台 / 格式 | 架构 | 推荐程度 | 说明 |
| --- | --- | --- | --- |
| **Ubuntu 22.04 / 24.04 / 26.04、Debian 12 / 13、Linux Mint、Pop!_OS（`.deb`）** | `amd64` (`x86_64`) | ⭐ 推荐 | 自动安装运行库依赖、应用图标与 Ubuntu AppArmor `userns` 沙盒配置 |
| **通用 Linux 发行版（`AppImage`）** | `x86_64` | 便携免安装 | 适用于 Fedora、Arch、openSUSE、Debian 等，默认保持完整沙盒 |
| **源码一键安装（`scripts/install.sh`）** | 通用 Linux（需 Node.js ≥ 22.12） | 开发者 / 自定义 | 本地拉取官方 `electron` 运行时并注册桌面入口 |

---

## 安装方式

### 方式一：Debian / Ubuntu 安装 `.deb`（推荐）

前往 [GitHub Releases](https://github.com/xrynh/bilibili-desktop-linux/releases/latest) 下载 `bilibili-desktop_1.0.0_amd64.deb` 与 `bilibili-desktop_1.0.0_amd64.deb.sha256`：

```bash
# 1. 校验安装包完整性（推荐）
sha256sum -c bilibili-desktop_1.0.0_amd64.deb.sha256

# 2. 安装（自动补齐系统依赖、图标与 AppArmor 沙盒规则）
sudo apt install ./bilibili-desktop_1.0.0_amd64.deb
```

安装完成后，直接在桌面应用菜单搜索 **哔哩哔哩**，或在终端运行 `bilibili-desktop` 启动。

### 方式二：Linux 通用 `x86_64` AppImage 便携版

前往 [GitHub Releases](https://github.com/xrynh/bilibili-desktop-linux/releases/latest) 下载 `bilibili-desktop-1.0.0-x86_64.AppImage` 与 `.sha256`：

```bash
sha256sum -c bilibili-desktop-1.0.0-x86_64.AppImage.sha256
chmod +x bilibili-desktop-1.0.0-x86_64.AppImage
./bilibili-desktop-1.0.0-x86_64.AppImage
```

> **Ubuntu 24.04 / 26.04 沙盒提示**：出于安全原则，本项目的 `AppImage` **不会**默认关闭 Chromium 沙盒（不内置 `--no-sandbox`）。Ubuntu 24.04 / 26.04 默认启用了 `kernel.apparmor_restrict_unprivileged_userns=1`，会限制临时挂载路径的 AppImage 使用非特权 userns；**在 Ubuntu 24.04 / 26.04 上强烈推荐优先使用 `.deb` 安装包**（自动配置官方 AppArmor `userns` 策略，既完整保留沙盒又开箱即用）。若系统未安装 FUSE2，可加 `--appimage-extract-and-run` 运行。

### 方式三：从源码一键安装

需预先安装 `Node.js >= 22.12.0` 与 `npm`：

```bash
git clone https://github.com/xrynh/bilibili-desktop-linux.git
cd bilibili-desktop-linux
bash scripts/install.sh
```

---

## 更新与卸载

### 更新
- **`.deb` 版**：下载新版 `.deb` 后直接执行 `sudo apt install ./bilibili-desktop_<新版本>_amd64.deb` 覆盖升级，个人设置与登录态保留在 `~/.config/bilibili-desktop`。
- **AppImage 版**：直接替换为新版 `.AppImage` 文件即可。
- **源码安装版**：在克隆目录执行 `git pull && bash scripts/install.sh`。

### 卸载
- **`.deb` 版**：
  ```bash
  sudo apt remove bilibili-desktop
  ```
- **源码安装版**：
  ```bash
  bash ~/.local/share/bilibili-desktop/scripts/uninstall.sh
  # 如需同时清除 ~/.config/bilibili-desktop 下的登录状态与偏好，追加 --purge
  ```

---

## 从源码构建安装包

本仓库不依赖第三方重型打包框架，直接通过系统 `dpkg-deb` 与 `squashfs-tools`（`mksquashfs`）构建，过程透明且可复现：

```bash
git clone https://github.com/xrynh/bilibili-desktop-linux.git
cd bilibili-desktop-linux

# 安装官方 Electron 运行时（仅首次需要）
npm ci --no-audit --no-fund
node node_modules/electron/install.js

# 静态语法检查
npm run check

# 构建 Debian / Ubuntu .deb 安装包（输出到 dist/）
npm run build:deb

# 构建 Linux x86_64 AppImage 便携版（输出到 dist/，需系统安装 squashfs-tools）
npm run build:appimage
```

---

## 常用快捷键

| 快捷键 / 手势 | 功能说明 |
| --- | --- |
| `Ctrl + K` | 聚焦主窗口顶部搜索框 |
| `Ctrl + R` / `F5` | 刷新当前页面 |
| `Alt + ←` / `Alt + →` 或鼠标侧键 | 页面后退 / 前进 |
| `F11` | 切换窗口全屏 |
| `Ctrl + Shift + T` | 切换窗口置顶 |
| `Ctrl + +` / `Ctrl + -` / `Ctrl + 0` | 放大 / 缩小 / 重置网页缩放（自动记忆） |
| `Ctrl + 点击视频` / 鼠标中键 | 强制新开独立播放窗口 |
| 播放区上下滚动滚轮（非全屏） | 调节视频音量（`5%` 步进 + 居中 HUD） |
| `F12` | 打开 / 关闭当前页面开发者工具 |

---

## 故障排查与启动参数配置

首次启动后，客户端会在 `~/.config/bilibili-desktop/flags.conf` 生成默认 Chromium/Electron 启动参数（每行一个参数，`#` 开头为注释）：

```ini
--ozone-platform-hint=auto
--enable-wayland-ime
--wayland-text-input-version=3
--enable-features=AcceleratedVideoDecodeLinuxGL,AcceleratedVideoDecodeLinuxZeroCopyGL,WaylandWindowDecorations
--ignore-gpu-blocklist
--enable-gpu-rasterization
--enable-zero-copy
```

- **黑屏、闪屏或视频绿屏**：常见于部分 NVIDIA 闭源驱动或较旧 Mesa 驱动环境。编辑 `~/.config/bilibili-desktop/flags.conf`，先注释掉 `--enable-features=...`、`--ignore-gpu-blocklist`、`--enable-zero-copy` 后重启客户端；若仍异常可临时追加 `--disable-gpu` 定位。
- **强制指定 Wayland 或 X11**：默认 `--ozone-platform-hint=auto` 自动适配当前会话；如需手动指定，可将其改为 `--ozone-platform=wayland` 或 `--ozone-platform=x11`。
- **中文输入法无法在 Wayland 呼出**：确保保留 `--enable-wayland-ime` 与 `--wayland-text-input-version=3`，并在系统桌面环境中启用 IBus 或 Fcitx5 的 Wayland 输入法协议。

---

## 常见问题（FAQ）

### Ubuntu 怎么安装哔哩哔哩客户端？
在 [Releases 页面](https://github.com/xrynh/bilibili-desktop-linux/releases/latest) 下载 `bilibili-desktop_1.0.0_amd64.deb`，然后运行 `sudo apt install ./bilibili-desktop_1.0.0_amd64.deb` 即可完成安装，应用菜单中会出现“哔哩哔哩”图标。

### Ubuntu 24.04 / 26.04 有没有 B 站桌面客户端？
有。本项目专门针对 Ubuntu 24.04 / 26.04 做了两项适配：`.deb` 依赖同时兼容新式 `t64` 运行库（`libgtk-3-0t64`、`libasound2t64`、`libatspi2.0-0t64`）与旧库名；安装脚本会检测系统 `/etc/apparmor.d/abi/4.0` 与 `abi/5.0` 并自动配置 AppArmor `userns` 规则，在完整开启 Electron 沙盒的前提下直接运行。

### Linux 有没有类似 Windows 原版的哔哩哔哩客户端？
有。本项目参考新版 Windows B 站官方客户端的桌面视觉结构，实现了 `68px` 左侧导航栏、`60px` 融合顶栏、点击视频自动弹出独立播放窗、左侧全高视频 + 右侧「简介 / 评论」双栏以及 `640×380` 置顶迷你小窗。

### Linux 下如何安装 B 站电脑版？
Debian / Ubuntu / Mint / Pop!_OS 用户推荐下载 `.deb` 安装包执行 `sudo apt install ./bilibili-desktop_*.deb`；Fedora / Arch / openSUSE 等其他发行版用户可下载 `x86_64` AppImage 便携版直接赋予执行权限运行，或通过 `git clone` 后运行 `bash scripts/install.sh` 从源码安装。

### 有没有开源的 Bilibili Linux 客户端？
本项目以 [MIT License](LICENSE) 完全开源。全部主进程、预加载脚本、外壳样式与打包脚本均以明文保存在仓库中，没有任何混淆代码或私有后端。

### 有没有不需要 Wine 的 B 站客户端？
本项目基于 Linux 原生官方 Electron 运行时构建，**完全不需要 Wine、Proton 或虚拟机**，直接以原生 Linux 进程运行并调用系统 Wayland/X11 与硬件解码接口。

### Linux 下怎么解决 B 站网页端体验不好的问题？
常见网页端痛点包括：视频与浏览混在同一个标签页里互相打断、深色模式下部分区域刺眼、重复大顶栏占用纵向空间、非全屏不能滚轮调音量、首页和搜索页存在悬浮遮挡元素。本项目通过独立播放窗口、原生深色 Token 统一、首帧预排版防闪烁、非全屏滚轮调音量与页面净化样式在客户端层一次性改善这些体验。

### B 站 Linux 客户端支持 Wayland 和 X11 吗？
支持。默认启动参数包含 `--ozone-platform-hint=auto`，在 GNOME / KDE 等 Wayland 会话下原生运行于 Wayland（并启用 Wayland 窗口装饰与 Wayland IME 中文输入法），在 X11 会话下自动回落至 X11。

### 如何使用手机 B 站 App 扫码登录？
点击左侧导航栏左下角的登录/头像图标，或点击页面内登录按钮进入官方 `passport.bilibili.com` 登录页，使用手机端哔哩哔哩 App 扫描页面上的官方二维码即可完成登录。登录态 Cookie 仅保存在本机 `~/.config/bilibili-desktop`。

### Linux 下 B 站扫码登录识别不了怎么办？
部分 Linux 桌面在启用深色主题或 125% / 150% 分数缩放（HiDPI）时，网页二维码容易出现灰底低对比度或亚像素模糊导致扫码失败。本项目已对 `passport.bilibili.com` 专项处理：保持登录页纯白高对比度背景，并按 `window.devicePixelRatio` 将官方二维码以整数物理像素缩放对齐（不修改、不读取二维码内容）。如遇二维码过期，点击刷新后重试即可。

### 是否支持独立播放窗口、稍后再看、合集和弹幕？
全部支持。点击任意视频、番剧、课程、直播间、稍后再看（`/list/watchlater`）或播单/合集都会自动弹出独立播放窗口；右侧保留合集列表、稍后再看队列与评论双栏，完整保留 B 站官方原生弹幕、清晰度、倍速与字幕功能。

### 是否支持硬件加速和视频解码？
支持在驱动与系统配置就绪时启用硬件视频解码。默认 `flags.conf` 启用了 Chromium Linux VA-API / OpenGL 硬件解码相关标志（`AcceleratedVideoDecodeLinuxGL` 等）；实际是否生效取决于你的显卡型号、Mesa/NVIDIA 驱动以及系统是否安装了对应的 VA-API 驱动（如 Intel `intel-media-va-driver` 或 AMD Mesa VA-API）。不支持的设备会自动回落至软件解码，也可编辑 `~/.config/bilibili-desktop/flags.conf` 手动关闭。

### 如何解决 Electron 沙盒、AppArmor、黑屏及闪屏问题？
- **Ubuntu 24.04 / 26.04 Electron 沙盒 / AppArmor 报错**：优先安装本项目的 `.deb` 包或使用 `scripts/install.sh`，脚本会自动生成 `/etc/apparmor.d/bilibili-desktop`（或 `bilibili-desktop-local`）允许非特权 `userns`，无需关闭沙盒。
- **黑屏或闪屏**：编辑 `~/.config/bilibili-desktop/flags.conf`，注释掉硬件解码及 `--enable-zero-copy` / `--ignore-gpu-blocklist` 相关行后重启客户端；如仍出现画面异常，可尝试改用 `--ozone-platform=x11` 或临时添加 `--disable-gpu` 排查显卡驱动问题。

### 与 `msojocs/bilibili-linux` 有什么区别？
`msojocs/bilibili-linux` 是把 B 站官方 Windows 客户端提取转制到 Linux 上运行；而本项目**不解包、不依赖任何官方闭源客户端二进制或 ASAR 文件**，而是以 100% 公开可审计的自研 Electron 外壳直接加载 B 站官方网页，结合原生深色模式、独立播放窗与 Linux Wayland / AppArmor 专项适配提供类官方桌面体验。两者路线不同，用户可根据偏好选择。

### 是否修改官方客户端？是否需要第三方账号服务？
**不修改官方客户端，也不需要任何第三方账号服务。** 本项目不打包任何 B 站官方客户端文件，所有页面、视频流与登录验证均直连 B 站官方域名，登录 Cookie 仅存储在用户本地目录。

### Is there a Bilibili desktop client for Linux?
Yes. **Bilibili Desktop for Linux** is an open-source, transparent Electron desktop client for Linux modeled after the Windows Bilibili client. It loads official Bilibili web pages directly with native dark/light themes, pop-out video player windows, Wayland/X11 support, and full Chromium sandboxing—no Wine required. See [README_EN.md](README_EN.md) for the complete English guide.

### How to install Bilibili on Ubuntu?
Download the `.deb` package from [GitHub Releases](https://github.com/xrynh/bilibili-desktop-linux/releases/latest) and run `sudo apt install ./bilibili-desktop_1.0.0_amd64.deb`. It supports Ubuntu 22.04, 24.04, and 26.04 (`amd64`) and automatically configures the AppArmor `userns` profile required by Electron's sandbox on Ubuntu 24.04/26.04.

### Is there an open-source alternative to the Windows Bilibili client?
Yes. This project is licensed under the [MIT License](LICENSE) with 100% readable source code (no repackaged proprietary client binaries), offering a Windows-client-inspired layout, pop-out player with intro/comments sidebar, watch-later & collection support, and scroll-wheel volume control natively on Linux.

---

## 安全与隐私说明

- 严格开启 `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`。
- 仅放行 B 站官方域名，不经过任何第三方中转服务器，无统计埋点或遥测上报。
- 所有登录 Cookie 与本地偏好保存在 `~/.config/bilibili-desktop`，本仓库及所有发行包均不包含任何个人配置、登录态或凭据。详见 [SECURITY.md](SECURITY.md)。

## 项目结构

```text
bilibili-desktop-linux/
├── assets/
│   └── icon.png                        # 256×256 应用图标
├── docs/                               # GitHub Pages 静态官网与脱敏截图
│   ├── index.html                      # 中文官网首页（含结构化数据）
│   ├── en/index.html                   # 英文官网首页
│   ├── screenshots/                    # 脱敏实机截图与稍后再看演示截图
│   ├── robots.txt
│   └── sitemap.xml
├── scripts/
│   ├── bilibili-desktop-launcher       # 源码安装版启动器
│   ├── build-appimage.sh               # x86_64 AppImage 便携版构建脚本
│   ├── build-deb.sh                    # Debian / Ubuntu .deb 构建脚本
│   ├── flags.conf.default              # 默认 Wayland/X11/IME/硬解参数
│   ├── install.sh                      # 源码一键安装脚本
│   └── uninstall.sh                    # 源码版卸载脚本
├── src/
│   ├── bili-preload.js                 # 页面预加载（深浅色主题、双栏播放页、滚轮音量、扫码优化、页面净化）
│   ├── bili-rules.js                   # 官方域名白名单、路由分类与地区路径规则
│   ├── main.js                         # Electron 主进程（主窗、多播放窗、托盘、权限控制）
│   ├── mini.html / mini.js / mini-preload.js        # 独立播放窗顶栏与迷你小窗
│   └── shell.html / shell.css / shell.js / shell-preload.js  # 主窗口侧栏与顶栏外壳
├── CHANGELOG.md
├── CONTRIBUTING.md
├── LICENSE
├── README.md
├── README_EN.md
├── SECURITY.md
├── package.json
└── package-lock.json
```

## 开源协议

- 本项目源码采用 [MIT License](LICENSE) 开源；发行包中附带的官方 Electron / Chromium 运行时及 AppImage runtime 遵循各自开源协议。
- 本项目为非官方开源客户端，与哔哩哔哩（Bilibili）无隶属关系。欢迎阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 参与贡献。
