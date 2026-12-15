'use strict';

/**
 * 隔离沙盒 Preload 脚本（contextIsolation=true, sandbox=true, nodeIntegration=false）
 * 负责：
 * 1. 激活并深度校准 B 站官方深色主题（theme_style=dark + html.bili_dark + CSS Token 统一到 #17181a）
 * 2. 隐藏网页自带重复大顶栏，让客户端外壳与视频流/播放器浑然一体
 * 3. 隐藏“下载客户端”冗余推广
 * 4. 在主窗右下角挂载仿 Windows 新版客户端的圆角刷新悬浮按钮
 * 5. 处理鼠标侧键前进/后退、表单同窗提交与新播放窗意图
 */

const { ipcRenderer } = require('electron');

const STYLE_DARK_ID = 'bili-desktop-dark-css';
const STYLE_HEADER_ID = 'bili-desktop-header-css';
const STYLE_CLEAN_ID = 'bili-desktop-clean-css';
const STYLE_BASE_ID = 'bili-desktop-base-css';
const STYLE_PLAYER_ID = 'bili-desktop-player-css';
const REFRESH_BTN_ID = 'bili-desktop-float-refresh';
let playerTab = 'intro';
const isPassport = location.hostname === 'passport.bilibili.com';
const PASSPORT_CSS = `/* Keep the site's original image, refresh handler and confirmation flow.
   Preserve whole source pixels and a clean border around all four sides. */
html[data-bd-passport] {
  color-scheme:light!important;
  --bd-qr-size:280px;
  --bd-qr-pad:20px;
}
html[data-bd-passport] .login__main {
  height:auto!important; min-height:304px;
  align-items:center!important;
}
html[data-bd-passport] .login-scan {
  height:auto!important;min-height:304px;flex-shrink:0;align-items:center;
}
html[data-bd-passport] .login-scan__qrcode {
  width:calc(var(--bd-qr-size) + 2 * var(--bd-qr-pad))!important;
  height:calc(var(--bd-qr-size) + 2 * var(--bd-qr-pad))!important;
  padding:var(--bd-qr-pad)!important;box-sizing:border-box!important;
  border:none!important;background:#fff!important;box-shadow:0 0 0 1px #e3e5e7;
  flex:none!important;isolation:isolate;
}
html[data-bd-passport] .login-scan__qrcode :is(img,canvas,.qrcode-loading) {
  width:var(--bd-qr-size)!important;height:var(--bd-qr-size)!important;
  max-width:none!important;max-height:none!important;
}
html[data-bd-passport] .login-scan__qrcode :is(img,canvas) {
  image-rendering:pixelated!important; background:white!important;
  filter:none!important;border-radius:0!important;
}
html[data-bd-passport] .login-scan__qrcode .scan-tips-icon {display:none!important}
html[data-bd-passport] .login-scan__qrcode > [class^="qrcode__"] {
  inset:var(--bd-qr-pad)!important;width:var(--bd-qr-size)!important;height:var(--bd-qr-size)!important;
}
html[data-bd-passport] .login-scan__tv-text { color:#18191c!important; }
html[data-bd-passport] .login-scan__txt {height:auto!important;min-height:54px;}
@media(max-height:680px) {
  html[data-bd-passport] .login__main {margin-top:10px!important}
}
html[data-bd-passport] .login_wp { margin-top:0!important; }
@media (max-height:700px) {
 html[data-bd-passport] .top-header { display:none!important; }
 html[data-bd-passport] .login_wp { padding-top:0!important; }
}
`;

// The main process applies nativeTheme before creating either view. Match it
// until the first preferences message, which arrives after the first paint.
let prefs = {
  dark: window.matchMedia('(prefers-color-scheme: dark)').matches,
  cleanMode: true,
  hideWebHeader: true,
  isPlayer: process.argv.includes('--bili-player-view'),
};

// 始终生效的客户端质感细节（字形平滑 + 极简滚动条 + 右下角悬浮刷新按钮）
const BASE_CSS = `
body {
  -webkit-font-smoothing: antialiased;
}
::-webkit-scrollbar {
  width: 7px;
  height: 7px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: rgba(136, 142, 154, 0.32);
  border-radius: 99px;
}
::-webkit-scrollbar-thumb:hover {
  background: rgba(136, 142, 154, 0.55);
}

#${REFRESH_BTN_ID} {
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 2147483000;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #24262a;
  color: #dcdfe6;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.42);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: transform 140ms ease, background 140ms ease, color 140ms ease;
}
#${REFRESH_BTN_ID}:hover {
  background: #2e3137;
  color: #ffffff;
  transform: translateY(-1px);
}
#${REFRESH_BTN_ID}:active svg {
  transform: rotate(180deg);
}
#${REFRESH_BTN_ID} svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 240ms ease;
}
html[data-bili-desktop-theme="light"] #${REFRESH_BTN_ID} {
  background: #ffffff;
  color: #303133;
  border-color: rgba(0, 0, 0, 0.09);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
}
:fullscreen #${REFRESH_BTN_ID},
:-webkit-full-screen #${REFRESH_BTN_ID} {
  display: none !important;
}
#bd-vol-hud {
  position: fixed;
  z-index: 2147482900;
  transform: translate(-50%, -50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-width: 92px;
  height: 38px;
  padding: 0 14px;
  border-radius: 7px;
  background: rgba(18, 19, 22, 0.82);
  color: #ffffff;
  font: 500 16px/20px "Ubuntu Sans", "Noto Sans CJK SC", system-ui, sans-serif;
  letter-spacing: 0.2px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
  backdrop-filter: blur(8px);
  pointer-events: none;
  user-select: none;
  opacity: 0;
  transition: opacity 150ms ease;
}
#bd-vol-hud.show {
  opacity: 1;
}
#bd-vol-hud svg {
  width: 20px;
  height: 20px;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}
`;

// 深度暗黑主题层：与 B 站官方 theme_style=dark + html.bili_dark 协同，并将所有页面底色统一到 #17181a
const DARK_CSS = `
:root,
html,
html.bili_dark,
html[data-bili-desktop-theme="dark"] {
  color-scheme: dark !important;
  --bg1: #17181a !important;
  --bg1_float: #1e2022 !important;
  --bg1_rgb: 23, 24, 26 !important;
  --bg2: #1f2124 !important;
  --bg2_float: #25272b !important;
  --bg3: #282b30 !important;
  --bg3_float: #30343a !important;
  --graph_bg_bright: #17181a !important;
  --graph_bg_regular: #222428 !important;
  --graph_bg_thin: #1c1e21 !important;
  --graph_bg_thick: #2b2e34 !important;
  --graph_weak: #343840 !important;
  --graph_icon: #a2a7b2 !important;
  --text1: #e7e9ee !important;
  --text2: #a5aab5 !important;
  --text3: #7c818c !important;
  --text4: #5f646e !important;
  --text_link: #66c2ff !important;
  --line_light: rgba(255, 255, 255, 0.08) !important;
  --line_regular: rgba(255, 255, 255, 0.11) !important;
  --line_bold: rgba(255, 255, 255, 0.16) !important;
  --Wh0: #17181a !important;
  --Wh0_u: #ffffff !important;
  --Ga0: #17181a !important;
  --Ga1: #1f2124 !important;
  --Ga1_s: #232529 !important;
  --Ga2: #282b30 !important;
  --Ga3: #33373e !important;
  --Ga10: #e7e9ee !important;
  --brand_pink: #fb7299 !important;
  --brand_pink_thin: rgba(251, 114, 153, 0.14) !important;
  --brand_blue: #00aeec !important;
}

html,
body,
#app,
#i_cecream,
.bili-feed4,
.bili-feed4-layout,
.popular-container,
.search-layout,
.bili-dyn-home--member,
.space-container,
.history-wrap,
.watch-later-container,
.video-container-v1,
#mirror-vdcon,
#viewbox_report,
.live-room-app,
#live-player-ctnr {
  background-color: #17181a !important;
  color: #e7e9ee !important;
}

/* 热门页、排行榜、分区与卡片容器补齐暗色 */
.popular-video-container,
.card-list,
.rank-container,
.bili-video-card,
.bili-video-card__wrap,
.video-card,
.flow-loader,
.nav-tabs,
.vui_tabs--nav-tabs,
.search-header,
.search-sticky-header,
.search-condition-row,
.conditions-order,
.filter-wrap {
  background-color: #17181a !important;
  color: #e7e9ee !important;
}

.bili-video-card__info--tit,
.bili-video-card__info--tit a,
.video-name,
.video-title,
.title,
h1, h2, h3 {
  color: #e7e9ee !important;
}

.bili-video-card__info--bottom,
.bili-video-card__info--owner,
.bili-video-card__info--date,
.up-name,
.video-stat,
.sub-text {
  color: #9398a3 !important;
}

/* 热门页子 Tab 胶囊（复刻截图 综合热门/每周必看/入站必刷/排行榜） */
.nav-tabs__item.active,
.popular-nav .tab-item.active {
  background-color: var(--brand_pink_thin) !important;
  color: var(--brand_pink) !important;
  border-radius: 6px !important;
}

/* 动态页 & 个人空间 & 历史 & 稍后再看卡片补齐暗色 */
.bili-dyn-item,
.bili-dyn-publishing,
.bili-dyn-up-list,
.bili-dyn-my-info,
.bili-dyn-live-users,
.bili-dyn-topic-list,
.bili-dyn-list-tabs,
.bili-dyn-card-video,
.s-space,
.n-inner,
.col-1,
.col-2,
.section,
.list-item,
.history-record,
.watch-later-list,
.bili-comment-container,
.comment-container,
.reply-box-textarea,
.video-info-detail,
.video-desc-container,
.tag-panel .tag-link,
.recommend-list-v1,
.base-video-sections-v1,
.video-pod,
.danmaku-box,
.bui-collapse-header,
.bui-collapse-body {
  background-color: #1e2022 !important;
  color: #e7e9ee !important;
  border-color: rgba(255, 255, 255, 0.08) !important;
}

/* 弹幕区、输入框、搜索框与按钮统一暗色 */
input,
textarea,
select,
.search-input-el,
.search-input-wrap,
.bili-dyn-publishing__input,
.reply-box-warp textarea {
  background-color: #25272b !important;
  color: #e7e9ee !important;
  border-color: rgba(255, 255, 255, 0.1) !important;
}

/* 消息中心与直播大厅补齐 */
.link-message-container,
.space-left,
.space-right,
.space-right-top,
.space-right-bottom,
.chat-panel,
.room-bg,
.live-home-wrapper {
  background-color: #17181a !important;
  color: #e7e9ee !important;
}

/* 登录页二维码卡片保持清晰高对比（仅限登录二维码，不误伤普通页面 canvas） */
.bili-mini-content-wp,
.login-scan-box,
.login-pwd-wp {
  background-color: #1e2022 !important;
  color: #e7e9ee !important;
}
.qrcode-img, .login-scan-box, .bili-mini-content-wp .login-scan__qrcode,
.bili-mini-content-wp :is(.login-scan-box,.login-scan__qrcode,.qrcode-img) :is(img,canvas) {
  background-color:#fff!important; image-rendering:pixelated; border-radius:0!important;
}
`;

