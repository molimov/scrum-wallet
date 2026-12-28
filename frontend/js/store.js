/**
 * store.js — データの置き場所
 *
 * 画面からは store だけを触る。中身は2通り。
 *   デモ   : localhost で開いたとき。端末の localStorage だけで完結する（架空のデータ入り）
 *   本番   : Supabase。行の読み書き権限は RLS が決める
 * どちらも同じ形（store.data.<表名> の配列）でデータを持つ。
 */
import { isDemo, getSupabaseConfig, isConfigured } from './config.js';
import { today, parse, dateOf, iso } from './ui.js';
import * as vault from './crypto.js';
import * as fields from './fields.js';

const TABLES = ['accounts', 'cards', 'categories', 'pots', 'pot_moves', 'txs', 'recurrings', 'balance_checks'];
const DEMO_KEY = 'wallet.demo.v6';
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

export const store = {
  mode: isDemo() ? 'demo' : 'live',
  me: null,              // { id, display_name, friend_code }
  data: Object.fromEntries(TABLES.map(t => [t, []])),
  settings: null,
  partnership: null,     // { id, requester, addressee, status }
  partner: null,         // { profile, txs, pots, pot_moves, categories }
  keyState: null,        // 本番のみ。null＝鍵あり / 'new'＝はじめて（回復コードを作る） / 'restore'＝この端末に鍵がない
  listeners: new Set(),
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  emit() { this.listeners.forEach(f => f()); },
};

/* =====================================================================
   デモ
   ===================================================================== */
