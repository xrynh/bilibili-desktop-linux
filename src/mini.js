'use strict';

(() => {
  const api = window.biliPlayer;
  if (!api) return;

  const btnHome = document.getElementById('p-home');
  const btnBack = document.getElementById('p-back');
  const btnForward = document.getElementById('p-forward');
  const btnCompact = document.getElementById('p-compact');
  const btnPin = document.getElementById('p-pin');
  const btnMin = document.getElementById('p-min');
  const btnMax = document.getElementById('p-max');
  const btnClose = document.getElementById('p-close');

  btnBack.addEventListener('click', () => api.action('back'));
  btnForward.addEventListener('click', () => api.action('forward'));
  btnHome.addEventListener('click', () => api.action('home'));
  btnCompact.addEventListener('click', () => api.action('compact'));
  btnPin.addEventListener('click', () => api.action('pin'));
  btnMin.addEventListener('click', () => api.action('minimize'));
  btnMax.addEventListener('click', () => api.action('maximize'));
  btnClose.addEventListener('click', () => api.action('close'));

  api.onState((state) => {
    const isDark = Boolean(state.dark);
    document.body.classList.toggle('page-pending', Boolean(state.isLoading));
    document.body.classList.toggle('theme-dark', isDark);
    document.body.classList.toggle('theme-light', !isDark);
    document.body.classList.toggle('html-fullscreen', Boolean(state.htmlFullscreen));

    document.title = state.title || '哔哩哔哩 · 播放窗口';
    btnBack.disabled = !state.canGoBack;
    btnForward.disabled = !state.canGoForward;
    btnCompact.classList.toggle('active', Boolean(state.compact));
    btnCompact.title = state.compact ? '还原为标准播放窗' : '切换迷你悬浮小窗 (640×380 置顶)';
    btnCompact.setAttribute('aria-pressed', String(Boolean(state.compact)));
    btnPin.classList.toggle('active', Boolean(state.alwaysOnTop));
    btnPin.setAttribute('aria-pressed', String(Boolean(state.alwaysOnTop)));
  });

  api.ready();
})();