// 隐藏网页自带重复大顶栏与巨型 Banner（保留搜索筛选条、空间头图、播放器与登录框）
const HIDE_HEADER_CSS = `
#biliMainHeader,
html body #bili-header-container:not(:has(#app,#mirror-vdcon)),
.bili-header,
.bili-header__bar,
.bili-header__banner,
.bili-header__channel,
#internationalHeader,
.international-header,
.mini-header,
.fixed-header,
#link-navbar-vm,
.link-navbar,
.bili-feed4 .bili-header__channel,
.header-channel-fixed,
html body .search-fixed-header,
html body .search-sticky-header {
  display: none !important;
}
html body #bili-header-container:not(:has(#app,#mirror-vdcon)) {
  min-height: 0 !important;
  height: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
}

/* 去掉原本给 64px 固定网页顶栏预留的多余顶部留白，并将首页/热门左边缘与顶栏 bilibili 标志（26px）对齐 */
.bili-feed4-layout {
  padding-top: 12px !important;
  padding-left: 26px !important;
  padding-right: 26px !important;
}
/* 首页收窄右边距后，网页外挂的“换一换”与右侧悬浮工具组会被裁到视口外；
   客户端右下角已有完整悬浮刷新按钮，直接隐藏首页这两组重复外挂按钮 */
.bili-feed4 :is(.feed-roll-btn, .roll-btn-wrap, .palette-button-outer, .palette-button-wrap),
.bili-feed4-layout :is(.feed-roll-btn, .roll-btn-wrap),
body > .palette-button-outer {
  display: none !important;
}
.popular-container,
.rank-container {
  padding-top: 8px !important;
  margin-top: 0 !important;
}
.video-container-v1,
#mirror-vdcon,
.bili-dyn-home--member,
.history-wrap,
.watch-later-container {
  padding-top: 10px !important;
  margin-top: 0 !important;
}
.search-header {
  padding-top: 10px !important;
  margin-top: 0 !important;
}
.search-header .search-input {
  margin-top: 6px !important;
}
.bili-dyn-home--member .left,
.bili-dyn-home--member .right {
  top: 12px !important;
}
`;

// 精简冗余“下载客户端”推广元素
const CLEAN_CSS = `
.download-entry,
.download-client-trigger,
li:has(> a[href*="app.bilibili.com"]),
a[href*="app.bilibili.com"].download-entry,
.desktop-download-tip,
.download-app-popover,
.bili-footer .download-app,
.palette-button-wrap .primary-btn:has(a[href*="app.bilibili.com"]) {
  display: none !important;
}
`;

