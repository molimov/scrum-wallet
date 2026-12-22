/**
 * quick.js — ひとことで記入（例：「昨日 スタバ 680 PayPay」）
 * 解析はこの端末の中だけで行う。外のサービスには送らない。
 * 戻り値は記入画面の項目 { date, amount, cat, via, memo } のうち、わかったものだけ。
 */
import { store } from './store.js';
import { today, parse, iso } from './ui.js';

const z2h = s => s.replace(/[０-９Ａ-Ｚａ-ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[，,]/g, '');
const kata = s => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
const norm = s => kata(z2h(s)).toLowerCase().replace(/\s+/g, '');

/** よく使う呼び方 → 払い方の名前に含まれる語 */
const WAY_ALIAS = { 'ペイペイ': 'paypay', 'スイカ': 'suica', 'げんきん': '現金', 'キャッシュ': '現金', 'ゆうちょ': 'ゆうちょ', 'jp': 'jp bank', 'smbc': '三井住友', 'みついすみとも': '三井住友', 'らくてん': '楽天' };
/** 語 → カテゴリ名（過去の記入で見つからないときだけ使う） */
const CAT_WORDS = [
  [/スーパー|コンビニ|セブン|ローソン|ファミマ|イオン|食材|米/, '食費'],
  [/スタバ|カフェ|ランチ|昼|夕食|ディナー|ラーメン|居酒屋|飲み|マック|ご飯/, '外食'],
  [/デート|映画|水族館|遊園地|プレゼント/, 'デート'],
  [/電車|バス|タクシー|新幹線|ガソリン|駐車/, '交通'],
  [/ドラッグ|洗剤|ティッシュ|日用品|薬/, '日用品'],
  [/本|書籍|ゲーム|イヤホン|服|靴/, '趣味'],
  [/サブスク|配信|携帯|スマホ|通信|ネット/, 'サブスク・通信'],
  [/家賃|電気|ガス|水道/, '住まい'],
];

function dateOfWord(w) {
  const t = parse(today()), shift = n => iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() + n));
  if (/^(今日|きょう)$/.test(w)) return today();
  if (/^(昨日|きのう)$/.test(w)) return shift(-1);
  if (/^(一昨日|おととい)$/.test(w)) return shift(-2);
  if (/^(明日|あした)$/.test(w)) return shift(1);
  const m = z2h(w).match(/^(\d{1,2})[\/月](\d{1,2})日?$/);
  if (m) { let y = t.getFullYear(); const d = new Date(y, +m[1] - 1, +m[2]); if (d - t > 60 * 864e5) d.setFullYear(y - 1); return iso(d); }
  return null;
}

export function parseQuick(text) {
  const out = {}, rest = [];
  const ways = [
    ...store.data.cards.filter(c => !c.archived).map(c => ({ v: 'c:' + c.id, name: c.name })),
    ...store.data.accounts.filter(a => !a.archived).map(a => ({ v: 'a:' + a.id, name: a.name })),
  ];
  const findWay = w => {
    const n = norm(w), alias = Object.entries(WAY_ALIAS).find(([k]) => n === norm(k))?.[1] || n;
    if (alias.length < 2) return null;
    return ways.find(x => norm(x.name) === alias) || ways.find(x => norm(x.name).includes(alias));
  };
  for (const w of text.trim().split(/[\s　、]+/).filter(Boolean)) {
    const d = dateOfWord(w);
    if (d && !out.date) { out.date = d; continue; }
    const a = z2h(w).match(/^[¥￥]?(\d+(?:\.\d+)?)(千|万)?円?$/);
    if (a && !out.amount) { out.amount = Math.round(+a[1] * (a[2] === '万' ? 10000 : a[2] === '千' ? 1000 : 1)); continue; }
    const way = !out.via && findWay(w);
    if (way) { out.via = way.v; continue; }
    rest.push(w);
  }
  if (rest.length) out.memo = rest.join(' ');
  const cats = store.data.categories.filter(c => c.kind === 'spend' && !c.archived);
  // カテゴリ：名前そのもの → 同じメモの過去の記入 → 語の辞書
  const named = rest.map(w => cats.find(c => norm(c.name) === norm(w))).find(Boolean);
  if (named) { out.cat = named.id; out.memo = rest.filter(w => norm(w) !== norm(named.name)).join(' ') || undefined; }
  else if (out.memo) {
    const past = store.data.txs.filter(t => t.kind === 'spend' && t.memo && norm(t.memo).includes(norm(out.memo)));
    const top = (key) => [...past.reduce((m, t) => m.set(t[key], (m.get(t[key]) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (past.length) {
      out.cat = top('category_id');
      if (!out.via) { const t = past.find(t => t.category_id === out.cat); out.via = t.card_id ? 'c:' + t.card_id : t.account_id ? 'a:' + t.account_id : undefined; }
    } else {
      const hit = CAT_WORDS.find(([re]) => re.test(out.memo));
      out.cat = hit && cats.find(c => c.name === hit[1])?.id;
    }
  }
  Object.keys(out).forEach(k => out[k] === undefined && delete out[k]);
  return out;
}
