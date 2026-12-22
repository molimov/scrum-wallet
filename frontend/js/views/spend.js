/** spend.js — 出費タブ（ツリーマップ × カレンダー）。色の濃さ＝金額、斜線＝予定 */
import { store } from '../store.js';
import { esc, fmt, yen, sum, today, parse, iso, lastDay, ym, icon, seg, onSeg, reduceMotion } from '../ui.js';
import { byId, viaOf } from '../money.js';
import { txRow, txSheet } from './common.js';

export default function spend(root) {
  const t0 = parse(today());
  const S = { y: t0.getFullYear(), m: t0.getMonth(), cat: null, from: null, to: null, hit: null };
  const view = () => store.settings.spend_view || 'both';
  const monthKey = () => `${S.y}-${String(S.m + 1).padStart(2, '0')}`;
  const PLAN_KEY = 'wallet.spendPlan';
  S.plan = localStorage.getItem(PLAN_KEY) !== 'off';      // 予定を計算に含めるか
  const monthAll = () => store.data.txs.filter(t => t.kind === 'spend' && ym(t.date) === monthKey());
  const monthTx = () => monthAll().filter(t => S.plan || !t.planned);
  const rowsAll = () => monthAll().filter(t => inRange(t) && (!S.cat || t.category_id === S.cat));
  const inRange = t => S.from == null || (+t.date.slice(8) >= S.from && +t.date.slice(8) <= (S.to ?? S.from));
  const rowsNow = () => monthTx().filter(t => inRange(t) && (!S.cat || t.category_id === S.cat));
  const catOf = t => byId('categories', t.category_id) || { name: '未分類', color: '#8A93A0' };
  const fill = t => catOf(t).color;
  const showAmt = () => store.settings.cal_amount !== false;
  const short = v => v >= 100000 ? `${Math.round(v / 10000)}万` : fmt(v);

  root.innerHTML = `
    <div class="pad row" style="padding-top:6px;flex-wrap:wrap">
      <div class="pager"><button class="icon-btn" id="prev" aria-label="前の月">${icon('chevron_left')}</button><b id="mon"></b><button class="icon-btn" id="next" aria-label="次の月">${icon('chevron_right')}</button></div>
      <div id="planSeg"></div>
    </div>
    <div class="pad" style="padding-top:4px"><span class="label" id="hl"></span><div class="big" id="big"></div><div id="split"></div></div>
    <div class="fchips" id="chips"></div>
    <div class="views" id="views">
      <section id="v-cal"><div class="cal" id="cal"></div>
        <div class="scale"><span>少ない</span><b id="grad"></b><span>多い</span><span class="plan-key"><i class="planned"></i>斜線＝予定</span></div></section>
      <section id="v-tm"><div class="row pad"><b id="tmTitle" style="font-size:13px"></b><span class="label" id="tmHint"></span></div><div class="stage"><svg id="tm"></svg></div>
        <div class="scale"><span>四角の大きさ＝金額</span><span class="plan-key"><i class="planned"></i>斜線＝予定</span></div></section>
    </div>
    <h2 class="h2">明細<small id="cnt"></small></h2>
    <div class="book" id="rows"></div>`;

  const $ = s => root.querySelector(s);
  const svg = d3.select($('#tm'));
  svg.append('defs').html('<pattern id="planHatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" stroke="#fff" stroke-opacity=".75" stroke-width="2.6"/></pattern>');
  const gTiles = svg.append('g'), gHatch = svg.append('g'), gGrp = svg.append('g'), gLeaf = svg.append('g'), gLab = svg.append('g');

  function drawCal() {
    const pool = S.cat ? monthTx().filter(t => t.category_id === S.cat) : monthTx();
    const byDay = d3.group(pool, t => +t.date.slice(8));
    const max = d3.max([...byDay.values()], a => sum(a, t => +t.amount)) || 1;
    const hi = S.cat ? (byId('categories', S.cat)?.color || '#1F2A44') : '#1F2A44';
    const color = S.cat ? d3.scaleLinear().domain([0, max]).range(['#FFFFFF', hi]).interpolate(d3.interpolateLab)
                        : d3.scaleLinear().domain([0, max * .35, max]).range(['#FFFFFF', '#7FB3C8', '#1F2A44']).interpolate(d3.interpolateLab);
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
        aria-label="${S.m + 1}月${d}日 ${fmt(v)}円${plan ? '（予定を含む）' : ''}" style="background-color:${bg};--cell:${bg};color:${dark ? '#fff' : 'var(--ink)'}"><span class="n">${d}</span><span class="a">${v ? short(v) : ''}</span></button>`;
    }
    cal.innerHTML = h;
  }

  function drawTm() {
    const box = $('#v-tm .stage');
    const Wd = box.clientWidth || 360, Ht = view() === 'treemap' ? 440 : innerWidth >= 900 ? 400 : 300;
    svg.attr('viewBox', `0 0 ${Wd} ${Ht}`).style('height', Ht + 'px');
    const data = rowsNow();
    const k = S.cat ? 'via' : 'cat';
    $('#tmTitle').textContent = S.cat ? `${byId('categories', S.cat)?.name}の払い方` : 'カテゴリ';
    $('#tmHint').textContent = S.cat ? '押すと明細に印' : '押すとそのカテゴリに絞ります';
    const keyOf = t => k === 'cat' ? (t.category_id || '-') : (t.card_id || t.account_id);
    const root_ = d3.hierarchy({ children: d3.groups(data, keyOf).map(([key, r]) => ({ key, children: r.map(t => ({ t })) })) })
      .sum(d => d.t ? +d.t.amount : 0).sort((a, b) => b.value - a.value);
    d3.treemap().size([Wd, Ht]).paddingOuter(3).paddingTop(d => d.depth === 1 ? 20 : 0).paddingInner(2).round(true).tile(d3.treemapSquarify.ratio(1.2))(root_);
    const T = d3.transition().duration(reduceMotion() ? 0 : 600).ease(d3.easeCubicOut);
    const place = s => s.attr('x', d => d.x0).attr('y', d => d.y0).attr('width', d => Math.max(0, d.x1 - d.x0)).attr('height', d => Math.max(0, d.y1 - d.y0));
    gTiles.selectAll('rect').data(root_.leaves().filter(d => d.data.t), d => d.data.t.id).join(
      en => en.append('rect').attr('rx', 2).attr('opacity', 0).style('cursor', 'pointer').call(place),
      up => up, ex => ex.transition(T).attr('opacity', 0).remove())
      .attr('fill', d => fill(d.data.t)).attr('stroke', d => d.data.t.id === S.hit ? '#1F2A44' : 'none').attr('stroke-width', 2)
      .on('click', (e, d) => { if (!S.cat) { S.cat = d.data.t.category_id; S.hit = null; } else S.hit = d.data.t.id; render(); })
      .transition(T).attr('opacity', 1).call(place);
    const leaves = root_.leaves().filter(d => d.data.t);
    gHatch.selectAll('rect').data(leaves.filter(d => d.data.t.planned), d => d.data.t.id).join('rect').attr('pointer-events', 'none').attr('rx', 2)
      .attr('fill', 'url(#planHatch)').call(place);
    // 1件ごとの四角に、金額と「予定」を書く（入る大きさのときだけ）
    gLeaf.selectAll('*').remove();
    leaves.forEach(d => {
      const w = d.x1 - d.x0, h = d.y1 - d.y0, t = d.data.t;
      const label = short(+t.amount);
      if (h < 18 || w < label.length * 6.8 + 7) return;
      const g = gLeaf.append('g').attr('pointer-events', 'none').attr('transform', `translate(${d.x0 + 4},${d.y0 + 13})`);
      g.style('stroke', catOf(t).color);   // 文字のふちを四角の色にして、斜線の上でも読めるようにする
      g.append('text').attr('class', 'leaf-amt').text(label);
      if (h >= 32 && w >= 44) g.append('text').attr('class', 'leaf-sub').attr('y', 13).text(t.planned ? '予定' : `${+t.date.slice(5, 7)}/${+t.date.slice(8)}`);
      if (h >= 46 && w >= 64 && t.memo) g.append('text').attr('class', 'leaf-sub').attr('y', 26).text(t.memo.length > Math.floor(w / 11) ? t.memo.slice(0, Math.floor(w / 11) - 1) + '…' : t.memo);
    });
    gLeaf.attr('opacity', 0).transition().delay(reduceMotion() ? 0 : 380).duration(200).attr('opacity', 1);
    const groups = root_.children || [];
    gGrp.selectAll('rect').data(groups, d => k + d.data.key).join('rect').attr('fill', 'none').attr('rx', 3)
      .attr('stroke', '#1F2A44').attr('stroke-opacity', .5).attr('pointer-events', 'none').transition(T).call(place);
    gLab.selectAll('*').remove();
    groups.forEach(d => {
      const w = d.x1 - d.x0; if (w < 40) return;
      const sample = d.leaves()[0].data.t;
      const name = k === 'cat' ? catOf(sample).name : viaOf(sample).name;
      gLab.append('text').attr('class', 'grp-label').attr('x', d.x0 + 5).attr('y', d.y0 + 14)
        .style('fill', k === 'via' ? viaOf(sample).color : 'var(--ink)').text(grpText(name, d, w));
      gLab.append('rect').attr('x', d.x0).attr('y', d.y0).attr('width', w).attr('height', 18).attr('fill', 'transparent').style('cursor', 'pointer')
        .on('click', () => { if (k === 'cat') { S.cat = sample.category_id; render(); } });
    });
    if (!data.length) gLab.append('text').attr('x', Wd / 2).attr('y', Ht / 2).attr('text-anchor', 'middle').style('fill', 'var(--sub)').style('font-size', '13px').text('この期間の支出はありません');
    gLab.attr('opacity', 0).transition().delay(reduceMotion() ? 0 : 380).duration(200).attr('opacity', 1);
  }

  /** 見出し：名前・合計・うち予定（幅に合わせて削る） */
  function grpText(name, d, w) {
    const plan = sum(d.leaves().filter(l => l.data.t?.planned), l => +l.data.t.amount);
    const full = `${name} ¥${fmt(d.value)}${plan ? `（予定 ${fmt(plan)}）` : ''}`, mid = `${name} ¥${short(d.value)}`;
    return w > full.length * 9.5 ? full : w > mid.length * 9 ? mid : name;
  }

  function drawText() {
    const data = rowsNow(), M = S.m + 1;
    $('#mon').textContent = `${S.y}年${M}月`;
    const period = S.from == null ? `${M}月` : S.to == null ? `${M}/${S.from}` : `${M}/${S.from}〜${M}/${S.to}`;
    const cat = S.cat && byId('categories', S.cat);
    const all = rowsAll(), done = sum(all.filter(t => !t.planned), t => +t.amount), plan = sum(all.filter(t => t.planned), t => +t.amount);
    $('#planSeg').innerHTML = seg('plan', [['on', '予定を含む'], ['off', '含まない']], S.plan ? 'on' : 'off');
    onSeg(root.querySelector('#planSeg'), 'plan', v => { S.plan = v === 'on'; localStorage.setItem(PLAN_KEY, v); S.hit = null; render(); });
    $('#hl').textContent = `${period}の出費${cat ? `（${cat.name}）` : ''}${S.plan && plan ? '・予定を含む' : ''}`;
    $('#big').textContent = yen(S.plan ? done + plan : done);
    $('#split').innerHTML = !plan ? '' : S.plan
      ? `<div class="split"><span><i class="sw-done"></i>使った <b class="num">${yen(done)}</b></span><span class="op">＋</span><span><i class="sw-plan"></i>これから払う予定 <b class="num">${yen(plan)}</b></span></div>
         <div class="split-bar"><i class="sw-done" style="flex:${done}"></i><i class="sw-plan" style="flex:${plan}"></i></div>`
      : `<p class="label" style="margin-top:2px">ほかに、これから払う予定が ${yen(plan)} あります（ここには含めていません）。</p>`;
    const chips = [];
    if (S.from != null) chips.push(`<button class="chip" data-clear="date">${period}<span class="x">✕</span></button>`);
    if (cat) chips.push(`<button class="chip" data-clear="cat"><i class="dot" style="--c:${cat.color}"></i>${esc(cat.name)}<span class="x">✕</span></button>`);
    $('#chips').innerHTML = chips.join('') || '<span class="label">日付やカテゴリを押すと絞り込めます</span>';
    const list = [...data].sort((a, b) => a.date.localeCompare(b.date));
    $('#cnt').textContent = `${list.length}件`;
    $('#rows').innerHTML = list.length ? list.map(t => txRow(t, true).replace('class="r ', `class="r ${t.id === S.hit ? 'hit ' : ''}`)).join('') : '<div class="empty">支出はありません。</div>';
    root.querySelectorAll('[data-tx]').forEach(r => r.onclick = () => txSheet(r.dataset.tx));
    const hit = root.querySelector('.r.hit'); if (hit) { hit.style.background = '#EEF4F7'; hit.scrollIntoView({ block: 'nearest' }); }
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
  $('#prev').onclick = () => shift(-1); $('#next').onclick = () => shift(1);
  const onResize = () => { if (view() !== 'calendar') drawTm(); };
  addEventListener('resize', onResize);
  requestAnimationFrame(render);
  const off = store.onChange(render);
  return () => { off(); removeEventListener('resize', onResize); };
}
