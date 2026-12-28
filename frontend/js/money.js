/**
 * money.js — お金の計算
 *
 * 口座の残高は保存せず、毎回「登録時の残高 ＋ その後の出入り」から計算する。
 * クレジットカードの支出は、使った日ではなく引き落とし日に口座から減る。
 * デビットカードの支出は、使った日に紐づく口座から減る。
 */
import { store } from './store.js';
import { today, parse, dateOf, iso, sum, ym, lastDay } from './ui.js';

export const byId = (table, id) => store.data[table].find(r => r.id === id);
export const accountName = id => byId('accounts', id)?.name ?? '（削除済み）';
/** カテゴリのアイコン（Material Symbols の名前）。icon が無いものは名前から推す */
const NAME_ICON = { 食費: 'shopping_cart', 外食: 'restaurant', デート: 'favorite', 日用品: 'soap', 交通: 'train', 趣味: 'sports_esports',
  'サブスク・通信': 'wifi', 通信: 'wifi', 住まい: 'home', 医療: 'medical_services', 服: 'apparel', 美容: 'content_cut', 給料: 'payments', 'その他の収入': 'savings', ボーナス: 'celebration' };
export const catIcon = c => c?.icon || NAME_ICON[c?.name] || 'sell';
export const KIND_LABEL = { bank: '銀行', cash: '現金', emoney: '電子マネー', transit: '交通系IC', credit: 'クレジット', debit: 'デビット' };

/** カードの締め日（その支出が入る締め日）と引き落とし日 */
export function cardCycle(card, date) {
  const d = parse(date), y = d.getFullYear(), m = d.getMonth();
  const cd = card.closing_day || 0;
  const closeThis = cd === 0 ? lastDay(y, m) : Math.min(cd, lastDay(y, m));
  const closeM = d.getDate() <= closeThis ? m : m + 1;
  const closing = dateOf(y, closeM, cd === 0 ? 31 : cd);
  const due = dateOf(y, closeM + (card.pay_month_offset ?? 1), card.pay_day);
  return { closing, due };
}

/** 1件の取引が、どの口座から・いつ・いくら減らすか（増やすか）を列挙する */
export function effects(tx) {
  const out = [];
  if (tx.kind === 'income') out.push({ account: tx.account_id, date: tx.date, amt: +tx.amount });
  if (tx.kind === 'move' && tx.card_id) {   // カードからのチャージ（PayPay・交通系IC など）：残高はその日に増え、カードの口座からは引き落とし日に減る
    out.push({ account: tx.to_account_id, date: tx.date, amt: +tx.amount });
    const card = byId('cards', tx.card_id), amt = -(+tx.amount + +(tx.fee || 0));
    if (card?.kind === 'debit') out.push({ account: card.account_id, date: tx.date, amt, card: card.id });
    else if (card) { const { due, closing } = cardCycle(card, tx.date); out.push({ account: card.account_id, date: due, amt, card: card.id, closing, credit: true }); }
    return out;
  }
  if (tx.kind === 'move') {
    out.push({ account: tx.account_id, date: tx.date, amt: -(+tx.amount + +(tx.fee || 0)) });
    out.push({ account: tx.to_account_id, date: tx.date, amt: +tx.amount });
  }
  if (tx.kind === 'spend') {
    if (tx.account_id) out.push({ account: tx.account_id, date: tx.date, amt: -tx.amount });
    else {
      const card = byId('cards', tx.card_id);
      if (!card) return out;
      if (card.kind === 'debit') out.push({ account: card.account_id, date: tx.date, amt: -tx.amount, card: card.id });
      else { const { due, closing } = cardCycle(card, tx.date); out.push({ account: card.account_id, date: due, amt: -tx.amount, card: card.id, closing, credit: true }); }
    }
  }
  return out;
}

