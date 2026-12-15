#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_DIR="${OUT_DIR:-$REPO_DIR/dist}"
ARCH="${APPIMAGE_ARCH:-x86_64}"

RUNTIME_TAG="20251108"
RUNTIME_URL="https://github.com/AppImage/type2-runtime/releases/download/${RUNTIME_TAG}/runtime-${ARCH}"
RUNTIME_SHA256_X86_64="2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d"

if [ "$ARCH" != "x86_64" ]; then
    echo "ERROR: 当前脚本仅校验支持 x86_64 AppImage（收到：$ARCH）。" >&2
    exit 1
fi

if ! command -v mksquashfs >/dev/null 2>&1; then
    echo "ERROR: 未找到 mksquashfs，请先安装 squashfs-tools。" >&2
    exit 1
fi

ELECTRON_DIST_DIR="${ELECTRON_DIST_DIR:-$REPO_DIR/node_modules/electron/dist}"
if [ ! -x "$ELECTRON_DIST_DIR/electron" ]; then
    echo "ERROR: 未找到 Electron 运行时目录：$ELECTRON_DIST_DIR" >&2
    echo "请先在仓库目录安装 Electron：" >&2
    echo "  npm ci --no-audit --no-fund && node node_modules/electron/install.js" >&2
    echo "或通过环境变量指定已有运行时目录：" >&2
    echo "  ELECTRON_DIST_DIR=/path/to/electron/dist bash scripts/build-appimage.sh" >&2
    exit 1
fi

ELECTRON_BIN="$ELECTRON_DIST_DIR/electron"
PKG_NAME="$(ELECTRON_RUN_AS_NODE=1 "$ELECTRON_BIN" -e 'console.log(require(process.argv[1]).name)' "$REPO_DIR/package.json")"
PKG_VER="$(ELECTRON_RUN_AS_NODE=1 "$ELECTRON_BIN" -e 'console.log(require(process.argv[1]).version)' "$REPO_DIR/package.json")"
ELECTRON_VER="$(tr -d '[:space:]' < "$ELECTRON_DIST_DIR/version" 2>/dev/null || echo 'unknown')"

echo "[1/5] 校验源码语法（${PKG_NAME} ${PKG_VER} / Electron ${ELECTRON_VER} / ${ARCH} AppImage）..."
for f in main.js bili-rules.js shell-preload.js bili-preload.js shell.js mini-preload.js mini.js; do
    ELECTRON_RUN_AS_NODE=1 "$ELECTRON_BIN" -c "$REPO_DIR/src/$f"
done
echo "  OK: 全部 7 个 JS 文件语法校验通过"

STAGE="$(mktemp -d /tmp/bilibili-desktop-appimage.XXXXXXXX)"
cleanup() {
    if [[ "$STAGE" == /tmp/bilibili-desktop-appimage.???????? && -d "$STAGE" && ! -L "$STAGE" ]]; then
        rm -rf --one-file-system -- "$STAGE"
    fi
}
trap cleanup EXIT

RUNTIME_BIN="${APPIMAGE_RUNTIME:-$STAGE/runtime-${ARCH}}"
echo "[2/5] 获取并校验官方 AppImage type2-runtime（${RUNTIME_TAG}）..."
if [ ! -f "$RUNTIME_BIN" ]; then
    if ! command -v curl >/dev/null 2>&1; then
        echo "ERROR: 未找到 curl，且未通过 APPIMAGE_RUNTIME 提供本地 runtime 文件。" >&2
        exit 1
    fi
    curl -fsSL -o "$RUNTIME_BIN" "$RUNTIME_URL"
fi
echo "${RUNTIME_SHA256_X86_64}  ${RUNTIME_BIN}" | sha256sum -c -

echo "[3/5] 组装 AppDir 文件系统树..."
APPDIR="$STAGE/AppDir"
APP_LIB="$APPDIR/usr/lib/bilibili-desktop"
mkdir -p \
    "$APP_LIB" \
    "$APPDIR/usr/share/applications" \
    "$APPDIR/usr/share/icons/hicolor/256x256/apps" \
    "$APPDIR/usr/share/doc/bilibili-desktop"

cp -a "$ELECTRON_DIST_DIR/." "$APP_LIB/"
mv "$APP_LIB/electron" "$APP_LIB/bilibili-desktop"
rm -f "$APP_LIB/resources/default_app.asar"

