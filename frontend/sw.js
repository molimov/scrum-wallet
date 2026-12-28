/* sw.js — SCRUM WALLET のサービスワーカー
 * ・アプリの画面（HTML・JS・CSS）は「まずネット、だめなら保存した分」。更新がすぐ届き、圏外でも開ける。
 * ・旅行の絵・アイコン・フォント・d3 は「保存した分を先に使う」。
 * ・Supabase など、お金のデータの通信には一切さわらない（保存もしない）。
 * ・通知の中身は「種類」だけが届く。金額・口座名・メモは通知に載らないので、
 *   通知を運ぶ会社（Apple / Google）にもロック画面にも出ない。文はこの中で組み立てる。 */
const VERSION = 'v15';
const SHELL = `shell-${VERSION}`, ASSET = `asset-${VERSION}`;
const PRECACHE = [
  './', './index.html', './manifest.webmanifest', './css/style.css',
  './js/app.js', './js/store.js', './js/ui.js', './js/money.js', './js/config.js', './js/crypto.js', './js/quick.js', './js/bank.js', './js/push.js',
  './js/views/add.js', './js/views/spend.js', './js/views/ahead.js', './js/views/pair.js', './js/views/settings.js',
  './js/views/login.js', './js/views/common.js', './js/views/keys.js', './js/fields.js', './js/recur.js', './js/intro.js', './js/kickoff.js',
  './vendor/d3-7.9.0.min.js', './vendor/supabase-js-2.120.1.js',
  './img/icon/icon-192.png', './img/icon/favicon-64.png', './img/icon/mark.svg',
];
const ASSET_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE.map(u => new Request(u, { cache: 'reload' })))   // ブラウザの古い控えを使わず、必ず取り直す).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SHELL && k !== ASSET).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  const same = url.origin === self.location.origin;
  // 画像（旅行の絵・アイコン）と、外部の決まったファイル（フォント・d3）は保存した分を先に
  if ((same && url.pathname.includes('/img/')) || ASSET_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.open(ASSET).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (!same) return;   // Supabase などは素通し（保存しない）
  e.respondWith((async () => {
    try {
      // ブラウザの控え（GitHub Pages は10分）を使うと、更新直後に新旧の JS が混ざるので、毎回サーバーに確かめる
      const res = await fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }));
      if (res.ok) (await caches.open(SHELL)).put(req, res.clone());
      return res;
    } catch {
      return (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error());
    }
  })());
});

/* ---------- 通知 ---------- */
// 文はすべて金額なし（設定で決めた「ロック画面に金額を出さない」）
const TEXT = {
  short7: ['残高の確認', '1週間以内に、残高が足りなくなりそうな口座があります。'],
  short3: ['残高の確認', '3日以内に、残高が足りなくなりそうな口座があります。'],
  short1: ['残高の確認', '明日の引き落としで、残高が足りない口座があります。'],
  short0: ['残高の確認', '今日の引き落としで、残高が足りない口座があります。'],
  payday: ['金額を確かめる日です', '給料や光熱費など、今月の額を入れてください。'],
  card: ['カードの引き落とし', '明日、カードの引き落としがあります。'],
  yearly: ['年払いの予定', '1週間後に年払いがあります。'],
  datelow: ['普段のデート', '今月の予算が残りわずかです。'],
  forgot: ['記入わすれ', '3日記入がありません。今日の分を記入しませんか。'],
  partner: ['共同財布', '相手が共同財布に記入しました。'],
  monthly: ['月のまとめ', '先月のまとめができました。'],
  test: ['通知のテスト', 'この端末に通知が届きます。'],
};
const URL_OF = { payday: '#/add', forgot: '#/add', partner: '#/pair', datelow: '#/pair', monthly: '#/ahead', test: '#/settings' };

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data?.json() || {}; } catch { /* 文字だけのときは使わない */ }
  const [title, body] = TEXT[d.k] || ['SCRUM WALLET', 'お知らせがあります。'];
  e.waitUntil(self.registration.showNotification(title, {
    body, tag: d.t || d.k, icon: './img/icon/icon-192.png', badge: './img/icon/icon-192.png',
    data: { url: './' + (URL_OF[d.k] || '#/ahead') },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || './', self.location.href).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) if (new URL(w.url).origin === self.location.origin) { await w.focus(); return w.navigate(target); }
    return self.clients.openWindow(target);
  })());
});
