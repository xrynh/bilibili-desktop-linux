# 安全政策 / Security Policy

## 支持的版本 / Supported Versions

| 版本 / Version | 安全更新支持 / Supported |
| --- | --- |
| `1.0.x` (Latest) | ✅ 支持 / Yes |

## 安全设计基线

本项目在架构上遵循以下安全边界：

- **渲染进程隔离**：所有页面视图均保持 `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`。
- **官方域名白名单**：仅加载和放行 B 站官方域名（`bilibili.com` 及其官方静态与登录域名），权限请求处理器（全屏、媒体、剪贴板等）仅对白名单源放行。
- **零中转服务器**：登录流程直接对接 `passport.bilibili.com`，凭据 Cookie 仅由本地 Chromium/Electron 会话存储在 `~/.config/bilibili-desktop`，绝不上传至任何第三方服务器。
- **不默认关闭沙盒**：`.deb` 安装包在 Ubuntu 24.04 / 26.04 下通过 AppArmor `userns` 配置（自动适配 `abi/4.0` 与 `abi/5.0`）保持完整 Chromium 沙盒；`AppImage` 便携版亦不默认注入 `--no-sandbox`。
- **供应链最小化**：运行时仅依赖单一官方 `electron` 包；打包脚本仅调用系统 `dpkg-deb` / `mksquashfs` 与经 SHA-256 校验的官方 `AppImage/type2-runtime`。

## 报告安全漏洞 / Reporting a Vulnerability

如果你发现了与沙盒逃逸、IPC 越权、域名白名单绕过、XSS/预加载脚本注入或打包供应链相关的安全漏洞：

1. **请勿在公开 Issue 中直接披露未修复的利用细节。**
2. 请优先通过 GitHub 仓库的 **Security → Advisories → Report a vulnerability**（Private Vulnerability Reporting）私密提交报告；若仓库尚未开启私密报告入口，可先创建简短 Issue 说明希望联系维护者提交安全问题，切勿附带敏感复现载荷。
3. 报告中请尽可能包含：受影响版本、Linux 环境信息、复现步骤及影响范围评估。

我们会在确认问题后尽快修复并发布安全更新版本。