mkdir -p "$APP_LIB/resources/app/src" "$APP_LIB/resources/app/assets"
cp "$REPO_DIR/package.json" "$APP_LIB/resources/app/package.json"
cp "$REPO_DIR/src/"* "$APP_LIB/resources/app/src/"
cp "$REPO_DIR/assets/icon.png" "$APP_LIB/resources/app/assets/icon.png"
cp "$REPO_DIR/scripts/flags.conf.default" "$APP_LIB/flags.conf.default"

find "$APP_LIB" -type d -exec chmod 0755 {} +
find "$APP_LIB" -type f -exec chmod 0644 {} +
chmod 0755 "$APP_LIB/bilibili-desktop"
[ -f "$APP_LIB/chrome-sandbox" ] && chmod 0755 "$APP_LIB/chrome-sandbox"
[ -f "$APP_LIB/chrome_crashpad_handler" ] && chmod 0755 "$APP_LIB/chrome_crashpad_handler"
find "$APP_LIB" -maxdepth 1 -type f -name '*.so*' -exec chmod 0755 {} +

cat > "$APPDIR/AppRun" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail

HERE="$(dirname "$(readlink -f "${0}")")"
APP_BIN="$HERE/usr/lib/bilibili-desktop/bilibili-desktop"
DEFAULT_FLAGS="$HERE/usr/lib/bilibili-desktop/flags.conf.default"
FLAGS_FILE="${XDG_CONFIG_HOME:-$HOME/.config}/bilibili-desktop/flags.conf"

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
# Keep Chromium/Electron sandbox enabled by default; never pass --no-sandbox here.
exec "$APP_BIN" ${EXTRA_FLAGS[@]+"${EXTRA_FLAGS[@]}"} "$@"
EOF
chmod 0755 "$APPDIR/AppRun"
bash -n "$APPDIR/AppRun"

cat > "$APPDIR/bilibili-desktop.desktop" <<'EOF'
[Desktop Entry]
Version=1.0
Type=Application
Name=哔哩哔哩
Name[zh_CN]=哔哩哔哩
Name[en]=Bilibili
GenericName=视频与直播
Comment=开源透明的 Linux Bilibili 桌面客户端（独立播放窗、原生深色主题、纯官方网页源）
Exec=AppRun %U
Icon=bilibili-desktop
Terminal=false
StartupNotify=true
StartupWMClass=bilibili-desktop
Categories=AudioVideo;Video;
Keywords=bilibili;B站;B 站;哔哩哔哩;弹幕;视频;直播;
X-AppImage-Name=bilibili-desktop
X-AppImage-Arch=x86_64
EOF
chmod 0644 "$APPDIR/bilibili-desktop.desktop"
cp "$APPDIR/bilibili-desktop.desktop" "$APPDIR/usr/share/applications/bilibili-desktop.desktop"

install -m 0644 "$REPO_DIR/assets/icon.png" "$APPDIR/bilibili-desktop.png"
install -m 0644 "$REPO_DIR/assets/icon.png" "$APPDIR/usr/share/icons/hicolor/256x256/apps/bilibili-desktop.png"
ln -sf "bilibili-desktop.png" "$APPDIR/.DirIcon"

if [ -f "$REPO_DIR/LICENSE" ]; then
    install -m 0644 "$REPO_DIR/LICENSE" "$APPDIR/usr/share/doc/bilibili-desktop/copyright"
fi

echo "[4/5] 压制 SquashFS 并封装 Type-2 AppImage..."
mksquashfs "$APPDIR" "$STAGE/app.squashfs" -root-owned -noappend -comp zstd -Xcompression-level 19 -b 256K >/dev/null

mkdir -p "$OUT_DIR"
APPIMAGE_FILE="${PKG_NAME}-${PKG_VER}-${ARCH}.AppImage"
OUT_APPIMAGE="$OUT_DIR/$APPIMAGE_FILE"
TMP_APPIMAGE="$STAGE/$APPIMAGE_FILE"

cat "$RUNTIME_BIN" "$STAGE/app.squashfs" > "$TMP_APPIMAGE"
chmod 0755 "$TMP_APPIMAGE"
mv -f "$TMP_APPIMAGE" "$OUT_APPIMAGE"

echo "[5/5] 生成 SHA-256 校验文件..."
(
    cd "$OUT_DIR"
    sha256sum "$APPIMAGE_FILE" > "${APPIMAGE_FILE}.sha256"
)

echo ""
echo "================================================================"
echo "构建完成："
echo "  便携包：$OUT_APPIMAGE ($(du -h "$OUT_APPIMAGE" | awk '{print $1}'))"
echo "  校验值：$(cat "$OUT_APPIMAGE.sha256")"
echo "================================================================"
