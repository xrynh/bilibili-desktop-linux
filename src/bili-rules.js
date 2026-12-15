'use strict';

/**
 * 新版仿 Windows B 站桌面客户端 —— URL 分类与导航模型（纯函数，零外部依赖）
 *
 * 交互核心：
 * - 主窗口负责：首页（直播/推荐/热门/追番/影视）、精选、动态、我的、搜索、个人空间、消息、历史
 * - 独立播放窗负责：视频（BV/av）、番剧/影视播放（ep/ss）、课堂、播放列表、直播间
 * - 搜索、看空间、刷动态全部在主窗内切换，完全不影响已弹出的独立视频播放窗口
 */

const BILI_HOME_URL = 'https://www.bilibili.com/';
const BILI_LOGIN_URL = 'https://passport.bilibili.com/login';

const BILI_SUFFIXES = [
  'bilibili.com',
  'b23.tv',
  'bili2233.cn',
  'biligame.com',
  'acg.tv',
  'hdslb.com',
];

const OAUTH_EXACT_HOSTS = new Set([
  'open.weixin.qq.com',
  'graph.qq.com',
  'xui.ptlogin2.qq.com',
  'ssl.ptlogin2.qq.com',
  'ui.ptlogin2.qq.com',
  'api.weibo.com',
  'openapi.alipay.com',
  'auth.alipay.com',
  'excashier.alipay.com',
  'cashier.alipay.com',
]);

// 左侧主导航（复刻新版 Windows B 站客户端 4 大核心入口）
const PRIMARY_SECTIONS = [
  {
    id: 'home',
    label: '首页',
    defaultUrl: 'https://www.bilibili.com/',
    tabs: [
      { id: 'live', label: '直播', url: 'https://live.bilibili.com/' },
      { id: 'recommend', label: '推荐', url: 'https://www.bilibili.com/' },
      { id: 'hot', label: '热门', url: 'https://www.bilibili.com/v/popular/all' },
      { id: 'anime', label: '追番', url: 'https://www.bilibili.com/anime' },
      { id: 'cinema', label: '影视', url: 'https://www.bilibili.com/movie' },
    ],
  },
  {
    id: 'featured',
    label: '精选',
    defaultUrl: 'https://www.bilibili.com/v/popular/weekly',
    tabs: [
      { id: 'weekly', label: '每周必看', url: 'https://www.bilibili.com/v/popular/weekly' },
      { id: 'history_must', label: '入站必刷', url: 'https://www.bilibili.com/v/popular/history' },
      { id: 'rank', label: '排行榜', url: 'https://www.bilibili.com/v/popular/rank/all' },
      { id: 'variety', label: '纪录片', url: 'https://www.bilibili.com/documentary' },
    ],
  },
  {
    id: 'dynamic',
    label: '动态',
    defaultUrl: 'https://t.bilibili.com/',
    tabs: [
      { id: 'dyn_all', label: '全部动态', url: 'https://t.bilibili.com/' },
      { id: 'dyn_video', label: '视频投稿', url: 'https://t.bilibili.com/?tab=video' },
      { id: 'dyn_article', label: '专栏动态', url: 'https://t.bilibili.com/?tab=article' },
    ],
  },
  {
    id: 'mine',
    label: '我的',
    defaultUrl: 'https://space.bilibili.com/',
    tabs: [
      { id: 'space', label: '个人空间', url: 'https://space.bilibili.com/' },
      { id: 'history', label: '历史记录', url: 'https://www.bilibili.com/history' },
      { id: 'watchlater', label: '稍后再看', url: 'https://www.bilibili.com/watchlater/#/list' },
      { id: 'creator', label: '创作中心', url: 'https://member.bilibili.com/platform/home' },
    ],
  },
];

function parseSafeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password) return null;
  return url;
}

function hostMatchesSuffix(hostname, suffixes) {
  const host = hostname.toLowerCase();
  return suffixes.some((suffix) => host === suffix || host.endsWith('.' + suffix));
}

