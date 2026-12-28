/** app.js — 起動とハッシュルーター */
import { store } from './store.js';
import { isConfigured } from './config.js';
import { $, $$, snack } from './ui.js';
import addView from './views/add.js';
import spendView from './views/spend.js';
import aheadView from './views/ahead.js';
import pairView from './views/pair.js';
import settingsView from './views/settings.js';
import loginView from './views/login.js';
import { registerSW, startSync } from './push.js';
import './recur.js';   // 繰り返しの支出を予定にする
import { introOnBoot } from './intro.js';
import { kickoffWatch } from './kickoff.js';

const ROUTES = {
  add:      { title: '記入', view: addView },
  spend:    { title: '出費', view: spendView, wide: true },
  ahead:    { title: '残高', view: aheadView },
  pair:     { title: '共同財布', view: pairView },
  settings: { title: '設定', view: settingsView },
  login:    { title: 'ログイン', view: loginView },
};

let cleanup = null;
async function route() {
  let name = (location.hash.replace(/^#\/?/, '').split('?')[0]) || 'spend';
  if (!ROUTES[name]) name = 'spend';
  if (store.mode === 'live' && !store.me && name !== 'login' && name !== 'settings') { location.hash = '#/login'; return; }
  const r = ROUTES[name];
  $('#title').textContent = r.title;
  $$('#navbar a').forEach(a => a.dataset.tab === name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('#navbar').hidden = name === 'login';
  const root = $('#view');
  root.classList.toggle('wide', !!r.wide);
  if ($('#sheet').open) $('#sheet').close();   // 画面を移ったら、開いていたシートは閉じる
  cleanup?.(); cleanup = null;
  root.innerHTML = '';
  try { cleanup = await r.view(root) || null; }
  catch (e) { console.error(e); root.innerHTML = `<div class="empty">${e.message}</div>`; }
  root.focus({ preventScroll: true });
  scrollTo(0, 0);
}

async function boot() {
  // ほかのサイトの枠（iframe）の中では動かない（重ねて押させる「クリックジャッキング」よけ。Pages ではヘッダーで防げないため）
  if (window.top !== window.self) { document.body.innerHTML = '<p style="padding:24px">このページは直接開いてください。</p>'; return; }
  $('#modeChip').hidden = store.mode !== 'demo';
  if (store.mode === 'live' && !isConfigured()) { location.hash = '#/settings'; }
  try { if (store.mode === 'demo' || isConfigured()) await store.load(); }
  catch (e) { snack(e.message); }
  if (store.keyState) (await import('./views/keys.js')).keySheet();
  registerSW();
  startSync();
  addEventListener('hashchange', route);
  // 電波がないときに取っておいた記入：件数を出し、つながったら送る
  const outChip = $('#outChip'), showOut = () => { const n = store.pendingCount(); outChip.hidden = !n; outChip.textContent = `未送信 ${n}件`; };
  store.onChange(showOut); showOut();
  addEventListener('online', () => store.flushOutbox());
  store.flushOutbox();
  route();
  introOnBoot();
  kickoffWatch();   // 相手が新しい積み立てを始めたら、一度だけ知らせる   // この端末で初めて開いたとき・二人がつながったときに、最初の動画を流す
}
boot();