function demoSeed() {
  const t = parse(today()), Y = t.getFullYear(), M = t.getMonth(), D = t.getDate();
  const d = (day, mo = 0) => dateOf(Y, M + mo, day);
  const me = 'me', her = 'her';
  const acc = (id, institution, name, kind, color, opening_balance) =>
    ({ id, user_id: me, institution, name, kind, color, opening_balance, opening_date: d(1, -6), sort: 0, archived: false });
  const accounts = [
    acc('a-smbc', '三井住友銀行', '三井住友 普通', 'bank', '#0B6E4F', 231000),
    acc('a-rakuten', '楽天銀行', '楽天 普通', 'bank', '#BF0000', 139000),
    acc('a-yucho', 'ゆうちょ銀行', 'ゆうちょ 通常貯金', 'bank', '#1A7F4B', 64000),
    acc('a-cash', '', '現金', 'cash', '#8A93A0', 16000),
    acc('a-paypay', 'PayPay', 'PayPay', 'emoney', '#F25C54', 18000),
    acc('a-suica', 'JR東日本', 'Suica', 'transit', '#6BA539', 8000),
  ];
  const card = (id, institution, name, kind, account_id, closing_day, pay_day, color) =>
    ({ id, user_id: me, institution, name, kind, account_id, closing_day, pay_day, pay_month_offset: 1, color, sort: 0, archived: false });
  const cards = [
    card('c-smbc', '三井住友銀行', '三井住友カード', 'credit', 'a-smbc', 0, 26, '#0B6E4F'),
    card('c-rakuten', '楽天銀行', '楽天カード', 'credit', 'a-rakuten', 0, 27, '#BF0000'),
    card('c-rdebit', '楽天銀行', '楽天デビット', 'debit', 'a-rakuten', null, null, '#BF0000'),
    card('c-jpbank', 'ゆうちょ銀行', 'JP BANK カード', 'credit', 'a-yucho', 15, 10, '#1A7F4B'),
    card('c-ydebit', 'ゆうちょ銀行', 'ゆうちょデビット', 'debit', 'a-yucho', null, null, '#1A7F4B'),
  ];
  const cat = (id, kind, name, color, sort) => ({ id, user_id: me, kind, name, color, sort, archived: false });
  const categories = [
    cat('k-food', 'spend', '食費', '#5B8DB8', 1), cat('k-eat', 'spend', '外食', '#E0A458', 2), cat('k-date', 'spend', 'デート', '#C76B8A', 3),
    cat('k-daily', 'spend', '日用品', '#8DA36B', 4), cat('k-trans', 'spend', '交通', '#6C7A89', 5), cat('k-hobby', 'spend', '趣味', '#9C7BC0', 6),
    cat('k-sub', 'spend', 'サブスク・通信', '#4FA3A5', 7), cat('k-rent', 'spend', '住まい', '#A67C52', 8),
    cat('k-salary', 'income', '給料', '#1F2A44', 1), cat('k-other', 'income', 'その他の収入', '#5C6679', 2),
  ];
  const pots = [
    { id: 'p-trip', user_id: me, kind: 'trip', name: '春の旅行', account_id: 'a-rakuten', target: 80000, due_date: d(20, 3), scene: 'sea', leftover_rule: 'carry', leftover_pot: null, pair_ref: 'p-trip', closed: false },
    { id: 'p-date', user_id: me, kind: 'date', name: '普段のデート', account_id: 'a-smbc', target: 30000, due_date: null, leftover_rule: 'carry', leftover_pot: null, pair_ref: null, closed: false },
  ];
  const pot_moves = [
    { id: uid(), user_id: me, pot_id: 'p-trip', date: d(25, -2), amount: 10000, note: '' },
    { id: uid(), user_id: me, pot_id: 'p-trip', date: d(25, -1), amount: 10000, note: '' },
    { id: uid(), user_id: me, pot_id: 'p-date', date: d(1), amount: 30000, note: '今月の予算' },
  ];
  // [日, 月ずれ, カテゴリ, 払い方(a-/c-), 金額, メモ, 予定, 共同, pot]
  const rows = [
    [12, -1, 'k-hobby', 'c-rakuten', 12800, 'イヤホン'], [20, -1, 'k-eat', 'c-rakuten', 3400, '飲み会'], [28, -1, 'k-food', 'c-smbc', 6200, 'まとめ買い'],
    [5, -1, 'k-daily', 'c-jpbank', 2980, '洗剤など'], [18, -1, 'k-eat', 'c-jpbank', 4200, '会食'],
    [1, 0, 'k-food', 'a-paypay', 2380, 'スーパー'], [1, 0, 'k-trans', 'a-suica', 420, '電車'], [2, 0, 'k-eat', 'c-rakuten', 1150, '昼食'],
    [3, 0, 'k-daily', 'c-rdebit', 1680, 'ドラッグストア'], [5, 0, 'k-sub', 'c-rakuten', 1490, '動画配信'], [5, 0, 'k-food', 'a-paypay', 3120, 'スーパー'],
    [6, 0, 'k-date', 'c-smbc', 8400, '映画と夕食', 0, 1, 'p-date'], [6, 0, 'k-trans', 'a-suica', 640, '電車（デート）', 0, 1], [7, 0, 'k-trans', 'a-suica', 840, '電車'],
    [8, 0, 'k-eat', 'a-cash', 980, 'ラーメン'], [9, 0, 'k-food', 'a-paypay', 1860, 'コンビニ'], [10, 0, 'k-hobby', 'c-smbc', 6200, '書籍'],
    [11, 0, 'k-eat', 'c-ydebit', 1320, '昼食'], [12, 0, 'k-food', 'a-paypay', 4210, 'スーパー'], [13, 0, 'k-date', 'c-smbc', 12600, '水族館', 0, 1, 'p-date'],
    [13, 0, 'k-eat', 'a-paypay', 1800, 'カフェ（デート）', 0, 1, 'p-date'], [13, 0, 'k-trans', 'a-suica', 1260, '電車'], [14, 0, 'k-daily', 'c-rdebit', 2340, '日用品'],
    [15, 0, 'k-eat', 'a-cash', 1500, '定食'], [15, 0, 'k-sub', 'c-rakuten', 980, '音楽配信'], [16, 0, 'k-food', 'c-jpbank', 2760, 'スーパー'],
    [17, 0, 'k-eat', 'c-rakuten', 1240, '昼食'], [17, 0, 'k-trans', 'a-suica', 420, '電車'],
    [D + 1, 0, 'k-date', 'c-smbc', 15000, 'クリスマスの夕食', 1, 1, 'p-date'], [D + 5, 0, 'k-hobby', 'c-rakuten', 4800, 'プレゼント', 1],
  ];
  const txs = rows.filter(r => r[1] < 0 || r[0] <= 28 && (r[6] ? true : r[0] <= D)).map(r => {
    const via = r[3];
    return { id: uid(), user_id: me, kind: 'spend', date: d(r[0], r[1]), amount: r[4], category_id: r[2],
      account_id: via.startsWith('a-') ? via : null, card_id: via.startsWith('c-') ? via : null, to_account_id: null, fee: 0,
      planned: !!r[6], joint: !!r[7], pot_id: r[8] || null, memo: r[5], recurring_id: null };
  });
  // 月ごとの推移を見せるための、2〜5か月前の記録（三井住友の口座とカードだけで動かす）
  const HIST = [['k-food', 4200, 8], ['k-eat', 2600, 6], ['k-daily', 2500, 3], ['k-trans', 5200, 2], ['k-hobby', 14000, 2], ['k-sub', 2470, 1], ['k-date', 7600, 4]];
  let histNet = 0;
  for (let mo = -5; mo <= -2; mo++) {
    const w = [1.08, 0.92, 1.18, 0.97][mo + 5];
    txs.push({ id: uid(), user_id: me, kind: 'income', date: d(25, mo), amount: 280000, category_id: 'k-salary', account_id: 'a-smbc', card_id: null, to_account_id: null, fee: 0, planned: false, joint: false, pot_id: null, memo: '給料', recurring_id: 'r-salary' });
    txs.push({ id: uid(), user_id: me, kind: 'spend', date: d(27, mo), amount: 72000, category_id: 'k-rent', account_id: 'a-smbc', card_id: null, to_account_id: null, fee: 0, planned: false, joint: false, pot_id: null, memo: '家賃', recurring_id: 'r-rent' });
    histNet += 280000 - 72000;
    HIST.forEach(([c, base, n], ci) => { for (let i = 0; i < n; i++) {
      const amount = Math.round(base * w * (0.7 + ((ci * 7 + i * 13 + mo * 5 + 50) % 10) / 15) / 10) * 10;
      histNet -= amount;
      txs.push({ id: uid(), user_id: me, kind: 'spend', date: d(1 + (i * 4 + ci * 3) % 27, mo), amount, category_id: c, account_id: null, card_id: 'c-smbc', to_account_id: null, fee: 0, planned: false, joint: c === 'k-date', pot_id: null, memo: '', recurring_id: null });
    } });
  }
  accounts[0].opening_balance -= histNet;
  // 収入と移動
  txs.push(
    { id: uid(), user_id: me, kind: 'income', date: d(25, -1), amount: 280000, category_id: 'k-salary', account_id: 'a-smbc', card_id: null, to_account_id: null, fee: 0, planned: false, joint: false, pot_id: null, memo: '給料', recurring_id: 'r-salary' },
    { id: uid(), user_id: me, kind: 'move', date: d(Math.min(9, D)), amount: 5000, category_id: null, account_id: 'a-smbc', card_id: null, to_account_id: 'a-paypay', fee: 0, planned: false, joint: false, pot_id: null, memo: 'PayPay チャージ', recurring_id: null },
    { id: uid(), user_id: me, kind: 'move', date: d(Math.min(4, D)), amount: 10000, category_id: null, account_id: 'a-yucho', card_id: null, to_account_id: 'a-cash', fee: 220, planned: false, joint: false, pot_id: null, memo: 'ATM で引き出し', recurring_id: null },
  );
  const recurrings = [
    { id: 'r-salary', user_id: me, kind: 'income', name: '給料', amount: 280000, freq: 'monthly', month: null, day: 25, category_id: 'k-salary', account_id: 'a-smbc', card_id: null, active: true, variable: true },
    { id: 'r-bonus', user_id: me, kind: 'income', name: '夏のボーナス', amount: 300000, freq: 'yearly', month: 6, day: 10, category_id: 'k-salary', account_id: 'a-smbc', card_id: null, active: true, variable: true },
    { id: 'r-rent', user_id: me, kind: 'spend', name: '家賃', amount: 72000, freq: 'monthly', month: null, day: 27, category_id: 'k-rent', account_id: 'a-smbc', card_id: null, active: true },
    { id: 'r-elec', user_id: me, kind: 'spend', name: '電気代', amount: 6500, freq: 'monthly', month: null, day: 20, category_id: 'k-rent', account_id: null, card_id: 'c-rakuten', active: true, variable: true },
    { id: 'r-phone', user_id: me, kind: 'spend', name: '携帯電話', amount: 3980, freq: 'monthly', month: null, day: 26, category_id: 'k-sub', account_id: null, card_id: 'c-rakuten', active: true },
    { id: 'r-prime', user_id: me, kind: 'spend', name: 'Amazonプライム（年会費）', amount: 5900, freq: 'yearly', month: (M + 1) % 12 + 1, day: 12, category_id: 'k-sub', account_id: null, card_id: 'c-rakuten', active: true },
    { id: 'r-insure', user_id: me, kind: 'spend', name: '火災保険（更新）', amount: 15000, freq: 'yearly', month: M + 1, day: 28, category_id: 'k-rent', account_id: 'a-smbc', card_id: null, active: true },
  ];
  // 相手（みどり）。デモでは最初からお付き合い中にしておく
  const partner = {
    profile: { id: her, display_name: 'みどり', friend_code: 'MIDORI01' },
    categories: [{ id: 'hk-date', user_id: her, kind: 'spend', name: 'デート', color: '#C76B8A' }],
    txs: [
      { id: uid(), user_id: her, kind: 'spend', date: d(Math.min(6, D)), amount: 3300, category_id: 'hk-date', joint: true, planned: false, memo: 'ポップコーンと飲み物' },
      { id: uid(), user_id: her, kind: 'spend', date: d(Math.min(13, D)), amount: 10000, category_id: 'hk-date', joint: true, planned: false, memo: '水族館のチケット' },
    ],
    pots: [{ id: 'hp-trip', user_id: her, kind: 'trip', name: '春の旅行', target: 80000, due_date: d(20, 3), scene: 'sea', pair_ref: 'p-trip' }],
    pot_moves: [
      { id: uid(), user_id: her, pot_id: 'hp-trip', date: d(25, -2), amount: 10000 },
      { id: uid(), user_id: her, pot_id: 'hp-trip', date: d(25, -1), amount: 5000 },
    ],
  };
  return {
    me: { id: me, display_name: 'あなた', friend_code: 'OLIM2026' },
    data: { accounts, cards, categories, pots, pot_moves, txs, recurrings, balance_checks: [] },
    settings: { user_id: me, saving_plan: 30000, deduct: { saving: true, pots: true, card: true, fixed: true }, spend_view: 'both' },
    partnership: { id: 'ps', requester: me, addressee: her, status: 'accepted' },
    partner,
  };
}