function isBilibiliUrl(rawUrl) {
  const url = parseSafeHttpUrl(rawUrl);
  if (!url) return false;
  return hostMatchesSuffix(url.hostname, BILI_SUFFIXES);
}

function isOAuthPopupUrl(rawUrl) {
  const url = parseSafeHttpUrl(rawUrl);
  if (!url) return false;
  const host = url.hostname.toLowerCase();
  if (OAUTH_EXACT_HOSTS.has(host)) return true;
  if (host.endsWith('.ptlogin2.qq.com') || host.endsWith('.alipay.com')) return true;
  return false;
}

/**
 * 判断是否为应该弹出独立播放窗口的“媒体播放页”（视频、番剧、影视、课程、合集、直播间）
 * 注意：直播大厅首页 live.bilibili.com/ 或分区页不是直播间，留在主窗口浏览；
 * 只有具体房间号 live.bilibili.com/<房间号> 才弹出播放窗口。
 */
function isPlayableVideoUrl(rawUrl) {
  const url = parseSafeHttpUrl(rawUrl);
  if (!url) return false;
  const host = url.hostname.toLowerCase();
  const route = url.pathname.replace(
    /^\/[a-z]{2,3}(?:-[a-z]{4})?(?:-(?:[a-z]{2}|[0-9]{3}))?(?=\/)/i,
    ''
  );
  if (host === 'live.bilibili.com') {
    return /^\/(?:blanc\/)?\d+(?:\/|$)/.test(route);
  }
  if (
    host === 'www.bilibili.com' ||
    host === 'bilibili.com' ||
    host === 'm.bilibili.com' ||
    host === 'bangumi.bilibili.com'
  ) {
    return /^\/(?:video\/(?:BV[\da-z]+|av\d+)|bangumi\/play\/(?:ep|ss)\d+|cheese\/play\/(?:ep|ss)\d+|(?:medialist\/play|list)\/[^/]+|festival\/[^/]+)(?:\/|$)/i.test(
      route
    );
  }
  return false;
}

// Extract an explicit locale prefix that Bilibili itself selected on any
// *.bilibili.com page, avoiding 2-letter site routes like /v/ or /tv.
function extractBiliLocale(rawUrl) {
  const url = parseSafeHttpUrl(rawUrl);
  if (!url || !hostMatchesSuffix(url.hostname, ['bilibili.com'])) return '';
  const m = url.pathname.match(
    /^\/((?:[a-z]{2}-[A-Z][a-z]{3}(?:-[A-Z]{2})?|[a-z]{2}-[A-Z]{2})(?=\/|$)|(?:en|ja|ko|th|vi|id|ms)(?=\/(?:video|list|watchlater|all|v\/popular|history)(?:\/|$)))/
  );
  return m ? m[1] : '';
}

// Reuse only a locale that the site actually selected in this session.
// Preserve list state, playback position and encoded query bytes verbatim.
function localizePlayerUrl(raw, source) {
  const dest = parseSafeHttpUrl(raw);
  if (!dest || dest.origin !== 'https://www.bilibili.com') return raw;
  let locale = '';
  if (typeof source === 'string') {
    if (/^https?:\/\//i.test(source)) {
      locale = extractBiliLocale(source);
    } else if (/^(?:[a-z]{2}-[A-Z][a-z]{3}(?:-[A-Z]{2})?|[a-z]{2}-[A-Z]{2}|en|ja|ko|th|vi|id|ms)$/.test(source)) {
      locale = source;
    }
  }
  if (!locale || !/^\/(?:video\/(?:BV[\da-z]+|av\d+)|list\/[^/]+)(?:\/|$)/i.test(dest.pathname)) return raw;
  if (dest.searchParams.has('lang') || dest.searchParams.has('locale')) return raw;
  dest.pathname = '/' + locale + dest.pathname;
  return dest.href;
}

function buildSearchUrl(keyword) {
  const q = String(keyword || '').trim();
  if (!q) return 'https://search.bilibili.com/';
  return `https://search.bilibili.com/all?keyword=${encodeURIComponent(q)}`;
}

/**
 * 根据当前主窗口 URL 反推激活的左侧栏目与顶栏频道 Tab
 */
