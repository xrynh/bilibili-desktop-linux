#!/usr/bin/env bash
set -euo pipefail

if [ "$(id -u)" -eq 0 ]; then
    echo "请用普通用户运行（不要直接 sudo 运行整个脚本），脚本仅在需要写入 AppArmor 配置时提示 sudo。" >&2
    exit 1
fi

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
INSTALL_DIR="$HOME/.local/share/bilibili-desktop"
DESKTOP_DST="$HOME/.local/share/applications/bilibili-desktop.desktop"
ICON_DST="$HOME/.local/share/icons/hicolor/256x256/apps/bilibili-desktop.png"
LAUNCHER_DST="$HOME/.local/bin/bilibili-desktop"
FLAGS_DST="$HOME/.config/bilibili-desktop/flags.conf"
ELECTRON_BIN="$INSTALL_DIR/node_modules/electron/dist/electron"
AA_PROFILE="/etc/apparmor.d/bilibili-desktop-local"

NODE_BIN="$(command -v node || true)"
NPM_BIN="$(command -v npm || true)"
if [ -z "$NODE_BIN" ] && [ -x /snap/bin/node ]; then NODE_BIN="/snap/bin/node"; fi
if [ -z "$NPM_BIN" ] && [ -x /snap/bin/npm ]; then NPM_BIN="/snap/bin/npm"; fi

if [ -z "$NODE_BIN" ] || [ -z "$NPM_BIN" ]; then
    echo "ERROR: 未找到 node 或 npm（需要 Node.js >= 22.12.0）。" >&2
    echo "可先安装 Node.js，或直接从 GitHub Releases 下载免依赖 .deb 安装包。" >&2
    exit 1
fi

echo "[1/6] 同步项目源码至 $INSTALL_DIR ..."
if [ "$REPO_DIR" != "$INSTALL_DIR" ]; then
    mkdir -p "$INSTALL_DIR"
    rm -rf "$INSTALL_DIR/src" "$INSTALL_DIR/assets" "$INSTALL_DIR/scripts"
    cp -a "$REPO_DIR/src" "$INSTALL_DIR/src"
    cp -a "$REPO_DIR/assets" "$INSTALL_DIR/assets"
    cp -a "$REPO_DIR/scripts" "$INSTALL_DIR/scripts"
    cp -a "$REPO_DIR/package.json" "$INSTALL_DIR/package.json"
    [ -f "$REPO_DIR/package-lock.json" ] && cp -a "$REPO_DIR/package-lock.json" "$INSTALL_DIR/package-lock.json"
    [ -f "$REPO_DIR/README.md" ] && cp -a "$REPO_DIR/README.md" "$INSTALL_DIR/README.md"
    [ -f "$REPO_DIR/LICENSE" ] && cp -a "$REPO_DIR/LICENSE" "$INSTALL_DIR/LICENSE"
fi
chmod +x "$INSTALL_DIR/scripts/install.sh" "$INSTALL_DIR/scripts/uninstall.sh" "$INSTALL_DIR/scripts/build-deb.sh" "$INSTALL_DIR/scripts/bilibili-desktop-launcher"

echo "[2/6] 语法静态自检..."
(
    cd "$INSTALL_DIR"
    for f in src/main.js src/bili-rules.js src/shell-preload.js src/bili-preload.js src/shell.js src/mini-preload.js src/mini.js; do
        "$NODE_BIN" -c "$f"
    done
)
echo "  OK: 全部 7 个源码文件语法校验通过"

echo "[3/6] 安装官方 Electron 运行时（仅 1 个官方依赖，零其他第三方包）..."
if [ -x "$ELECTRON_BIN" ]; then
    echo "  已检测到现有 Electron：$ELECTRON_BIN（如需重装或升级可先删除 $INSTALL_DIR/node_modules）"
else
    (
        cd "$INSTALL_DIR"
        if [ -f "$INSTALL_DIR/package-lock.json" ]; then
            "$NPM_BIN" ci --no-audit --no-fund || "$NPM_BIN" install --no-audit --no-fund
        else
            "$NPM_BIN" install --no-audit --no-fund
        fi
        if [ ! -x "$ELECTRON_BIN" ] && [ -f "$INSTALL_DIR/node_modules/electron/install.js" ]; then
            echo "  正在下载并校验官方 Electron 二进制..."
            "$NODE_BIN" "$INSTALL_DIR/node_modules/electron/install.js"
        fi
    )
