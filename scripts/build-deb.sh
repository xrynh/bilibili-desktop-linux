#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_DIR="${OUT_DIR:-$REPO_DIR/dist}"
ARCH="${DEB_ARCH:-$(dpkg --print-architecture)}"

if ! command -v dpkg-deb >/dev/null 2>&1; then
    echo "ERROR: 未找到 dpkg-deb，请先安装 dpkg。" >&2
    exit 1
fi

ELECTRON_DIST_DIR="${ELECTRON_DIST_DIR:-$REPO_DIR/node_modules/electron/dist}"
if [ ! -x "$ELECTRON_DIST_DIR/electron" ]; then
    echo "ERROR: 未找到 Electron 运行时目录：$ELECTRON_DIST_DIR" >&2
    echo "请先在仓库目录安装 Electron：" >&2
    echo "  npm ci --no-audit --no-fund && node node_modules/electron/install.js" >&2
    echo "或通过环境变量指定已有运行时目录：" >&2
    echo "  ELECTRON_DIST_DIR=/path/to/electron/dist bash scripts/build-deb.sh" >&2
    exit 1
fi

ELECTRON_BIN="$ELECTRON_DIST_DIR/electron"
PKG_NAME="$(ELECTRON_RUN_AS_NODE=1 "$ELECTRON_BIN" -e 'console.log(require(process.argv[1]).name)' "$REPO_DIR/package.json")"
PKG_VER="$(ELECTRON_RUN_AS_NODE=1 "$ELECTRON_BIN" -e 'console.log(require(process.argv[1]).version)' "$REPO_DIR/package.json")"
ELECTRON_VER="$(tr -d '[:space:]' < "$ELECTRON_DIST_DIR/version" 2>/dev/null || echo 'unknown')"

echo "[1/5] 校验源码语法（${PKG_NAME} ${PKG_VER} / Electron ${ELECTRON_VER} / ${ARCH}）..."
for f in main.js bili-rules.js shell-preload.js bili-preload.js shell.js mini-preload.js mini.js; do
    ELECTRON_RUN_AS_NODE=1 "$ELECTRON_BIN" -c "$REPO_DIR/src/$f"
done
echo "  OK: 全部 7 个 JS 文件语法校验通过"

STAGE="$(mktemp -d /tmp/bilibili-desktop-deb.XXXXXXXX)"
cleanup() {
    if [[ "$STAGE" == /tmp/bilibili-desktop-deb.???????? && -d "$STAGE" && ! -L "$STAGE" ]]; then
        rm -rf --one-file-system -- "$STAGE"
    fi
}
trap cleanup EXIT

PKG_ROOT="$STAGE/pkg"
APP_OPT="$PKG_ROOT/opt/bilibili-desktop"

echo "[2/5] 组装 .deb 文件系统树..."
mkdir -p \
    "$PKG_ROOT/DEBIAN" \
    "$APP_OPT" \
    "$PKG_ROOT/usr/bin" \
    "$PKG_ROOT/usr/share/applications" \
    "$PKG_ROOT/usr/share/icons/hicolor/256x256/apps" \
    "$PKG_ROOT/usr/share/doc/bilibili-desktop"

cp -a "$ELECTRON_DIST_DIR/." "$APP_OPT/"
mv "$APP_OPT/electron" "$APP_OPT/bilibili-desktop"
rm -f "$APP_OPT/resources/default_app.asar"

mkdir -p "$APP_OPT/resources/app/src" "$APP_OPT/resources/app/assets"
cp "$REPO_DIR/package.json" "$APP_OPT/resources/app/package.json"
cp "$REPO_DIR/src/"* "$APP_OPT/resources/app/src/"
cp "$REPO_DIR/assets/icon.png" "$APP_OPT/resources/app/assets/icon.png"
cp "$REPO_DIR/scripts/flags.conf.default" "$APP_OPT/flags.conf.default"

# 显式规范权限（避免仓库位于 NTFS/exFAT 时带入异常模式位）
find "$APP_OPT" -type d -exec chmod 0755 {} +
find "$APP_OPT" -type f -exec chmod 0644 {} +
chmod 0755 "$APP_OPT/bilibili-desktop"
[ -f "$APP_OPT/chrome-sandbox" ] && chmod 0755 "$APP_OPT/chrome-sandbox"
[ -f "$APP_OPT/chrome_crashpad_handler" ] && chmod 0755 "$APP_OPT/chrome_crashpad_handler"
find "$APP_OPT" -maxdepth 1 -type f -name '*.so*' -exec chmod 0755 {} +