/** 口座ごとの今の残高 */
export function balances(asOf = today()) {
  const map = new Map(store.data.accounts.map(a => [a.id, +a.opening_balance]));
  for (const tx of store.data.txs) {
    if (tx.planned) continue;
    for (const e of effects(tx)) {
      const a = byId('accounts', e.account); if (!a) continue;
      if (e.date > a.opening_date && e.date <= asOf && map.has(e.account)) map.set(e.account, map.get(e.account) + e.amt);
    }
  }
  // 残高合わせ：記録と実際の差を、その日の「調整」として足す
  for (const c of store.data.balance_checks || []) if (c.date <= asOf && map.has(c.account_id)) map.set(c.account_id, map.get(c.account_id) + +c.diff);
  return map;
}

/** まだ口座から出ていないクレジットの支出（引き落とし待ち）。closed: 締め日を過ぎて金額が確定したもの */
export function cardPending(asOf = today()) {
  const out = [];
  for (const tx of store.data.txs) {
    if (tx.planned || !['spend', 'move'].includes(tx.kind) || !tx.card_id) continue;   // カードからのチャージも引き落とし待ち
    for (const e of effects(tx)) if (e.credit && e.date > asOf) out.push({ ...e, tx, closed: e.closing < asOf });
  }
  return out;
}

/** 取り分け（pot）の残り */
export function potBalance(pot, moves = store.data.pot_moves, txs = store.data.txs) {
  const inn = sum(moves.filter(m => m.pot_id === pot.id), m => +m.amount);
  const used = sum(txs.filter(t => t.pot_id === pot.id && !t.planned), t => +t.amount);
  return inn - used;
}

/** 繰り返しが y年 m0月（0始まり）にあるか。毎年のものは決めた月だけ */
export const occurs = (r, m0) => r.freq !== 'yearly' || +r.month - 1 === m0;
/** 繰り返しの頻度の書き方（例：毎月27日、毎年6月10日） */
export const freqLabel = r => r.freq === 'yearly' ? `毎年${r.month}月${r.day}日` : `毎月${r.day}日`;

/** 今月この先にある固定費（まだ記入されていないもの） */
export function fixedAhead(asOf = today()) {
  const d = parse(asOf), Y = d.getFullYear(), M = d.getMonth();
  return store.data.recurrings.filter(r => r.active && r.kind === 'spend' && occurs(r, M)).map(r => ({ r, date: dateOf(Y, M, r.day) }))
    .filter(({ r, date }) => !store.data.txs.some(t => t.recurring_id === r.id && !t.planned && ym(t.date) === ym(asOf))   // 使ったと記入したものは、もう引かない
      && (date > asOf || store.data.txs.some(t => t.recurring_id === r.id && t.planned && ym(t.date) === ym(asOf))));      // 額を聞いている途中のものは、まだ引く
}

/** 真のお金から、さらに引くかを選べるもの（カードの支払い・固定費は、見込みの残高にもともと入っている） */
export const DEDUCT_LABEL = { saving: '先取り貯金', pots: 'デート用', usual: 'ふだんの買い物（見込み）' };
/** 引くかどうかの設定（未設定は引く）。usual_cats = ふだんの買い物に入れるカテゴリ（null なら全部） */
export const deductOn = () => { const d = store.settings.deduct || {}; return { saving: d.saving !== false, pots: d.pots !== false, usual: d.usual !== false }; };
export const usualCats = () => store.settings.deduct?.usual_cats ?? null;

