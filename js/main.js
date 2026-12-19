'use strict';
/* ===== boot + global event delegation ===== */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act];
  if (fn) { unlockAudio(); fn(el, e); }
});
document.addEventListener('input', e => {
  const el = e.target.closest('[data-in]');
  if (!el) return;
  const fn = INP[el.dataset.in];
  if (fn) fn(el, e);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeTopSheet();
  if (e.key === 'Enter' && e.target.matches('.wname, .note-in, input.num')) e.target.blur();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.rest) tickRest(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S.settings.theme === 'auto') applyTheme(); });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (TAB === 'settings') renderView(); });

applyTheme();
renderNav();
renderView();
if (S.rest) showRestBar();
if (S.active) wakeOn();
syncIfStale();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW registration failed', err));
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) toast('App updated – reload to use the latest version', 5000);
  });
}