// 播放窗视频页布局：左侧播放器固定，右侧「简介 / 评论」标签栏（仿官方客户端）
const PLAYER_CSS = `
/* Mid-parse / pre-hydration guard: lock into the dual-column grid the instant
   #mirror-vdcon enters the DOM, before Chromium's first body paint.
   Error / non-player pages never contain #mirror-vdcon and stay untouched. */
html.bd-player-early:has(#mirror-vdcon:is(.video-container-v1,.playlist-container)) {
  --bd-panel:#18191b; --bd-text:#e7e9eb; --bd-muted:#a2a6ab;
  --bd-card:#222426; --bd-pink:#d6507f; --bd-ink:#fb7299;
  --bd-line:rgba(255,255,255,.07); --bd-padding:19px;
  --bd-rail:clamp(318px,27.7vw,380px); --bd-tab-height:50px;
}
html.bd-player-early[data-bili-desktop-theme="light"]:has(#mirror-vdcon:is(.video-container-v1,.playlist-container)) {
  --bd-panel:#fff; --bd-text:#18191c; --bd-muted:#61666d; --bd-card:#f4f5f7;
  --bd-pink:#d34174; --bd-ink:#c43367; --bd-line:rgba(0,0,0,.08);
}
html.bd-player-early:is(.bd-fold,.bd-small,.bd-screen):has(#mirror-vdcon:is(.video-container-v1,.playlist-container)) {--bd-rail:0px}
html.bd-player-early:has(#mirror-vdcon:is(.video-container-v1,.playlist-container)),
html.bd-player-early:has(#mirror-vdcon:is(.video-container-v1,.playlist-container)) body,
html.bd-player-early:has(#mirror-vdcon:is(.video-container-v1,.playlist-container)) #app {
  width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;
  margin:0!important;padding:0!important;overflow:hidden!important;background:black!important;
}
html.bd-player-early:has(#mirror-vdcon:is(.video-container-v1,.playlist-container)) :is(#biliMainHeader,#bili-header-container:not(:has(#app,#mirror-vdcon)),.bili-header,.fixed-sidenav-storage) {display:none!important}
html.bd-player-early #mirror-vdcon:is(.video-container-v1,.playlist-container) {
  display:grid!important;grid-template-columns:minmax(0,1fr) var(--bd-rail)!important;
  grid-template-rows:minmax(0,1fr)!important;gap:0!important;
  width:100vw!important;max-width:none!important;height:100dvh!important;max-height:none!important;min-width:0!important;
  position:fixed!important;inset:0!important;margin:0!important;padding:0!important;
  box-sizing:border-box!important;background:black!important;
}
html.bd-player-early #mirror-vdcon:is(.video-container-v1,.playlist-container) > :is(.left-container,.playlist-container--left) {
  grid-area:1/1;position:relative!important;inset:auto!important;transform:none!important;
  display:block!important;width:100%!important;height:100%!important;
  margin:0!important;padding:0!important;min-width:0!important;max-width:none!important;background:#000;
}
html.bd-player-early #mirror-vdcon:is(.video-container-v1,.playlist-container) > :is(.left-container,.playlist-container--left) > :is(.video-info-container,.video-toolbar-container,.video-desc-container,.video-tag-container,#commentapp) {
  position:absolute!important;top:0!important;left:0!important;visibility:hidden!important;pointer-events:none!important;
}
html.bd-player-early #mirror-vdcon:is(.video-container-v1,.playlist-container) > :is(.left-container,.playlist-container--left) > .video-toolbar-container {
  top:calc(100% - 1px)!important;
}
html.bd-player-early #mirror-vdcon:is(.video-container-v1,.playlist-container) > :is(.left-container,.playlist-container--left) :is(.player-wrap,#bilibili-player,.bpx-player-container,.bpx-docker,.bpx-player-primary-area,.bpx-player-video-area) {
  width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;
  min-height:0!important;min-width:0!important;padding:0!important;margin:0!important;
  box-sizing:border-box!important;border-radius:0!important;
}
html.bd-player-early #mirror-vdcon:is(.video-container-v1,.playlist-container) > :is(.right-container,.playlist-container--right) {
  display:block!important;grid-area:1/2;width:100%!important;min-width:0!important;height:100%!important;
  position:relative!important;inset:auto!important;margin:0!important;padding:0!important;
  background:var(--bd-panel)!important;color:var(--bd-text);overflow:auto!important;overflow-x:hidden!important;
  box-sizing:border-box!important;font-family:"Ubuntu Sans","Noto Sans CJK SC",system-ui,sans-serif;
}
html.bd-player-early .right-container .right-container-inner,
html.bd-player-early #mirror-vdcon.playlist-container > .playlist-container--right {
  display:flex!important;flex-direction:column;position:static!important;transform:none!important;
  width:100%!important;min-width:0!important;box-sizing:border-box!important;
  padding:0 calc(var(--bd-padding) - 5px) 20px var(--bd-padding)!important;margin:0!important;
}
html.bd-player-early #mirror-vdcon.playlist-container > .playlist-container--right {display:block!important}
html.bd-player-early:is(.bd-fold,.bd-small,.bd-screen) #mirror-vdcon:is(.video-container-v1,.playlist-container) > :is(.right-container,.playlist-container--right) {display:none!important}
html.bd-player-layout {
  --bd-panel:#18191b; --bd-text:#e7e9eb; --bd-muted:#a2a6ab;
  --bd-card:#222426; --bd-pink:#d6507f; --bd-ink:#fb7299;
  --bd-line:rgba(255,255,255,.07); --bd-padding:19px;
  --bd-rail:clamp(318px,27.7vw,380px); --bd-tab-height:50px;
}
html.bd-player-layout[data-bili-desktop-theme="light"] {
  --bd-panel:#fff; --bd-text:#18191c; --bd-muted:#61666d; --bd-card:#f4f5f7;
  --bd-pink:#d34174; --bd-ink:#c43367; --bd-line:rgba(0,0,0,.08);
}
html.bd-player-layout:is(.bd-fold,.bd-small,.bd-screen) {--bd-rail:0px}
html.bd-player-layout,html.bd-player-layout body,html.bd-player-layout #app {
  width:100%!important;height:100%!important; min-width:0!important; min-height:0!important;
  margin:0!important;padding:0!important;overflow:hidden!important;background:black!important;
}
html.bd-player-layout :is(#biliMainHeader,#bili-header-container:not(:has(#app,#mirror-vdcon)),.bili-header,.fixed-sidenav-storage) {display:none!important}
html.bd-player-layout #mirror-vdcon:is(.video-container-v1,.playlist-container) {
  display:grid!important;grid-template-columns:minmax(0,1fr) var(--bd-rail)!important;
  grid-template-rows:minmax(0,1fr)!important;gap:0!important;
  width:100vw!important;max-width:none!important;height:100dvh!important;max-height:none!important;min-width:0!important;
  position:fixed!important;inset:0!important;margin:0!important;padding:0!important;
  box-sizing:border-box!important;background:black!important;
}
html.bd-player-layout #mirror-vdcon > :is(.left-container,.playlist-container--left) {
  grid-area:1/1;position:relative!important;inset:auto!important;transform:none!important;
  display:block!important;width:100%!important;height:100%!important;
  margin:0!important;padding:0!important;min-width:0!important;max-width:none!important;background:#000;
}
html.bd-player-layout :is(.left-container,.playlist-container--left) > :is(.video-info-container,.video-toolbar-container,.video-desc-container,.video-tag-container) {
  position:absolute!important;top:0!important;left:0!important;visibility:hidden!important;pointer-events:none!important;
}
/* Until hydration, leave the toolbar at the bottom edge of the video.
   A top coordinate of zero tells the site's scroll handler to enter mini
   mode, even if the still-unmounted toolbar is hidden. */
html.bd-player-layout #mirror-vdcon :is(.left-container,.playlist-container--left) > .video-toolbar-container {
  top:calc(100% - 1px)!important;
}
html.bd-player-layout:not(.bd-screen) #mirror-vdcon :is(.left-container,.playlist-container--left) :is(.player-wrap,#bilibili-player,.bpx-player-container,.bpx-docker,.bpx-player-primary-area,.bpx-player-video-area) {
  width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;
  min-height:0!important;min-width:0!important;padding:0!important;margin:0!important;
  box-sizing:border-box!important;border-radius:0!important;
}
html.bd-player-layout:not(.bd-screen) #mirror-vdcon .player-wrap {position:relative!important;inset:auto!important}
html.bd-player-layout:not(.bd-screen) .bpx-player-video-wrap video {object-fit:contain!important;background:#000}
html.bd-player-layout #mirror-vdcon > :is(.right-container,.playlist-container--right) {
  display:block!important;grid-area:1/2;width:100%!important;min-width:0!important;height:100%!important;
  position:relative!important;inset:auto!important;margin:0!important;padding:0!important;
  background:var(--bd-panel)!important;color:var(--bd-text);overflow:auto!important;overflow-x:hidden!important;
  overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#85889040 transparent;
  box-sizing:border-box!important;font-family:"Ubuntu Sans","Noto Sans CJK SC",system-ui,sans-serif;
}
html.bd-player-layout:is(.bd-fold,.bd-small,.bd-screen) #mirror-vdcon > :is(.right-container,.playlist-container--right) {display:none!important}
html.bd-player-layout .right-container .right-container-inner {
  display:flex!important;flex-direction:column;position:static!important;transform:none!important;
  width:100%!important;min-width:0!important;min-height:100%;box-sizing:border-box!important;
  padding:0 calc(var(--bd-padding) - 5px) 20px var(--bd-padding)!important;margin:0!important;
}
html.bd-player-layout :is(.right-container-inner,.playlist-container--right) > * {flex-shrink:0}
/* The playlist has no separate inner column. Keep the original list,
   its scrolling viewport, order buttons and next-video events intact. */
html.bd-player-layout #mirror-vdcon.playlist-container > .playlist-container--right {
  padding:0 calc(var(--bd-padding) - 5px) 20px var(--bd-padding)!important;
}
html.bd-player-layout .playlist-container--right > .action-list-container {
  width:100%!important;box-sizing:border-box;background:var(--bd-card)!important;
  --side-padding:12px;border-radius:7px!important;margin:0!important;
}
html.bd-player-layout .action-list-header .header-left {min-width:0;flex:1;overflow:hidden}
html.bd-player-layout .action-list-header .list-title {max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
html.bd-player-layout .action-list-header :is(.list-count,.list-tool-btn) {flex:none}
html.bd-player-layout .playlist-container--right .action-list-body .action-list {max-height:min(360px,43vh)}
html.bd-player-layout .playlist-container--right .action-list-item .info {min-width:0}
html.bd-player-layout .playlist-container--right .recommend-list-container {width:100%!important}
html.bd-player-layout.bd-pre-hydrate .right-container .right-container-inner,
html.bd-player-layout.bd-pre-hydrate #mirror-vdcon.playlist-container > .playlist-container--right {
  padding-top:var(--bd-tab-height)!important;
}
html.bd-player-layout.bd-pre-hydrate :is(.right-container-inner,.playlist-container--right) > .up-panel-container {
  margin-bottom:var(--bd-pre-h,158px)!important;
}
html.bd-player-layout .bd-pre-tabs {
  display:flex;align-items:center;gap:32px;height:var(--bd-tab-height);
  position:fixed;top:0;right:0;width:var(--bd-rail);z-index:32;
  padding-left:var(--bd-padding);box-sizing:border-box;
  border-bottom:1px solid var(--bd-line);background:var(--bd-panel);
  font-family:"Ubuntu Sans","Noto Sans CJK SC",system-ui,sans-serif;
  pointer-events:auto;
}
html.bd-player-layout .bd-pre-tab {
  position:relative;display:inline-flex;align-items:center;gap:5px;cursor:pointer;background:none;
  color:var(--bd-text);height:100%;border:0;padding:0;font:500 16px/22px "Noto Sans CJK SC",system-ui,sans-serif;
}
html.bd-player-layout .bd-pre-tab:is(:hover,.active) {color:var(--bd-ink)}
html.bd-player-layout .bd-pre-tab.active::after {
  content:"";position:absolute;bottom:0;left:6px;width:20px;height:3px;border-radius:3px;background:var(--bd-pink);
}
html.bd-player-layout .bd-pre-clip {
  position:fixed;top:var(--bd-tab-height);bottom:0;right:0;width:var(--bd-rail);
  overflow:hidden;pointer-events:none;z-index:25;box-sizing:border-box;
  font-family:"Ubuntu Sans","Noto Sans CJK SC",system-ui,sans-serif;
}
html.bd-player-layout .bd-pre-body {
  position:absolute;left:0;right:0;top:0;display:flow-root;box-sizing:border-box;
  padding:0 calc(var(--bd-padding) - 5px) 0 var(--bd-padding);
  background:var(--bd-panel);color:var(--bd-text);
}
html.bd-player-layout .bd-pre-summary {margin:4px 0 0;color:var(--bd-text)}
html.bd-player-layout .bd-pre-title {
  margin:0;padding:0;min-width:0;overflow:hidden;font:500 16px/23px "Noto Sans CJK SC",system-ui,sans-serif;
  display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere;
}
html.bd-player-layout .bd-pre-expand {
  border:none;flex:none;color:var(--bd-muted);background:none;font:400 13px/23px "Noto Sans CJK SC",sans-serif;
  display:inline-flex;align-items:center;gap:6px;padding:0 1px;
}
html.bd-player-layout .bd-pre-expand::after {content:"";width:6px;height:6px;transform:rotate(45deg);border:solid currentColor;border-width:0 1.5px 1.5px 0;margin:-3px 2px 0 0}
html.bd-player-layout .bd-pre-toolbar {
  display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0;
  box-sizing:border-box;width:100%;height:91px;padding:10px 0 15px;margin:0 0 7px;
  color:var(--bd-text);
}
html.bd-player-layout .bd-pre-tool {
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  width:100%;min-width:0;height:56px;gap:6px;color:var(--bd-text);
}
html.bd-player-layout .bd-pre-tool svg {width:24px;height:24px;flex:none;color:var(--bd-text)}
html.bd-player-layout .bd-pre-tool svg[data-fallback] {fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
html.bd-player-layout .bd-pre-tool span {font-size:12px;line-height:16px;white-space:nowrap;color:var(--bd-muted)}
html.bd-player-layout:is(.bd-fold,.bd-small,.bd-screen) :is(.bd-pre-tabs,.bd-pre-clip) {display:none!important}
html.bd-player-layout .bd-player-tabs {
  display:flex;align-items:center;gap:32px;height:var(--bd-tab-height);position:sticky;top:0;z-index:30;
  margin:0 calc(5px - var(--bd-padding)) 0 calc(-1 * var(--bd-padding));padding-left:var(--bd-padding);
  box-sizing:border-box;border-bottom:1px solid var(--bd-line);background:var(--bd-panel);
}
html.bd-player-layout .bd-player-tab {
  position:relative;display:inline-flex;align-items:center;gap:5px;cursor:pointer;background:none;
  color:var(--bd-text);height:100%;border:0;padding:0;font:500 16px/22px "Noto Sans CJK SC",system-ui,sans-serif;
}
html.bd-player-layout .bd-player-tab small {font:400 12px/18px system-ui;color:var(--bd-muted)}
html.bd-player-layout .bd-player-tab:is(:hover,.active),html.bd-player-layout .bd-expand:hover {color:var(--bd-ink)}
html.bd-player-layout .bd-player-tab.active::after {
  content:"";position:absolute;bottom:0;left:6px;width:20px;height:3px;border-radius:3px;background:var(--bd-pink);
}
html.bd-player-layout :is(.right-container-inner,.playlist-container--right) .up-panel-container {width:100%!important; margin:0!important;padding:0!important;}
html.bd-player-layout :is(.right-container-inner,.playlist-container--right) .up-info-container {
  height:74px!important;padding:0!important;margin:0!important;display:flex!important;align-items:center!important;
}
html.bd-player-layout .up-panel-container :is(.up-info--left,.up-avatar-wrap,.up-avatar,.bili-avatar) {
  width:44px!important;height:44px!important;flex:none!important;
}
html.bd-player-layout .up-panel-container .up-info--right {
  display:flex!important;flex:1;min-width:0;align-items:center;justify-content:space-between;gap:8px;
  margin:0 0 0 11px!important;padding:0!important;height:auto!important;
}
html.bd-player-layout .up-panel-container .up-info__detail {flex:1;min-width:0;overflow:hidden}
html.bd-player-layout .up-panel-container .up-detail {width:100%!important;min-width:0}
html.bd-player-layout .up-panel-container .up-name {color:var(--bd-text)!important;font-size:14px!important;font-weight:500}
html.bd-player-layout .up-panel-container .up-description {
  font-size:12px!important;color:var(--bd-muted)!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
}
html.bd-player-layout .up-panel-container .up-info__btn-panel {margin:0!important;width:auto!important;flex:none!important}
html.bd-player-layout .up-panel-container .upinfo-btn-panel {margin:0!important;width:auto!important}
html.bd-player-layout .up-panel-container .default-btn.follow-btn {
  margin:0!important;width:92px!important;flex:none!important;border-radius:6px!important;
  height:31px!important;line-height:30px!important; font-size:13px!important;
}
html.bd-player-layout .up-panel-container .default-btn.follow-btn.not-follow {background:var(--bd-pink)!important;color:white!important}
html.bd-player-layout .up-panel-container .follow-btn-inner {white-space:nowrap;font-size:12px!important;}
html.bd-player-layout .up-panel-container .new-charge-btn,html.bd-player-layout :is(.right-container-inner,.playlist-container--right):not([data-details=open]) .up-panel-container .send-msg {display:none!important}
html.bd-player-layout .bd-summary {margin:4px 0 0;color:var(--bd-text)}
html.bd-player-layout .bd-heading {display:flex;align-items:flex-start;gap:10px;justify-content:space-between}
html.bd-player-layout .bd-title {
  margin:0;padding:0;min-width:0;overflow:hidden;font:500 16px/23px "Noto Sans CJK SC",system-ui,sans-serif;
  display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere;
}
html.bd-player-layout .bd-expand {
  border:none;flex:none;color:var(--bd-muted);background:none;font:400 13px/23px "Noto Sans CJK SC",sans-serif;
  cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:0 1px;
}
html.bd-player-layout .bd-expand::after {content:"";width:6px;height:6px;transform:rotate(45deg);border:solid currentColor;border-width:0 1.5px 1.5px 0;margin:-3px 2px 0 0}
html.bd-player-layout .bd-expand[aria-expanded=true]::after {transform:rotate(225deg);margin-top:4px}
html.bd-player-layout .bd-meta {display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:5px;color:var(--bd-muted);font:400 12px/18px system-ui,sans-serif}
html.bd-player-layout .bd-meta span {display:inline-flex;align-items:center;gap:3px;white-space:nowrap}
html.bd-player-layout .bd-meta span[hidden] {display:none!important}
html.bd-player-layout .bd-meta svg {height:14px;width:14px;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round;fill:none}
html.bd-player-layout :is(.right-container-inner,.playlist-container--right)[data-details=open] .bd-title {-webkit-line-clamp:unset}
html.bd-player-layout :is(.right-container-inner,.playlist-container--right):not([data-details=open]) > .video-desc-container {display:none!important}
html.bd-player-layout :is(.right-container-inner,.playlist-container--right) > .video-desc-container {
  width:100%!important;margin:10px 0 12px!important;background:transparent!important;
  font-size:13px!important;line-height:1.65!important;color:var(--bd-muted)!important;
}
html.bd-player-layout :is(.right-container-inner,.playlist-container--right) .video-desc-container :is(.basic-desc-info,.desc-info-text) {width:100%!important;overflow-wrap:anywhere;color:inherit!important}
html.bd-player-layout :is(.right-container-inner,.playlist-container--right) > .video-toolbar-container {
  position:relative!important;box-sizing:border-box!important;width:100%!important;height:91px!important;
  padding:10px 0 15px!important;margin:0 0 7px!important;border:0!important;
}
html.bd-player-layout :is(.right-container-inner,.playlist-container--right) .video-toolbar-left {width:100%!important}
html.bd-player-layout :is(.right-container-inner,.playlist-container--right) .video-toolbar-left-main {
  display:grid!important;width:100%!important;grid-template-columns:repeat(4,minmax(0,1fr));gap:0!important;
}
html.bd-player-layout :is(.right-container-inner,.playlist-container--right) :is(.toolbar-left-item-wrap,.video-toolbar-left-item,.video-share-wrap > span,#share-btn-outer) {
  display:flex!important;flex-direction:column;align-items:center;justify-content:center;
  width:100%!important;min-width:0!important;height:56px!important;gap:6px;margin:0!important;padding:0!important;
}
html.bd-player-layout .video-toolbar-left-item .video-toolbar-item-icon {width:24px!important;height:24px!important;flex:none!important;margin:0!important}
html.bd-player-layout .video-toolbar-left-item .video-toolbar-item-text {
  margin:0!important;padding:0!important;font-size:12px!important;line-height:16px!important;height:auto!important;
}
html.bd-player-layout :is(.right-container-inner,.playlist-container--right) #share-btn-outer .video-share-info {
  display:block!important;width:auto!important;min-width:40px;text-align:center;min-height:16px;overflow:visible!important;
}
html.bd-player-layout .video-share-info .video-share-info-text {
  display:block!important;position:static!important;width:100%!important;float:none!important;
  text-align:center!important;line-height:16px!important;transform:none!important;margin:0!important;
}
html.bd-player-layout .video-share-info:empty::before {content:"分享"}
html.bd-player-layout .video-toolbar-left-item:not(.on,.active,:hover) .video-toolbar-item-icon {color:var(--bd-text)}
html.bd-player-layout :is(.right-container-inner,.playlist-container--right) .video-toolbar-right {position:absolute!important;right:-8px;top:29px;transform:scale(.86);margin:0!important}
html.bd-player-layout :is(.right-container,.playlist-container--right) :is(.recommend-list-v1,.video-page-card-small,.card-box,.up-panel-container,.up-info-container) {background:transparent!important}
html.bd-player-layout :is(.right-container,.playlist-container--right) :is(.video-pod,.base-video-sections-v1) {border:0!important;background:var(--bd-card)!important;border-radius:7px!important;overflow:hidden}
html.bd-player-layout :is(.right-container,.playlist-container--right) .video-pod :is(.header-top .left,.video-pod__item) {color:var(--bd-text)!important}
html.bd-player-layout :is(.right-container,.playlist-container--right) .video-pod .video-pod__item.playing,html.bd-player-layout :is(.right-container,.playlist-container--right) .video-pod .video-pod__item:hover {color:var(--bd-ink)!important}
html.bd-player-layout :is(.right-container,.playlist-container--right) .video-pod :is(.header-bottom,.video-pod__login) {color:var(--bd-muted)!important}
html.bd-player-layout :is(.right-container,.playlist-container--right) .video-pod .subscribe-btn {
  border-color:color-mix(in srgb,var(--bd-ink) 62%,transparent)!important;color:var(--bd-ink)!important;
  border-radius:5px!important;font-size:12px!important;
}
html.bd-player-layout :is(.right-container,.playlist-container--right) .video-pod .subscribe-btn:hover {background:var(--bd-pink)!important;color:white!important}
html.bd-player-layout :is(.right-container,.playlist-container--right) .recommend-list-v1 {margin-top:19px!important;padding-top:0!important;border-top:1px solid var(--bd-line)}
html.bd-player-layout :is(.right-container,.playlist-container--right) .video-page-card-small {margin-bottom:16px!important}
html.bd-player-layout :is(.right-container,.playlist-container--right) .video-page-card-small .title {font-size:14px!important;color:var(--bd-text)!important;line-height:19px!important;font-weight:500!important}
html.bd-player-layout :is(.right-container,.playlist-container--right) .video-page-card-small:hover .title {color:var(--bd-ink)!important}
html.bd-player-layout :is(.right-container,.playlist-container--right) .video-page-card-small .pic {border-radius:6px!important}
html.bd-player-layout :is(.right-container,.playlist-container--right) .video-page-card-small :is(.upname,.playinfo) {color:var(--bd-muted)!important;font-size:12px!important}
html.bd-player-layout :is(.right-container-inner,.playlist-container--right)[data-bd-tab=comments] > :not(.bd-player-tabs) {display:none!important}
html.bd-player-layout :is(.left-container,.playlist-container--left) > #commentapp {
  position:absolute!important;top:0!important;left:0!important;width:var(--bd-rail)!important;height:154px!important;
  overflow:hidden!important;opacity:0!important;pointer-events:none!important;
}
html.bd-player-layout[data-bd-tab=comments]:not(.bd-fold,.bd-small,.bd-screen) :is(.left-container,.playlist-container--left) > #commentapp {
  position:fixed!important;top:var(--bd-tab-height)!important;bottom:0!important;left:auto!important;right:0!important;
  height:auto!important;min-width:0!important;padding:0 12px 25px!important;box-sizing:border-box!important;
  overflow-y:auto!important;overscroll-behavior:contain;background:var(--bd-panel)!important;color:var(--bd-text);
  z-index:22;opacity:1!important;pointer-events:auto!important;
}
html.bd-player-layout .bd-fold-toggle {
  position:fixed;right:var(--bd-rail);top:50%;transform:translateY(-50%);width:27px;height:52px;
  display:grid;place-items:center;background:#10111499;color:white;z-index:35;
  border:0;border-radius:6px 0 0 6px;cursor:pointer;
}
html.bd-player-layout .bd-fold-toggle:hover {background:#101114db}
html.bd-player-layout .bd-fold-toggle::before {content:"";width:8px;height:8px;border:solid currentColor;border-width:2px 2px 0 0;transform:rotate(45deg);margin-left:-3px}
html.bd-fold .bd-fold-toggle::before {transform:rotate(225deg);margin-left:3px}
html.bd-player-layout:is(.bd-small,.bd-screen) .bd-fold-toggle {display:none}
/* Use the player's live controls and the official send box. The centre slot
   is measured, so an extra quality selector can't cover the input. */
html.bd-player-layout:not(.bd-screen) .bpx-player-primary-area {position:relative!important;background:#000}
html.bd-player-layout:not(.bd-screen) .bpx-player-control-wrap {
  bottom:12px!important;
}
html.bd-player-layout:not(.bd-screen) .bpx-player-container:is(.bpx-state-paused,:has(.bpx-player-sending-area:hover,.bpx-player-sending-area:focus-within))
  :is(.bpx-player-control-wrap,.bpx-player-control-entity,.bpx-player-control-bottom,.bpx-player-control-top,.bpx-player-control-mask) {
  opacity:1!important;visibility:visible!important;transform:none!important;
}
html.bd-player-layout:not(.bd-screen) .bpx-player-container[data-ctrl-hidden=true]:not(.bpx-state-paused) .bpx-player-sending-area:not(:focus-within,:hover) {
  opacity:0!important;visibility:hidden!important;pointer-events:none!important;
}
html.bd-player-layout:not(.bd-screen) .bpx-player-control-mask {bottom:-12px!important}
html.bd-player-layout:not(.bd-screen) .bpx-player-control-bottom {height:46px!important;align-items:center!important}
html.bd-player-layout:not(.bd-screen) .bpx-player-control-mask {height:112px!important;background:linear-gradient(transparent,rgba(0,0,0,.84))!important}
html.bd-player-layout:not(.bd-screen) :is(.bpx-player-shadow-progress-area,.bpx-player-ctrl-wide,.bpx-player-ctrl-pip,.bpx-player-video-info,.bpx-player-dm-hint) {display:none!important}
html.bd-player-layout:not(.bd-screen) .bpx-player-container {
  --bpx-primary-color:#fb7299; --bpx-color-primary:#fb7299; --bpx-theme-color:#fb7299;
}
html.bd-player-layout:not(.bd-screen) :is(.bpx-player-progress-played,.bpx-player-dm-btn-send) {background:#ef6791!important}
html.bd-player-layout:not(.bd-screen) .bpx-player-sending-area {
  position:absolute!important;left:var(--bd-send-left,180px)!important;
  bottom:19px!important;width:var(--bd-send-width,calc(100% - 480px))!important;
  min-width:0!important;height:32px!important;z-index:76;background:transparent!important;
  border:none!important;box-shadow:none!important;transition:opacity .18s,visibility .18s;
}
html.bd-player-layout:not(.bd-screen) .bpx-player-sending-bar {
  background:transparent!important;padding:0!important;width:100%!important;height:32px!important;border:none!important;
}
html.bd-player-layout:not(.bd-screen) .bpx-player-dm-root {width:100%!important;height:32px!important;min-width:0!important;gap:9px}
html.bd-player-layout:not(.bd-screen) .bpx-player-dm-root > :is(.bpx-player-dm-switch,.bpx-player-dm-setting) {
  margin:0!important;flex-shrink:0;color:white!important;--bpx-auxiliary-color:#eee;
}
html.bd-player-layout:not(.bd-screen) .bpx-player-video-inputbar {
  margin:0!important;min-width:0!important;background:rgba(100,100,100,.75)!important;border-radius:5px!important;
  border:0!important;flex:1!important;height:31px!important;
}
html.bd-player-layout:not(.bd-screen) .bpx-player-video-inputbar-wrap {
  min-width:0!important;border:0!important;background:transparent!important;
}
html.bd-player-layout:not(.bd-screen) .bpx-player-dm-wrap {white-space:nowrap;color:#ddd!important}
html.bd-player-layout:not(.bd-screen) .bpx-player-dm-wrap a {color:white!important}
html.bd-player-layout:not(.bd-screen) .bpx-player-video-inputbar :is(input,textarea) {background:transparent!important;color:white!important}
html.bd-player-layout:not(.bd-screen) #bilibili-player .bpx-player-dm-root .bpx-player-dm-btn-send.bui-disabled {
  color:#fff9!important;background:#94465f!important;cursor:default;
}
html.bd-player-layout:not(.bd-screen) .bpx-player-sending-area[data-compact="true"] .bpx-player-video-inputbar {display:none!important}
html.bd-player-layout:not(.bd-screen) .bpx-player-sending-area[data-narrow="true"] {display:none!important}
@media(max-width:1150px) {
  html.bd-player-layout {--bd-padding:14px}
  html.bd-player-layout .bd-meta {gap:7px;font-size:11px}
  html.bd-player-layout .up-panel-container .default-btn.follow-btn {width:83px!important}
  html.bd-player-layout :is(.right-container,.playlist-container--right) .video-page-card-small .pic-box {width:118px!important;flex:none!important}
  html.bd-player-layout :is(.right-container,.playlist-container--right) .video-page-card-small .pic {width:118px!important;height:68px!important}
  html.bd-player-layout :is(.right-container,.playlist-container--right) .video-page-card-small .info {min-width:0!important;flex:1!important}
}
@media(max-width:595px) {
  html.bd-player-layout:not(.bd-screen) :is(.bpx-player-ctrl-next,.bpx-player-ctrl-subtitle,.bpx-player-ctrl-web) {display:none!important}
  html.bd-player-layout:not(.bd-screen) .bpx-player-ctrl-btn {margin:0!important}
}
/* Site side rails can ignore pointer input outside the original sticky blocks. */
html.bd-player-layout #mirror-vdcon > :is(.right-container,.playlist-container--right),
html.bd-player-layout :is(.right-container,.playlist-container--right) :is(.right-container-inner,.playlist-container--right),
html.bd-player-layout :is(.right-container-inner,.playlist-container--right) :is(.bd-player-tabs,.bd-player-tab,.bd-summary,.bd-expand) {
  pointer-events:auto!important;
}
html.bd-player-layout :is(.right-container,.playlist-container--right) .bd-player-tab, html.bd-player-layout .bd-expand {touch-action:manipulation}
html.bd-player-layout:not(.bd-screen) .bpx-player-container .bpx-player-toast-wrap {translate:0 -14px}

html.bd-player-layout:not(.bd-screen) :is(.bpx-player-sending-area,.bpx-player-sending-bar,.bpx-player-dm-root)::before,
html.bd-player-layout:not(.bd-screen) :is(.bpx-player-sending-area,.bpx-player-sending-bar,.bpx-player-dm-root)::after {display:none!important}
html.bd-player-layout:not(.bd-screen) #bilibili-player .bpx-player-dm-btn-send > .bui-area {
  background:transparent!important;color:inherit!important;font-size:13px!important;
}
html.bd-player-layout:not(.bd-screen) .bpx-player-dm-btn-send:not(.bui-disabled) {color:#fff!important}
html.bd-player-layout:not(.bd-screen) .bpx-player-dm-btn-send:not(.bui-disabled):hover {filter:brightness(1.12)}
html.bd-player-layout .bd-player-tab:focus-visible, html.bd-player-layout .bd-expand:focus-visible, html.bd-player-layout .bd-fold-toggle:focus-visible {
  outline:2px solid var(--bd-ink);outline-offset:-2px;
}

`;

