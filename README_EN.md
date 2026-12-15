<div align="center">

<img src="assets/icon.png" alt="Bilibili Desktop for Linux Logo" width="108" height="108" />

# Bilibili Desktop for Linux (Unofficial Open-Source Client)

**An open-source, auditable Linux desktop client for Bilibili (哔哩哔哩 Linux 客户端 / B站电脑版), modeled after the modern Windows desktop layout — built on official Electron, loading official Bilibili web pages directly with no Wine and no repackaged proprietary binaries.**

[![Release](https://img.shields.io/github/v/release/xrynh/bilibili-desktop-linux?style=flat-square&label=Release&color=fb7299)](https://github.com/xrynh/bilibili-desktop-linux/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue?style=flat-square)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Linux%20%7C%20Ubuntu%20%7C%20Debian-2ea44f?style=flat-square)](#installation)
[![Electron](https://img.shields.io/badge/Electron-45.7.0-47848f?style=flat-square)](package.json)
[![Display](https://img.shields.io/badge/Display-Wayland%20%7C%20X11-6f42c1?style=flat-square)](#faq)
[![CI](https://img.shields.io/github/actions/workflow/status/xrynh/bilibili-desktop-linux/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/xrynh/bilibili-desktop-linux/actions/workflows/ci.yml)

[简体中文](README.md) · **English (Current)** · [Website](https://xrynh.github.io/bilibili-desktop-linux/en/) · [Changelog](CHANGELOG.md) · [Security Policy](SECURITY.md)

[⬇️ Download `.deb` (Debian / Ubuntu)](https://github.com/xrynh/bilibili-desktop-linux/releases/latest) · [📦 Download `x86_64` AppImage](https://github.com/xrynh/bilibili-desktop-linux/releases/latest) · [🐛 Report Issue](https://github.com/xrynh/bilibili-desktop-linux/issues)

</div>

---

## Why Bilibili Desktop for Linux?

If you want a **Windows-client-style Bilibili desktop experience natively on Ubuntu, Debian, or other Linux distributions** without Wine and without running closed-source repackaged binaries, **Bilibili Desktop for Linux** focuses on transparency, ergonomics, and security:

- **Built on official Electron, loading official Bilibili web pages directly**: No proxy backend, no API tampering, and no third-party account services.
- **100% self-written desktop shell, zero repackaging**: Only a single runtime dependency (`electron`) and 7 plain-text JavaScript source files that anyone can audit in minutes.
- **Modern Windows Bilibili client layout**: `68px` left navigation rail + `60px` seamless top bar + global search (`Ctrl+K`) + floating refresh button.
- **Native Linux, no Wine required**: Works natively on **Wayland** and **X11**, with Wayland CJK input method support (**IBus / Fcitx5**).
- **Native dark & light themes**: Syncs Bilibili's official `theme_style` cookie and CSS theme tokens without inverting video frames, thumbnails, or danmaku.
- **Pop-out independent video player windows**: Browse feeds, search, dynamics, messages, and history in the main window while videos, anime, live streams, watch-later lists, and collections open in a dedicated frameless player window — complete with `640×380` always-on-top compact mode and multi-window support (`Ctrl + Click`).
- **Dual-column Intro / Comments player layout with pre-hydration alignment**: Full-height video on the left, independent scrollable **Intro / Comments** sidebar on the right (collapsible with one click), and early layout styling that prevents initial web-layout flash.
- **Watch Later & Collection playlist support**: Full dual-column queue layout for `/list/watchlater` and video collections, switching episodes in place.
- **Non-fullscreen scroll-wheel volume control**: Scroll vertically over the player video area (mouse wheel or Wayland touchpad) to adjust volume in `5%` increments with a centered frosted HUD.
- **HiDPI QR code login optimization**: Keeps `passport.bilibili.com` on a clean white high-contrast background and aligns the official QR code to whole physical pixels to prevent blurry scans under fractional display scaling.
- **Full Electron sandboxing & context isolation**: Keeps `contextIsolation: true`, `sandbox: true`, and `nodeIntegration: false`. The `.deb` package automatically configures an Ubuntu AppArmor `userns` profile (`abi/4.0` and `abi/5.0`) instead of disabling the sandbox.

> **Unofficial Notice**: This is an independent, community open-source desktop wrapper and is not affiliated with or endorsed by Bilibili Inc. (上海宽娱数码科技有限公司). All Bilibili trademarks and content copyrights belong to their respective owners.

---

## Screenshots

> Homepage and standard player screenshots are captured from the latest build in an **anonymous, logged-out session** with zero personal data. Because Bilibili requires authentication for `/list/watchlater`, the Watch Later screenshot uses **synthetic demo data** to illustrate the actual dual-column playlist UI.

### Dark & Light Homepage

| Dark Theme Main Window | Light Theme Main Window |
| :---: | :---: |
| ![Bilibili Desktop Dark Homepage](docs/screenshots/home-dark.png) | ![Bilibili Desktop Light Homepage](docs/screenshots/home-light.png) |

### Pop-Out Player Window (Intro / Collection / Comments)

| Pop-Out Player · Intro & Collection Sidebar | Pop-Out Player · Scrollable Comments Tab |
| :---: | :---: |
| ![Pop-Out Player with Collection](docs/screenshots/player-intro.png) | ![Pop-Out Player Comments](docs/screenshots/player-comments.png) |

### Watch Later Dual-Column Queue (Demo Data)

![Watch Later Dual-Column Layout (Demo Data)](docs/screenshots/player-watchlater.png)

---

## Comparison with Web Browser & Other Linux Clients

| Aspect | Bilibili in a Regular Browser | **Bilibili Desktop for Linux (This Project)** | Repackaged Official Client Ports (e.g., `msojocs/bilibili-linux`) |
| --- | --- | --- | --- |
| **Architecture** | Standard browser tabs | Open-source Electron shell around official Bilibili web pages | Extracts/adapts proprietary Windows client resources for Linux Electron |
| **Requires Wine?** | No | **No (Native Linux)** | No (Native Linux) |
| **Code Transparency** | Browser engine | **100% readable plain-text source (7 JS files)** | Depends on upstream proprietary ASAR bundles |
| **Desktop Ergonomics** | Shared tabs, duplicate web header | **Windows-style shell, pop-out player, compact mini mode, wheel volume** | Close to upstream proprietary desktop UI |
| **Security & Sandboxing** | Browser sandbox | **Full Electron sandbox + context isolation + Ubuntu AppArmor `userns` profile** | Varies by build/packaging |

---

## Supported Platforms

| Package Format | Architecture | Target Distributions | Notes |
| --- | --- | --- | --- |
| **`.deb`** | `amd64` (`x86_64`) | Ubuntu 22.04 / 24.04 / 26.04, Debian 12 / 13, Linux Mint, Pop!_OS | Recommended for Debian/Ubuntu; configures desktop icon, `t64` library compatibility, and AppArmor `userns` |
| **`AppImage`** | `x86_64` | Fedora, Arch, openSUSE, Debian, and other x86_64 Linux distros | Portable single-file bundle; keeps Chromium sandbox enabled by default |
| **Source Install (`scripts/install.sh`)** | Linux (`Node.js >= 22.12`) | Any Linux distribution | Installs official `electron` locally and registers desktop entry |

---

## Installation

### Option 1: Debian / Ubuntu `.deb` Package (Recommended)

Download `bilibili-desktop_1.0.0_amd64.deb` and its `.sha256` file from [GitHub Releases](https://github.com/xrynh/bilibili-desktop-linux/releases/latest):

```bash
# Verify checksum
sha256sum -c bilibili-desktop_1.0.0_amd64.deb.sha256

# Install (automatically resolves dependencies and Ubuntu AppArmor userns profile)
sudo apt install ./bilibili-desktop_1.0.0_amd64.deb
```

Launch **Bilibili** from your application menu or run `bilibili-desktop` in a terminal.

### Option 2: Portable `x86_64` AppImage

Download `bilibili-desktop-1.0.0-x86_64.AppImage` and `.sha256` from [GitHub Releases](https://github.com/xrynh/bilibili-desktop-linux/releases/latest):

```bash
sha256sum -c bilibili-desktop-1.0.0-x86_64.AppImage.sha256
chmod +x bilibili-desktop-1.0.0-x86_64.AppImage
./bilibili-desktop-1.0.0-x86_64.AppImage
```

> **Note for Ubuntu 24.04 / 26.04**: To keep Chromium's security sandbox intact, our `AppImage` never passes `--no-sandbox` by default. Because Ubuntu 24.04/26.04 restricts unprivileged `userns` for dynamic FUSE paths via AppArmor, **Ubuntu 24.04/26.04 users should prefer the `.deb` package**, which automatically installs the proper `/etc/apparmor.d/bilibili-desktop` profile. If FUSE2 is not installed, pass `--appimage-extract-and-run`.

### Option 3: Install from Source

Requires `Node.js >= 22.12.0` and `npm`:

```bash
git clone https://github.com/xrynh/bilibili-desktop-linux.git
cd bilibili-desktop-linux
bash scripts/install.sh
```

---

## Updating, Uninstalling & Building from Source

- **Update `.deb`**: Download the newer `.deb` and run `sudo apt install ./bilibili-desktop_<version>_amd64.deb`. User settings and cookies in `~/.config/bilibili-desktop` are preserved.
- **Uninstall `.deb`**: `sudo apt remove bilibili-desktop`
- **Uninstall source install**: `bash ~/.local/share/bilibili-desktop/scripts/uninstall.sh` (add `--purge` to also remove `~/.config/bilibili-desktop`).

### Build `.deb` and `AppImage` Locally

No heavy third-party bundler required — only `dpkg-deb` (for `.deb`) and `squashfs-tools` (`mksquashfs`, for `AppImage`):

```bash
git clone https://github.com/xrynh/bilibili-desktop-linux.git
cd bilibili-desktop-linux
npm ci --no-audit --no-fund
node node_modules/electron/install.js
npm run check
npm run build:deb
npm run build:appimage
```

---

## Keyboard Shortcuts

| Shortcut / Gesture | Action |
| --- | --- |
| `Ctrl + K` | Focus top search bar |
| `Ctrl + R` / `F5` | Reload current page |
| `Alt + ←` / `Alt + →` or mouse side buttons | Back / Forward |
| `F11` | Toggle fullscreen |
| `Ctrl + Shift + T` | Toggle always-on-top |
| `Ctrl + +` / `Ctrl + -` / `Ctrl + 0` | Zoom in / out / reset |
| `Ctrl + Click` / Middle-click on video | Open in a new pop-out player window |
| Scroll wheel on player video area (non-fullscreen) | Adjust volume in `5%` steps |
| `F12` | Toggle DevTools |

---

## Troubleshooting & Runtime Flags

On first launch, default Chromium/Electron flags are written to `~/.config/bilibili-desktop/flags.conf` (one flag per line, `#` for comments).

- **Black screen or flickering video**: Especially on certain NVIDIA or older Mesa setups, comment out hardware decode / `--enable-zero-copy` / `--ignore-gpu-blocklist` lines in `~/.config/bilibili-desktop/flags.conf` and restart.
- **Force Wayland or X11**: Replace `--ozone-platform-hint=auto` with `--ozone-platform=wayland` or `--ozone-platform=x11`.
- **Ubuntu 24.04 / 26.04 AppArmor / sandbox error**: Use the `.deb` package or `scripts/install.sh` so the AppArmor `userns` profile is configured automatically with full sandboxing enabled.

---

## FAQ

### Is there a Bilibili desktop client for Linux?
Yes. **Bilibili Desktop for Linux** is an open-source Electron desktop client for Linux modeled after the Windows Bilibili desktop layout, supporting Wayland, X11, dark/light themes, pop-out video playback, and danmaku without Wine.

### How to install Bilibili on Ubuntu?
Download `bilibili-desktop_1.0.0_amd64.deb` from [GitHub Releases](https://github.com/xrynh/bilibili-desktop-linux/releases/latest) and run `sudo apt install ./bilibili-desktop_1.0.0_amd64.deb`. It supports Ubuntu 22.04, 24.04, and 26.04 (`amd64`), including `t64` library names and automatic AppArmor `userns` setup for Electron's sandbox.

### Is there an open-source alternative to the Windows Bilibili client?
Yes. This repository is MIT-licensed with 100% readable plain-text JavaScript source files (no closed-source client repacking). It provides a Windows-inspired sidebar/topbar shell, pop-out player windows, dual-column intro/comments/playlist views, and scroll-wheel volume control natively on Linux.

### Does it support Wayland, X11, and CJK input methods?
Yes. `--ozone-platform-hint=auto` selects Wayland natively on Wayland desktops (GNOME, KDE Plasma, etc.) with `--enable-wayland-ime` and `--wayland-text-input-version=3` for IBus/Fcitx5, and falls back seamlessly to X11 on X11 sessions.

### Does it support QR code login on HiDPI Linux displays?
Yes. You log in directly on official `passport.bilibili.com` using the Bilibili mobile app. The preload script keeps the login page on a crisp white background and snaps the QR code to integer physical pixels to prevent blurry scans on fractional-scaling HiDPI screens.

### Does it support pop-out player windows, Watch Later, collections, danmaku, and hardware decoding?
Yes. Videos, anime, live streams, `/list/watchlater`, and collections open in dedicated pop-out player windows with native Bilibili danmaku and playback controls. Hardware video decoding flags are enabled in `flags.conf` and take effect when your GPU driver and VA-API stack support them (falling back to software decoding otherwise).

### How is it different from `msojocs/bilibili-linux`?
`msojocs/bilibili-linux` adapts extracted binaries/resources from the official Windows client for Linux, whereas **Bilibili Desktop for Linux** never unpacks or redistributes proprietary Bilibili client files—it loads official Bilibili web pages inside a transparent, minimal, fully sandboxed Electron shell.

### Does it modify the official client or require third-party account servers?
No. It neither modifies official client binaries nor uses any third-party servers. All authentication and traffic go directly to official `*.bilibili.com` domains, and cookies remain locally inside `~/.config/bilibili-desktop`.

---

## Security, Privacy & License

- Keeps `contextIsolation: true`, `sandbox: true`, and `nodeIntegration: false` across all views.
- Zero telemetry, zero proxy servers, and zero personal data in the repository or release packages. See [SECURITY.md](SECURITY.md) and [CONTRIBUTING.md](CONTRIBUTING.md).
- Licensed under the [MIT License](LICENSE). Bundled Electron/Chromium and AppImage runtime components remain under their respective open-source licenses.
