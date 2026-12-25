/** push.js — PWA と通知（端末の側）
 *
 * 仕組み（サーバーに計算させない）：
 *   1. この端末が、記録から「いつ・どの種類の通知を出すか」の予定表を作る（plan）
 *   2. 予定表を Supabase の push_queue に置く。中身は 種類・時刻・重複よけの印 だけで、金額や口座名は入れない
 *   3. Supabase が5分ごとに、時刻が来た行を Web Push で送る（supabase/functions/notify）
 *   4. 通知の文は端末のサービスワーカー（sw.js）が種類から組み立てる
 * 記録が変わるのはアプリを開いたときだけなので、そのたびに予定表を作り直せば、
 * 「足りなくなったら知らせる／直ったら取り消す」がそのまま成り立つ。 */
import { store, sb } from './store.js';
import { today, parse, iso, dateOf, ym } from './ui.js';
import { shortfalls, forecast, occurs, potBalance } from './money.js';
import { getSupabaseConfig } from './config.js';

/** 通知の種類。lv は どの量で入るか（few 少なめ／mid ふつう／many 多め） */
export const KINDS = [
  { k: 'short', name: '残高不足', when: '1週間前・3日前 8:00、前日 20:00、当日 7:00', lv: 'few' },
  { k: 'payday', name: '金額を確かめる日（給料・光熱費など）', when: '当日 8:00', lv: 'few' },
  { k: 'card', name: 'カードの引き落とし', when: '前日 20:00', lv: 'mid' },
  { k: 'yearly', name: '年払い（保険・年会費など）', when: '1週間前 8:00', lv: 'mid' },
  { k: 'datelow', name: 'デート予算の残りわずか', when: '残り2割を切った次の朝 8:00', lv: 'mid' },
  { k: 'forgot', name: '記入わすれ', when: '3日記入がない日の 21:00', lv: 'many' },
  { k: 'partner', name: '相手が共同財布に記入した', when: 'すぐ', lv: 'many' },
  { k: 'monthly', name: '月のまとめ', when: '月初め 9:00', lv: 'many' },
];
const LV = { few: ['few'], mid: ['few', 'mid'], many: ['few', 'mid', 'many'] };
export const presetKinds = level => Object.fromEntries(KINDS.map(x => [x.k, LV[level].includes(x.lv)]));
/** 設定（未設定は「ふつう」・通知はオフ） */
export function prefs() {
  const n = store.settings?.notify || {};
  const level = n.level || 'mid';
  return { on: !!n.on, level, kinds: { ...presetKinds(level === 'custom' ? 'mid' : level), ...(n.kinds || {}) } };
}

/* ---------------- 予定表 ---------------- */
const at = (date, h) => { const d = parse(date); d.setHours(h, 0, 0, 0); return d; };
const addD = (date, n) => { const d = parse(date); d.setDate(d.getDate() + n); return iso(d); };
const HORIZON = 35;

/** これから出す通知の予定 [{ kind, tag, at: Date, why }]。why は設定画面に出す説明（端末の中だけ） */
export function plan(now = new Date()) {
  const P = prefs().kinds, out = [], t = today(), until = addD(t, HORIZON);
  const push = (kind, tag, when, why) => { if (when > now && when <= at(until, 23)) out.push({ kind, tag, at: when, why }); };

  if (P.short) for (const s of shortfalls(7)) {
    const key = `${s.a.id}-${s.date}`;
    push('short7', `short7-${key}`, at(addD(s.date, -7), 8), `${s.a.name}（${s.date}）`);
    push('short3', `short3-${key}`, at(addD(s.date, -3), 8), `${s.a.name}（${s.date}）`);
    push('short1', `short1-${key}`, at(addD(s.date, -1), 20), `${s.a.name}（${s.date}）`);
    push('short0', `short0-${key}`, at(s.date, 7), `${s.a.name}（${s.date}）`);
  }
  const months = [0, 1].map(i => { const d = parse(t); return [d.getFullYear(), d.getMonth() + i]; });
  for (const r of store.data.recurrings.filter(r => r.active)) for (const [y, m] of months) {
    if (!occurs(r, ((m % 12) + 12) % 12)) continue;
    const date = dateOf(y, m, r.day);
    if (store.data.txs.some(x => x.recurring_id === r.id && !x.planned && ym(x.date) === ym(date))) continue;   // もう確定したもの
    if (P.payday && r.variable) push('payday', `payday-${r.id}-${date}`, at(date, 8), r.name);
    if (P.yearly && r.kind === 'spend' && r.freq === 'yearly') push('yearly', `yearly-${r.id}-${date}`, at(addD(date, -7), 8), r.name);
  }
  if (P.card) {
    const seen = new Set();
    for (const e of forecast(until).filter(e => e.kind === 'card')) {
      const tag = `card-${e.date}`; if (seen.has(tag)) continue; seen.add(tag);
      push('card', tag, at(addD(e.date, -1), 20), e.date);
    }
  }
  if (P.datelow) for (const p of store.data.pots.filter(p => p.kind === 'date' && !p.closed && +p.target)) {
    if (potBalance(p) < +p.target * 0.2) push('datelow', `datelow-${p.id}-${ym(t)}`, at(addD(t, 1), 8), p.name);
  }
  if (P.forgot) {
    const last = store.data.txs.filter(x => !x.planned && x.date <= t).map(x => x.date).sort().pop() || t;
    let d = addD(last, 3); if (at(d, 21) <= now) d = at(t, 21) > now ? t : addD(t, 1);
    push('forgot', `forgot-${last}`, at(d, 21), `最後の記入 ${last}`);
  }
  if (P.monthly) { const d = parse(t); const first = dateOf(d.getFullYear(), d.getMonth() + 1, 1); push('monthly', `monthly-${ym(first)}`, at(first, 9), ''); }
  return out.sort((a, b) => a.at - b.at);
}