function setStyleBlock(id, cssText, enabled) {
  const root = document.head || document.documentElement;
  if (!root) return;
  let el = document.getElementById(id);
  if (enabled) {
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      root.appendChild(el);
    }
    if (el.textContent !== cssText) el.textContent = cssText;
  } else if (el) {
    el.remove();
  }
}

function syncThemeClass() {
  const docEl = document.documentElement;
  if (!docEl) return;
  const targetTheme = prefs.dark ? 'dark' : 'light';
  if (docEl.getAttribute('data-bili-desktop-theme') !== targetTheme) {
    docEl.setAttribute('data-bili-desktop-theme', targetTheme);
  }
  if (prefs.dark) {
    if (!docEl.classList.contains('bili_dark')) docEl.classList.add('bili_dark');
  } else {
    if (docEl.classList.contains('bili_dark')) docEl.classList.remove('bili_dark');
  }
  // The main process sets the shared domain cookie before navigation.
  // 若页面已加载 B 站官方 bili-theme/dark.css 或 light.css，动态切换链接实现无刷新即时变色
  try {
    const links = document.querySelectorAll('link[rel="stylesheet"][href*="bili-theme/"]');
    for (const link of links) {
      const href = link.getAttribute('href') || '';
      if (prefs.dark && href.includes('light.css')) {
        link.setAttribute('href', href.replace('light.css', 'dark.css'));
      } else if (!prefs.dark && href.includes('dark.css')) {
        link.setAttribute('href', href.replace('dark.css', 'light.css'));
      }
    }
  } catch {
    // 忽略
  }
}