function resolveNavState(rawUrl) {
  const url = parseSafeHttpUrl(rawUrl);
  if (!url) {
    return { sectionId: 'home', tabId: 'recommend', isSearch: false, isMessage: false };
  }
  const host = url.hostname.toLowerCase();
  const locale = extractBiliLocale(rawUrl);
  const p = locale ? url.pathname.slice(locale.length + 1) || '/' : url.pathname;
  const tabParam = url.searchParams.get('tab') || '';

  if (host === 'search.bilibili.com') {
    return { sectionId: 'home', tabId: '', isSearch: true, isMessage: false };
  }
  if (host === 'message.bilibili.com') {
    return { sectionId: 'mine', tabId: '', isSearch: false, isMessage: true };
  }
  if (host === 't.bilibili.com') {
    if (tabParam === 'video') return { sectionId: 'dynamic', tabId: 'dyn_video', isSearch: false, isMessage: false };
    if (tabParam === 'article') return { sectionId: 'dynamic', tabId: 'dyn_article', isSearch: false, isMessage: false };
    return { sectionId: 'dynamic', tabId: 'dyn_all', isSearch: false, isMessage: false };
  }
  if (host === 'live.bilibili.com') {
    return { sectionId: 'home', tabId: 'live', isSearch: false, isMessage: false };
  }
  if (host === 'space.bilibili.com') {
    return { sectionId: 'mine', tabId: 'space', isSearch: false, isMessage: false };
  }
  if (host === 'member.bilibili.com') {
    return { sectionId: 'mine', tabId: 'creator', isSearch: false, isMessage: false };
  }
  if (host === 'www.bilibili.com' || host === 'bilibili.com') {
    if (p.startsWith('/v/popular/weekly')) return { sectionId: 'featured', tabId: 'weekly', isSearch: false, isMessage: false };
    if (p.startsWith('/v/popular/history')) return { sectionId: 'featured', tabId: 'history_must', isSearch: false, isMessage: false };
    if (p.startsWith('/v/popular/rank')) return { sectionId: 'featured', tabId: 'rank', isSearch: false, isMessage: false };
    if (p.startsWith('/documentary')) return { sectionId: 'featured', tabId: 'variety', isSearch: false, isMessage: false };
    if (p.startsWith('/v/popular')) return { sectionId: 'home', tabId: 'hot', isSearch: false, isMessage: false };
    if (p.startsWith('/anime') || p.startsWith('/guochuang')) return { sectionId: 'home', tabId: 'anime', isSearch: false, isMessage: false };
    if (p.startsWith('/movie') || p.startsWith('/tv') || p.startsWith('/variety') || p.startsWith('/cinema')) {
      return { sectionId: 'home', tabId: 'cinema', isSearch: false, isMessage: false };
    }
    if (p.startsWith('/history')) return { sectionId: 'mine', tabId: 'history', isSearch: false, isMessage: false };
    if (p.startsWith('/watchlater')) return { sectionId: 'mine', tabId: 'watchlater', isSearch: false, isMessage: false };
    if (p === '/' || p === '') return { sectionId: 'home', tabId: 'recommend', isSearch: false, isMessage: false };
  }

  return { sectionId: 'home', tabId: '', isSearch: false, isMessage: false };
}

function classifyUrl(rawUrl) {
  if (!rawUrl || rawUrl === 'about:blank') return 'blank';
  if (isBilibiliUrl(rawUrl)) return 'in-app';
  if (isOAuthPopupUrl(rawUrl)) return 'oauth';
  if (parseSafeHttpUrl(rawUrl)) return 'external';
  return 'ignore';
}

module.exports = {
  BILI_HOME_URL,
  BILI_LOGIN_URL,
  PRIMARY_SECTIONS,
  parseSafeHttpUrl,
  isBilibiliUrl,
  isOAuthPopupUrl,
  isPlayableVideoUrl,
  extractBiliLocale,
  localizePlayerUrl,
  buildSearchUrl,
  resolveNavState,
  classifyUrl,
};
