/**
 * recur.js — 繰り返しの支出・収入を「予定」として記入し、日付が来たら確定する（または額を聞く）
 *
 * - 今月の残りと来月の分を、予定（planned）として作る。出費の画面に斜線の「予定」で出る。
 * - 毎月同じ額のもの（家賃など）は、日付が来たら自動で「使った／入った」にする。カード払いなら、そこから引き落とし待ちになる。
 * - 多少変わるもの（光熱費・給料など。variable）は、日付が来ても予定のまま残し、記入タブと通知で今月の額を聞く（confirmDue）。
 * - 繰り返しの額・払い方を変えたら、まだ来ていない予定も直す。止めたら、まだ来ていない予定を消す。
 * - 作る前の日付（登録した日より前）にはさかのぼって作らない。
 * - 「今月はなし」にした月は、繰り返しの skips（'YYYY-MM' の一覧）に残し、作り直さない。
 * id は「本人・繰り返し・年月」から決めるので、スマホとパソコンで同時に開いても二重にならない。
 */
import { store } from './store.js';
import { occurs } from './money.js';
import { today, parse, dateOf } from './ui.js';

async function idFor(userId, rid, key) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`recur|${userId}|${rid}|${key}`))).slice(0, 16);
  h[6] = (h[6] & 0x0f) | 0x40; h[8] = (h[8] & 0x3f) | 0x80;
  const x = [...h].map(b => b.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}
const rowOf = (r, date) => ({ kind: r.kind, date, amount: +r.amount, category_id: r.category_id || null,
  account_id: r.card_id && r.kind === 'spend' ? null : r.account_id, card_id: r.kind === 'spend' ? (r.card_id || null) : null, to_account_id: null, fee: 0,
  planned: true, joint: false, pot_id: null, memo: '', recurring_id: r.id });
const SAME = ['amount', 'category_id', 'account_id', 'card_id'];

/** その月を「なし」にしたか */
export const isSkipped = (r, key) => (r?.skips || []).includes(key);
/** その月を「なし」にする／戻す。古い月（13か月より前）は一覧から外す */
export async function setSkip(r, key, on) {
  const d = parse(today()), floor = dateOf(d.getFullYear(), d.getMonth() - 13, 1).slice(0, 7);
  const next = [...new Set([...(r.skips || []).filter(k => k !== key && k >= floor), ...(on ? [key] : [])])].sort();
  await store.put('recurrings', r.id, { skips: next });
}

let running = false;
export async function syncRecurring() {
  if (running || !store.me) return;
  running = true;
  try {
    const t = today(), d = parse(t), T = () => store.data.txs;
    // 1) 今月の残りと来月の分を、予定として作る（すでにあれば、まだ来ていない予定の中身をそろえる）
    for (const r of store.data.recurrings.filter(r => r.active && (r.kind === 'income' ? r.account_id : (r.account_id || r.card_id)))) {
      for (const i of [0, 1]) {
        const y = d.getFullYear(), m = d.getMonth() + i, m0 = ((m % 12) + 12) % 12;
        if (!occurs(r, m0)) continue;
        const date = dateOf(y, m, r.day), key = date.slice(0, 7);
        const cur = T().find(x => x.recurring_id === r.id && x.date.slice(0, 7) === key);
        if (isSkipped(r, key)) { if (cur?.planned) await store.del('txs', cur.id); continue; }   // ほかの端末で「なし」にした月
        const row = rowOf(r, date);
        if (!cur) {
          if (date < t) continue;                       // 過ぎた日にはさかのぼって作らない
          try { await store.add('txs', { id: await idFor(store.me.id, r.id, key), ...row }); } catch { /* ほかの端末が先に作った */ }
        } else if (cur.planned && cur.date > t) {
          // 日付を変えても、今日より前には動かさない（払っていないのに「払った」にしない）。今月はそのまま、来月から新しい日に
          const nd = date < t ? cur.date : date;
          if (cur.date !== nd || SAME.some(k => (cur[k] ?? null) !== (row[k] ?? null)))
            await store.put('txs', cur.id, { date: nd, amount: row.amount, category_id: row.category_id, account_id: row.account_id, card_id: row.card_id });
        }
      }
    }
    // 2) 日付が来た予定は、毎月同じ額なら「使った／入った」にする（多少変わるものは額を聞くまで予定のまま）。
    //    消した繰り返しの予定は、日付が過ぎたもの（額を聞いている途中）も含めてすべて消す。
    //    止めた繰り返し・もう来ない月（毎年の月を変えた）・なしにした月の、まだ来ていない予定は消す
    for (const x of T().filter(x => x.planned && x.recurring_id)) {
      const r = store.data.recurrings.find(r => r.id === x.recurring_id);
      if (!r) { await store.del('txs', x.id); continue; }
      if (x.date <= t) { if (!r.variable) await store.put('txs', x.id, { planned: false }); continue; }
      if (!r.active || !occurs(r, parse(x.date).getMonth()) || isSkipped(r, x.date.slice(0, 7))) await store.del('txs', x.id);
    }
  } catch (e) { console.warn('繰り返しの予定を作れませんでした', e); }
  finally { running = false; }
}
store._afterLoad = syncRecurring;

/** 額を確かめてほしいもの：多少変わる繰り返しで、日付が来たのにまだ予定のもの [{ tx, r }] */
export function confirmDue(asOf = today()) {
  return store.data.txs.filter(x => x.planned && x.recurring_id && x.date <= asOf)
    .map(tx => ({ tx, r: store.data.recurrings.find(r => r.id === tx.recurring_id) }))
    .filter(x => x.r?.variable).sort((a, b) => a.tx.date.localeCompare(b.tx.date));
}
