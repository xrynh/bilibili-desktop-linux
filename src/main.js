'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  WebContentsView,
  clipboard,
  ipcMain,
  nativeImage,
  nativeTheme,
  session,
  shell,
} = require('electron');

const {
  BILI_HOME_URL,
  BILI_LOGIN_URL,
  PRIMARY_SECTIONS,
  buildSearchUrl,
  classifyUrl,
  isBilibiliUrl,
  isPlayableVideoUrl,
  extractBiliLocale,
  localizePlayerUrl,
  resolveNavState,
} = require('./bili-rules');

// 固定应用名与 Linux Wayland desktopName，保证 Dock 图标精准归入对应 .desktop 入口
app.setName('bilibili-desktop');
if (process.platform === 'linux' && typeof app.setDesktopName === 'function') {
  app.setDesktopName(process.env.BILI_DESKTOP_NAME || 'bilibili-desktop.desktop');
}

Menu.setApplicationMenu(null);

const TOPBAR_HEIGHT = 60;
const SIDEBAR_WIDTH = 68;
const PLAYER_TOPBAR_HEIGHT = 48;

const ICON_PATH = path.join(__dirname, '..', 'assets', 'icon.png');
const SETTINGS_PATH = path.join(app.getPath('userData'), 'settings.json');

const DEFAULT_SETTINGS = {
  width: 1260,
  height: 800,
  maximized: false,
  playerWidth: 1180,
  playerHeight: 700,
  popoutVideos: true,
  multiPlayerWindows: false,
  hideWebHeader: true,
  cleanMode: true,
  themeSource: 'dark',
  closeToTray: false,
  zoomFactor: 1.0,
};

let settings = { ...DEFAULT_SETTINGS };
let mainWindow = null;
let mainView = null;
let mainHtmlFullscreen = false;
let mainWasFullscreenBeforeHtml = false;
let mainLastNewWinIntentAt = 0;
let isLoggedIn = false;

// 支持单窗复用或按需多开的独立视频播放窗口集合
const playerEntries = new Map();
let nextPlayerId = 1;
let lastActivePlayerId = null;

let tray = null;
let isQuitting = false;
let observedBiliLocale = '';

function rememberBiliLocale(url) {
  const locale = extractBiliLocale(url);
  if (locale) observedBiliLocale = locale;
}

function getChromeUserAgent() {
  const chromeVer = process.versions.chrome || '134.0.0.0';
  return `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVer} Safari/537.36`;
}

function isDarkActive() {
  if (settings.themeSource === 'dark') return true;
  if (settings.themeSource === 'light') return false;
  return nativeTheme.shouldUseDarkColors;
}

function getWindowBgColor() {
  return isDarkActive() ? '#17181a' : '#ffffff';
}

function loadSettings() {
  try {
    const raw = fs.readFileSync(SETTINGS_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    settings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      width: Number.isFinite(parsed.width) ? Math.max(880, Math.min(3840, parsed.width)) : DEFAULT_SETTINGS.width,
      height: Number.isFinite(parsed.height) ? Math.max(580, Math.min(2160, parsed.height)) : DEFAULT_SETTINGS.height,
      playerWidth: Number.isFinite(parsed.playerWidth)
        ? Math.max(520, Math.min(3840, parsed.playerWidth))
        : DEFAULT_SETTINGS.playerWidth,
      playerHeight: Number.isFinite(parsed.playerHeight)
        ? Math.max(340, Math.min(2160, parsed.playerHeight))
        : DEFAULT_SETTINGS.playerHeight,
      maximized: Boolean(parsed.maximized),
      popoutVideos: parsed.popoutVideos !== false,
      multiPlayerWindows: Boolean(parsed.multiPlayerWindows),
      hideWebHeader: parsed.hideWebHeader !== false,
      cleanMode: parsed.cleanMode !== false,
      themeSource: ['system', 'dark', 'light'].includes(parsed.themeSource)
        ? parsed.themeSource
        : DEFAULT_SETTINGS.themeSource,
      closeToTray: Boolean(parsed.closeToTray),
      zoomFactor: Number.isFinite(parsed.zoomFactor)
        ? Math.max(0.8, Math.min(1.5, Math.round(parsed.zoomFactor * 100) / 100))
        : DEFAULT_SETTINGS.zoomFactor,
    };
  } catch {
    settings = { ...DEFAULT_SETTINGS };
  }
}

let saveTimer = null;
function scheduleSaveSettings() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(path.dirname(SETTINGS_PATH), { recursive: true });
      fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2) + '\n', 'utf8');
    } catch {
      // 忽略写入异常
    }
  }, 250);
}

function getAppIcon() {
  try {
    if (fs.existsSync(ICON_PATH)) {
      const img = nativeImage.createFromPath(ICON_PATH);
      if (!img.isEmpty()) return img;
    }
  } catch {
    // 忽略
  }
  return undefined;
}

/**
 * 写入 B 站官方深浅色 Cookie（theme_style=dark|light），让 B 站所有页面原生输出深色/浅色主题
 */
async function syncBilibiliThemeCookie() {
  const val = isDarkActive() ? 'dark' : 'light';
  const expirationDate = Math.floor(Date.now() / 1000) + 86400 * 365;
  // This is one domain cookie, shared across all Bilibili subdomains.
  await session.defaultSession.cookies.set({
    url: BILI_HOME_URL, name: 'theme_style', value: val, domain: '.bilibili.com',
    path: '/', sameSite: 'lax', expirationDate,
  }).catch(() => {});
}

async function refreshLoginStatus() {
  try {
    const cookies = await session.defaultSession.cookies.get({
      domain: '.bilibili.com',
      name: 'SESSDATA',
    });
    const nextLogged = Array.isArray(cookies) && cookies.some((c) => c.value && c.value.length > 8);
    if (nextLogged !== isLoggedIn) {
      isLoggedIn = nextLogged;
      broadcastShellState();
    }
  } catch {
    // 忽略
  }
}