/* ---------------- サーバーの予定表と同期（ライブのみ） ---------------- */
let timer = null;
export function startSync() {
  store.onChange(() => { clearTimeout(timer); timer = setTimeout(syncQueue, 3000); });
  // 相手が共同の記入をしたら知らせる行（相手の予定表に置く。送るかどうかは相手の設定で決まる）
  const add = store.add.bind(store);
  store.add = async (table, row) => {
    const r = await add(table, row);
    if (table === 'txs' && row.joint && !row.planned && store.mode === 'live' && store.partner) {
      try { const c = await sb(); await c.from('push_queue').insert({ user_id: store.partner.profile.id, kind: 'partner', tag: `partner-${r.id}`, send_at: new Date().toISOString() }); } catch { /* 通知が置けなくても記入は済んでいる */ }
    }
    return r;
  };
  syncQueue();
}
export async function syncQueue() {
  if (store.mode !== 'live' || !store.me || !prefs().on) return;
  const c = await sb(), me = store.me.id;
  // 自分で置いた、まだ送っていない行を作り直す（送った行は残るので、同じ印の通知は二度来ない）
  await c.from('push_queue').delete().eq('user_id', me).eq('created_by', me).is('sent_at', null);
  const rows = plan().map(x => ({ user_id: me, kind: x.kind, tag: x.tag, send_at: x.at.toISOString() }));
  if (rows.length) await c.from('push_queue').upsert(rows, { onConflict: 'user_id,tag', ignoreDuplicates: true });
}

/* ---------------- この端末の状態と登録 ---------------- */
export const swSupported = () => 'serviceWorker' in navigator;
export const pushSupported = () => swSupported() && 'PushManager' in window && 'Notification' in window;
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export async function registerSW() {
  if (!swSupported()) return null;
  try { return await navigator.serviceWorker.register('./sw.js', { scope: './' }); } catch (e) { console.warn('sw', e); return null; }
}
/** この端末で通知が届く状態か */
export async function deviceState() {
  if (!pushSupported()) return { ok: false, why: isIOS() && !isStandalone() ? 'install' : 'unsupported' };
  if (Notification.permission === 'denied') return { ok: false, why: 'denied' };
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return { ok: !!sub || (store.mode === 'demo' && Notification.permission === 'granted'), why: sub ? 'on' : 'off', sub };
}

const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob((s + p).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); };
/** 通知を受け取る（ボタンを押したときだけ呼ぶ。iPhone は押した操作の中でないと許可を聞けない） */
export async function subscribe() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('通知が許可されませんでした。端末の設定から許可できます。');
  const reg = (await navigator.serviceWorker.getRegistration()) || await registerSW();
  await navigator.serviceWorker.ready;
  if (store.mode === 'demo') return null;   // デモは端末の中だけで試す
  const key = getSupabaseConfig().vapid;
  if (!key) throw new Error('通知の公開鍵（VAPID）が設定されていません。設定の「接続先」で入れてください。');
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(key) });
  const j = sub.toJSON(), c = await sb();
  const { error } = await c.from('push_subs').upsert({ user_id: store.me.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, device: isIOS() ? 'iPhone/iPad' : navigator.userAgentData?.platform || 'この端末' }, { onConflict: 'endpoint' });
  if (error) throw error;
  return sub;
}
export async function unsubscribe() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  if (store.mode === 'live') { const c = await sb(); await c.from('push_subs').delete().eq('endpoint', sub.endpoint); }
  await sub.unsubscribe();
}
/** この端末だけで、通知の見え方を確かめる（サーバーを通さない） */
export async function testLocal() {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification('通知のテスト', { body: 'この端末に通知が届きます。金額は出ません。', icon: './img/icon/icon-192.png', tag: 'test' });
}