const demo = {
  load() {
    let s; try { s = JSON.parse(localStorage.getItem(DEMO_KEY)); } catch { /* noop */ }
    if (!s) { s = demoSeed(); localStorage.setItem(DEMO_KEY, JSON.stringify(s)); }
    Object.assign(store, { me: s.me, data: s.data, settings: s.settings, partnership: s.partnership, partner: s.partnership?.status === 'accepted' ? s.partner : null });
    store._demoPartner = s.partner;
  },
  save() {
    localStorage.setItem(DEMO_KEY, JSON.stringify({ me: store.me, data: store.data, settings: store.settings, partnership: store.partnership, partner: store._demoPartner }));
  },
};

/* =====================================================================
   本番（Supabase）
   ===================================================================== */
let client = null;
export async function sb() {
  if (client) return client;
  if (!isConfigured()) throw new Error('Supabase の URL と anon キーが設定されていません。');
  // 部品は同梱（frontend/vendor/README.md）。外の配信元からは読み込まない
  if (!window.supabase) await new Promise((ok, ng) => { const s = document.createElement('script'); s.src = './vendor/supabase-js-2.120.1.js'; s.onload = ok; s.onerror = () => ng(new Error('部品の読み込みに失敗しました。再読み込みしてください。')); document.head.append(s); });
  const { createClient } = window.supabase;
  const { url, anonKey } = getSupabaseConfig();
  // パスキーは supabase-js 2.105 以降の試験機能。明示して有効にする
  client = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, experimental: { passkey: true } } });
  return client;
}
function check(error, what) {
  if (!error) return;
  const m = String(error.message || error);
  const map = [
    [/Invalid login credentials/i, 'メールアドレスかパスワードが違います。'],
    [/Email not confirmed/i, 'メールの確認がまだです。届いたメールのリンクを開いてから、ログインしてください。'],
    [/Signups not allowed|signup.*disabled/i, '新しい登録は締め切っています。'],
    [/Password should be|weak.?password/i, 'パスワードが弱すぎます。12文字以上で、推測されにくいものにしてください。'],
    [/violates row-level security/i, 'この操作は許可されていません。'],
    [/relation .* does not exist|Could not find the table/i, 'Supabase にテーブルがありません。supabase/schema.sql を実行してください。'],
    [/Failed to fetch|NetworkError/i, '通信に失敗しました。電波を確認してください。'],
  ];
  const hit = map.find(([re]) => re.test(m));
  throw new Error(hit ? hit[1] : `${what}に失敗しました: ${m}`);
}