fi

if [ ! -x "$ELECTRON_BIN" ]; then
    echo "ERROR: Electron 安装后仍未找到可执行文件：$ELECTRON_BIN" >&2
    exit 1
fi

echo "[4/6] 安装启动脚本、图标与默认启动参数..."
mkdir -p "$HOME/.local/bin" "$HOME/.config/bilibili-desktop" "$(dirname "$ICON_DST")" "$(dirname "$DESKTOP_DST")"
install -m 0755 "$INSTALL_DIR/scripts/bilibili-desktop-launcher" "$LAUNCHER_DST"
install -m 0644 "$INSTALL_DIR/assets/icon.png" "$ICON_DST"
if [ ! -f "$FLAGS_DST" ]; then
    install -m 0644 "$INSTALL_DIR/scripts/flags.conf.default" "$FLAGS_DST"
    echo "  已写入默认启动参数：$FLAGS_DST"
else
    echo "  保留现有自定义启动参数：$FLAGS_DST"
fi

echo "[5/6] 写入桌面应用入口 ($DESKTOP_DST)..."
cat > "$DESKTOP_DST" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=哔哩哔哩
Name[zh_CN]=哔哩哔哩
Name[en]=Bilibili
GenericName=视频与直播
Comment=开源透明的 Linux Bilibili 桌面客户端（独立播放窗、原生深色主题、纯官方网页源）
Exec=$LAUNCHER_DST %U
TryExec=$LAUNCHER_DST
Icon=bilibili-desktop
Terminal=false
StartupNotify=true
StartupWMClass=bilibili-desktop
Categories=AudioVideo;Video;
Keywords=bilibili;B站;B 站;哔哩哔哩;弹幕;视频;直播;
Actions=OpenBrowser;

[Desktop Action OpenBrowser]
Name=在系统浏览器中打开
Name[zh_CN]=在系统浏览器中打开
Name[en]=Open in system browser
Exec=xdg-open https://www.bilibili.com/
EOF
chmod 0644 "$DESKTOP_DST"

if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "$HOME/.local/share/applications" >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    gtk-update-icon-cache -f -t "$HOME/.local/share/icons/hicolor" >/dev/null 2>&1 || true
fi

echo "[6/6] 检查 AppArmor userns 限制（保持 Chromium 渲染沙盒完整开启）..."
AA_RESTRICT="$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)"
if [ "$AA_RESTRICT" = "1" ] && command -v apparmor_parser >/dev/null 2>&1; then
    AA_ABI=""
    if [ -f /etc/apparmor.d/abi/5.0 ]; then
        AA_ABI="abi/5.0"
    elif [ -f /etc/apparmor.d/abi/4.0 ]; then
        AA_ABI="abi/4.0"
    fi
    if [ -n "$AA_ABI" ]; then
        AA_PROFILE_TMP="$(mktemp)"
        trap 'rm -f "$AA_PROFILE_TMP"' EXIT
        cat > "$AA_PROFILE_TMP" <<EOF
# Managed by bilibili-desktop install.sh
abi <$AA_ABI>,
include <tunables/global>

profile bilibili-desktop-local $ELECTRON_BIN flags=(unconfined) {
  userns,
  @{exec_path} mr,
}
EOF
        echo "  检测到系统启用了 apparmor_restrict_unprivileged_userns=1，将写入 $AA_PROFILE（需要 sudo 密码）："
        sudo install -o root -g root -m 0644 "$AA_PROFILE_TMP" "$AA_PROFILE"
        sudo apparmor_parser -r "$AA_PROFILE"
        echo "  OK: AppArmor 配置已加载，Electron 将在完整沙盒模式下启动"
    else
        echo "  WARN: 未找到受支持的 AppArmor ABI（4.0/5.0），跳过 AppArmor 配置"
    fi
else
    echo "  系统未限制 unprivileged_userns，跳过 AppArmor 配置"
fi

echo ""
echo "================================================================"
echo "安装完成！现在可以从应用启动器或命令行运行 bilibili-desktop。"
echo "  安装目录：$INSTALL_DIR"
echo "  启动参数：$FLAGS_DST"
echo "  卸载方式：bash $INSTALL_DIR/scripts/uninstall.sh"
echo "================================================================"
