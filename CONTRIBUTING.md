# 贡献指南 / Contributing Guide

欢迎向 **Bilibili Desktop for Linux**（`xrynh/bilibili-desktop-linux`）提交 Issue、功能建议和 Pull Request！

## 项目原则

本项目坚持以下核心原则，提交代码前请务必确认遵守：

1. **纯净开源、零第三方改包**：仅依赖官方 `electron` 运行时，直接加载 B 站官方网页源，不引入第三方中转 API、不篡改或解包官方客户端二进制。
2. **默认保持安全沙盒**：严禁默认开启 `nodeIntegration: true`、关闭 `contextIsolation` 或在启动器/`AppRun` 中默认注入 `--no-sandbox`。
3. **保护用户隐私**：严禁在代码、测试素材、截图中包含个人账号、Cookie（如 `SESSDATA`）、二维码、登录态或个人目录路径。
4. **轻量化与易审计**：避免引入不必要的 npm 第三方构建框架或大体积依赖，保持源码清晰可读、便于任何人审计。

## 本地开发与校验

环境要求：`Node.js >= 22.12.0`、`npm`，以及打包所需的 `dpkg-deb`（构建 `.deb`）或 `squashfs-tools`（构建 `AppImage`）。

```bash
git clone https://github.com/xrynh/bilibili-desktop-linux.git
cd bilibili-desktop-linux

# 安装官方 Electron 运行时
npm ci --no-audit --no-fund
node node_modules/electron/install.js

# 静态语法校验（全部 7 个源码文件）
npm run check

# 启动本地开发预览
npm start
```

### 本地打包校验

```bash
# 构建 Debian/Ubuntu .deb 安装包（输出到 dist/）
npm run build:deb

# 构建 Linux x86_64 AppImage 便携版（输出到 dist/）
npm run build:appimage
```

## 提交 Issue 前

- 请先查看已有 [Issues](https://github.com/xrynh/bilibili-desktop-linux/issues) 是否存在相同问题。
- 反馈 Bug 时请提供：Linux 发行版与版本、桌面环境与显示协议（Wayland / X11）、显卡驱动、安装方式（`.deb` / `AppImage` / 源码安装）以及复现步骤。
- **切勿在 Issue 中粘贴个人 Cookie、完整登录二维码或含隐私信息的日志。**

## 提交 Pull Request 流程

1. Fork 本仓库并从 `main` 创建特性分支（例如 `fix/player-wheel-volume`）。
2. 保持改动范围聚焦，运行 `npm run check` 及对应 Shell 脚本 `bash -n` 校验。
3. 如有界面或交互调整，建议附上**匿名/无登录状态**的前后对比截图。
4. 在 PR 描述中清楚说明改动背景、实现方式与测试环境。