cat > "$PKG_ROOT/usr/bin/bilibili-desktop" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail

APP_BIN="/opt/bilibili-desktop/bilibili-desktop"
DEFAULT_FLAGS="/opt/bilibili-desktop/flags.conf.default"
FLAGS_FILE="$HOME/.config/bilibili-desktop/flags.conf"

if [ ! -f "$FLAGS_FILE" ] && [ -r "$DEFAULT_FLAGS" ]; then
    mkdir -p "$(dirname "$FLAGS_FILE")" 2>/dev/null || true
    cp "$DEFAULT_FLAGS" "$FLAGS_FILE" 2>/dev/null || true
fi

READ_FLAGS="$FLAGS_FILE"
if [ ! -r "$READ_FLAGS" ] && [ -r "$DEFAULT_FLAGS" ]; then
    READ_FLAGS="$DEFAULT_FLAGS"
fi

EXTRA_FLAGS=()
if [ -r "$READ_FLAGS" ]; then
    while IFS= read -r line || [ -n "$line" ]; do
        line="${line#"${line%%[![:space:]]*}"}"
        line="${line%"${line##*[![:space:]]}"}"
        [ -z "$line" ] && continue
        [[ "$line" == \#* ]] && continue
        EXTRA_FLAGS+=("$line")
    done < "$READ_FLAGS"
fi

export GTK_USE_PORTAL=1
exec "$APP_BIN" ${EXTRA_FLAGS[@]+"${EXTRA_FLAGS[@]}"} "$@"
EOF
chmod 0755 "$PKG_ROOT/usr/bin/bilibili-desktop"

cat > "$PKG_ROOT/usr/share/applications/bilibili-desktop.desktop" <<'EOF'
[Desktop Entry]
Version=1.0
Type=Application
Name=哔哩哔哩
Name[zh_CN]=哔哩哔哩
Name[en]=Bilibili
GenericName=视频与直播
Comment=开源透明的 Linux Bilibili 桌面客户端（独立播放窗、原生深色主题、纯官方网页源）
Exec=/usr/bin/bilibili-desktop %U
TryExec=/usr/bin/bilibili-desktop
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
chmod 0644 "$PKG_ROOT/usr/share/applications/bilibili-desktop.desktop"

install -m 0644 "$REPO_DIR/assets/icon.png" "$PKG_ROOT/usr/share/icons/hicolor/256x256/apps/bilibili-desktop.png"

cat > "$PKG_ROOT/usr/share/doc/bilibili-desktop/copyright" <<'EOF'
Format: https://www.debian.org/doc/packaging-manuals/copyright-format/1.0/
Upstream-Name: bilibili-desktop

Files: *
Copyright: 2026 Bilibili Desktop Contributors
License: MIT
 Permission is hereby granted, free of charge, to any person obtaining a copy
 of this software and associated documentation files (the "Software"), to deal
 in the Software without restriction, including without limitation the rights
 to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 copies of the Software, and to permit persons to whom the Software is
 furnished to do so, subject to the following conditions:
 .
 The above copyright notice and this permission notice shall be included in all
 copies or substantial portions of the Software.
 .
 THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 SOFTWARE.

Files: opt/bilibili-desktop/*
Comment: Bundled official Electron runtime; see /opt/bilibili-desktop/LICENSE and /opt/bilibili-desktop/LICENSES.chromium.html
License: MIT and Chromium
EOF
chmod 0644 "$PKG_ROOT/usr/share/doc/bilibili-desktop/copyright"

echo "[3/5] 生成 DEBIAN 控制与维护脚本..."
INSTALLED_KB="$(du -sk "$PKG_ROOT" | awk '{print $1}')"

cat > "$PKG_ROOT/DEBIAN/control" <<EOF
Package: $PKG_NAME
Version: $PKG_VER
Section: video
Priority: optional
Architecture: $ARCH
Installed-Size: $INSTALLED_KB
Maintainer: Bilibili Desktop Maintainers <noreply@github.com>
Depends: libgtk-3-0t64 | libgtk-3-0, libnotify4, libnss3, libxss1, libxtst6, xdg-utils, libatspi2.0-0t64 | libatspi2.0-0, libuuid1, libsecret-1-0, libasound2t64 | libasound2, libgbm1
Recommends: libappindicator3-1 | libayatana-appindicator3-1
Description: Open-source transparent Linux desktop client for Bilibili
 Lightweight Electron wrapper around official Bilibili web pages modeled
 after the Windows desktop layout: native dark/light theme, pop-out video
 player with intro/comments sidebar, watch-later and playlist support,
 non-fullscreen scroll-wheel volume control, and Wayland/VA-API support.
EOF
chmod 0644 "$PKG_ROOT/DEBIAN/control"

cat > "$PKG_ROOT/DEBIAN/postinst" <<'EOF'
#!/bin/sh
set -e

if [ "$1" = "configure" ]; then
    if [ -f /opt/bilibili-desktop/chrome-sandbox ]; then
        chown root:root /opt/bilibili-desktop/chrome-sandbox 2>/dev/null || true
        chmod 4755 /opt/bilibili-desktop/chrome-sandbox 2>/dev/null || true
    fi

    AA_RESTRICT="$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)"
    AA_PROFILE="/etc/apparmor.d/bilibili-desktop"
    if [ "$AA_RESTRICT" = "1" ] && command -v apparmor_parser >/dev/null 2>&1; then
        AA_ABI=""
        if [ -f /etc/apparmor.d/abi/5.0 ]; then
            AA_ABI="abi/5.0"
        elif [ -f /etc/apparmor.d/abi/4.0 ]; then
            AA_ABI="abi/4.0"
        fi
        if [ -n "$AA_ABI" ]; then
            if [ ! -f "$AA_PROFILE" ] || grep -q '^# Managed by bilibili-desktop \.deb' "$AA_PROFILE" 2>/dev/null; then
                cat > "$AA_PROFILE" <<AAEOF
# Managed by bilibili-desktop .deb
abi <$AA_ABI>,
include <tunables/global>

profile bilibili-desktop /opt/bilibili-desktop/bilibili-desktop flags=(unconfined) {
  userns,
  @{exec_path} mr,
}
AAEOF
                chmod 0644 "$AA_PROFILE"
                apparmor_parser -r "$AA_PROFILE" >/dev/null 2>&1 || true
            fi
        fi
    fi

    if command -v update-desktop-database >/dev/null 2>&1; then
        update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
    fi
    if command -v gtk-update-icon-cache >/dev/null 2>&1; then
        gtk-update-icon-cache -f -t /usr/share/icons/hicolor >/dev/null 2>&1 || true
    fi
fi

exit 0
EOF
chmod 0755 "$PKG_ROOT/DEBIAN/postinst"

cat > "$PKG_ROOT/DEBIAN/postrm" <<'EOF'
#!/bin/sh
set -e

if [ "$1" = "remove" ] || [ "$1" = "purge" ]; then
    AA_PROFILE="/etc/apparmor.d/bilibili-desktop"
    if [ -f "$AA_PROFILE" ] && grep -q '^# Managed by bilibili-desktop \.deb' "$AA_PROFILE" 2>/dev/null; then
        if command -v apparmor_parser >/dev/null 2>&1; then
            apparmor_parser -R "$AA_PROFILE" >/dev/null 2>&1 || true
        fi
        rm -f "$AA_PROFILE"
    fi

    if command -v update-desktop-database >/dev/null 2>&1; then
        update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
    fi
    if command -v gtk-update-icon-cache >/dev/null 2>&1; then
        gtk-update-icon-cache -f -t /usr/share/icons/hicolor >/dev/null 2>&1 || true
    fi
fi

exit 0
EOF
chmod 0755 "$PKG_ROOT/DEBIAN/postrm"

sh -n "$PKG_ROOT/DEBIAN/postinst"
sh -n "$PKG_ROOT/DEBIAN/postrm"

echo "[4/5] 打包 .deb（xz 压缩，--root-owner-group）..."
mkdir -p "$OUT_DIR"
DEB_FILE="${PKG_NAME}_${PKG_VER}_${ARCH}.deb"
OUT_DEB="$OUT_DIR/$DEB_FILE"
TMP_DEB="$STAGE/$DEB_FILE"

dpkg-deb --root-owner-group -Zxz --build "$PKG_ROOT" "$TMP_DEB"
mv -f "$TMP_DEB" "$OUT_DEB"

echo "[5/5] 生成 SHA-256 校验文件..."
(
    cd "$OUT_DIR"
    sha256sum "$DEB_FILE" > "${DEB_FILE}.sha256"
)

echo ""
echo "================================================================"
echo "构建完成："
echo "  安装包：$OUT_DEB ($(du -h "$OUT_DEB" | awk '{print $1}'))"
echo "  校验值：$(cat "$OUT_DEB.sha256")"
echo "================================================================"