function getPagePrefs(isPlayer) {
  return {
    dark: isDarkActive(),
    cleanMode: settings.cleanMode,
    hideWebHeader: settings.hideWebHeader,
    isPlayer: Boolean(isPlayer),
  };
}

// Zooming a 140px QR source by a fractional CSS factor blurs narrow cells.
// Use normal page zoom for passport only. Keep the browsing preference.
function pageZoom(wc, factor) {
  try {
    if (new URL(wc.getURL()).hostname === 'passport.bilibili.com') return 1;
  } catch { /* navigation in progress */ }
  return factor;
}

function pushPrefsToWebContents(wc, isPlayer) {
  if (!wc || wc.isDestroyed()) return;
  try {
    wc.setZoomFactor(pageZoom(wc, settings.zoomFactor || 1.0));
    wc.send('bili:sync-prefs', getPagePrefs(isPlayer));
  } catch {
    // 忽略
  }
}

function setPageZoom(nextFactor) {
  const clamped = Math.max(0.8, Math.min(1.5, Math.round(nextFactor * 100) / 100));
  settings.zoomFactor = clamped;
  scheduleSaveSettings();
  if (mainView && !mainView.webContents.isDestroyed()) {
    mainView.webContents.setZoomFactor(pageZoom(mainView.webContents, clamped));
  }
  for (const entry of playerEntries.values()) {
    if (!entry.view.webContents.isDestroyed()) {
      entry.view.webContents.setZoomFactor(pageZoom(entry.view.webContents, clamped));
    }
  }
}

// WebContentsView paints independently of its host window. Set its base
// colour before attaching it, including while the first response is pending.
function createContentView(isPlayer = false) {
  const view = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'bili-preload.js'),
      additionalArguments: isPlayer ? ['--bili-player-view'] : [],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  view.setBackgroundColor(getWindowBgColor());
  return view;
}

function syncAllPagesThemeAndPrefs() {
  const bg = getWindowBgColor();
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setBackgroundColor(bg);
  if (mainView && !mainView.webContents.isDestroyed()) {
    mainView.setBackgroundColor(bg);
    pushPrefsToWebContents(mainView.webContents, false);
  }
  for (const entry of playerEntries.values()) {
    if (!entry.win.isDestroyed()) entry.win.setBackgroundColor(bg);
    if (!entry.view.webContents.isDestroyed()) {
      entry.view.setBackgroundColor(bg);
      pushPrefsToWebContents(entry.view.webContents, true);
    }
    broadcastPlayerState(entry);
  }
  broadcastShellState();
}

function broadcastShellState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const wc = mainView && !mainView.webContents.isDestroyed() ? mainView.webContents : null;
  const currentUrl = wc ? wc.getURL() || BILI_HOME_URL : BILI_HOME_URL;
  const nav = wc ? wc.navigationHistory : null;
  const resolved = resolveNavState(currentUrl);

  let searchQuery = '';
  try {
    const u = new URL(currentUrl);
    if (u.hostname.toLowerCase() === 'search.bilibili.com') {
      searchQuery = u.searchParams.get('keyword') || '';
    }
  } catch {
    // 忽略
  }

  const payload = {
    sections: PRIMARY_SECTIONS,
    sectionId: resolved.sectionId,
    tabId: resolved.tabId,
    isSearch: resolved.isSearch,
    isMessage: resolved.isMessage,
    searchQuery,
    currentUrl,
    canGoBack: nav ? nav.canGoBack() : false,
    canGoForward: nav ? nav.canGoForward() : false,
    isLoading: wc ? wc.isLoadingMainFrame() : false,
    dark: isDarkActive(),
    themeSource: settings.themeSource,
    isLoggedIn,
    alwaysOnTop: mainWindow.isAlwaysOnTop(),
    maximized: mainWindow.isMaximized(),
    htmlFullscreen: mainHtmlFullscreen,
    openPlayerCount: playerEntries.size,
  };

  try {
    mainWindow.webContents.send('shell:state', payload);
  } catch {
    // 忽略
  }
}

function layoutMainView() {
  if (!mainWindow || mainWindow.isDestroyed() || !mainView) return;
  const [w, h] = mainWindow.getContentSize();
  const bounds = mainHtmlFullscreen
    ? { x: 0, y: 0, width: Math.max(1, w), height: Math.max(1, h) }
    : {
        x: SIDEBAR_WIDTH,
        y: TOPBAR_HEIGHT,
        width: Math.max(1, w - SIDEBAR_WIDTH),
        height: Math.max(1, h - TOPBAR_HEIGHT),
      };
  mainView.setBounds(bounds);
}

function scheduleMainLayoutSettle() {
  layoutMainView();
  setTimeout(layoutMainView, 60);
  setTimeout(layoutMainView, 180);
}

function layoutPlayerView(entry) {
  if (!entry || entry.win.isDestroyed() || !entry.view) return;
  const [w, h] = entry.win.getContentSize();
  const bounds = entry.htmlFullscreen
    ? { x: 0, y: 0, width: Math.max(1, w), height: Math.max(1, h) }
    : {
        x: 0,
        y: PLAYER_TOPBAR_HEIGHT,
        width: Math.max(1, w),
        height: Math.max(1, h - PLAYER_TOPBAR_HEIGHT),
      };
  const current = entry.view.getBounds();
  if (current.x !== bounds.x || current.y !== bounds.y ||
      current.width !== bounds.width || current.height !== bounds.height) {
    entry.view.setBounds(bounds);
  }
}

function broadcastPlayerState(entry) {
  if (!entry || entry.win.isDestroyed() || entry.view.webContents.isDestroyed()) return;
  const wc = entry.view.webContents;
  const title = (wc.getTitle() || '哔哩哔哩播放窗口').replace(/_哔哩哔哩_bilibili$/i, '').trim() || '哔哩哔哩';
  entry.win.setTitle(`${title} - 哔哩哔哩`);
  try {
    entry.win.webContents.send('player:state', {
      title,
      canGoBack: wc.navigationHistory.canGoBack(),
      canGoForward: wc.navigationHistory.canGoForward(),
      alwaysOnTop: entry.win.isAlwaysOnTop(),
      compact: Boolean(entry.compact),
      isLoading: wc.isLoadingMainFrame(),
      maximized: entry.win.isMaximized(),
      dark: isDarkActive(),
      htmlFullscreen: Boolean(entry.htmlFullscreen),
    });
  } catch {
    // 忽略
  }
}

