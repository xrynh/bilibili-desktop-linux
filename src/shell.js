'use strict';

(() => {
  const api = window.biliShell;
  if (!api) return;

  const appEl = document.getElementById('app');
  const btnBack = document.getElementById('btn-back');
  const btnLogo = document.getElementById('btn-logo');
  const btnAvatar = document.getElementById('btn-avatar');
  const btnHistory = document.getElementById('btn-history');
  const btnMessage = document.getElementById('btn-message');
  const btnTheme = document.getElementById('btn-theme');
  const btnSettings = document.getElementById('btn-settings');
  const iconSun = document.getElementById('icon-sun');
  const iconMoon = document.getElementById('icon-moon');
  const sidebarNav = document.getElementById('sidebar-nav');
  const channelTabsEl = document.getElementById('channel-tabs');
  const searchForm = document.getElementById('search-form');
  const searchInput = document.getElementById('search-input');
  const btnMin = document.getElementById('btn-min');
  const btnMax = document.getElementById('btn-max');
  const btnClose = document.getElementById('btn-close');

  const RAIL_ICONS = {
    home: '<path class="active-fill" d="M3.6 9.2 10 2.8l6.4 6.4v6.2a1.6 1.6 0 0 1-1.6 1.6h-2.7v-4.7H7.9V17H5.2a1.6 1.6 0 0 1-1.6-1.6Z"/>',
    featured: '<path class="active-fill" d="M10 2.8C10.6 6.75 13.25 8.6 17.2 10 13.25 11.4 10.6 13.25 10 17.2 9.4 13.25 6.75 11.4 2.8 10 6.75 8.6 9.4 6.75 10 2.8Z"/>',
    dynamic: '<path class="active-fill" d="M11.4 3.1 4.9 11.2h4.2l-.7 5.7 7-8.1h-4.2Z"/>',
    mine: '<g class="icon-idle"><rect x="3.6" y="5.2" width="12.8" height="10.4" rx="3"/><circle cx="7.5" cy="9.9" r="1.15" fill="currentColor" stroke="none"/><circle cx="12.5" cy="9.9" r="1.15" fill="currentColor" stroke="none"/><path d="M7.6 12.8c.7.9 1.5 1.35 2.4 1.35s1.7-.45 2.4-1.35"/></g><path class="icon-active" fill="currentColor" fill-rule="evenodd" stroke="none" d="M7 5.2h6.4a3 3 0 0 1 3 3v4.4a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8.2a3 3 0 0 1 3-3ZM6.35 9.9a1.15 1.15 0 1 0 2.3 0a1.15 1.15 0 1 0-2.3 0ZM11.35 9.9a1.15 1.15 0 1 0 2.3 0a1.15 1.15 0 1 0-2.3 0Z"/>',
  };

  let cachedSections = [];
  let renderedRail = false;
  let lastSearchSyncUrl = '';

  function renderRail(sections, activeSectionId) {
    if (!renderedRail && Array.isArray(sections) && sections.length > 0) {
      renderedRail = true;
      cachedSections = sections;
      sidebarNav.innerHTML = '';
      for (const sec of sections) {
        const btn = document.createElement('button');
        btn.className = 'rail-nav-btn';
        btn.dataset.section = sec.id;
        btn.title = sec.label;
        const svgPath = RAIL_ICONS[sec.id] || RAIL_ICONS.home;
        btn.innerHTML = `<svg viewBox="0 0 20 20">${svgPath}</svg><span class="rail-nav-label">${sec.label}</span>`;
        btn.addEventListener('click', () => api.goto(sec.defaultUrl));
        sidebarNav.appendChild(btn);
      }
    }

    for (const btn of sidebarNav.querySelectorAll('.rail-nav-btn')) {
      btn.classList.toggle('active', btn.dataset.section === activeSectionId);
    }
  }

  let tabKey;
  function renderChannelTabs(state) {
    const key = JSON.stringify([state.sectionId, state.tabId, state.isMessage, state.isSearch, state.searchQuery]);
    if (key === tabKey) return;
    tabKey = key;
    channelTabsEl.innerHTML = '';

    if (state.isSearch) {
      const searchTab = document.createElement('button');
      searchTab.className = 'channel-tab active';
      searchTab.setAttribute('role', 'tab');
      searchTab.textContent = state.searchQuery ? `搜索：${state.searchQuery}` : '搜索结果';
      searchTab.addEventListener('click', () => {
        searchInput.focus();
        searchInput.select();
      });
      channelTabsEl.appendChild(searchTab);

      const quickBack = [
        { label: '推荐', url: 'https://www.bilibili.com/' },
        { label: '热门', url: 'https://www.bilibili.com/v/popular/all' },
      ];
      for (const item of quickBack) {
        const b = document.createElement('button');
        b.className = 'channel-tab';
        b.textContent = item.label;
        b.addEventListener('click', () => api.goto(item.url));
        channelTabsEl.appendChild(b);
      }
      return;
    }

    if (state.isMessage) {
      const msgTab = document.createElement('button');
      msgTab.className = 'channel-tab active';
      msgTab.textContent = '消息中心';
      channelTabsEl.appendChild(msgTab);
      return;
    }

    const sec = cachedSections.find((s) => s.id === state.sectionId) || cachedSections[0];
    if (!sec || !Array.isArray(sec.tabs)) return;

    for (const tab of sec.tabs) {
      const btn = document.createElement('button');
      btn.className = 'channel-tab';
      if (tab.id === state.tabId) btn.classList.add('active');
      btn.setAttribute('role', 'tab');
      btn.textContent = tab.label;
      btn.addEventListener('click', () => api.goto(tab.url));
      channelTabsEl.appendChild(btn);
    }
  }

  btnBack.addEventListener('click', () => api.nav('back'));
  btnBack.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    api.nav('forward');
  });

  btnLogo.addEventListener('click', () => api.nav('home'));
  btnAvatar.addEventListener('click', () => api.avatarClick());
  btnHistory.addEventListener('click', () => api.goto('https://www.bilibili.com/history'));
  btnMessage.addEventListener('click', () => api.goto('https://message.bilibili.com/'));
  btnTheme.addEventListener('click', () => api.toggleTheme());
  btnSettings.addEventListener('click', () => api.openSettings());

  btnMin.addEventListener('click', () => api.windowAction('minimize'));
  btnMax.addEventListener('click', () => api.windowAction('maximize'));
  btnClose.addEventListener('click', () => api.windowAction('close'));

  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    api.search(searchInput.value);
    searchInput.blur();
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      searchInput.blur();
      api.focusContent();
    }
  });

  api.onFocusSearch(() => {
    searchInput.focus();
    searchInput.select();
  });

  api.onState((state) => {
    const isDark = Boolean(state.dark);
    document.body.classList.toggle('page-pending', Boolean(state.isLoading));
    document.body.classList.toggle('theme-dark', isDark);
    document.body.classList.toggle('theme-light', !isDark);
    appEl.classList.toggle('html-fullscreen', Boolean(state.htmlFullscreen));

    btnBack.disabled = !state.canGoBack;
    btnMessage.classList.toggle('active', Boolean(state.isMessage));
    btnAvatar.classList.toggle('logged-in', Boolean(state.isLoggedIn));
    btnAvatar.title = state.isLoggedIn ? '我的个人空间（已登录）' : '未登录 · 点击扫码登录 B 站';

    // 深色下显示太阳图标（点击切浅色），浅色下显示月亮图标（点击切深色），与官方客户端一致
    iconSun.classList.toggle('hidden', !isDark);
    iconMoon.classList.toggle('hidden', isDark);
    btnTheme.title = isDark ? '当前：深色模式（点击切换浅色）' : '当前：浅色模式（点击切换深色）';

    if (state.isSearch && state.currentUrl !== lastSearchSyncUrl) {
      lastSearchSyncUrl = state.currentUrl;
      if (document.activeElement !== searchInput && state.searchQuery) {
        searchInput.value = state.searchQuery;
      }
    }

    renderRail(state.sections, state.sectionId);
    renderChannelTabs(state);
  });

  api.ready();
})();
