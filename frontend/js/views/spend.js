/** spend.js — 出費タブ（カテゴリの横棒 × カレンダー）。数え方は「使った日／口座から出る日」を切り替え。色の濃さ＝金額、斜線＝予定 */
import { store } from '../store.js';
import { esc, fmt, yen, sum, today, parse, iso, lastDay, ym, md, icon, seg, onSeg } from '../ui.js';
import { byId, viaOf, effects } from '../money.js';
import { txRow, txSheet, searchSheet } from './common.js';

export default function spend(root) {
  const t0 = parse(today());
  const S = { y: t0.getFullYear(), m: t0.getMonth(), cat: null, from: null, to: null, hit: null };
  const view = () => store.settings.spend_view || 'both';
  const monthKey = () => `${S.y}-${String(S.m + 1).padStart(2, '0')}`;
  const PLAN_KEY = 'wallet.spendPlan';
  S.plan = localStorage.getItem(PLAN_KEY) !== 'off';      // 予定を計算に含めるか
  const BASIS_KEY = 'wallet.spendBasis';
  S.basis = localStorage.getItem(BASIS_KEY) === 'out' ? 'out' : 'use';   // use = 使った日で数える／out = 口座から出る日（クレカは引き落とし日）
  const credit = t => effects(t).find(e => e.credit);
  const dk = t => S.basis === 'out' ? (credit(t)?.date || t.date) : t.date;
  /** 3つの状態：払い済み／カードの引き落とし待ち／予定 */
  const stateOf = t => t.planned ? 'plan' : (credit(t)?.date > today() ? 'wait' : 'paid');
  const monthAll = () => store.data.txs.filter(t => t.kind === 'spend' && ym(dk(t)) === monthKey());
  const monthTx = () => monthAll().filter(t => S.plan || !t.planned);
  const rowsAll = () => monthAll().filter(t => inRange(t) && (!S.cat || t.category_id === S.cat));
  const inRange = t => S.from == null || (+dk(t).slice(8) >= S.from && +dk(t).slice(8) <= (S.to ?? S.from));
  const rowsNow = () => monthTx().filter(t => inRange(t) && (!S.cat || t.category_id === S.cat));
  const catOf = t => byId('categories', t.category_id) || { name: '未分類', color: '#8A93A0' };
  const fill = t => catOf(t).color;
  const showAmt = () => store.settings.cal_amount !== false;
  // カレンダーの金額は5文字までに縮める（12px で枠に収めるため）：9,800／1.3万／12万
  const short = v => v >= 100000 ? `${Math.round(v / 10000)}万` : v >= 10000 ? `${(v / 10000).toFixed(1).replace(/\.0$/, '')}万` : fmt(v);

  root.innerHTML = `
    <div id="review"></div>
    <div class="pad row" style="padding-top:6px;flex-wrap:wrap">
      <div class="pager"><button class="icon-btn" id="prev" aria-label="前の月">${icon('chevron_left')}</button><b id="mon"></b><button class="icon-btn" id="next" aria-label="次の月">${icon('chevron_right')}</button></div>
      <div id="planSeg"></div>
      <button class="icon-btn" id="find" aria-label="記入を探す">${icon('search')}</button>
    </div>
    <div class="pad" id="basisSeg" style="padding-top:2px"></div>
    <div class="pad" style="padding-top:4px"><span class="label" id="hl"></span><div class="big" id="big"></div><div id="split"></div></div>
    <div class="fchips" id="chips"></div>
    <div class="views" id="views">
      <section id="v-cal"><div class="cal" id="cal"></div>
        <div class="scale"><span>少ない</span><b id="grad"></b><span>多い</span><span class="plan-key"><i class="planned"></i>斜線＝予定</span></div></section>
      <section id="v-tm"><div class="row pad"><b id="tmTitle" style="font-size:13px"></b><span class="label" id="tmHint"></span></div><div class="cbars" id="bars"></div>
        <div class="scale"><span>棒の長さ＝金額（グループごと）</span><span class="plan-key"><i class="planned"></i>斜線＝予定</span></div></section>
    </div>
    <h2 class="h2">明細<small id="cnt"></small></h2>
    <div class="book" id="rows"></div>`;

  const $ = s => root.querySelector(s);
  function drawCal() {
    const pool = S.cat ? monthTx().filter(t => t.category_id === S.cat) : monthTx();
    const byDay = d3.group(pool, t => +dk(t).slice(8));
    const max = d3.max([...byDay.values()], a => sum(a, t => +t.amount)) || 1;
    // 色の濃さ＝金額。地の色と、いちばん多い日の色は CSS から（ダークモードでは暗い地 → 明るい色）
    const css = getComputedStyle(document.documentElement), tk = (k, d) => css.getPropertyValue(k).trim() || d;
    const lo = tk('--cal-lo', '#FFFFFF'), mid = tk('--cal-mid', '#7FB3C8'), top = tk('--cal-hi', '#1F2A44');
    const hi = S.cat ? (byId('categories', S.cat)?.color || top) : top;
    const color = S.cat ? d3.scaleLinear().domain([0, max]).range([lo, hi]).interpolate(d3.interpolateLab)
                        : d3.scaleLinear().domain([0, max * .35, max]).range([lo, mid, top]).interpolate(d3.interpolateLab);
    $('#grad').style.background = `linear-gradient(90deg, ${color(0)}, ${color(max * .5)}, ${color(max)})`;
    const cal = $('#cal'); cal.classList.toggle('compact', view() === 'both'); cal.classList.toggle('noamt', !showAmt());
    const first = new Date(S.y, S.m, 1).getDay(), n = lastDay(S.y, S.m), td = today();
    let h = '日月火水木金土'.split('').map(w => `<span class="wd">${w}</span>`).join('');
    for (let i = 0; i < first; i++) h += '<span class="day pad"></span>';
    for (let d = 1; d <= n; d++) {
      const rows = byDay.get(d) || [], v = sum(rows, t => +t.amount);
      const plan = rows.some(t => t.planned);
      const bg = color(v), dark = d3.hsl(bg).l < .55;
      const sel = S.from != null && d >= S.from && d <= (S.to ?? S.from), out = S.from != null && !sel;
      const ds = iso(new Date(S.y, S.m, d));
      h += `<button class="day ${ds === td ? 'today' : ''} ${plan ? 'planned' : ''} ${dark ? 'dark' : ''} ${sel ? 'sel' : ''} ${out ? 'out' : ''}" data-d="${d}" aria-pressed="${sel}"
        aria-label="${S.m + 1}月${d}日 ${fmt(v)}円${plan ? '（予定を含む）' : ''}" style="background-color:${bg};--cell:${bg};color:${dark ? '#FFFFFF' : '#1F2A44'}"><span class="n">${d}</span><span class="a">${v ? short(v) : ''}</span></button>`;
    }
    cal.innerHTML = h;
  }

  /** カテゴリ：ふだんの出費と、決まっている出費（繰り返し）に分けて、多い順の横棒。カテゴリを選んだら払い方ごと */
  function drawTm() {
    const data = rowsNow(), total = sum(data, t => +t.amount) || 1;
    $('#tmTitle').textContent = S.cat ? `${byId('categories', S.cat)?.name}の払い方` : 'カテゴリ';
    $('#tmHint').textContent = S.cat ? '押すと明細に印' : '押すとそのカテゴリに絞ります';
    const rowsOf = (list, keyOf, nameOf) => {
      const m = new Map();
      for (const t of list) { const k = keyOf(t), cur = m.get(k) || { k, ...nameOf(t), done: 0, plan: 0 }; cur[t.planned ? 'plan' : 'done'] += +t.amount; m.set(k, cur); }
      return [...m.values()].sort((a, b) => (b.done + b.plan) - (a.done + a.plan));
    };
    const group = (title, rows, attr) => {
      if (!rows.length) return '';
      const max = Math.max(...rows.map(r => r.done + r.plan)), all = sum(rows, r => r.done + r.plan);
      return `<div class="cb-h">${title}<span class="num">${yen(all)}</span></div>
        ${rows.map(r => `<button type="button" class="cb-row" ${attr(r)}><span class="nm"><i style="background:${r.color}"></i>${esc(r.name)}</span>
          <span class="tr"><b style="width:${r.done / max * 100}%;background:${r.color}"></b>${r.plan ? `<b class="p" style="width:${r.plan / max * 100}%;background-color:${r.color}"></b>` : ''}</span>
          <span class="v num">${fmt(r.done + r.plan)}<small>${Math.round((r.done + r.plan) / total * 100)}%${r.plan ? '・予定あり' : ''}</small></span></button>`).join('')}`;
    };
    const catName = t => { const c = catOf(t); return { name: c.name, color: c.color || '#8A93A0', cat: t.category_id }; };
    // 月の上限：上限を決めたカテゴリだけ、今月の出費（予定を含むかは上の切り替えに合わせる）と残り
    const limits = S.cat ? [] : store.data.categories.filter(c => c.kind === 'spend' && !c.archived && +c.monthly_limit > 0).map(c => {
      // 上限は、数え方の切り替えにかかわらず「使った日」で、予定も含めて数える（記入の画面と同じ）
      const used = sum(store.data.txs.filter(t => t.kind === 'spend' && t.category_id === c.id && ym(t.date) === monthKey()), t => +t.amount), lim = +c.monthly_limit, r = used / lim;
      return { c, used, lim, r, cls: r >= 1 ? 'over' : r >= .8 ? 'near' : '' };
    }).sort((a, b) => b.r - a.r);
    const limHtml = limits.length ? `<div class="cb-h">月の上限<span class="label">使った日で・予定も含む</span></div>${limits.map(({ c, used, lim, r, cls }) => `<div class="lim ${cls}">
      <span class="nm"><i style="background:${c.color}"></i>${esc(c.name)}</span>
      <span class="tr" role="img" aria-label="${esc(c.name)} 上限 ${fmt(lim)}円のうち ${fmt(used)}円（${Math.round(r * 100)}%）"><b style="width:${Math.min(1, r) * 100}%;background:${c.color}"></b></span>
      <span class="v num">${r >= 1 ? `${fmt(used - lim)} 超え` : `あと ${fmt(lim - used)}`}<small>${fmt(used)} / ${fmt(lim)}</small></span></div>`).join('')}` : '';
    $('#bars').innerHTML = limHtml + (!data.length ? '<div class="empty">この期間の支出はありません。</div>' : S.cat
      ? group('払い方', rowsOf(data, t => t.card_id || t.account_id, t => ({ name: viaOf(t).name, color: viaOf(t).color || '#8A93A0' })), () => 'disabled')
      : group('ふだんの出費', rowsOf(data.filter(t => !t.recurring_id), t => t.category_id || '-', catName), r => `data-cat="${r.cat || ''}"`)
        + group('決まっている出費（家賃・サブスクなど）', rowsOf(data.filter(t => t.recurring_id), t => t.category_id || '-', catName), r => `data-cat="${r.cat || ''}"`));
    $('#bars').querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { S.cat = b.dataset.cat || null; S.hit = null; render(); });
  }

  function drawText() {
    const data = rowsNow(), M = S.m + 1;
    $('#mon').textContent = `${S.y}年${M}月`;
    const period = S.from == null ? `${M}月` : S.to == null ? `${M}/${S.from}` : `${M}/${S.from}〜${M}/${S.to}`;
    const cat = S.cat && byId('categories', S.cat);
    const all = rowsAll(), by = k => sum(all.filter(t => stateOf(t) === k), t => +t.amount);
    const P = { paid: by('paid'), wait: by('wait'), plan: by('plan') };
    $('#planSeg').innerHTML = seg('plan', [['on', '予定を含む'], ['off', '含まない']], S.plan ? 'on' : 'off');
    onSeg(root.querySelector('#planSeg'), 'plan', v => { S.plan = v === 'on'; localStorage.setItem(PLAN_KEY, v); S.hit = null; render(); });
    $('#basisSeg').innerHTML = seg('basis', [['use', '使った日で見る'], ['out', '口座から出る日で見る']], S.basis);
    onSeg(root.querySelector('#basisSeg'), 'basis', v => { S.basis = v; localStorage.setItem(BASIS_KEY, v); S.from = S.to = null; S.hit = null; render(); });
    const verb = S.basis === 'out' ? '口座から出る額' : '出費';
    $('#hl').textContent = `${period}の${verb}${cat ? `（${cat.name}）` : ''}${S.plan && P.plan ? '・予定を含む' : ''}`;
    $('#big').textContent = yen(P.paid + P.wait + (S.plan ? P.plan : 0));
    const NAME = { paid: '払い済み', wait: S.basis === 'out' ? 'これから落ちる（カード）' : 'カードの引き落とし待ち', plan: '予定' };
    const parts = Object.entries(P).filter(([k, v]) => v && (S.plan || k !== 'plan'));
    $('#split').innerHTML = (parts.length > 1 || P.wait ? `<div class="split-bar st3">${parts.map(([k, v]) => `<i class="s-${k}" style="flex:${v}"></i>`).join('')}</div>
      <div class="split st3">${parts.map(([k, v]) => `<span><i class="s-${k}"></i>${NAME[k]} <b class="num">${fmt(v)}</b></span>`).join('')}</div>` : '')
      + (!S.plan && P.plan ? `<p class="label" style="margin-top:2px">ほかに、これから払う予定が ${yen(P.plan)} あります（ここには含めていません）。</p>` : '')
      + `<p class="label" style="margin-top:4px">${S.basis === 'out' ? 'クレジットカードは引き落とし日に数えています（先月カードで使った分が今月に入ります）。' : 'クレジットカードは使った日に数えています。口座から落ちる日で見るには、上で切り替えます。'}</p>`;
    const chips = [];
    if (S.from != null) chips.push(`<button class="chip" data-clear="date">${period}<span class="x">✕</span></button>`);
    if (cat) chips.push(`<button class="chip" data-clear="cat"><i class="dot" style="--c:${cat.color}"></i>${esc(cat.name)}<span class="x">✕</span></button>`);
    $('#chips').innerHTML = chips.join('') || '<span class="label">日付やカテゴリを押すと絞り込めます</span>';
    const list = [...data].sort((a, b) => dk(a).localeCompare(dk(b)));
    $('#cnt').textContent = `${list.length}件`;
    const note = t => { const c = credit(t); if (!c) return ''; return S.basis === 'out' ? `・${md(t.date)}に使った` : `・${md(c.date)}に${c.date > today() ? '落ちる' : '落ちた'}`; };
    $('#rows').innerHTML = list.length ? list.map(t => txRow(t, true).replace('class="r ', `class="r ${t.id === S.hit ? 'hit ' : ''}`).replace('</small>', `${note(t)}</small>`)).join('') : '<div class="empty">支出はありません。</div>';
    root.querySelectorAll('[data-tx]').forEach(r => r.onclick = () => txSheet(r.dataset.tx));
    const hit = root.querySelector('.r.hit'); if (hit) { hit.style.background = 'var(--soft-2)'; hit.scrollIntoView({ block: 'nearest' }); }
  }

  function render() {
    const v = view();
    $('#v-cal').hidden = v === 'treemap'; $('#v-tm').hidden = v === 'calendar';
    $('#views').classList.toggle('both', v === 'both');
    drawCal(); if (v !== 'calendar') drawTm(); drawText();
  }

  $('#cal').onclick = e => {
    const b = e.target.closest('.day'); if (!b || !b.dataset.d) return; const d = +b.dataset.d;
    if (S.from == null) { S.from = d; S.to = null; }
    else if (S.to == null && d === S.from) S.from = null;
    else if (S.to == null) { S.to = Math.max(d, S.from); S.from = Math.min(d, S.from); }
    else { S.from = d; S.to = null; }
    render();
  };
  $('#chips').onclick = e => { const c = e.target.closest('[data-clear]'); if (!c) return; if (c.dataset.clear === 'date') S.from = S.to = null; else S.cat = null; S.hit = null; render(); };
  const shift = n => { const d = new Date(S.y, S.m + n, 1); S.y = d.getFullYear(); S.m = d.getMonth(); S.from = S.to = null; S.hit = null; render(); };
  $('#find').onclick = searchSheet;
  $('#prev').onclick = () => shift(-1); $('#next').onclick = () => shift(1);
  /** 月の振り返り：月の初め（1〜10日）に、先月の出費を1枚のカードにまとめる。閉じたらその月はもう出さない。端末の中だけで作る */
  function drawReview() {
    const box = $('#review'), td = today();
    const prev = new Date(t0.getFullYear(), t0.getMonth() - 1, 1), key = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
    const before = new Date(t0.getFullYear(), t0.getMonth() - 2, 1), key2 = `${before.getFullYear()}-${String(before.getMonth() + 1).padStart(2, '0')}`;
    const SEEN = 'wallet.review.closed';
    if (+td.slice(8) > 10 || localStorage.getItem(SEEN) === key) { box.innerHTML = ''; return; }
    const of = k => store.data.txs.filter(t => !t.planned && ym(t.date) === k);
    const sp = of(key).filter(t => t.kind === 'spend'), total = sum(sp, t => +t.amount);
    if (!total) { box.innerHTML = ''; return; }
    const total2 = sum(of(key2).filter(t => t.kind === 'spend'), t => +t.amount);
    const income = sum(of(key).filter(t => t.kind === 'income'), t => +t.amount);
    const cats = [...d3.rollup(sp, a => sum(a, t => +t.amount), t => t.category_id || '-')].sort((a, b) => b[1] - a[1]).slice(0, 3);
    const diff = total - total2, M = prev.getMonth() + 1;
    box.innerHTML = `<section class="card review" aria-labelledby="rvT">
      <div class="row"><h2 id="rvT" class="rv-t">${M}月のふりかえり</h2><button class="icon-btn" id="rvX" aria-label="${M}月のふりかえりを閉じる">${icon('close')}</button></div>
      <div class="rv-big"><span class="label">出費</span><b class="num">${yen(total)}</b>${total2 ? `<span class="rv-diff ${diff > 0 ? 'up' : 'down'}">${before.getMonth() + 1}月より ${diff > 0 ? '+' : '−'}${fmt(Math.abs(diff))}</span>` : ''}</div>
      <div class="rv-cats">${cats.map(([id, v]) => { const c = byId('categories', id) || { name: '未分類', color: '#8A93A0' }; return `<div><i style="background:${c.color}"></i><span>${esc(c.name)}</span><span class="num">${fmt(v)}</span><span class="num muted">${Math.round(v / total * 100)}%</span></div>`; }).join('')}</div>
      ${income ? `<p class="muted" style="margin-top:6px">入ったお金 ${yen(income)}・${income - total >= 0 ? `${yen(income - total)} 残りました` : `${yen(total - income)} 多く使いました`}（予定は含めていません）</p>` : ''}
      <button class="btn text" id="rvGo">${M}月の明細を見る</button></section>`;
    $('#rvX').onclick = () => { localStorage.setItem(SEEN, key); box.innerHTML = ''; };
    $('#rvGo').onclick = () => { S.y = prev.getFullYear(); S.m = prev.getMonth(); S.from = S.to = null; S.cat = null; render(); };
  }
  drawReview();
  requestAnimationFrame(render);
  return store.onChange(render);
}