function attachBlankObserver(childWin, onResolvedBiliUrl) {
  let handled = false;
  const timer = setTimeout(() => {
    if (!handled && !childWin.isDestroyed()) childWin.destroy();
  }, 8000);

  const finish = () => {
    handled = true;
    clearTimeout(timer);
  };

  const inspect = (event, navUrl) => {
    if (handled) return;
    const kind = classifyUrl(navUrl);
    if (kind === 'blank') return;
    finish();
    if (kind === 'in-app') {
      if (event) event.preventDefault();
      onResolvedBiliUrl(navUrl);
      if (!childWin.isDestroyed()) childWin.destroy();
    } else if (kind === 'oauth') {
      if (!childWin.isDestroyed()) {
        childWin.show();
        childWin.focus();
      }
    } else if (kind === 'external') {
      if (event) event.preventDefault();
      shell.openExternal(navUrl);
      if (!childWin.isDestroyed()) childWin.destroy();
    }
  };

  childWin.webContents.on('will-navigate', inspect);
  childWin.webContents.on('will-redirect', inspect);
  childWin.webContents.on('did-navigate', (_ev, navUrl) => inspect(null, navUrl));
  childWin.on('closed', () => clearTimeout(timer));
}

function routeBiliUrlFromMain(url, { forceNewPlayer = false } = {}) {
  if (settings.popoutVideos && isPlayableVideoUrl(url)) {
    openPlayerWindow(url, { forceNew: forceNewPlayer || settings.multiPlayerWindows });
    return;
  }
  if (mainView && !mainView.webContents.isDestroyed()) {
    mainView.webContents.loadURL(url).catch(() => {});
  }
}

function routeBiliUrlFromPlayer(entry, url, { forceNewPlayer = false } = {}) {
  if (isPlayableVideoUrl(url)) {
    if (forceNewPlayer) {
      openPlayerWindow(url, { forceNew: true });
    } else if (!entry.view.webContents.isDestroyed()) {
      entry.view.webContents.loadURL(playerTarget(url, entry)).catch(() => {});
    }
    return;
  }
  // 播放窗里点了 UP 主个人空间、搜索标签、动态等非视频页：交给主窗口打开并聚焦，当前视频继续播放不中断！
  ensureMainWindow();
  if (mainView && !mainView.webContents.isDestroyed()) {
    mainView.webContents.loadURL(url).catch(() => {});
  }
}

