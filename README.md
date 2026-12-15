# Bilibili Desktop（Linux 开源透明桌面客户端）

一款基于官方 `Electron` 运行时、直接加载 B 站官方网页源的 Linux 桌面客户端外壳，外观与交互参考新版 Windows B 站官方客户端设计。

100% 纯净自研源码，**零第三方业务依赖、无解包篡改、无外联遥测**，完整保留 Electron / Chromium 渲染沙盒与上下文隔离。

## 核心特性

- **仿新版 Windows B 站客户端桌面壳**
  - `68px` 左侧深灰窄导航栏：返回键 + **首页 / 精选 / 动态 / 我的**，左下角提供 **登录/空间头像、历史、消息、深浅色切换、设置**。
  - `60px` 无缝融合顶栏：原生 `bilibili` SVG 标志 + 频道子 Tab（**直播 / 推荐 / 热门 / 追番 / 影视**）+ 全局搜索框（`Ctrl+K`）+ 极简窗口控制键，主窗右下角提供完整悬浮刷新按钮。
- **独立视频播放窗 & 稍后再看 / 合集双栏布局**
  - 搜索、个人空间、动态、消息、历史与分区切换全部留在主窗口内，不弹出外部浏览器。
  - 点击视频、番剧、课程、直播间、稍后再看（`/list/watchlater`）或播单合集自动弹出独立无边框播放窗口；支持一键切换 `640×380` 置顶迷你小窗、窗口置顶，按住 `Ctrl+点击` 或在设置中可开启多播放窗。
  - 播放页采用左侧铺满视频 + 右侧「简介 / 评论」双栏布局（支持一键折叠侧栏），首帧预排版避免先出现网页布局再跳变闪烁；查看评论时视频持续播放、右栏独立滚动。
- **非全屏滚轮调音量**
  - 在非系统全屏的播放窗口视频区上下滚动滚轮（兼容普通鼠标滚轮与 Wayland 触控板），按 `5%` 步进平滑调节音量并居中显示毛玻璃音量 HUD，自动与 B 站原生音量条及本地设置同步，不干扰右键菜单、输入框与右侧评论/简介栏滚动。
- **全站原生深浅色模式 & 页面净化**
  - 通过 B 站官方 `theme_style` Cookie + `html.bili_dark` + 统一深色 Token 实现原生深浅色切换，不反色视频、封面与弹幕。
  - 自动隐藏重复网页大顶栏、搜索页遮挡标题的悬浮搜索条、“下载客户端”推广以及首页右边缘溢出裁剪的外挂按钮；扫码登录页保持纯白高对比背景与物理像素对齐，避免 HiDPI 下二维码模糊。
- **Linux / Wayland 友好适配**
  - 默认支持 Wayland/X11 自适应、Wayland IME 中文输入法（IBus/Fcitx5）与 VA-API 硬件视频解码，用户可在 `~/.config/bilibili-desktop/flags.conf` 按需调整。
  - 兼容 Ubuntu 24.04 / 26.04 的 `AppArmor unprivileged_userns` 沙盒策略（自动适配 `abi/4.0` 与 `abi/5.0`），无需 `--no-sandbox`。

## 安装方式

### 方式一：安装 `.deb` 安装包（推荐，Debian / Ubuntu 系）

前往本仓库的 **Releases** 页面下载最新的 `bilibili-desktop_<version>_amd64.deb`（及 `.sha256` 校验文件）：

```bash
# 可选：校验安装包完整性
sha256sum -c bilibili-desktop_1.0.0_amd64.deb.sha256

# 安装（会自动补齐系统运行库、桌面图标与应用菜单入口）
sudo apt install ./bilibili-desktop_1.0.0_amd64.deb
```

卸载：

```bash
sudo apt remove bilibili-desktop
```

> 注：卸载默认保留 `~/.config/bilibili-desktop` 中的登录状态与偏好设置；如需彻底清除可手动删除该目录。

### 方式二：从源码一键安装（通用 Linux）

需要已安装 `Node.js >= 22.12.0` 与 `npm`：

```bash
git clone https://github.com/xrynh/bilibili-desktop.git
cd bilibili-desktop
bash scripts/install.sh
```