/** 表の行をすべて読む。Supabase は1回に1000行までしか返さないので、1000行ずつ続きを読む（何年使っても欠けない） */
const PAGE = 1000;
async function selectAll(c, table) {
  const all = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await c.from(table).select('*').order('id').range(from, from + PAGE - 1);
    if (error) return { data: null, error };
    all.push(...data);
    if (data.length < PAGE) return { data: all, error: null };
  }
}

/* ---------- 電波がないときの記入（送れなかった記入は、暗号化した形でこの端末に取っておき、つながったら送る） ---------- */
const OUTBOX = () => `wallet.outbox.${store.me?.id || ''}`;
const outbox = {
  get() { try { return JSON.parse(localStorage.getItem(OUTBOX()) || '[]'); } catch { return []; } },
  set(a) { a.length ? localStorage.setItem(OUTBOX(), JSON.stringify(a)) : localStorage.removeItem(OUTBOX()); },
};
const netFail = e => !navigator.onLine || /fetch|network|load failed|timed? ?out/i.test(e?.message || String(e || ''));
async function tryInsert(c, table, sealed) {
  let r; try { r = await c.from(table).insert(sealed).select().single(); } catch (e) { return { data: null, error: e }; }
  if (r.error?.code === '23505') {   // もう届いていた
    const again = await c.from(table).select('*').eq('id', sealed.id).maybeSingle();
    if (again.data) return { data: again.data, error: null };
  }
  return r;
}