function attachCommonWebHandlers(wc, { isPlayer, entry = null }) {
  wc.setUserAgent(getChromeUserAgent());

  wc.on('did-navigate', (_ev, navUrl) => rememberBiliLocale(navUrl));
  wc.on('did-redirect-navigation', (_ev, navUrl) => rememberBiliLocale(navUrl));
  wc.on('did-navigate-in-page', (_ev, navUrl) => rememberBiliLocale(navUrl));

  wc.on('dom-ready', () => {
    pushPrefsToWebContents(wc, isPlayer);
  });

  // Preferences have already been applied at dom-ready. Avoid re-running
  // the whole player layout merely because the last image finished loading.
  wc.on('did-finish-load', refreshLoginStatus);

  wc.setWindowOpenHandler(({ url, disposition }) => {
    const kind = classifyUrl(url);

    if (kind === 'in-app') {
      const forceNew =
        disposition === 'background-tab' ||
        (!isPlayer && Date.now() - mainLastNewWinIntentAt < 600) ||
        (isPlayer && entry && Date.now() - entry.lastNewWinIntentAt < 600);

      if (isPlayer && entry) {
        routeBiliUrlFromPlayer(entry, url, { forceNewPlayer: forceNew });
      } else {
        routeBiliUrlFromMain(url, { forceNewPlayer: forceNew });
      }
      return { action: 'deny' };
    }

    if (kind === 'oauth') {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 640,
          parent: isPlayer && entry ? entry.win : mainWindow,
          autoHideMenuBar: true,
          title: '第三方授权登录',
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }

    if (kind === 'blank') {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 640,
          show: false,
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }

    if (kind === 'external') {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  wc.on('did-create-window', (childWin, details) => {
    if (classifyUrl(details.url) === 'blank') {
      attachBlankObserver(childWin, (targetUrl) => {
        if (isPlayer && entry) routeBiliUrlFromPlayer(entry, targetUrl);
        else routeBiliUrlFromMain(targetUrl);
      });
    }
  });

  wc.on('will-navigate', (event, navUrl) => {
    const kind = classifyUrl(navUrl);
    if (kind === 'external') {
      event.preventDefault();
      shell.openExternal(navUrl);
      return;
    }
    if (kind === 'ignore') {
      event.preventDefault();
      return;
    }
    // 主窗口里如果直接点击不带 target="_blank" 的视频链接，同样拦截并弹出独立播放窗口
    if (!isPlayer && settings.popoutVideos && isPlayableVideoUrl(navUrl)) {
      event.preventDefault();
      const forceNew = Date.now() - mainLastNewWinIntentAt < 600;
      openPlayerWindow(navUrl, { forceNew: forceNew || settings.multiPlayerWindows });
    }
  });

  wc.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const hostWin = isPlayer && entry ? entry.win : mainWindow;

    if (input.alt && !input.control && !input.meta && !input.shift) {
      if (input.key === 'ArrowLeft') {
        event.preventDefault();
        if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
        return;
      }
      if (input.key === 'ArrowRight') {
        event.preventDefault();
        if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
        return;
      }
    }

    if ((input.control && !input.alt && !input.shift && input.key.toLowerCase() === 'r') || input.key === 'F5') {
      event.preventDefault();
      wc.reload();
      return;
    }

    if (input.key === 'F12') {
      event.preventDefault();
      if (wc.isDevToolsOpened()) wc.closeDevTools();
      else wc.openDevTools({ mode: 'detach' });
      return;
    }

    if (input.key === 'F11' && hostWin && !hostWin.isDestroyed()) {
      event.preventDefault();
      hostWin.setFullScreen(!hostWin.isFullScreen());
      return;
    }

    if (!isPlayer && input.control && !input.alt && !input.shift && input.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.focus();
        mainWindow.webContents.send('shell:focus-search');
      }
      return;
    }

    if (input.control && !input.alt && input.shift && input.key.toLowerCase() === 't' && hostWin && !hostWin.isDestroyed()) {
      event.preventDefault();
      hostWin.setAlwaysOnTop(!hostWin.isAlwaysOnTop());
      if (isPlayer && entry) broadcastPlayerState(entry);
      else broadcastShellState();
      return;
    }

    if (input.control && !input.alt && !input.meta) {
      if (input.key === '=' || input.key === '+') {
        event.preventDefault();
        setPageZoom((settings.zoomFactor || 1.0) + 0.05);
        return;
      }
      if (input.key === '-') {
        event.preventDefault();
        setPageZoom((settings.zoomFactor || 1.0) - 0.05);
        return;
      }
      if (input.key === '0') {
        event.preventDefault();
        setPageZoom(1.0);
      }
    }
  });

  wc.on('context-menu', (_event, params) => {
    const items = [];
    if (params.linkURL) {
      const linkKind = classifyUrl(params.linkURL);
      if (linkKind === 'in-app') {
        if (isPlayableVideoUrl(params.linkURL)) {
          items.push(
            {
              label: '在独立播放窗口打开',
              click: () => openPlayerWindow(params.linkURL, { forceNew: false }),
            },
            {
              label: '另开一个独立播放窗口',
              click: () => openPlayerWindow(params.linkURL, { forceNew: true }),
            }
          );
        } else {
          items.push({
            label: '在主窗口打开',
            click: () => {
              ensureMainWindow();
              if (mainView && !mainView.webContents.isDestroyed()) {
                mainView.webContents.loadURL(params.linkURL).catch(() => {});
              }
            },
          });
        }
      }
      items.push(
        {
          label: '在系统浏览器中打开链接',
          click: () => shell.openExternal(params.linkURL),
        },
        {
          label: '复制链接地址',
          click: () => clipboard.writeText(params.linkURL),
        },
        { type: 'separator' }
      );
    }

    if (params.isEditable) {
      items.push(
        { label: '撤销', role: 'undo' },
        { label: '重做', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', role: 'cut' },
        { label: '复制', role: 'copy' },
        { label: '粘贴', role: 'paste' },
        { label: '全选', role: 'selectAll' },
        { type: 'separator' }
      );
    } else if (params.selectionText) {
      const preview = params.selectionText.slice(0, 14) + (params.selectionText.length > 14 ? '…' : '');
      items.push(
        { label: '复制选中文字', role: 'copy' },
        {
          label: `在主窗口搜索“${preview}”`,
          click: () => {
            ensureMainWindow();
            if (mainView && !mainView.webContents.isDestroyed()) {
              mainView.webContents.loadURL(buildSearchUrl(params.selectionText)).catch(() => {});
            }
          },
        },
        { type: 'separator' }
      );
    }

    items.push(
      { label: '返回', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
      { label: '前进', enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() },
      { label: '刷新', click: () => wc.reload() },
      { type: 'separator' },
      {
        label: '在系统浏览器打开当前页',
        click: () => {
          const cur = wc.getURL();
          if (cur) shell.openExternal(cur);
        },
      },
      { label: '检查元素 (DevTools)', click: () => wc.inspectElement(params.x, params.y) }
    );

    const hostWin = isPlayer && entry ? entry.win : mainWindow;
    Menu.buildFromTemplate(items).popup({ window: hostWin });
  });
}

function playerTarget(url, current) {
  const sources = [mainView, current?.view];
  for (const view of sources) {
    if (!view || view.webContents.isDestroyed()) continue;
    const currentUrl = view.webContents.getURL();
    rememberBiliLocale(currentUrl);
    const scoped = localizePlayerUrl(url, currentUrl);
    if (scoped !== url) return scoped;
  }
  if (observedBiliLocale) {
    const scoped = localizePlayerUrl(url, observedBiliLocale);
    if (scoped !== url) return scoped;
  }
  return url;
}

function openPlayerWindow(url, { forceNew = false, compact = false } = {}) {
  const targetUrl = isBilibiliUrl(url) ? playerTarget(url, playerEntries.get(lastActivePlayerId)) : BILI_HOME_URL;

  // 默认复用最近一个独立播放窗口（与 Windows 官方客户端体验一致）
  if (!forceNew && lastActivePlayerId && playerEntries.has(lastActivePlayerId)) {
    const existing = playerEntries.get(lastActivePlayerId);
    if (!existing.win.isDestroyed() && !existing.view.webContents.isDestroyed()) {
      existing.view.webContents.loadURL(targetUrl).catch(() => {});
      if (existing.win.isMinimized()) existing.win.restore();
      existing.win.show();
      existing.win.focus();
      return existing;
    }
  }

  const id = nextPlayerId++;
  const width = compact ? 640 : settings.playerWidth;
  const height = compact ? 380 : settings.playerHeight;

  const win = new BrowserWindow({
    width,
    height,
    minWidth: 460,
    minHeight: 280,
    frame: false,
    show: false,
    alwaysOnTop: compact,
    backgroundColor: getWindowBgColor(),
    icon: getAppIcon(),
    title: '哔哩哔哩 · 播放窗口',
    webPreferences: {
      preload: path.join(__dirname, 'mini-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const view = createContentView(true);

  const entry = {
    id,
    win,
    view,
    compact: Boolean(compact),
    savedNormalBounds: { width: settings.playerWidth, height: settings.playerHeight },
    htmlFullscreen: false,
    wasFullscreenBeforeHtml: false,
    lastNewWinIntentAt: 0,
  };

  playerEntries.set(id, entry);
  lastActivePlayerId = id;

  win.loadFile(path.join(__dirname, 'mini.html'));
  win.contentView.addChildView(view);
  // On Wayland, the actual content size may settle after the restore event.
  // Track the root view only, never the child whose bounds we update.
  const surface = win.contentView;
  const syncSurface = () => {
    if (!win.isDestroyed() && !win.isMinimized()) layoutPlayerView(entry);
  };
  surface.on('bounds-changed', syncSurface);
  win.once('closed', () => surface.off('bounds-changed', syncSurface));
  attachCommonWebHandlers(view.webContents, { isPlayer: true, entry });

  const wc = view.webContents;
  wc.on('did-start-loading', () => broadcastPlayerState(entry));
  wc.on('did-stop-loading', () => broadcastPlayerState(entry));
  wc.on('page-title-updated', () => broadcastPlayerState(entry));
  wc.on('did-navigate', () => broadcastPlayerState(entry));
  wc.on('did-navigate-in-page', () => broadcastPlayerState(entry));

  wc.on('enter-html-full-screen', () => {
    entry.wasFullscreenBeforeHtml = win.isFullScreen();
    entry.htmlFullscreen = true;
    if (!entry.wasFullscreenBeforeHtml) win.setFullScreen(true);
    layoutPlayerView(entry);
    setTimeout(() => layoutPlayerView(entry), 60);
    broadcastPlayerState(entry);
  });

  wc.on('leave-html-full-screen', () => {
    entry.htmlFullscreen = false;
    if (!entry.wasFullscreenBeforeHtml && !win.isDestroyed() && win.isFullScreen()) {
      win.setFullScreen(false);
    }
    layoutPlayerView(entry);
    setTimeout(() => layoutPlayerView(entry), 60);
    broadcastPlayerState(entry);
  });

  win.once('ready-to-show', () => {
    win.show();
    layoutPlayerView(entry);
    setTimeout(() => layoutPlayerView(entry), 60);
  });

  win.webContents.once('did-finish-load', () => broadcastPlayerState(entry));

  win.on('focus', () => {
    lastActivePlayerId = id;
  });

  win.on('resize', () => {
    layoutPlayerView(entry);
    if (!entry.compact && !win.isMaximized() && !win.isFullScreen()) {
      const [w, h] = win.getSize();
      settings.playerWidth = w;
      settings.playerHeight = h;
      entry.savedNormalBounds = { width: w, height: h };
      scheduleSaveSettings();
    }
  });

  win.on('maximize', () => {
    setTimeout(() => layoutPlayerView(entry), 60);
    broadcastPlayerState(entry);
  });

  win.on('unmaximize', () => {
    setTimeout(() => layoutPlayerView(entry), 60);
    broadcastPlayerState(entry);
  });

  win.on('leave-full-screen', () => {
    entry.htmlFullscreen = false;
    layoutPlayerView(entry);
    setTimeout(() => layoutPlayerView(entry), 60);
    broadcastPlayerState(entry);
  });

  win.on('always-on-top-changed', () => broadcastPlayerState(entry));

  win.on('app-command', (_ev, cmd) => {
    if (wc.isDestroyed()) return;
    if (cmd === 'browser-backward' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
    else if (cmd === 'browser-forward' && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
  });

  win.on('closed', () => {
    clearTimeout(entry.compactTimer);
    if (!wc.isDestroyed()) wc.close();
    playerEntries.delete(id);
    if (lastActivePlayerId === id) {
      const remaining = Array.from(playerEntries.keys());
      lastActivePlayerId = remaining.length ? remaining[remaining.length - 1] : null;
    }
    broadcastShellState();
    refreshTrayMenu();
  });

  layoutPlayerView(entry);
  wc.loadURL(targetUrl).catch(() => {});
  broadcastShellState();
  refreshTrayMenu();
  return entry;
}

function findPlayerByHostWebContents(hostWc) {
  for (const entry of playerEntries.values()) {
    if (entry.win && !entry.win.isDestroyed() && entry.win.webContents === hostWc) {
      return entry;
    }
  }
  return null;
}

function findPlayerByViewWebContents(viewWc) {
  for (const entry of playerEntries.values()) {
    if (entry.view && !entry.view.webContents.isDestroyed() && entry.view.webContents === viewWc) {
      return entry;
    }
  }
  return null;
}

function togglePlayerCompactMode(entry) {
  if (!entry || entry.win.isDestroyed()) return;
  if (!entry.compact) {
    entry.restoreMaximized = entry.win.isMaximized();
    entry.restorePinned = entry.win.isAlwaysOnTop();
    clearTimeout(entry.compactTimer);
    if (!entry.restoreMaximized) {
      const [width, height] = entry.win.getSize();
      entry.savedNormalBounds = { width, height };
    }
    entry.compact = true;
    entry.win.setAlwaysOnTop(true);
    if (entry.restoreMaximized) {
      // Wayland applies its saved normal size asynchronously. A size request
      // made in the same turn as unmaximize() can be lost to that configure.
      const applyCompactSize = () => {
        if (!entry.compact || entry.win.isDestroyed() || entry.win.isMaximized()) return;
        entry.win.setSize(640, 380);
        layoutPlayerView(entry);
      };
      entry.win.once('unmaximize', () => {
        if (entry.compact) entry.compactTimer = setTimeout(applyCompactSize, 120);
      });
      entry.win.unmaximize();
    } else {
      entry.win.setSize(640, 380);
    }
  } else {
    entry.compact = false;
    clearTimeout(entry.compactTimer);
    entry.win.setAlwaysOnTop(Boolean(entry.restorePinned));
    const { width, height } = entry.savedNormalBounds || { width: 1180, height: 700 };
    entry.win.setSize(Math.max(460, width), Math.max(280, height));
    if (entry.restoreMaximized) {
      // Commit the normal bounds before the compositor snapshots them.
      entry.compactTimer = setTimeout(() => {
        if (!entry.win.isDestroyed() && !entry.compact && !entry.win.isMinimized()) entry.win.maximize();
      }, 150);
    }
  }
  layoutPlayerView(entry);
  setTimeout(() => layoutPlayerView(entry), 60);
  broadcastPlayerState(entry);
}

async function setThemeMode(mode) {
  settings.themeSource = mode;
  nativeTheme.themeSource = mode;
  scheduleSaveSettings();
  await syncBilibiliThemeCookie();
  syncAllPagesThemeAndPrefs();
}

function toggleThemeQuick() {
  const next = isDarkActive() ? 'light' : 'dark';
  setThemeMode(next).catch(() => {});
}

function showSettingsMenu() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const menu = Menu.buildFromTemplate([
    {
      label: '点击视频自动弹出独立播放窗（不影响搜索浏览）',
      type: 'checkbox',
      checked: settings.popoutVideos,
      click: () => {
        settings.popoutVideos = !settings.popoutVideos;
        scheduleSaveSettings();
      },
    },
    {
      label: '允许同时多开多个视频播放窗口',
      type: 'checkbox',
      checked: settings.multiPlayerWindows,
      click: () => {
        settings.multiPlayerWindows = !settings.multiPlayerWindows;
        scheduleSaveSettings();
      },
    },
    { type: 'separator' },
    {
      label: '隐藏网页自带重复顶栏（客户端沉浸外观）',
      type: 'checkbox',
      checked: settings.hideWebHeader,
      click: () => {
        settings.hideWebHeader = !settings.hideWebHeader;
        scheduleSaveSettings();
        syncAllPagesThemeAndPrefs();
      },
    },
    {
      label: '隐藏网页“下载客户端”推广按钮',
      type: 'checkbox',
      checked: settings.cleanMode,
      click: () => {
        settings.cleanMode = !settings.cleanMode;
        scheduleSaveSettings();
        syncAllPagesThemeAndPrefs();
      },
    },
    { type: 'separator' },
    {
      label: `网页缩放比例 (${Math.round((settings.zoomFactor || 1) * 100)}%)`,
      submenu: [
        { label: '90%', type: 'radio', checked: Math.round((settings.zoomFactor || 1) * 100) === 90, click: () => setPageZoom(0.9) },
        { label: '100%（默认）', type: 'radio', checked: Math.round((settings.zoomFactor || 1) * 100) === 100, click: () => setPageZoom(1.0) },
        { label: '105%', type: 'radio', checked: Math.round((settings.zoomFactor || 1) * 100) === 105, click: () => setPageZoom(1.05) },
        { label: '110%', type: 'radio', checked: Math.round((settings.zoomFactor || 1) * 100) === 110, click: () => setPageZoom(1.1) },
        { label: '120%', type: 'radio', checked: Math.round((settings.zoomFactor || 1) * 100) === 120, click: () => setPageZoom(1.2) },
      ],
    },
    {
      label: '界面深浅色',
      submenu: [
        { label: '深色模式（默认）', type: 'radio', checked: settings.themeSource === 'dark', click: () => setThemeMode('dark') },
        { label: '浅色模式', type: 'radio', checked: settings.themeSource === 'light', click: () => setThemeMode('light') },
        { label: '跟随系统', type: 'radio', checked: settings.themeSource === 'system', click: () => setThemeMode('system') },
      ],
    },
    {
      label: '主窗口置顶',
      type: 'checkbox',
      checked: mainWindow.isAlwaysOnTop(),
      click: () => {
        mainWindow.setAlwaysOnTop(!mainWindow.isAlwaysOnTop());
        broadcastShellState();
        refreshTrayMenu();
      },
    },
    {
      label: '点击关闭按钮时最小化到托盘',
      type: 'checkbox',
      checked: settings.closeToTray,
      click: () => {
        settings.closeToTray = !settings.closeToTray;
        scheduleSaveSettings();
        refreshTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: isLoggedIn ? '前往个人空间' : '扫码 / 账号登录 B 站',
      click: () => {
        if (mainView && !mainView.webContents.isDestroyed()) {
          mainView.webContents.loadURL(isLoggedIn ? 'https://space.bilibili.com/' : BILI_LOGIN_URL).catch(() => {});
        }
      },
    },
    {
      label: '刷新当前页面 (F5)',
      click: () => {
        if (mainView && !mainView.webContents.isDestroyed()) mainView.webContents.reload();
      },
    },
    {
      label: '打开开发者工具 (F12)',
      click: () => {
        if (mainView && !mainView.webContents.isDestroyed()) {
          mainView.webContents.openDevTools({ mode: 'detach' });
        }
      },
    },
    { type: 'separator' },
    {
      label: '彻底退出哔哩哔哩',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  const [, h] = mainWindow.getContentSize();
  menu.popup({ window: mainWindow, x: SIDEBAR_WIDTH + 4, y: Math.max(80, h - 220) });
}

function ensureMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function refreshTrayMenu() {
  if (!tray) return;
  const visible = mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible();
  const menu = Menu.buildFromTemplate([
    {
      label: visible ? '隐藏主窗口' : '显示哔哩哔哩',
      click: () => {
        if (!mainWindow || mainWindow.isDestroyed()) createMainWindow();
        else if (mainWindow.isVisible()) mainWindow.hide();
        else ensureMainWindow();
        refreshTrayMenu();
      },
    },
    ...(playerEntries.size > 0
      ? [
          {
            label: `聚焦播放窗口 (${playerEntries.size})`,
            click: () => {
              const target = playerEntries.get(lastActivePlayerId) || playerEntries.values().next().value;
              if (target && !target.win.isDestroyed()) {
                target.win.show();
                target.win.focus();
              }
            },
          },
        ]
      : []),
    { type: 'separator' },
    {
      label: '点击关闭按钮时最小化到托盘',
      type: 'checkbox',
      checked: settings.closeToTray,
      click: () => {
        settings.closeToTray = !settings.closeToTray;
        scheduleSaveSettings();
        refreshTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: '彻底退出哔哩哔哩',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function setupTray() {
  const icon = getAppIcon();
  if (!icon) return;
  try {
    tray = new Tray(icon.resize({ width: 22, height: 22 }));
    tray.setToolTip('哔哩哔哩');
    tray.on('click', () => {
      if (!mainWindow || mainWindow.isDestroyed()) createMainWindow();
      else if (mainWindow.isVisible() && mainWindow.isFocused()) mainWindow.hide();
      else ensureMainWindow();
      refreshTrayMenu();
    });
    refreshTrayMenu();
  } catch {
    tray = null;
  }
}

function createMainWindow(initialUrl = BILI_HOME_URL) {
  mainWindow = new BrowserWindow({
    width: settings.width,
    height: settings.height,
    minWidth: 880,
    minHeight: 580,
    frame: false,
    show: false,
    backgroundColor: getWindowBgColor(),
    icon: getAppIcon(),
    title: '哔哩哔哩',
    webPreferences: {
      preload: path.join(__dirname, 'shell-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'shell.html'));

  mainView = createContentView();
  mainWindow.contentView.addChildView(mainView);
  attachCommonWebHandlers(mainView.webContents, { isPlayer: false });

  const wc = mainView.webContents;
  wc.on('did-start-loading', () => broadcastShellState());
  wc.on('did-stop-loading', () => broadcastShellState());
  wc.on('did-navigate', () => {
    broadcastShellState();
    refreshLoginStatus();
  });
  wc.on('did-navigate-in-page', () => broadcastShellState());
  wc.on('page-title-updated', (_ev, title) => {
    const clean = (title || '哔哩哔哩').replace(/_哔哩哔哩_bilibili$/i, '').trim() || '哔哩哔哩';
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setTitle(`${clean} - 哔哩哔哩`);
  });

  wc.on('enter-html-full-screen', () => {
    mainWasFullscreenBeforeHtml = mainWindow.isFullScreen();
    mainHtmlFullscreen = true;
    if (!mainWasFullscreenBeforeHtml) mainWindow.setFullScreen(true);
    scheduleMainLayoutSettle();
    broadcastShellState();
  });

  wc.on('leave-html-full-screen', () => {
    mainHtmlFullscreen = false;
    if (!mainWasFullscreenBeforeHtml && mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen()) {
      mainWindow.setFullScreen(false);
    }
    scheduleMainLayoutSettle();
    broadcastShellState();
  });

  // 焦点在顶栏/侧栏时支持全局快捷键
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.alt && !input.control && !input.meta && !input.shift) {
      if (input.key === 'ArrowLeft') {
        event.preventDefault();
        if (!wc.isDestroyed() && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
        wc.focus();
        return;
      }
      if (input.key === 'ArrowRight') {
        event.preventDefault();
        if (!wc.isDestroyed() && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
        wc.focus();
        return;
      }
    }
    if (input.key === 'F5' && !wc.isDestroyed()) {
      event.preventDefault();
      wc.reload();
      wc.focus();
      return;
    }
    if (input.key === 'F11') {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      return;
    }
    if (input.control && !input.alt && !input.shift && input.key.toLowerCase() === 'k') {
      event.preventDefault();
      mainWindow.webContents.send('shell:focus-search');
    }
  });

  mainWindow.once('ready-to-show', () => {
    if (settings.maximized) mainWindow.maximize();
    mainWindow.show();
    scheduleMainLayoutSettle();
  });

  mainWindow.webContents.once('did-finish-load', () => {
    broadcastShellState();
  });

  mainWindow.on('resize', () => {
    layoutMainView();
    if (!mainWindow.isMaximized() && !mainWindow.isFullScreen()) {
      const [w, h] = mainWindow.getSize();
      settings.width = w;
      settings.height = h;
      scheduleSaveSettings();
    }
  });

  mainWindow.on('maximize', () => {
    settings.maximized = true;
    scheduleSaveSettings();
    scheduleMainLayoutSettle();
    broadcastShellState();
  });

  mainWindow.on('unmaximize', () => {
    settings.maximized = false;
    scheduleSaveSettings();
    scheduleMainLayoutSettle();
    broadcastShellState();
  });

  mainWindow.on('enter-full-screen', () => {
    scheduleMainLayoutSettle();
    broadcastShellState();
  });

  mainWindow.on('leave-full-screen', () => {
    mainHtmlFullscreen = false;
    scheduleMainLayoutSettle();
    broadcastShellState();
  });

  mainWindow.on('app-command', (_ev, cmd) => {
    if (wc.isDestroyed()) return;
    if (cmd === 'browser-backward' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
    else if (cmd === 'browser-forward' && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
  });

  mainWindow.on('close', (event) => {
    if (settings.closeToTray && !isQuitting && tray) {
      event.preventDefault();
      mainWindow.hide();
      refreshTrayMenu();
      return;
    }
    for (const entry of Array.from(playerEntries.values())) {
      if (!entry.win.isDestroyed()) entry.win.destroy();
    }
    playerEntries.clear();
    if (mainView && !mainView.webContents.isDestroyed()) mainView.webContents.close();
    mainView = null;
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  layoutMainView();
  if (settings.popoutVideos && isPlayableVideoUrl(initialUrl)) {
    wc.loadURL(BILI_HOME_URL).catch(() => {});
    openPlayerWindow(initialUrl, { forceNew: false });
  } else {
    wc.loadURL(initialUrl).catch(() => {});
  }
}

function registerIpcHandlers() {
  ipcMain.on('shell:ready', () => broadcastShellState());

  ipcMain.on('shell:nav', (_ev, action) => {
    if (!mainView || mainView.webContents.isDestroyed()) return;
    const wc = mainView.webContents;
    if (action === 'back' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
    else if (action === 'forward' && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
    else if (action === 'reload') wc.reload();
    else if (action === 'home') wc.loadURL(BILI_HOME_URL).catch(() => {});
    wc.focus();
  });

  ipcMain.on('shell:goto', (_ev, url) => {
    if (!isBilibiliUrl(url)) return;
    if (mainView && !mainView.webContents.isDestroyed()) {
      mainView.webContents.loadURL(url).catch(() => {});
      mainView.webContents.focus();
    }
  });

  ipcMain.on('shell:search', (_ev, keyword) => {
    const targetUrl = buildSearchUrl(keyword);
    if (mainView && !mainView.webContents.isDestroyed()) {
      mainView.webContents.loadURL(targetUrl).catch(() => {});
      mainView.webContents.focus();
    }
  });

  ipcMain.on('shell:avatar', () => {
    if (!mainView || mainView.webContents.isDestroyed()) return;
    const target = isLoggedIn ? 'https://space.bilibili.com/' : BILI_LOGIN_URL;
    mainView.webContents.loadURL(target).catch(() => {});
    mainView.webContents.focus();
  });

  ipcMain.on('shell:toggle-theme', () => toggleThemeQuick());
  ipcMain.on('shell:open-settings', () => showSettingsMenu());
  ipcMain.on('shell:focus-content', () => {
    if (mainView && !mainView.webContents.isDestroyed()) mainView.webContents.focus();
  });

  ipcMain.on('shell:window', (_ev, action) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (action === 'minimize') mainWindow.minimize();
    else if (action === 'maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
    } else if (action === 'close') {
      mainWindow.close();
    }
  });

  // 来自 B 站页面 preload 的安全事件
  ipcMain.on('bili:mouse-nav', (ev, dir) => {
    const wc = ev.sender;
    if (!wc || wc.isDestroyed()) return;
    if (dir === 'back' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
    else if (dir === 'forward' && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
  });

  ipcMain.on('bili:reload-self', (ev) => {
    const wc = ev.sender;
    if (wc && !wc.isDestroyed()) wc.reload();
  });

  ipcMain.on('bili:new-window-intent', (ev) => {
    if (mainView && ev.sender === mainView.webContents) {
      mainLastNewWinIntentAt = Date.now();
      return;
    }
    const entry = findPlayerByViewWebContents(ev.sender);
    if (entry) entry.lastNewWinIntentAt = Date.now();
  });

  ipcMain.on('bili:open-video', (ev, rawUrl) => {
    if (!isPlayableVideoUrl(rawUrl)) return;
    if (mainView && ev.sender === mainView.webContents) {
      const forceNew = Date.now() - mainLastNewWinIntentAt < 600;
      routeBiliUrlFromMain(rawUrl, { forceNewPlayer: forceNew });
    }
  });

  // 独立播放窗口事件
  ipcMain.on('player:ready', (ev) => {
    const entry = findPlayerByHostWebContents(ev.sender);
    if (entry) broadcastPlayerState(entry);
  });

  ipcMain.on('player:action', (ev, action) => {
    const entry = findPlayerByHostWebContents(ev.sender);
    if (!entry || entry.win.isDestroyed()) return;
    const wc = entry.view.webContents;
    if (action === 'home') {
      // Wayland can decline a focus request while the player is on top.
      // Minimise only this window, leaving its video and history intact.
      if (!entry.win.isMinimized()) entry.win.minimize();
      ensureMainWindow();
      if (mainView && !mainView.webContents.isDestroyed()) mainView.webContents.focus();
    } else if (action === 'close') entry.win.close();
    else if (action === 'minimize') entry.win.minimize();
    else if (action === 'maximize') {
      if (entry.win.isMaximized()) entry.win.unmaximize();
      else entry.win.maximize();
    } else if (action === 'pin') {
      entry.win.setAlwaysOnTop(!entry.win.isAlwaysOnTop());
      broadcastPlayerState(entry);
    } else if (action === 'compact') {
      togglePlayerCompactMode(entry);
    } else if (action === 'reload' && !wc.isDestroyed()) {
      wc.reload();
    } else if (action === 'back' && !wc.isDestroyed() && wc.navigationHistory.canGoBack()) {
      wc.navigationHistory.goBack();
    } else if (action === 'forward' && !wc.isDestroyed() && wc.navigationHistory.canGoForward()) {
      wc.navigationHistory.goForward();
    }
  });
}

function extractBiliArgUrl(argv) {
  if (!Array.isArray(argv)) return null;
  for (const arg of argv.slice(1)) {
    if (typeof arg === 'string' && isBilibiliUrl(arg)) return arg;
  }
  return null;
}

const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('second-instance', (_ev, argv) => {
    const url = extractBiliArgUrl(argv);
    if (url && settings.popoutVideos && isPlayableVideoUrl(url)) {
      openPlayerWindow(url, { forceNew: false });
      return;
    }
    ensureMainWindow();
    if (url && mainView && !mainView.webContents.isDestroyed()) {
      mainView.webContents.loadURL(url).catch(() => {});
    }
  });

  app.whenReady().then(async () => {
    loadSettings();
    nativeTheme.themeSource = settings.themeSource;
    nativeTheme.on('updated', async () => {
      if (settings.themeSource === 'system') {
        await syncBilibiliThemeCookie();
        syncAllPagesThemeAndPrefs();
      }
    });

    const ses = session.defaultSession;
    ses.setUserAgent(getChromeUserAgent());
    ses.cookies.on('changed', (_event, cookie) => {
      if (cookie.name === 'SESSDATA' && /(^|\.)bilibili\.com$/i.test(cookie.domain)) {
        refreshLoginStatus();
      }
    });

    const ALLOWED_PERMISSIONS = new Set([
      'fullscreen',
      'clipboard-read',
      'clipboard-sanitized-write',
      'media',
      'pointerLock',
      'window-management',
    ]);
    ses.setPermissionRequestHandler((wc, permission, callback) => {
      const originUrl = wc ? wc.getURL() : '';
      callback(isBilibiliUrl(originUrl) && ALLOWED_PERMISSIONS.has(permission));
    });

    // 在加载首页之前先写好 B 站官方 theme_style Cookie，保证首屏即为深色主题
    await syncBilibiliThemeCookie();
    await refreshLoginStatus();

    registerIpcHandlers();
    setupTray();

    const startUrl = extractBiliArgUrl(process.argv) || BILI_HOME_URL;
    createMainWindow(startUrl);
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