function syncFloatRefreshButton() {
  if (!document.body) return;
  const existing = document.getElementById(REFRESH_BTN_ID);
  const shouldShow = !prefs.isPlayer && location.hostname !== 'passport.bilibili.com';
  if (!shouldShow) {
    if (existing) existing.remove();
    return;
  }
  if (existing) return;

  const btn = document.createElement('button');
  btn.id = REFRESH_BTN_ID;
  btn.type = 'button';
  btn.title = '刷新当前页面 (F5)';
  btn.setAttribute('aria-label', '刷新当前页面');
  btn.innerHTML =
    '<svg viewBox="0 0 20 20"><path d="M16 10a6 6 0 1 1-1.7-4.2M16 4v3.6h-3.6"/></svg>';
  btn.addEventListener('click', () => ipcRenderer.send('bili:reload-self'));
  document.body.appendChild(btn);
}

function isPlayerVideoPage() {
  if (!prefs.isPlayer) return false;
  try {
    const url = new URL(location.href);
    const host = url.hostname.toLowerCase();
    if (host !== 'www.bilibili.com' && host !== 'bilibili.com') return false;
    const route = url.pathname.replace(
      /^\/[a-z]{2,3}(?:-[a-z]{4})?(?:-(?:[a-z]{2}|[0-9]{3}))?(?=\/)/i,
      ''
    );
    return /^\/(?:video\/(?:BV[\da-z]+|av\d+)|list\/[^/]+|medialist\/play\/[^/]+)(?:\/|$)/i.test(route);
  } catch {
    return false;
  }
}

let folded = false;
let lastVideo = '';
let introScroll = 0;
let layoutReady = false;
let layoutFrame = 0;
let resizeWatch;
let observedPlayer;
let observedSlot;
let screenWatch;
let earlyWatch = null;
let preScrollTarget = null;
let preScrollHandler = null;
let preRequestedTab = '';
const movedNodes = new Map();
const PRE_TOOL_LABELS = ['点赞', '投币', '收藏', '分享'];
const PRE_TOOL_FALLBACK_SVGS = [
  '<svg data-fallback viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h4m0 11V10m0 11h7.6a2 2 0 0 0 2-1.7l1.2-7A2 2 0 0 0 17.8 10H14V6a3 3 0 0 0-3-3l-2 7"/></svg>',
  '<svg data-fallback viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9 9h6M12 9v7"/></svg>',
  '<svg data-fallback viewBox="0 0 24 24"><path d="m12 3.5 2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9z"/></svg>',
  '<svg data-fallback viewBox="0 0 24 24"><path d="M15 5l6 6-6 6M21 11H9a6 6 0 0 0-6 6v2"/></svg>',
];

function clearPreHydrateOverlay() {
  if (preScrollTarget && preScrollHandler) {
    preScrollTarget.removeEventListener('scroll', preScrollHandler);
  }
  preScrollTarget = null;
  preScrollHandler = null;
  document.documentElement?.classList.remove('bd-pre-hydrate');
  document.documentElement?.style.removeProperty('--bd-pre-h');
  document.querySelectorAll('.bd-pre-tabs,.bd-pre-clip').forEach((n) => n.remove());
}

function ensureFoldToggle() {
  if (!document.body) return;
  let toggle = document.body.querySelector(':scope > .bd-fold-toggle');
  if (!toggle) {
    document.querySelectorAll('.bd-fold-toggle').forEach((n) => n.remove());
    toggle = document.createElement('button');
    toggle.className = 'bd-fold-toggle';
    toggle.type = 'button';
    toggle.onclick = () => { folded = !folded; applyPlayerVideoLayout(); };
    document.body.append(toggle);
  }
  const label = folded ? '展开侧栏' : '收起侧栏';
  setAttr(toggle, 'aria-label', label);
  setAttr(toggle, 'title', label);
  setAttr(toggle, 'aria-expanded', String(!folded));
}