const live = {
  async load() {
    const c = await sb();
    const { data: { user } } = await c.auth.getUser();
    if (!user) { store.me = null; return; }
    const prof = await c.from('profiles').select('*');
    check(prof.error, 'プロフィールの読み込み');
    store.me = prof.data.find(p => p.id === user.id) || { id: user.id, display_name: '', friend_code: '' };
    const res = await Promise.all(TABLES.map(t => selectAll(c, t)));
    res.forEach((r, i) => check(r.error, '読み込み'));
    const mine = r => r.user_id === user.id;
    TABLES.forEach((t, i) => { store.data[t] = res[i].data.filter(mine); });
    const st = await c.from('settings').select('*').maybeSingle();
    store.settings = st.data || { saving_plan: 0, deduct: { saving: true, pots: true, card: true, fixed: true }, spend_view: 'both' };
    // 申請は1人1件のはずだが（DB で守る）、万一2件あっても承諾済みを使い、表示を消さない
    const ps = await c.from('partnerships').select('*').order('created_at');
    check(ps.error, 'お付き合いの読み込み');
    store.partnership = ps.data.find(p => p.status === 'accepted') || ps.data[0] || null;
    store.partner = null;
    if (store.partnership?.status === 'accepted') {
      const pid = store.partnership.requester === user.id ? store.partnership.addressee : store.partnership.requester;
      const theirs = r => r.user_id === pid;
      store.partner = {
        profile: prof.data.find(p => p.id === pid) || { id: pid, display_name: '相手' },
        txs: res[TABLES.indexOf('txs')].data.filter(theirs),
        pots: res[TABLES.indexOf('pots')].data.filter(theirs),
        pot_moves: res[TABLES.indexOf('pot_moves')].data.filter(theirs),
        categories: res[TABLES.indexOf('categories')].data.filter(theirs),
      };
    }
    // メモの鍵。この端末に鍵がなければ、回復コードの画面を出す（app.js）
    const vrow = await c.from('user_keys').select('*').maybeSingle();
    store._vault = vrow.data || null;
    // 相手の公開鍵は、初めて見たものをこの端末で覚える。あとで変わっていたら（サーバーで差しかえられた可能性）、確かめるまで使わない
    const ppub = store.partner?.profile.public_key || null;
    store.partnerKeyChanged = false;
    if (ppub) {
      const fp = await vault.fingerprint(ppub), pinKey = `wallet.pin.${user.id}.${store.partner.profile.id}`, pinned = localStorage.getItem(pinKey);
      if (!pinned) localStorage.setItem(pinKey, fp);
      else if (pinned !== fp) store.partnerKeyChanged = fp;
    }
    if (await vault.unlock(user.id, store.partner && !store.partnerKeyChanged && { id: store.partner.profile.id, public_key: ppub })) store.keyState = null;
    else store.keyState = store._vault ? 'restore' : 'new';
    await openAll();
    if (vault.unlocked()) await store.resealAll();
    for (const it of outbox.get()) {   // まだ送れていない記入も、画面には出す
      if (store.data[it.table].some(r => r.id === it.sealed.id)) continue;
      const r = { ...it.sealed, user_id: user.id, _pending: true };
      await fields.openRows(it.table, [r], store.data.pots);
      store.data[it.table].push(r);
    }
  },
};