const addDays = (s, n) => { const d = parse(s); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
const touches = (tx, account) => !account || tx.account_id === account || tx.to_account_id === account || (tx.card_id && byId('cards', tx.card_id)?.account_id === account);

/** 区切りにする給料日：一番大きい毎月の収入の日。毎月の収入がなければ 1日 */
export function payRule() {
  const main = store.data.recurrings.filter(r => r.active && r.kind === 'income' && r.freq !== 'yearly').sort((a, b) => b.amount - a.amount)[0];
  return main ? { day: +main.day, r: main } : { day: 1, r: null };
}

/**
 * ふだんの買い物の見込み：選んだカテゴリの、直近3か月（今月を除く）の1か月の平均。
 * 固定費（繰り返し）・デート用（取り分けから）・予定は入れない。
 */
export function usualSpend(account = null) {
  const sel = usualCats(), t = parse(today());
  const keys = [1, 2, 3].map(i => dateOf(t.getFullYear(), t.getMonth() - i, 1).slice(0, 7));
  const ok = x => x.kind === 'spend' && !x.planned && !x.recurring_id && !x.pot_id && (!sel || sel.includes(x.category_id)) && touches(x, account);
  const first = store.data.accounts.filter(a => !account || a.id === account).map(a => a.opening_date).sort()[0] || today();
  const months = Math.max(1, keys.filter(k => k >= first.slice(0, 7)).length);
  const byCat = new Map();
  for (const x of store.data.txs.filter(x => ok(x) && keys.includes(ym(x.date)))) byCat.set(x.category_id, (byCat.get(x.category_id) || 0) + +x.amount);
  for (const [k, v] of byCat) byCat.set(k, Math.round(v / months));
  const perMonth = sum([...byCat.values()]);
  const thisMonth = sum(store.data.txs.filter(x => ok(x) && ym(x.date) === ym(today())), x => +x.amount);
  return { perMonth, byCat, thisMonth };
}
/** ふだんの買い物の見込みを、明日から until まで1日ずつ割る（今月は、平均からもう使った分を引いた残り） */
function usualEvents(until, account) {
  const u = usualSpend(account), out = [], t = today();
  if (!u.perMonth) return out;
  for (let d = addDays(t, 1); d <= until; d = addDays(d, 1)) {
    const D = parse(d), days = lastDay(D.getFullYear(), D.getMonth());
    const amt = ym(d) === ym(t) ? Math.max(0, u.perMonth - u.thisMonth) / (days - parse(t).getDate() || 1) : u.perMonth / days;
    if (amt) out.push({ date: d, amt: -amt, label: 'ふだんの買い物（見込み）', kind: 'usual', account });
  }
  return out;
}

/**
 * まだ口座から出ていないカードの分（asOf より後に引き落とされるもの）。asOf の日までに使った分だけ。
 * 真のお金は「使ったら、落ちる日を待たずに自分のお金ではない」と考え、給料の後に落ちる分もここで引く（12/26 決定）
 */
export function cardOwed(asOf, account = null) {
  const until = asOf < today() ? asOf : today(), out = [];
  for (const tx of store.data.txs) {
    if (!['spend', 'move'].includes(tx.kind) || tx.date > until) continue;
    for (const e of effects(tx)) if (e.credit && e.date > asOf && (!account || e.account === account)) out.push({ tx, due: e.date, amt: -e.amt, card: e.card });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

/**
 * 給料日ごとの残高。past 回前から ahead 回先まで。
 * before = 給料日の前日の残高（引き落としがひととおり済んだあと）、after = 給料が入った日の残高。
 * true = before から、選んだもの（先取り貯金・デート用）を引いた「真のお金」。
 * rows = 前の給料日の翌日〜前日までの出入り（カードは中身つき、ふだんの買い物はひとまとめ）。
 */
export function cycles({ past = 2, ahead = 3, account = null } = {}) {
  const t = today(), T = parse(t), { day, r: main } = payRule(), on = deductOn();
  const payOf = k => dateOf(T.getFullYear(), T.getMonth() + k, day);
  let k0 = 0; while (payOf(k0) <= t) k0++;          // 次の給料日
  const ks = []; for (let k = k0 - past; k < k0 + ahead; k++) ks.push(k);
  const until = payOf(ks.at(-1));
  const balOf = d => { const b = balances(d); return account ? (b.get(account) || 0) : sum([...b.values()]); };
  const ev = forecast(until).filter(e => !account || e.account === account);
  const usual = on.usual ? usualEvents(until, account) : [];
  const now = balOf(t), all = [...ev, ...usual];
  const at = d => d <= t ? balOf(d) : now + sum(all.filter(e => e.date <= d), e => e.amt);
  const pots = sum(store.data.pots.filter(p => !p.closed && (!account || p.account_id === account)), p => Math.max(0, potBalance(p)));
  const ded = { saving: on.saving && !account ? +store.settings.saving_plan || 0 : 0, pots: on.pots ? pots : 0 };
  const opened = store.data.accounts.filter(a => !a.archived && (!account || a.id === account)).map(a => a.opening_date).sort()[0] || t;
  const out = [];
  for (const k of ks) {
    const pay = payOf(k), prev = addDays(pay, -1), from = payOf(k - 1);
    if (prev < opened) continue;
    const L = ledger(from, prev, account);
    const rows = L.rows.filter(r => r.date > from);
    const us = sum(usual.filter(e => e.date > from && e.date <= prev), e => e.amt);
    if (us) rows.push({ date: prev, amt: Math.round(us), label: 'ふだんの買い物（見込み）', kind: 'usual', future: true, items: [] });
    const before = Math.round(at(prev)), after = Math.round(at(pay));
    const later = sum(cardOwed(prev, account), x => x.amt);   // 給料の後に落ちるカードの分
    out.push({ pay, prev, before, after, later, true: before - ded.saving - ded.pots - later, est: prev > t, payEst: pay > t, today: pay === t, rows });
  }
  return { list: out, main, day, ded, now, at };   // at(日付) はその日の残高（今日より先は見込み）
}

/** 真のお金（今）：次の給料日の前日の見込み残高から、選んだものを引いた額。内訳つき */
export function trueMoney(account = null) {
  const C = cycles({ past: 0, ahead: 1, account }), c = C.list[0];
  const by = k => -sum((c?.rows || []).filter(r => r.date > today() && (Array.isArray(k) ? k.includes(r.kind) : r.kind === k)), r => r.amt);
  return { now: C.now, next: c, value: c ? c.true : C.now, ded: C.ded, main: C.main,
    later: c ? cardOwed(c.prev, account) : [],
    parts: { card: by('card') + (c?.later || 0), fixed: by(['fixed', 'plan']), usual: by('usual'), income: -by('income'), other: by(['move', 'fee']) } };
}

/** 今日から until までの、口座ごとの動き（予測）。account はどの口座が動くか */
export function forecast(until) {
  const t = today(), ev = [];
  const push = (date, amt, label, kind, account, tx) => { if (date > t && date <= until && amt) ev.push({ date, amt, label, kind, account, tx }); };
  // 記入済みの取引のうち、未来に効くもの（クレカの引き落とし・予定・先の日付の移動）
  for (const tx of store.data.txs) {
    for (const e of effects(tx)) {
      if (tx.kind === 'move') { if (!tx.planned) push(e.date, e.amt, e.credit ? `${byId('cards', e.card)?.name} 引き落とし` : moveLabel(tx), e.credit ? 'card' : 'move', e.account, tx); continue; }
      if (tx.planned && e.date <= t) {                 // 日付を過ぎた予定は、記入し直すまで数えない（額を聞いている途中の繰り返しだけ、明日の見込みにする）
        if (tx.recurring_id) push(addDays(t, 1), e.amt, txLabel(tx), tx.kind === 'income' ? 'income' : 'fixed', e.account, tx);
        continue;
      }
      // 先の日付で記入したもの（「明日」の買い物など。予定ではない）も、その日に見込みに入れる
      if (e.credit || tx.planned || e.date > t) push(e.date, e.amt, e.credit ? `${byId('cards', e.card)?.name} 引き落とし` : txLabel(tx), e.credit ? 'card' : tx.kind === 'income' ? 'income' : tx.recurring_id ? 'fixed' : 'plan', e.account, tx);
    }
  }
  // 繰り返し（給料・固定費）を月ごとに展開する
  const start = parse(t), end = parse(until);
  for (let y = start.getFullYear(), m = start.getMonth(); y < end.getFullYear() || (y === end.getFullYear() && m <= end.getMonth()); m++ , (m > 11 && (m = 0, y++))) {
    for (const r of store.data.recurrings.filter(r => r.active && occurs(r, m))) {
      const date = dateOf(y, m, r.day);
      if (store.data.txs.some(x => x.recurring_id === r.id && ym(x.date) === ym(date))) continue;
      if (r.kind === 'income') push(date, +r.amount, r.name, 'income', r.account_id);
      else if (r.account_id) push(date, -r.amount, r.name, 'fixed', r.account_id);
      else { const card = byId('cards', r.card_id); if (card) { const due = card.kind === 'debit' ? date : cardCycle(card, date).due; push(due, -r.amount, `${card.name} 引き落とし`, 'card', card.account_id, { memo: r.name, kind: 'spend' }); } }
    }
  }
  return ev.sort((a, b) => a.date.localeCompare(b.date));
}

export const txLabel = tx => tx.memo || (tx.kind === 'move' && tx.card_id ? `${accountName(tx.to_account_id)}へチャージ` : '') || (tx.recurring_id && byId('recurrings', tx.recurring_id)?.name) || byId('categories', tx.category_id)?.name || (tx.kind === 'income' ? '収入' : '支出');
const moveLabel = tx => `${tx.card_id ? (byId('cards', tx.card_id)?.name ?? '（削除済み）') : accountName(tx.account_id)} → ${accountName(tx.to_account_id)}`;
export const fromName = tx => tx.card_id ? (byId('cards', tx.card_id)?.name ?? '（削除済み）') : accountName(tx.account_id);

/**
 * from〜until の残高の動き（account = 口座 id、null なら全口座の合計）。
 * 過去は記入済みの実績、未来は forecast の見込み。クレカの引き落としは同じ日・同じカードでまとめる。
 * 戻り値: { start: from 時点の残高, rows: [{ date, amt, label, kind, future }] }
 */
export function ledger(from, until, account = null) {
  const t = today(), hit = id => account ? id === account : true;
  const raw = [];
  for (const tx of store.data.txs) {
    if (tx.planned) continue;
    for (const e of effects(tx)) {
      const a = byId('accounts', e.account);
      if (!a || !hit(e.account) || e.date <= a.opening_date || e.date <= from || e.date > t || e.date > until) continue;
      const kind = e.credit ? 'card' : tx.kind === 'move' ? 'move' : tx.kind;
      raw.push({ date: e.date, amt: e.amt, kind, future: false, tx,
                 label: kind === 'card' ? `${byId('cards', e.card)?.name} 引き落とし` : kind === 'move' ? moveLabel(tx) : txLabel(tx) });
    }
  }
  for (const e of forecast(until)) if (hit(e.account)) raw.push({ ...e, future: true });
  // まとめる：クレカは日付＋カードごと。全口座のときの移動は1件にし、合計が変わらなければ消す（手数料だけ残る）
  const out = new Map();
  for (const r of raw) {
    const key = r.kind === 'card' ? `c|${r.date}|${r.label}|${r.future}` : r.kind === 'move' && !account ? `m|${r.tx.id}` : Symbol();
    const cur = out.get(key);
    const it = r.tx && r.kind === 'card' ? [{ label: txLabel(r.tx), amt: r.amt }] : [];
    if (cur) { cur.amt += r.amt; cur.items.push(...it); } else out.set(key, { ...r, items: it });
  }
  const rows = [...out.values()].map(r => r.kind === 'move' && !account ? { ...r, label: r.amt ? '手数料' : r.label, kind: r.amt ? 'fee' : 'move' } : r)
    .filter(r => r.amt).sort((a, b) => a.date.localeCompare(b.date));
  const bal = balances(from);
  const start = account ? (bal.get(account) || 0) : sum([...bal.values()]);
  return { start, rows };
}

/** 引き落とし前の残高不足。7日先までに、口座の見込み残高がマイナスになる最初の日を口座ごとに返す */
export function shortfalls(days = 7) {
  const t = parse(today()), until = iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() + days));
  const bal = balances(), ev = forecast(until), out = [];
  for (const a of store.data.accounts.filter(a => !a.archived)) {
    let v = bal.get(a.id) || 0;
    if (v < 0) { out.push({ a, date: today(), short: -v, label: 'いまの残高', days: 0 }); continue; }
    for (const e of ev.filter(e => e.account === a.id)) {
      v += e.amt;
      if (v < 0) { out.push({ a, date: e.date, short: -v, label: e.label, days: Math.round((parse(e.date) - t) / 864e5) }); break; }
    }
  }
  return out.sort((x, y) => x.date.localeCompare(y.date));
}
export const whenLabel = d => d === 0 ? '今日' : d === 1 ? '明日' : `${d}日後`;

/** 月ごとの推移。n か月分（今月を含む）。account を渡すとその口座に関わるものだけ */
export function monthly(n = 6, account = null) {
  const t = parse(today()), out = [];
  const hitAcc = tx => !account || tx.account_id === account || (tx.card_id && byId('cards', tx.card_id)?.account_id === account);
  for (let i = n - 1; i >= 0; i--) {
    const y = t.getFullYear(), m0 = t.getMonth() - i, first = dateOf(y, m0, 1), key = first.slice(0, 7);
    const last = dateOf(y, m0, 31), end = last < today() ? last : today();
    const txs = store.data.txs.filter(x => !x.planned && x.date.slice(0, 7) === key && hitAcc(x));
    const spend = txs.filter(x => x.kind === 'spend'), inc = txs.filter(x => x.kind === 'income');
    const cats = new Map(), fixed = new Map(), pots = new Map();
    // 使った額を、真のお金の引き算と同じ分け方にする：固定費（繰り返し）・デート用（取り分けから）・ふだんの出費（カテゴリ別）
    for (const x of spend) {
      const [m, k, n] = x.recurring_id ? [fixed, x.recurring_id, byId('recurrings', x.recurring_id)?.name || x.memo || '固定費']
        : x.pot_id ? [pots, x.pot_id, byId('pots', x.pot_id)?.name || 'デート用'] : [cats, x.category_id, null];
      const cur = m.get(k) || { name: n, cat: n ? null : byId('categories', k), v: 0 }; cur.v += +x.amount; m.set(k, cur);
    }
    const list = m => [...m.values()].sort((a, b) => b.v - a.v);
    const bal = balances(end);
    const opened = store.data.accounts.some(a => (!account || a.id === account) && a.opening_date < last);
    out.push({ key, m: parse(first).getMonth() + 1, now: i === 0, opened,
      inc: sum(inc, x => +x.amount), out: sum(spend, x => +x.amount),
      end: account ? (bal.get(account) || 0) : sum([...bal.values()]),
      cats: list(cats), fixed: list(fixed), pots: list(pots),
      parts: { fixed: sum(list(fixed), x => x.v), pots: sum(list(pots), x => x.v), other: sum(list(cats), x => x.v) } });
  }
  return out.filter(x => x.opened);
}

/** 金融機関ごとのまとまり（口座とカードを同じ見出しの下に並べる） */
export function institutions() {
  const g = new Map();
  const key = r => r.institution || (r.kind === 'cash' ? '現金' : r.name);
  for (const a of store.data.accounts.filter(a => !a.archived)) { const k = key(a); if (!g.has(k)) g.set(k, { name: k, accounts: [], cards: [] }); g.get(k).accounts.push(a); }
  for (const c of store.data.cards.filter(c => !c.archived)) {
    const k = c.institution || byId('accounts', c.account_id)?.institution || c.name;
    if (!g.has(k)) g.set(k, { name: k, accounts: [], cards: [] }); g.get(k).cards.push(c);
  }
  return [...g.values()];
}

/** 支払い手段の名前と色 */
export function viaOf(tx) {
  if (tx.card_id) { const c = byId('cards', tx.card_id); return { name: c?.name ?? '（削除済み）', color: c?.color ?? '#5C6679', kind: c?.kind }; }
  const a = byId('accounts', tx.account_id); return { name: a?.name ?? '（削除済み）', color: a?.color ?? '#5C6679', kind: a?.kind };
}

/** 旅行の積み立て：二人分の合計と、期日までの毎月の目安 */
export function tripStatus(pot) {
  const partner = store.partner;
  const theirs = partner?.pots.find(p => p.pair_ref && p.pair_ref === pot.pair_ref);
  const mine = potBalance(pot);
  const hers = theirs ? sum(partner.pot_moves.filter(m => m.pot_id === theirs.id), m => +m.amount) : 0;
  const total = mine + hers, left = Math.max(0, (+pot.target || 0) - total);
  let months = null, monthly = null;
  if (pot.due_date) {
    const a = parse(today()), b = parse(pot.due_date);
    months = Math.max(1, (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth());
    monthly = Math.ceil(left / months / 2 / 1000) * 1000;   // 二人で割った、一人あたりの月の額（千円単位で切り上げ）
  }
  return { mine, hers, total, left, months, monthly, theirs };
}