function syncPreHydrateOverlay(left, right, inner) {
  const root = document.documentElement;
  if (!root || !document.body) return;
  root.classList.add('bd-pre-hydrate');

  let preTabs = document.body.querySelector(':scope > .bd-pre-tabs');
  if (!preTabs) {
    preTabs = document.createElement('div');
    preTabs.className = 'bd-pre-tabs';
    preTabs.innerHTML =
      '<button type="button" class="bd-pre-tab active" data-tab="intro">简介</button>' +
      '<button type="button" class="bd-pre-tab" data-tab="comments">评论</button>';
    preTabs.onclick = (event) => {
      const btn = event.target.closest('.bd-pre-tab');
      if (!btn) return;
      preRequestedTab = btn.dataset.tab === 'comments' ? 'comments' : 'intro';
      for (const b of preTabs.querySelectorAll('.bd-pre-tab')) {
        b.classList.toggle('active', b.dataset.tab === preRequestedTab);
      }
    };
    document.body.append(preTabs);
  }

  let clip = document.body.querySelector(':scope > .bd-pre-clip');
  if (!clip) {
    clip = document.createElement('div');
    clip.className = 'bd-pre-clip';
    clip.innerHTML = `
      <div class="bd-pre-body">
        <section class="bd-pre-summary">
          <div class="bd-heading"><div class="bd-pre-title"></div><span class="bd-pre-expand">展开</span></div>
          <div class="bd-meta">
            <span title="播放"><svg viewBox="0 0 20 20"><rect x="2" y="4" width="16" height="12" rx="3"/><path fill="currentColor" stroke="none" d="M8 7l5 3-5 3z"/></svg><bdi></bdi></span>
            <span title="弹幕"><svg viewBox="0 0 20 20"><rect x="2" y="4" width="16" height="12" rx="3"/><path d="M5 8h4m3 0h3m-9 4h3m3 0h2"/></svg><bdi></bdi></span>
            <span title="发布时间"><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7"/><path d="M10 6v4l3 2"/></svg><bdi></bdi></span>
          </div>
        </section>
        <div class="bd-pre-toolbar">
          <div class="bd-pre-tool">${PRE_TOOL_FALLBACK_SVGS[0]}<span>点赞</span></div>
          <div class="bd-pre-tool">${PRE_TOOL_FALLBACK_SVGS[1]}<span>投币</span></div>
          <div class="bd-pre-tool">${PRE_TOOL_FALLBACK_SVGS[2]}<span>收藏</span></div>
          <div class="bd-pre-tool">${PRE_TOOL_FALLBACK_SVGS[3]}<span>分享</span></div>
        </div>
      </div>`;
    document.body.append(clip);
  }

  const read = (sel) => left.querySelector(sel)?.textContent.trim() || '';
  const title = read('h1.video-title') || document.title.replace(/_哔哩哔哩.*$/, '').trim() || '正在加载…';
  setText(clip.querySelector('.bd-pre-title'), title);
  const fields = ['.view-text', '.dm-text', '.pubdate-ip-text'];
  clip.querySelectorAll('.bd-meta bdi').forEach((node, i) => {
    const val = read('.video-info-meta ' + fields[i]);
    setText(node, val);
    if (node.parentElement.hidden !== !val) node.parentElement.hidden = !val;
  });

  // Read-only clone of SSR toolbar icons & counts (never mutates #app).
  const srcItems = left.querySelectorAll(':scope > .video-toolbar-container .video-toolbar-left-item');
  const destTools = clip.querySelectorAll('.bd-pre-tool');
  destTools.forEach((slot, i) => {
    const src = srcItems[i];
    if (!src) return;
    const srcSvg = src.querySelector('svg.video-toolbar-item-icon, svg');
    if (srcSvg && slot.dataset.iconCloned !== '1') {
      const clone = srcSvg.cloneNode(true);
      clone.removeAttribute('id');
      clone.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
      const curSvg = slot.querySelector('svg');
      if (curSvg) curSvg.replaceWith(clone);
      slot.dataset.iconCloned = '1';
    }
    const rawTxt = (
      src.querySelector('.video-toolbar-item-text, .video-share-info-text, .video-share-info')?.textContent || ''
    ).trim();
    setText(slot.querySelector('span'), rawTxt || PRE_TOOL_LABELS[i]);
  });

  const body = clip.querySelector('.bd-pre-body');
  const syncGeometry = () => {
    if (!right.isConnected || !clip.isConnected) return;
    const rr = right.getBoundingClientRect();
    const contentW = right.clientWidth || Math.round(rr.width);
    if (contentW > 0) {
      const leftPx = rr.left + 'px';
      const widthPx = contentW + 'px';
      if (preTabs.style.left !== leftPx) preTabs.style.left = leftPx;
      if (preTabs.style.width !== widthPx) preTabs.style.width = widthPx;
      if (preTabs.style.right !== 'auto') preTabs.style.right = 'auto';
      if (clip.style.left !== leftPx) clip.style.left = leftPx;
      if (clip.style.width !== widthPx) clip.style.width = widthPx;
      if (clip.style.right !== 'auto') clip.style.right = 'auto';
    }
    const bodyH = Math.ceil(body.getBoundingClientRect().height);
    if (bodyH > 60) {
      const hStr = bodyH + 'px';
      if (root.style.getPropertyValue('--bd-pre-h') !== hStr) {
        root.style.setProperty('--bd-pre-h', hStr);
      }
    }
    const up = inner.querySelector(':scope > .up-panel-container');
    const tabH = preTabs.getBoundingClientRect().height || 50;
    const topOffset = up ? up.getBoundingClientRect().bottom - tabH : -right.scrollTop;
    body.style.transform = `translateY(${Math.round(topOffset * 2) / 2}px)`;
  };

  if (preScrollTarget !== right) {
    if (preScrollTarget && preScrollHandler) preScrollTarget.removeEventListener('scroll', preScrollHandler);
    preScrollTarget = right;
    preScrollHandler = syncGeometry;
    right.addEventListener('scroll', preScrollHandler, { passive: true });
  }
  syncGeometry();
}
function stopEarlyPlayerWatch() {
  earlyWatch?.disconnect();
  earlyWatch = null;
}
function startEarlyPlayerWatch() {
  const root = document.documentElement;
  if (!root || !isPlayerVideoPage() || root.classList.contains('bd-player-layout')) return;
  setStyleBlock(STYLE_PLAYER_ID, PLAYER_CSS, true);
  root.classList.add('bd-player-early');
  root.classList.toggle('bd-small', innerWidth < 900);
  root.classList.toggle('bd-fold', folded);
  if (earlyWatch) return;
  const check = () => {
    if (!isPlayerVideoPage()) {
      stopEarlyPlayerWatch();
      root.classList.remove('bd-player-early');
      return;
    }
    const page = document.querySelector('#mirror-vdcon:is(.video-container-v1,.playlist-container)');
    const left = page && page.querySelector(':scope > :is(.left-container,.playlist-container--left)');
    const right = page && page.querySelector(':scope > :is(.right-container,.playlist-container--right)');
    if (!left || !right || !left.querySelector('.player-wrap')) return;
    stopEarlyPlayerWatch();
    applyPlayerVideoLayout();
    watchLayoutParts();
  };
  earlyWatch = new MutationObserver(check);
  earlyWatch.observe(root, { childList: true, subtree: true });
  check();
}
function setText(el, value) {
  if (el && el.textContent !== value) el.textContent = value;
}
function setAttr(el, name, value) {
  if (el && el.getAttribute(name) !== value) el.setAttribute(name, value);
}
// Bilibili renders comments in open shadow roots. Reuse CSS sheets across
// threads, including the native reply / sorting controls and their handlers.
const commentSheets = new Map();
function fitComments(root) {
  if (!root || playerTab !== 'comments') return;
  function add(host, tag, css) {
    const shadow = host?.shadowRoot;
    if (!shadow) return;
    let sheet = commentSheets.get(tag);
    if (!sheet) {
      sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      commentSheets.set(tag, sheet);
    }
    if (!shadow.adoptedStyleSheets.includes(sheet)) shadow.adoptedStyleSheets.push(sheet);
    return shadow;
  }
  add(root.querySelector('bili-comments-header-renderer'),'head',`
    :host-context(.bd-player-layout) #title {display:none!important}
    :host-context(.bd-player-layout) #navbar {height:42px!important;margin:0!important}
    :host-context(.bd-player-layout) #sort-actions {margin:0!important}
    :host-context(.bd-player-layout) #user-avatar {display:none!important}
    :host-context(.bd-player-layout) #edit {margin-left:0!important}
  `);
  const buttons = (item) => add(item?.querySelector('bili-comment-action-buttons-renderer'),'actions',`
    :host-context(.bd-player-layout) {display:flex!important;align-items:center;gap:6px;flex-wrap:wrap}
    :host-context(.bd-player-layout) :is(#pubdate,#like,#dislike,#reply,#more,button) {
      white-space:nowrap!important;margin:0!important;font-size:11px!important;flex-shrink:0!important;
    }
    :host-context(.bd-player-layout) #pubdate {margin-right:auto!important}
    :host-context(.bd-player-layout) button {padding-inline:1px!important}
  `);
  for (const thread of root.querySelectorAll('bili-comment-thread-renderer')) {
    const inner = thread.shadowRoot;
    if (!inner) continue;
    const top = inner.querySelector('bili-comment-renderer');
    buttons(top?.shadowRoot);
    const replies = inner.querySelector('bili-comment-replies-renderer')?.shadowRoot;
    if (replies) for (const item of replies.querySelectorAll('bili-comment-reply-renderer')) buttons(item.shadowRoot);
  }
}

function setPlayerTab(tab) {
  const right = document.querySelector('#mirror-vdcon > :is(.right-container,.playlist-container--right)');
  const inner = right?.querySelector('.right-container-inner') || right;
  if (!inner || !right) return;
  const prev = playerTab;
  playerTab = tab === 'comments' ? 'comments' : 'intro';
  if (prev !== playerTab && prev === 'intro') introScroll = right.scrollTop;
  setAttr(inner, 'data-bd-tab', playerTab);
  setAttr(document.documentElement, 'data-bd-tab', playerTab);
  for (const button of inner.querySelectorAll('.bd-player-tab')) {
    const active = button.dataset.tab === playerTab;
    button.classList.toggle('active', active);
    setAttr(button, 'aria-selected', String(active));
  }
  const pageComments = document.querySelector('#commentapp');
  if (pageComments) {
    const hide = playerTab !== 'comments' || document.documentElement.matches('.bd-fold,.bd-small,.bd-screen');
    if (pageComments.inert !== hide) pageComments.inert = hide;
    if (!hide) fitComments(pageComments.querySelector('bili-comments')?.shadowRoot);
  }
  if (prev !== playerTab) right.scrollTop = playerTab === 'intro' ? introScroll : 0;
}

function buildSummary() {
  const box = document.createElement('section');
  box.className = 'bd-summary';
  box.innerHTML = `
    <div class="bd-heading"><h1 class="bd-title"></h1>
    <button type="button" class="bd-expand" aria-expanded="false" aria-controls="v_desc">展开</button></div>
    <div class="bd-meta">
      <span title="播放"><svg viewBox="0 0 20 20"><rect x="2" y="4" width="16" height="12" rx="3"/><path fill="currentColor" stroke="none" d="M8 7l5 3-5 3z"/></svg><bdi></bdi></span>
      <span title="弹幕"><svg viewBox="0 0 20 20"><rect x="2" y="4" width="16" height="12" rx="3"/><path d="M5 8h4m3 0h3m-9 4h3m3 0h2"/></svg><bdi></bdi></span>
      <span title="发布时间"><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7"/><path d="M10 6v4l3 2"/></svg><bdi></bdi></span>
    </div>`;
  const expand = box.querySelector('.bd-expand');
  expand.onclick = () => {
    const open = expand.getAttribute('aria-expanded') !== 'true';
    box.parentElement.dataset.details = open ? 'open' : 'closed';
    expand.setAttribute('aria-expanded', String(open));
    setText(expand, open ? '收起' : '展开');
  };
  return box;
}
function updateSummary(left, inner, tabs, up) {
  let summary = inner.querySelector('.bd-summary');
  if (!summary) summary = buildSummary();
  const anchor = up || tabs;
  if (anchor.nextElementSibling !== summary) anchor.after(summary);
  const read = sel => left.querySelector(sel)?.textContent.trim() || '';
  const title = read('h1.video-title') || document.title.replace(/_哔哩哔哩.*$/, '');
  const h1 = summary.querySelector('.bd-title');
  setText(h1, title);
  setAttr(h1, 'title', title);
  const fields = ['.view-text', '.dm-text', '.pubdate-ip-text'];
  summary.querySelectorAll('.bd-meta bdi').forEach((node, i) => {
    const value = read('.video-info-meta ' + fields[i]);
    setText(node, value);
    if (node.parentElement.hidden !== !value) node.parentElement.hidden = !value;
  });
  const comments = left.querySelector('bili-comments')?.shadowRoot;
  const head = comments?.querySelector('bili-comments-header-renderer')?.shadowRoot;
  const count = head?.querySelector('#count, .count, #total')?.textContent.trim() ||
    head?.textContent.match(/评论\s*([\d.]+[万亿]?)/)?.[1] || '';
  setText(tabs.querySelector('small'), count.replace(/[^\d.,万亿]/g,''));
  let prev = summary;
  for (const sel of ['.video-desc-container','.video-toolbar-container']) {
    const fresh = left.querySelector(':scope > ' + sel);
    const old = inner.querySelector(':scope > ' + sel);
    if (fresh && old && fresh !== old) {
      old.remove();
      movedNodes.get(old)?.remove();
      movedNodes.delete(old);
    }
    const el = fresh || old;
    if (!el) continue;
    if (fresh) {
      const anchor = document.createComment('desktop original position');
      el.before(anchor);
      movedNodes.set(el, anchor);
    }
    if (prev.nextElementSibling !== el) prev.after(el);
    prev = el;
  }
}