/** 読み込んだ名前・メモを端末で復号する（サーバーには暗号文しかない） */
async function openAll() {
  store._redo = {};
  for (const t of Object.keys(fields.FIELDS)) store._redo[t] = await fields.openRows(t, store.data[t], store.data.pots);
  const P = store.partner;
  if (P) for (const t of ['txs', 'pots', 'pot_moves', 'categories']) await fields.openRows(t, P[t], P.pots, false);
}
/** 送る直前に暗号化する。画面側の行は平文のまま持つ */
async function sealRow(table, row, current = {}) {
  if (store.mode === 'demo') return row;
  return fields.sealRow(table, row, current, store.data.pots);
}

/* =====================================================================
   画面から使う操作
   ===================================================================== */
store.load = async function () {
  if (this.mode === 'demo') demo.load(); else await live.load();
  this.emit();
  await this._afterLoad?.();      // 繰り返しの支出を予定にする（recur.js）
};
// 行の番号（id）は端末で先に決めて送る。通信が切れて「保存できたか分からない」まま送り直しても、
// 同じ番号の行はDBが2件目を受け付けない（主キーの重複）ので、必ず1件になる。重複と言われたら、その行を読み直して成功とみなす
store.add = async function (table, row) {
  row = { id: uid(), ...row };
  const have = this.data[table].find(r => r.id === row.id);
  if (have) return have;
  if (this.mode === 'demo') { const r = { user_id: this.me.id, created_at: new Date().toISOString(), ...row }; this.data[table].push(r); demo.save(); this.emit(); return r; }
  const sealed = await sealRow(table, row);
  const c = await sb();
  const { data, error } = navigator.onLine ? await tryInsert(c, table, sealed) : { data: null, error: new Error('offline') };
  if (error && table === 'txs' && netFail(error)) {
    outbox.set([...outbox.get(), { table, sealed }]);
    const local = { user_id: this.me.id, created_at: new Date().toISOString(), ...row, _pending: true };
    this.data[table].push(local); this.emit(); return local;
  }
  check(error, '保存');
  fields.keepPlain(table, data, row);
  if (!this.data[table].some(r => r.id === data.id)) this.data[table].push(data);
  this.emit(); return data;
};
store.put = async function (table, id, patch) {
  const i = this.data[table].findIndex(r => r.id === id);
  if (this.mode === 'demo') { Object.assign(this.data[table][i], patch); demo.save(); this.emit(); return; }
  if (this.data[table][i]?._pending) {   // まだ送れていない記入を直したら、送る中身も直す
    const cur = Object.assign(this.data[table][i], patch), { _pending, user_id, created_at, ...plain } = cur;
    const sealed = await sealRow(table, plain);
    outbox.set(outbox.get().map(it => it.sealed.id === id ? { table, sealed } : it));
    this.emit(); return;
  }
  const c = await sb(); const { data, error } = await c.from(table).update(await sealRow(table, patch, this.data[table][i])).eq('id', id).select().single(); check(error, '更新');
  fields.keepPlain(table, data, patch, this.data[table][i]);
  this.data[table][i] = data; this.emit();
};
store.del = async function (table, id) {
  if (this.data[table].find(r => r.id === id)?._pending) {
    outbox.set(outbox.get().filter(it => it.sealed.id !== id));
    this.data[table] = this.data[table].filter(r => r.id !== id); this.emit(); return;
  }
  if (this.mode !== 'demo') { const c = await sb(); const { error } = await c.from(table).delete().eq('id', id); check(error, '削除'); }
  this.data[table] = this.data[table].filter(r => r.id !== id);
  if (this.mode === 'demo') demo.save();
  this.emit();
};
store.saveSettings = async function (patch) {
  Object.assign(this.settings, patch);
  if (this.mode === 'demo') demo.save();
  else { const c = await sb(); const { error } = await c.from('settings').upsert({ user_id: this.me.id, ...this.settings }); check(error, '設定の保存'); }
  this.emit();
};

