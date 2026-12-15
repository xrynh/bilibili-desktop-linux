#!/usr/bin/env bash
set -euo pipefail

PURGE=0
if [ "${1:-}" = "--purge" ]; then
    PURGE=1
fi

INSTALL_DIR="$HOME/.local/share/bilibili-desktop"
DESKTOP_DST="$HOME/.local/share/applications/bilibili-desktop.desktop"
ICON_DST="$HOME/.local/share/icons/hicolor/256x256/apps/bilibili-desktop.png"
LAUNCHER_DST="$HOME/.local/bin/bilibili-desktop"
CONFIG_DIR="$HOME/.config/bilibili-desktop"
AA_PROFILE="/etc/apparmor.d/bilibili-desktop-local"

rm -f "$DESKTOP_DST" "$ICON_DST" "$LAUNCHER_DST"
echo "[1/3] 已移除桌面入口、图标与启动脚本。"

if [ -d "$INSTALL_DIR" ]; then
    rm -rf "$INSTALL_DIR"
    echo "[2/3] 已删除安装目录：$INSTALL_DIR"
else
    echo "[2/3] 未检测到安装目录：$INSTALL_DIR"
fi

if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "$HOME/.local/share/applications" >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    gtk-update-icon-cache -f -t "$HOME/.local/share/icons/hicolor" >/dev/null 2>&1 || true
fi

if [ -f "$AA_PROFILE" ] && grep -q '^# Managed by bilibili-desktop install\.sh' "$AA_PROFILE" 2>/dev/null; then
    echo "[3/3] 检测到 $AA_PROFILE，正在移除（需要 sudo）："
    sudo apparmor_parser -R "$AA_PROFILE" >/dev/null 2>&1 || true
    sudo rm -f "$AA_PROFILE"
    echo "  已移除 AppArmor 配置。"
else
    echo "[3/3] 无需清理 AppArmor 配置。"
fi

if [ "$PURGE" -eq 1 ]; then
    rm -rf "$CONFIG_DIR"
    echo "已同时清理用户配置与登录数据：$CONFIG_DIR"
else
    echo "用户配置与登录状态保留在：$CONFIG_DIR（如需一并删除请加 --purge 参数）"
fi