function syncControls() {
  const c = observedPlayer;
  if (!c?.isConnected) return;
  const root = document.documentElement;
  const screen = Boolean(document.fullscreenElement || document.webkitFullscreenElement ||
    /^(web|full|web-full|fullscreen)$/.test(c.getAttribute('data-screen')) ||
    /\bbpx-state-(?:web|full|fullscreen|web-fullscreen)\b/.test(c.className));
  root.classList.toggle('bd-screen', screen);
  if (screen) return;
  const bar = c.querySelector('.bpx-player-sending-area');
  const slot = c.querySelector('.bpx-player-control-bottom-center');
  if (!bar || !slot) return;
  const r = slot.getBoundingClientRect(), base = c.getBoundingClientRect();
  const width = Math.max(0, Math.floor(r.width) - 16);
  for (const [prop, n] of [['--bd-send-left', Math.round(r.left-base.left)+8], ['--bd-send-width',width]]) {
    if (bar.style.getPropertyValue(prop) !== n+'px') bar.style.setProperty(prop, n+'px');
  }
  setAttr(bar,'data-compact',String(width < 234));
  setAttr(bar,'data-narrow',String(width < 60));
}
function watchControls(c) {
  if (observedPlayer !== c) {
    resizeWatch?.disconnect();
    screenWatch?.disconnect();
    observedPlayer = c;
    observedSlot = null;
    if (!c) return;
    resizeWatch = new ResizeObserver(syncControls);
    resizeWatch.observe(c);
    screenWatch = new MutationObserver(syncControls);
    screenWatch.observe(c, {attributes:true, attributeFilter:['class','data-screen']});
  }
  const centre = c?.querySelector('.bpx-player-control-bottom-center');
  if (centre && centre !== observedSlot) {
    if (observedSlot) resizeWatch.unobserve(observedSlot);
    observedSlot = centre;
    resizeWatch.observe(centre);
  }
  syncControls();
}
function teardownPlayer() {
  layoutReady = false;
  lastVideo = '';
  preRequestedTab = '';
  stopEarlyPlayerWatch();
  clearPreHydrateOverlay();
  resizeWatch?.disconnect();
  screenWatch?.disconnect();
  observedPlayer = observedSlot = null;
  const root = document.documentElement;
  if (!root) return;
  root.classList.remove('bd-player-early','bd-player-layout','bd-screen','bd-small','bd-fold');
  root.removeAttribute('data-bd-tab');
  document.querySelector('#commentapp')?.removeAttribute('inert');
  for (const [node, anchor] of movedNodes) {
    if (anchor.isConnected && node.isConnected) anchor.replaceWith(node);
    else anchor.remove();
  }
  movedNodes.clear();
  document.querySelectorAll('.bd-player-tabs,.bd-summary,.bd-fold-toggle,.bd-pre-tabs,.bd-pre-clip,#bd-vol-hud').forEach(node=>node.remove());
  setStyleBlock(STYLE_PLAYER_ID,'',false);
}

function applyPlayerVideoLayout() {
  const root = document.documentElement;
  if (!root) return;
  const playable = isPlayerVideoPage();
  const page = playable && document.querySelector('#mirror-vdcon:is(.video-container-v1,.playlist-container)');
  const left = page && page.querySelector(':scope > :is(.left-container,.playlist-container--left)');
  const right = page && page.querySelector(':scope > :is(.right-container,.playlist-container--right)');
  const inner = right && (right.querySelector('.right-container-inner') || right);
  if (!left || !inner || !left.querySelector('.player-wrap')) {
    if (root.classList.contains('bd-player-layout')) teardownPlayer();
    if (!playable) {
      stopEarlyPlayerWatch();
      root.classList.remove('bd-player-early');
      setStyleBlock(STYLE_PLAYER_ID, '', false);
    } else if (document.readyState === 'loading') {
      startEarlyPlayerWatch();
    } else {
      // Page parsed without a player yet (could be CSR playlist or error page).
      // Keep the harmless :has(#mirror-vdcon...) early class so CSR mounts with
      // zero web-layout flash, while error pages remain completely unaffected.
      stopEarlyPlayerWatch();
      setStyleBlock(STYLE_PLAYER_ID, PLAYER_CSS, true);
      root.classList.add('bd-player-early');
      root.classList.toggle('bd-small', innerWidth < 900);
      root.classList.toggle('bd-fold', folded);
    }
    return;
  }
  stopEarlyPlayerWatch();
  root.classList.remove('bd-player-early');
  for (const [node, anchor] of movedNodes) {
    if (!node.isConnected || !anchor.isConnected) {
      anchor.remove();
      movedNodes.delete(node);
    }
  }
  // Paint the grid immediately. Leave the server-rendered tree inside #app
  // untouched until Vue hydrates, while rendering an identical non-invasive
  // overlay in document.body so the sidebar never jumps.
  setStyleBlock(STYLE_PLAYER_ID,PLAYER_CSS,true);
  root.classList.add('bd-player-layout');
  root.classList.toggle('bd-small', innerWidth < 900);
  root.classList.toggle('bd-fold',folded);
  ensureFoldToggle();
  watchControls(left.querySelector('.bpx-player-container'));
  if (page.closest('[data-server-rendered="true"]') || document.readyState === 'loading') {
    syncPreHydrateOverlay(left, right, inner);
    return;
  }
  clearPreHydrateOverlay();
  const query = new URLSearchParams(location.search);
  const key = [location.pathname, query.get('bvid') || query.get('oid') || query.get('aid'),
    query.get('p') || '1',query.get('cid')].join(':');
  if (key !== lastVideo) {
    lastVideo = key;
    attempts = 0;
    layoutReady = true;
    playerTab = preRequestedTab || 'intro';
    preRequestedTab = '';
    introScroll = right.scrollTop = 0;
    const comments = left.querySelector('#commentapp');
    if (comments) comments.scrollTop = 0;
    inner.dataset.details = 'closed';
    inner.querySelector('.bd-summary')?.remove();
  }
  let tabs = inner.querySelector(':scope > .bd-player-tabs');
  if (!tabs) {
    tabs = document.createElement('div');
    tabs.className = 'bd-player-tabs';
    tabs.setAttribute('role','tablist');
    tabs.innerHTML = '<button type="button" class="bd-player-tab" data-tab="intro" role="tab">简介</button><button type="button" class="bd-player-tab" data-tab="comments" role="tab">评论<small></small></button>';
    tabs.onclick = event => {
      const button = event.target.closest('.bd-player-tab');
      if (button) {
        setPlayerTab(button.dataset.tab);
        watchLayoutParts();
      }
    };
    inner.prepend(tabs);
  }
  updateSummary(left,inner,tabs,inner.querySelector(':scope > .up-panel-container'));
  setPlayerTab(playerTab);
}

function queuePlayerLayout() {
  if (!prefs.isPlayer || layoutFrame) return;
  layoutFrame = requestAnimationFrame(() => {
    layoutFrame = 0;
    applyPlayerVideoLayout();
    watchLayoutParts();
  });
}

function alignLoginCode() {
  if (!isPassport || !document.documentElement) return;
  // The official page rasterises at 140px. Scale to whole physical pixels
  // even with a 125% monitor. Never copy, read or replace the code itself.
  const dpr = window.devicePixelRatio || 1;
  const multiple = Math.max(1, Math.round(2 * dpr));
  const size = Math.max(210, Math.min(336, multiple * 140 / dpr));
  document.documentElement.style.setProperty('--bd-qr-size', size + 'px');
}
if (isPassport) {
  window.addEventListener('resize', alignLoginCode);
  // Centre alignment can introduce fractional device coordinates when a
  // scrollbar appears. Adjust the frame, keeping its expiry overlay intact.
  let queued = 0;
  const snap = () => {
    if (queued) return;
    queued = requestAnimationFrame(() => {
      queued = 0;
      const box = document.querySelector('.login-scan__qrcode');
      const img = box?.querySelector('img');
      if (!img?.offsetWidth) return;
      const dpr = window.devicePixelRatio || 1;
      const r = img.getBoundingClientRect();
      for (const [key, value] of [['left', r.x], ['top', r.y]]) {
        const error = Math.round(value * dpr) / dpr - value;
        if (Math.abs(error) > 0.015) {
          const prev = parseFloat(box.style[key]) || 0;
          box.style[key] = Math.max(-1, Math.min(1, prev + error)) + 'px';
        }
      }
    });
  };
  const watcher = new ResizeObserver(snap);
  const attach = () => {
    const img = document.querySelector('.login-scan__qrcode img');
    if (img) watcher.observe(img);
    snap();
  };
  window.addEventListener('DOMContentLoaded', () => {
    watcher.observe(document.documentElement);
    new MutationObserver(attach).observe(document.body, {subtree:true,childList:true});
    attach();
  }, {once:true});
  window.addEventListener('resize', snap);
}
function applyAllPreferences() {
  if (isPassport) {
    document.documentElement?.setAttribute('data-bd-passport', '');
    alignLoginCode();
    setStyleBlock('bd-passport-style', PASSPORT_CSS, true);
    return;
  }
  syncThemeClass();
  setStyleBlock(STYLE_BASE_ID, BASE_CSS, true);
  setStyleBlock(STYLE_DARK_ID, DARK_CSS, Boolean(prefs.dark));

  const allowHideHeader =
    Boolean(prefs.hideWebHeader) && location.hostname.toLowerCase() !== 'passport.bilibili.com';
  setStyleBlock(STYLE_HEADER_ID, HIDE_HEADER_CSS, allowHideHeader);
  setStyleBlock(STYLE_CLEAN_ID, CLEAN_CSS, Boolean(prefs.cleanMode));
  syncFloatRefreshButton();
  applyPlayerVideoLayout();
}

ipcRenderer.on('bili:sync-prefs', (_ev, nextPrefs) => {
  if (nextPrefs && typeof nextPrefs === 'object') {
    prefs = { ...prefs, ...nextPrefs };
    observePlayerPage();
    applyAllPreferences();
  }
});