/* ---------- お付き合い申請 ---------- */
store.findByCode = async function (code) {
  if (this.mode === 'demo') return code.trim().toUpperCase() === this._demoPartner.profile.friend_code ? this._demoPartner.profile : null;
  const c = await sb(); const { data, error } = await c.rpc('find_by_friend_code', { code }); check(error, '検索');
  return data?.[0] || null;
};
store.requestPartner = async function (otherId) {
  if (this.mode === 'demo') { this.partnership = { id: 'ps', requester: this.me.id, addressee: otherId, status: 'pending' }; demo.save(); this.emit(); return; }
  const c = await sb(); const { data, error } = await c.from('partnerships').insert({ requester: this.me.id, addressee: otherId }).select().single();
  if (error && (error.code === '23505' || /partnership_exists/.test(error.message || ''))) {
    // 相手から先に申請が届いていたら、承諾の画面に案内する（読み直すと「申請が届いています」が出る）
    await this.load();
    const ps = this.partnership;
    if (ps?.status === 'pending' && ps.requester === otherId && ps.addressee === this.me.id) throw new Error('相手から先に申請が届いていました。「承諾する」を押してください。');
    throw new Error('申請できませんでした。相手はすでに別の申請中か、お付き合い中です。');
  }
  check(error, '申請');
  this.partnership = data; this.emit();
};
store.acceptPartner = async function () {
  if (this.mode === 'demo') { this.partnership.status = 'accepted'; this.partner = this._demoPartner; demo.save(); this.emit(); return; }
  const c = await sb(); const { error } = await c.from('partnerships').update({ status: 'accepted', accepted_at: new Date().toISOString() }).eq('id', this.partnership.id); check(error, '承諾');
  await this.load();
};
store.endPartner = async function () {
  if (this.mode !== 'demo') { const c = await sb(); const { error } = await c.from('partnerships').delete().eq('id', this.partnership.id); check(error, '解除'); }
  this.partnership = null; this.partner = null;
  if (this.mode === 'demo') demo.save();
  this.emit();
};

