/** ui.js — 画面づくりの小さな道具 */

export const fmt = n => Math.round(n || 0).toLocaleString('ja-JP');
export const yen = n => (n < 0 ? '−¥' : '¥') + fmt(Math.abs(n));
export const num = v => +String(v).replace(/[^\d-]/g, '') || 0;
export const sum = (a, f = x => x) => a.reduce((s, x) => s + (f(x) || 0), 0);

/** HTML に入れる文字を無害化する（利用者が入れた名前やメモは必ずこれを通す） */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ---------- 日付（すべて端末のローカル日付、'YYYY-MM-DD' 文字列で扱う） ---------- */
export const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const ym = s => s.slice(0, 7);
export const lastDay = (y, m0) => new Date(y, m0 + 1, 0).getDate();
/** y年 m0月（0始まり）の day 日。月末を超えたら月末に寄せる */
export const dateOf = (y, m0, day) => iso(new Date(y, m0, Math.min(day, lastDay(y, m0))));
export const addMonths = (s, n) => { const d = parse(s); return dateOf(d.getFullYear(), d.getMonth() + n, d.getDate()); };
export const md = s => { const d = parse(s); return `${d.getMonth() + 1}/${d.getDate()}`; };
export const wd = s => '日月火水木金土'[parse(s).getDay()];

/* ---------- スナックバー ---------- */
let snackTimer;
export function snack(msg, action) {
  const el = $('#snack');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
  el.hidden = false;
  if (action) el.querySelector('button').onclick = () => { el.hidden = true; action.run(); };
  clearTimeout(snackTimer);
  snackTimer = setTimeout(() => { el.hidden = true; }, action ? 6000 : 3200);
}

/* ---------- ボトムシート ---------- */
export function sheet(title, html, onMount) {
  const dlg = $('#sheet');
  dlg.innerHTML = `<div class="sheet-handle" aria-hidden="true"></div><h2 class="sheet-title">${esc(title)}</h2><div class="sheet-body">${html}</div>`;
  dlg.showModal();
  dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
  onMount?.(dlg, () => dlg.close());
  return dlg;
}

/** 分割ボタン（segmented button）。items: [[value,label],...] */
export const seg = (name, items, current) =>
  `<div class="seg" role="radiogroup" data-seg="${name}">${items.map(([v, l]) =>
    `<button type="button" role="radio" data-v="${v}" aria-checked="${v === current}">${l}</button>`).join('')}</div>`;
export function onSeg(root, name, fn) {
  const el = root.querySelector(`[data-seg="${name}"]`);
  el?.addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    el.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-checked', x === b));
    fn(b.dataset.v);
  });
}

export const icon = (name, extra = '') => `<span class="material-symbols-rounded ${extra}" aria-hidden="true">${name}</span>`;
/** 押したら終わるまで、そのボタンを押せなくする（二重に保存しない）。0.3秒より長くかかるときだけ「保存中…」と出す
 *  使い方： btn.onclick = once(async () => { ... }) */
export const once = (fn, label = '保存中…') => async function (e) {
  const b = e?.currentTarget;
  if (!(b instanceof HTMLElement)) return fn.call(this, e);
  if (b.dataset.busy) return;
  b.dataset.busy = '1'; b.disabled = true; b.setAttribute('aria-busy', 'true');
  const html = b.innerHTML, t = setTimeout(() => { if (b.dataset.busy) b.textContent = label; }, 300);
  try { return await fn.call(this, e); }
  finally { clearTimeout(t); delete b.dataset.busy; b.disabled = false; b.removeAttribute('aria-busy'); b.innerHTML = html; }
};
export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 色を白に近づける（予定＝薄い色） */
export function tint(hex, t = .62) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const m = c => Math.round(c + (255 - c) * t);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

/** 金額の欄（inputmode="numeric"）は数字だけにする。全角数字は半角に、「8万」「1.5千」は金額に直す。
 *  数字以外を打つと、その文字は入らず、欄の下に一言出す。data-neg を付けた欄だけ先頭の − を許す */
export function toAmount(raw, neg = false) {
  let s = String(raw).replace(/[０-９．，－]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[,\s¥円]/g, '');
  const minus = neg && /^[-−ー]/.test(s);
  const unit = s.match(/^[-−ー]?(\d+(?:\.\d+)?)(万|千)$/);
  const v = unit ? Math.round(+unit[1] * (unit[2] === '万' ? 10000 : 1000)) : +(s.replace(/[^\d]/g, '') || 0);
  return { v: minus ? -v : v, bad: !unit && /[^\d\-−ー]/.test(s) };
}
function tidyAmount(el, final) {
  if (!(el instanceof HTMLInputElement) || el.inputMode !== 'numeric') return;
  const neg = 'neg' in el.dataset, raw = el.value;
  // 「1.5」のあとに「万」を打つ途中は、そのまま待つ（欄を離れたら直す）
  if (!final && /^[-−ー]?[\d０-９]+[.．][\d０-９]*$/.test(raw)) return;
  // 単位のない小数（「1.5」）は金額にできないので、勝手に直さず空にして知らせる
  if (final && /^[-−ー]?[\d０-９]+[.．][\d０-９]*$/.test(raw)) { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); return hintAmount(el, '小数のときは「1.5万」のように単位を付けてください。'); }
  const { v, bad } = toAmount(raw, neg);
  const next = !/[\d０-９]/.test(raw) ? (neg && /^[-−ー]$/.test(raw) && !final ? '−' : '') : (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('ja-JP');
  if (raw !== next) { el.value = next; el.dispatchEvent(new Event('input', { bubbles: true })); }
  if (bad) hintAmount(el, '数字だけで入れてください（「8万」「1.5万」とも書けます）。');
}
function hintAmount(el, text) {
  const box = el.closest('label, .field') || el.parentElement;
  let hint = box.querySelector('.num-hint');
  if (!hint) { hint = document.createElement('small'); hint.className = 'num-hint'; hint.setAttribute('role', 'status'); box.append(hint); }
  hint.textContent = text;
  clearTimeout(hint._t); hint._t = setTimeout(() => hint.remove(), 3200);
}
// 打つたびに直す（日本語入力の変換中はさわらない）。欄を離れたときにもう一度
document.addEventListener('input', e => { if (!e.isComposing) tidyAmount(e.target, false); }, true);
document.addEventListener('compositionend', e => tidyAmount(e.target, false), true);
document.addEventListener('change', e => tidyAmount(e.target, true), true);