// Track page structure and metadata without walking the entire document on
// every playback tick. After mount, ignore the video and danmaku subtrees.
const layoutObserver = new MutationObserver(() => {
  if (prefs.isPlayer && isPlayerVideoPage() && !document.documentElement?.classList.contains('bd-player-layout')) {
    const page = document.querySelector('#mirror-vdcon:is(.video-container-v1,.playlist-container)');
    if (page?.querySelector('.player-wrap')) {
      applyPlayerVideoLayout();
      watchLayoutParts();
      return;
    }
  }
  queuePlayerLayout();
});
let pendingPartsTimer = 0;
let attempts = 0;
let currentPage = null;
function watchLayoutParts() {
  layoutObserver.disconnect();
  clearTimeout(pendingPartsTimer);
  if (!prefs.isPlayer || !document.body) return;
  const watch = (node, options = {childList:true}) => {
    if (node) layoutObserver.observe(node, options);
  };
  const app = document.getElementById('app');
  watch(document.body);
  watch(app, {childList:true, attributes:true, attributeFilter:['data-server-rendered']});
  const page = document.getElementById('mirror-vdcon');
  if (page !== currentPage) {
    currentPage = page;
    attempts = 0;
  }
  if (!isPlayerVideoPage()) return;
  if (!page) {
    if (app) watch(app,{childList:true,subtree:true});
    return;
  }
  const ssrHost = page.closest('[data-server-rendered="true"]');
  if (ssrHost && ssrHost !== app) {
    watch(ssrHost, {attributes:true, attributeFilter:['data-server-rendered']});
  }
  watch(page, {childList:true,attributes:true,attributeFilter:['class']});
  if (!page.matches('.video-container-v1,.playlist-container')) return;
  const left = page.querySelector(':scope > :is(.left-container,.playlist-container--left)');
  const right = page.querySelector(':scope > :is(.right-container,.playlist-container--right)');
  watch(left);
  watch(right);
  watch(right?.querySelector('.right-container-inner'));
  const leaf = {childList:true,characterData:true,subtree:true};
  watch(left?.querySelector('.video-info-container'), leaf);
  watch(left?.querySelector('.player-wrap'));
  const box = left?.querySelector('#bilibili-player');
  watch(box);
  const controls = box?.querySelector('.bpx-player-control-wrap');
  if (controls && !observedSlot?.isConnected) watch(controls,{childList:true,subtree:true});
  const comments = left?.querySelector('#commentapp');
  watch(comments);
  const shadow = comments?.querySelector('bili-comments')?.shadowRoot;
  const header = shadow?.querySelector('bili-comments-header-renderer')?.shadowRoot;
  watch(header?.querySelector('#count') || header?.querySelector('#title'), leaf);
  if (shadow && (playerTab === 'comments' || !header)) watch(shadow,{childList:true,subtree:true});
  // Custom element upgrades attach shadow roots without a DOM mutation.
  // Only retry during initialisation. Long-running players have no idle poll.
  if (attempts < 12 && (!header || !observedSlot?.isConnected || !layoutReady)) {
    const delay = Math.min(1400, 100 * (1 + attempts));
    pendingPartsTimer = setTimeout(() => { attempts++; queuePlayerLayout(); }, delay);
  }
}
function observePlayerPage() {
  if (!prefs.isPlayer || !document.body) return;
  queuePlayerLayout();
}
document.addEventListener('readystatechange', observePlayerPage);
window.addEventListener('DOMContentLoaded',observePlayerPage,{once:true});
window.addEventListener('pageshow',observePlayerPage);
window.addEventListener('resize',queuePlayerLayout);
window.addEventListener('popstate',queuePlayerLayout);
window.navigation?.addEventListener('currententrychange',queuePlayerLayout);
document.addEventListener('fullscreenchange',queuePlayerLayout);

// 守护 html.bili_dark 与播放页类名，防止 B 站前端脚本初始化时误删
const classGuard = new MutationObserver(() => {
  const root = document.documentElement;
  if (!root || isPassport) return;
  if (prefs.dark && !root.classList.contains('bili_dark')) {
    root.classList.add('bili_dark');
  }
  if (prefs.isPlayer && isPlayerVideoPage() && !root.classList.contains('bd-player-layout') && !root.classList.contains('bd-player-early')) {
    queuePlayerLayout();
  }
});
// At document start Chromium may not have created <html> or <head> yet.
// Paint the theme as soon as the head exists, before deferred scripts finish.
// Disconnect immediately so the video and comment trees are not observed.
function initialisePageTheme() {
  if (!isPassport && document.documentElement) {
    classGuard.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
  applyAllPreferences();
}

if (document.head || document.readyState !== 'loading') {
  initialisePageTheme();
} else {
  const headReady = new MutationObserver(() => {
    if (!document.head) return;
    headReady.disconnect();
    initialisePageTheme();
  });
  headReady.observe(document, { childList: true, subtree: true });
  window.addEventListener('DOMContentLoaded', () => headReady.disconnect(), { once: true });
}
if (document.readyState === 'loading') {
  // Retry after site hydration, now with the body and page controls present.
  window.addEventListener('DOMContentLoaded', applyAllPreferences, { once: true });
}

function isBiliFormAction(action) {
  try {
    const u = new URL(action || location.href, document.baseURI);
    const h = u.hostname.toLowerCase();
    return h === 'bilibili.com' || h.endsWith('.bilibili.com') || h === 'b23.tv' || h === 'bili2233.cn';
  } catch {
    return false;
  }
}

function isPlayableLink(rawHref) {
  if (!rawHref) return null;
  let url;
  try {
    url = new URL(rawHref, document.baseURI);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  const route = url.pathname.replace(/^\/[a-z]{2,3}(?:-[a-z]{4})?(?:-(?:[a-z]{2}|[0-9]{3}))?(?=\/)/i, '');
  if (host === 'live.bilibili.com') {
    return /^\/(?:blanc\/)?\d+(?:\/|$)/.test(route) ? url.href : null;
  }
  if (host === 'www.bilibili.com' || host === 'bilibili.com' || host === 'm.bilibili.com' || host === 'bangumi.bilibili.com') {
    if (
      /^\/(?:video\/(?:BV[\da-z]+|av\d+)|bangumi\/play\/(?:ep|ss)\d+|cheese\/play\/(?:ep|ss)\d+|(?:medialist\/play|list)\/[^/]+|festival\/[^/]+)(?:\/|$)/i.test(
        route
      )
    ) {
      return url.href;
    }
  }
  return null;
}

// 站内搜索等 <form target="_blank"> 改为当前主窗提交，绝不弹出外部浏览器窗口
window.addEventListener(
  'submit',
  (ev) => {
    const form = ev.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.target && form.target !== '_self' && isBiliFormAction(form.getAttribute('action'))) {
      form.target = '_self';
    }
  },
  true
);

// 识别 Ctrl/Shift/中键多开意图
function notifyNewWindowIntent(ev) {
  if (ev.button === 1 || ev.ctrlKey || ev.metaKey || ev.shiftKey) {
    ipcRenderer.send('bili:new-window-intent');
  }
}

// 主窗口里点击任何视频链接（含无 target="_blank" 的 SPA 卡片），立即弹出独立播放窗且不影响主窗搜索/浏览
window.addEventListener(
  'click',
  (ev) => {
    notifyNewWindowIntent(ev);
    if (prefs.isPlayer || ev.defaultPrevented || ev.button !== 0 || ev.altKey) return;
    const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [];
    const anchor = path.find((el) => el && el.localName === 'a' && el.hasAttribute && el.hasAttribute('href'));
    if (!anchor || anchor.hasAttribute('download')) return;
    const videoUrl = isPlayableLink(anchor.getAttribute('href'));
    if (!videoUrl) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    ipcRenderer.send('bili:open-video', videoUrl);
  },
  true
);

window.addEventListener('auxclick', notifyNewWindowIntent, true);

// 鼠标侧键前进/后退
window.addEventListener(
  'mouseup',
  (ev) => {
    if (ev.button === 3) {
      ev.preventDefault();
      ipcRenderer.send('bili:mouse-nav', 'back');
    } else if (ev.button === 4) {
      ev.preventDefault();
      ipcRenderer.send('bili:mouse-nav', 'forward');
    }
  },
  true
);

// 非系统全屏状态下，在固定占满视口的播放器视频区滚动滚轮调节音量（兼容普通滚轮与 Wayland 触摸板）
let volHudTimer = 0;
let volWheelAcc = 0;
let volWheelTime = 0;
function showVolumeHud(container, pct) {
  if (!document.body) return;
  let hud = document.getElementById('bd-vol-hud');
  if (!hud) {
    hud = document.createElement('div');
    hud.id = 'bd-vol-hud';
    hud.setAttribute('aria-live', 'polite');
    document.body.append(hud);
  }
  const area = container.querySelector('.bpx-player-video-area') || container;
  const rect = area.getBoundingClientRect();
  hud.style.left = Math.round(rect.left + rect.width / 2) + 'px';
  hud.style.top = Math.round(rect.top + rect.height / 2) + 'px';
  const icon =
    pct === 0
      ? '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m22 9-6 6m0-6 6 6"/></svg>'
      : pct < 50
        ? '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>'
        : '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7m3.2-10.2a9.5 9.5 0 0 1 0 13.4"/></svg>';
  hud.innerHTML = icon + '<span>' + (pct === 0 ? '静音' : pct + '%') + '</span>';
  hud.classList.add('show');
  clearTimeout(volHudTimer);
  volHudTimer = setTimeout(() => hud.classList.remove('show'), 900);
}

function hasScrollableAncestor(target, boundary) {
  for (let el = target; el && el !== boundary && el.nodeType === 1; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 2) {
      const oy = getComputedStyle(el).overflowY;
      if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') return true;
    }
  }
  return false;
}

window.addEventListener(
  'wheel',
  (ev) => {
    if (!prefs.isPlayer || ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (!ev.deltaY || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
    const target = ev.target instanceof Element ? ev.target : null;
    if (!target) return;
    const container = target.closest('.bpx-player-container');
    if (!container) return;
    const screen = container.getAttribute('data-screen') || '';
    if (
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      /^(full|fullscreen)$/.test(screen) ||
      /\bbpx-state-(?:full|fullscreen)\b/.test(container.className)
    ) {
      return;
    }
    const inFixedPlayer =
      document.documentElement.classList.contains('bd-player-layout') ||
      /^(web|web-full)$/.test(screen) ||
      /\bbpx-state-(?:web|web-fullscreen)\b/.test(container.className);
    if (!inFixedPlayer) return;
    if (
      target.closest(
        'input, textarea, select, [contenteditable="true"], .bpx-player-sending-area, ' +
          '.bpx-player-ctrl-quality-menu, .bpx-player-ctrl-playbackrate-menu, .bpx-player-ctrl-subtitle-menu, ' +
          '.bpx-player-ctrl-eplist-menu, .bpx-player-ctrl-setting-box, .bpx-player-dm-setting-wrap, ' +
          '.bpx-player-contextmenu, .bpx-player-dialog-wrap, .bpx-player-pbp-panel, ' +
          '.bili-mini-mask, .bili-mini-content-wp'
      )
    ) {
      return;
    }
    if (hasScrollableAncestor(target, container)) return;
    const video = container.querySelector('.bpx-player-video-wrap video, video');
    if (!video) return;

    const dy = ev.deltaMode === 1 ? ev.deltaY * 40 : ev.deltaMode === 2 ? ev.deltaY * 120 : ev.deltaY;
    if (!dy) return;
    ev.preventDefault();
    ev.stopPropagation();

    const now = Date.now();
    if (now - volWheelTime > 260 || (volWheelAcc !== 0 && Math.sign(volWheelAcc) !== Math.sign(dy))) {
      volWheelAcc = 0;
    }
    volWheelTime = now;

    let steps = 0;
    if (Math.abs(dy) >= 55) {
      steps = Math.min(3, Math.max(1, Math.round(Math.abs(dy) / 100)));
      volWheelAcc = 0;
    } else {
      volWheelAcc += dy;
      if (Math.abs(volWheelAcc) >= 60) {
        steps = Math.trunc(Math.abs(volWheelAcc) / 60);
        volWheelAcc -= Math.sign(volWheelAcc) * steps * 60;
      }
    }
    if (!steps) return;

    const dir = dy < 0 ? 1 : -1;
    const curPct = video.muted ? 0 : Math.round(video.volume * 100);
    const nextPct = Math.max(0, Math.min(100, curPct + dir * steps * 5));
    if (nextPct > 0 && video.muted) video.muted = false;
    video.volume = nextPct / 100;
    showVolumeHud(container, nextPct);
  },
  { capture: true, passive: false }
);