/* ---------- ログイン（本番のみ） ---------- */
store.signIn = async (email, password) => { const c = await sb(); const { error } = await c.auth.signInWithPassword({ email, password }); check(error, 'ログイン'); };
store.signUp = async (email, password, display_name) => {
  // プロフィールと設定は、データベースが登録と同時に作る（supabase/schema.sql の handle_new_user）
  const c = await sb();
  const { data, error } = await c.auth.signUp({ email, password, options: { data: { display_name }, emailRedirectTo: location.origin + location.pathname } });
  check(error, '登録');
  return { needsConfirm: !data.session };   // メールの確認がオンなら、確認してからログインする
};
store.signOut = async function () { if (this.mode !== 'demo') { const c = await sb(); await c.auth.signOut(); } vault.lock(); this.me = null; };

/* ---------- パスキー（本番のみ） ---------- */
store.signInPasskey = async () => { const c = await sb(); const { error } = await c.auth.signInWithPasskey(); check(error, 'パスキーでのログイン'); };
store.registerPasskey = async () => { const c = await sb(); const { error } = await c.auth.registerPasskey(); check(error, 'パスキーの登録'); };
export const passkeySupported = () => !!window.PublicKeyCredential;

/* ---------- メモの鍵（本番のみ） ---------- */
/** はじめて：鍵を作って回復コードで包み、公開鍵と包んだ鍵を保存する。回復コードは画面に一度だけ出す */
store.createKeys = async function (code) {
  const c = await sb(), k = await vault.createKeys(this.me.id, code);
  check((await c.from('user_keys').upsert({ user_id: this.me.id, ...k.vault })).error, '鍵の保存');
  check((await c.from('profiles').update({ public_key: k.public }).eq('id', this.me.id)).error, '公開鍵の保存');
  await this.load();
};
/** 新しい端末：回復コードで鍵を取り出す */
store.restoreKeys = async function (code) {
  const r = await vault.restoreKeys(this.me.id, code, this._vault, this.me.public_key);
  // サーバーの公開鍵が手元の鍵と違えば、正しい値（自分の秘密の鍵から作ったもの）で置き直す
  if (!r.same) { const c = await sb(); check((await c.from('profiles').update({ public_key: r.public }).eq('id', this.me.id)).error, '公開鍵の保存'); }
  await this.load();
};
/** 平文のまま・古い形式・二人の鍵の分がまだない名前とメモを、包み直す */
store.resealAll = async function () {
  const c = await sb();
  for (const [t, ids] of Object.entries(this._redo || {})) for (const id of ids) {
    const r = this.data[t].find(x => x.id === id); if (!r) continue;
    const plain = Object.fromEntries(fields.FIELDS[t].filter(f => r[f] && r[f] !== '🔒').map(f => [f, r[f]]));
    if (Object.keys(plain).length) await c.from(t).update(await fields.sealRow(t, plain, r, this.data.pots)).eq('id', id);
  }
  this._redo = {};
};
/** 相手の鍵が変わったとき、相手と確かめてから新しい鍵を使う */
store.trustPartnerKey = async function () {
  localStorage.setItem(`wallet.pin.${this.me.id}.${this.partner.profile.id}`, this.partnerKeyChanged);
  await this.load();
};
store.resetDemo = function () { localStorage.removeItem(DEMO_KEY); demo.load(); this.emit(); };

/** 送れていない記入の件数と、送り直し（つながったとき・読み込んだあと） */
store.pendingCount = function () { return this.mode === 'demo' || !this.me ? 0 : outbox.get().length; };
store.flushOutbox = async function () {
  if (this.mode === 'demo' || !this.me || this._flushing || !navigator.onLine) return;
  const q = outbox.get(); if (!q.length) return;
  this._flushing = true;
  try {
    const c = await sb(), left = [];
    for (let k = 0; k < q.length; k++) {
      const it = q[k], { data, error } = await tryInsert(c, it.table, it.sealed);
      if (error) { left.push(it); if (netFail(error)) { left.push(...q.slice(k + 1)); break; } console.error(error); continue; }
      const i = this.data[it.table].findIndex(r => r.id === data.id);
      if (i >= 0) { const { _pending, ...plain } = this.data[it.table][i]; fields.keepPlain(it.table, data, plain); this.data[it.table][i] = data; }
    }
    outbox.set(left);
  } finally { this._flushing = false; this.emit(); }
};