脚本会将源码同步至 `~/.local/share/bilibili-desktop`，拉取官方 `electron` 运行时，并自动创建桌面快捷方式与 `~/.local/bin/bilibili-desktop` 启动命令。

卸载源码安装版：

```bash
bash ~/.local/share/bilibili-desktop/scripts/uninstall.sh
# 若需一并删除配置与登录数据，追加 --purge
```

## 从源码构建 `.deb` 安装包

本仓库不依赖第三方打包框架，直接使用系统自带的 `dpkg-deb` 构建标准 `.deb` 包：

```bash
# 1. 安装官方 Electron 运行时（仅首次需要）
npm ci --no-audit --no-fund
node node_modules/electron/install.js

# 2. 构建 .deb 与 .sha256（输出到 dist/ 目录）
npm run build:deb
```

若本机已有现成的 Electron `dist` 目录，也可通过环境变量复用而无需重复下载：

```bash
ELECTRON_DIST_DIR=/path/to/electron/dist bash scripts/build-deb.sh
```

## 常用快捷键

| 快捷键 / 操作 | 功能 |
| --- | --- |
| `Ctrl + K` | 聚焦主窗口顶部搜索框 |
| `Ctrl + R` / `F5` | 刷新当前页面 |
| `Alt + ←` / `Alt + →` 或鼠标侧键 | 后退 / 前进 |
| `F11` | 切换窗口全屏 |
| `Ctrl + Shift + T` | 切换窗口置顶 |
| `Ctrl + +` / `Ctrl + -` / `Ctrl + 0` | 放大 / 缩小 / 重置网页缩放 |
| `Ctrl + 点击视频` / 鼠标中键 | 强制新开独立播放窗口 |
| 播放区上下滚动滚轮（非全屏） | 调节视频音量（步进 `5%`） |
| `F12` | 打开 / 关闭当前视图开发者工具 |

## 启动参数与显卡排查

首次启动后会在 `~/.config/bilibili-desktop/flags.conf` 生成默认 Chromium/Electron 启动参数（每行一个参数，以 `#` 开头为注释）。

如果部分 NVIDIA 显卡或特定驱动环境下遇到硬件解码黑屏、闪屏或 Wayland 兼容问题，可编辑 `~/.config/bilibili-desktop/flags.conf`，按需注释掉硬件解码相关行后重启客户端。

## 安全与隐私说明

- 严格开启 `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`。
- 仅请求 B 站官方域名（`bilibili.com` 及其官方静态/登录域名），不经过任何第三方中转服务器。
- 所有登录 Cookie 与用户偏好仅保存在本地 `~/.config/bilibili-desktop`，本仓库不包含任何个人配置或凭据。

## 项目结构

```text
bilibili-desktop/
├── assets/
│   └── icon.png                   # 256×256 应用图标
├── scripts/
│   ├── bilibili-desktop-launcher  # 源码安装版启动脚本
│   ├── build-deb.sh               # .deb 安装包构建脚本（零外部打包依赖）
│   ├── flags.conf.default         # 默认 Wayland/IME/硬件解码参数
│   ├── install.sh                 # 源码一键安装脚本
│   └── uninstall.sh               # 源码版卸载脚本
├── src/
│   ├── bili-preload.js            # 页面预加载（深浅色主题、双栏播放页、滚轮调音量、页面净化）
│   ├── bili-rules.js              # 域名白名单、路由分类与地区语言路径复用规则
│   ├── main.js                    # Electron 主进程（主窗、多播放窗、托盘、权限与 IPC）
│   ├── mini.html / mini.js / mini-preload.js      # 独立播放窗顶栏与迷你小窗控制
│   └── shell.html / shell.css / shell.js / shell-preload.js  # 主窗口侧栏与顶栏外壳
├── package.json
├── package-lock.json
├── LICENSE
└── README.md
```

## 开源协议与免责声明

- 本项目源码采用 [MIT License](LICENSE) 开源；`.deb` 安装包内附带的官方 Electron / Chromium 运行时遵循其各自开源许可（安装后位于 `/opt/bilibili-desktop/LICENSE` 与 `/opt/bilibili-desktop/LICENSES.chromium.html`）。
- 本项目为非官方桌面封装工具，与上海宽娱数码科技有限公司（哔哩哔哩 / Bilibili）无任何隶属或官方合作关系，相关商标及网页内容版权归原权利人所有。
