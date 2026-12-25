/** ahead.js — 残高タブ（口座を選ぶ → 真のお金と引き算 → 月ごとの推移 → 口座ごと → 詳細） */
import { store } from '../store.js';
import { esc, fmt, yen, sum, today, parse, dateOf, addMonths, md, wd, tint, reduceMotion, icon } from '../ui.js';
import { warnHtml, reconcileSheet } from './common.js';
import { confirmDue } from '../recur.js';
import { trueMoney, institutions, potBalance, fixedAhead, ledger, byId, DEDUCT_LABEL, monthly } from '../money.js';

const GOLD = tint('#B88A3B', .45);
/** 引き算の − の印。帯と同じ見た目（デート用＝ハート、固定費・貯金＝薄い色、カード＝点線の枠） */
const MARK = {
  saving: { cls: '', all: `background:${GOLD}`, acc: c => `background:${tint(c, .6)}` },
  pots: { cls: 'pot', all: 'background-color:#1F2A44;color:#fff', acc: c => `background-color:${c};color:#fff` },
  fixed: { cls: '', all: `background:${GOLD}`, acc: c => `background:${tint(c, .6)}` },
  card: { cls: 'pending', all: '--c:#C23B22;color:#C23B22', acc: c => `--c:${c};color:${c}` },
};

/** 残高の帯。真のお金とデート用は白線で分けるだけでつなげる（デート用は、まだ手元にあって使うか決まっていないお金だから） */
function mbar(b, h) {
  const fp = b.free + b.pot;
  return `<span class="mbar" style="height:${h}px">${fp > 0 ? `<span class="fp" style="flex:${fp}">${b.free > 0 ? `<i style="flex:${b.free};background:${b.c}"></i>` : ''}${b.pot > 0 ? `<i class="pot ${b.free > 0 ? 'seam' : ''}" style="flex:${b.pot};background-color:${b.c}"></i>` : ''}</span>` : ''}${b.fixed > 0 ? `<i style="flex:${b.fixed};background:${b.fc}"></i>` : ''}${b.pend > 0 ? `<i class="pending" style="flex:${b.pend};--c:${b.pc}"></i>` : ''}</span>`;
}

/** 月ごとの推移：使った額の分け方（真のお金の引き算と同じ色） */
const PARTS = ['fixed', 'pots', 'other'];
const SPEND = {
  fixed: { label: '固定費', fill: GOLD, cls: '', sw: `background:${GOLD}` },
  pots: { label: 'デート用', fill: 'url(#hearts)', cls: 'pot', sw: 'background-color:#1F2A44' },
  other: { label: 'ふだんの出費', fill: '#C23B22', cls: '', sw: 'background:#C23B22' },
};
const LEFT = tint('#0B6E4F', .78);
const man = v => `${v < 0 ? '−' : v > 0 ? '+' : ''}${Math.abs(Math.round(v / 1000) / 10)}万`;

/** 選んだ月の内訳：横棒と、真のお金と同じ形の引き算 */
function detail(S, Sp) {
  const P = S.parts, rest = S.inc - S.out, W = Math.max(S.inc, S.out) || 1, pc = v => `${v / W * 100}%`;
  const items = { fixed: S.fixed, pots: S.pots, other: S.cats };
  const seg = (k, i) => P[k] > 0 ? `<i class="${SPEND[k].cls}" style="width:${pc(P[k])};${SPEND[k].sw};--d:${i * 70}ms" title="${SPEND[k].label}"></i>` : '';
  return `<div class="mdetail">
    <div class="mhead"><b>${S.m}月${S.now ? '（途中）' : ''}の内訳</b>${Sp ? `<span class="muted">使った額は前の月より ${fmt(Math.abs(S.out - Sp.out))} ${S.out - Sp.out > 0 ? '多い' : '少ない'}</span>` : ''}</div>
    <div class="hbar" role="img" aria-label="入った ${fmt(S.inc)}円のうち、固定費 ${fmt(P.fixed)}円、デート用 ${fmt(P.pots)}円、ふだんの出費 ${fmt(P.other)}円">
      ${PARTS.map(seg).join('')}${rest > 0 ? `<i style="width:${pc(rest)};background:${LEFT};--d:210ms" title="残った"></i>` : ''}
      ${rest < 0 && S.inc > 0 ? `<b class="inc-mark" style="left:${pc(S.inc)}"><span>入った</span></b>` : ''}
    </div>
    <div class="calc mcalc">
      <div class="eq start"><span class="op inc">＋</span><span class="nm">入った</span><span class="num">${fmt(S.inc)}</span></div>
      ${PARTS.filter(k => P[k] > 0).map(k => `<details class="eq minus">
        <summary><span class="op ${SPEND[k].cls}" style="${SPEND[k].sw};color:#fff">−</span><span class="nm">${SPEND[k].label}</span><span class="num">${fmt(P[k])}</span><span class="chev" aria-hidden="true">›</span></summary>
        <div class="eq-body">${items[k].map(x => `<div class="it two"><span>${x.cat ? `<i class="dot" style="--c:${x.cat.color || '#8A93A0'}"></i>` : ''}${esc(x.cat ? x.cat.name : x.name || 'その他')}</span><span class="num">${fmt(x.v)}</span></div>`).join('')}</div></details>`).join('')}
      <div class="eq result"><span class="op">＝</span><span class="nm">${rest >= 0 ? '残った' : '足りなかった'}</span><span class="num ${rest >= 0 ? 'pos' : 'neg'}">${rest >= 0 ? '' : '−'}${fmt(Math.abs(rest))}</span></div>
    </div>
    <p class="muted" style="margin-top:6px">${S.now ? '今日' : '月末'}の口座残高 ${yen(S.end)}</p>
  </div>`;
}

export default function ahead(root) {
  let acc = null;          // null = 全部の口座
  let showPast = false;
  let openK = null;        // 切り替えたあとも、その行を開いたままにする
  let selM = null;         // 月ごとの推移で選んでいる月（null なら今月）

  const draw = () => {
    const tm = trueMoney();
    const t = parse(today());
    const from = addMonths(today(), -1);
    const until = dateOf(t.getFullYear(), t.getMonth() + 1, 31);
    const due = confirmDue();
    const accounts = store.data.accounts.filter(a => !a.archived);
    if (acc && !accounts.some(a => a.id === acc)) acc = null;
    const A = acc && byId('accounts', acc);
    const pots = store.data.pots.filter(p => !p.closed);
    const on = tm.on;

    /** 引き算の行。id = 口座（null なら全部）。items は押すと開く中身 [名前, 日付, 金額, 見込みか] */
    const rowsFor = id => {
      const inAcc = x => !id || x === id;
      const ps = pots.filter(p => inAcc(p.account_id)).map(p => ({ p, v: Math.max(0, potBalance(p)) })).filter(x => x.v);
      const fx = fixedAhead().filter(f => f.r.account_id && inAcc(f.r.account_id));
      const m = new Map();
      for (const x of tm.pend.filter(x => inAcc(x.account))) {
        const k = `${x.card}|${x.date}`, cur = m.get(k) || { name: byId('cards', x.card)?.name, date: x.date, v: 0, est: !x.closed };
        cur.v -= x.amt; m.set(k, cur);
      }
      const cards = [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
      return [
        { k: 'saving', v: id ? 0 : tm.items.saving, items: [['今月の分', '', tm.items.saving]] },
        { k: 'pots', v: sum(ps, x => x.v), items: ps.map(x => [x.p.name, '', x.v]) },
        { k: 'fixed', v: sum(fx, f => +f.r.amount), items: fx.map(f => [f.r.name, f.date, +f.r.amount]) },
        { k: 'card', v: sum(cards, c => c.v), items: cards.map(c => [c.name, c.date, c.v, c.est]) },
      ].filter(r => r.v > 0);
    };
    const calc = id => {
      const bal = id ? (tm.bal.get(id) || 0) : tm.actual, rows = rowsFor(id);
      const g = k => on[k] ? (rows.find(r => r.k === k)?.v || 0) : 0;
      const value = bal - g('saving') - g('pots') - g('fixed') - g('card');
      return { bal, rows, value, bar: { free: Math.max(0, value), pot: g('pots'), fixed: g('saving') + g('fixed'), pend: g('card') } };
    };
    const C = calc(acc);
    const L = ledger(from, until, acc);
    const MO = monthly(6, acc);
    if (!MO.some(x => x.key === selM)) selM = MO[MO.length - 1]?.key;
    const S = MO.find(x => x.key === selM), Sp = MO[MO.indexOf(S) - 1];
    const color = A ? A.color : '#1F2A44';

    const chip = (id, name, c) => `<button type="button" class="chip" data-acc="${id}" aria-pressed="${(acc || '') === id}">${c ? `<i class="dot" style="--c:${c}"></i>` : ''}${esc(name)}</button>`;
    const evRow = r => `<div class="fc-ev"><span class="d">${md(r.date)} ${wd(r.date)}</span><span>${esc(r.label)}</span><span class="num" style="color:${r.amt > 0 ? '#0B6E4F' : 'inherit'}">${r.amt > 0 ? '+' : '−'}${fmt(Math.abs(r.amt))}</span></div>`;
    const fut = L.rows.filter(r => r.future), past = L.rows.filter(r => !r.future).reverse();

    root.innerHTML = `
      ${warnHtml()}
      ${due.map(({ tx, r }) => `<a class="banner" href="#/add" style="text-decoration:none"><div><b>${md(tx.date)} は${esc(r.name)}の日です。</b> 記入タブで今月の額を入れてください。</div></a>`).join('')}
      <div class="acc-pick" role="group" aria-label="口座を選ぶ">${chip('', '全部')}${accounts.map(a => chip(a.id, a.name, a.color)).join('')}</div>
      <div class="pad" style="padding-top:10px">
        <span class="label">${A ? esc(A.name) + 'の' : ''}真のお金・${md(today())} 時点</span>
        <div class="big">${yen(C.value)}</div>
      </div>
      <div class="pad" style="margin-top:8px">${mbar({ ...C.bar, c: color, fc: A ? tint(color, .6) : GOLD, pc: A ? color : '#C23B22' }, 16)}</div>

      <div class="card calc">
        <div class="eq start"><span class="op"></span><span class="nm">${A ? '口座残高' : '口座残高の合計'}</span><span class="num">${fmt(C.bal)}</span></div>
        ${A ? `<button type="button" class="recon-btn" id="recon">${icon('sync_alt')}<span>通帳・アプリの残高と合わせる</span><span class="chev" aria-hidden="true">›</span></button>` : ''}
        ${C.rows.map(r => `<details class="eq minus ${on[r.k] ? '' : 'off'}">
          <summary><span class="op ${MARK[r.k].cls}" style="${A ? MARK[r.k].acc(color) : MARK[r.k].all}">−</span><span class="nm">${DEDUCT_LABEL[r.k]}</span><span class="num">${fmt(r.v)}</span><span class="chev" aria-hidden="true">›</span></summary>
          <div class="eq-body">
            ${r.items.map(([n, d, v, est]) => `<div class="it"><span>${esc(n)}</span><span class="d">${d ? md(d) : ''}</span><span class="num">${fmt(v)}</span><span class="est">${est ? '見込み' : ''}</span></div>`).join('')}
            <label class="switch small">真のお金から引く<input type="checkbox" data-k="${r.k}" ${on[r.k] ? 'checked' : ''}></label>
          </div></details>`).join('')}
        <div class="eq result"><span class="op">＝</span><span class="nm">真のお金</span><span class="num">${fmt(C.value)}</span></div>
      </div>

      <h2 class="h2">月ごとの推移<small>${A ? esc(A.name) : '全口座'}・月を押すと内訳</small></h2>
      <div class="card trend"><svg id="trend" role="img" aria-label="月ごとの入った額と使った額"></svg>
        <div class="legend"><span><i class="inc-key"></i>入った</span>${PARTS.map(k => `<span><i class="${SPEND[k].cls}" style="${SPEND[k].sw}"></i>${SPEND[k].label}</span>`).join('')}</div>
        ${S ? detail(S, Sp) : ''}
      </div>

      ${A ? '' : `<h2 class="h2">口座ごと<small>押すとその口座だけ見られます</small></h2>
      ${institutions().filter(g => g.accounts.length).map(g => `<div class="card">
        <b style="font-size:13px">${esc(g.name)}</b>
        ${g.accounts.map(a => {
          const x = calc(a.id), parts = [['真のお金', x.bar.free], ['デート用', x.bar.pot], ['固定費', x.bar.fixed], ['カード', x.bar.pend]].filter(p => p[1] > 0);
          return `<button type="button" class="acct" data-acc="${a.id}"><span>${esc(a.name)}</span><span class="num">${fmt(x.bal)}</span>
            ${mbar({ ...x.bar, c: a.color, fc: tint(a.color, .6), pc: a.color }, 14)}
            <span class="label">${parts.map(([l, v]) => `${l} ${fmt(v)}`).join('・')}</span></button>`;
        }).join('')}</div>`).join('')}
      <p class="muted pad" style="padding-top:6px">濃い色＝真のお金・ハート＝デート用・薄い色＝固定費・点線の枠＝カードの支払い</p>`}

      <h2 class="h2">詳細<small>${A ? esc(A.name) : '全口座'}の入出金</small></h2>
      <h3 class="h3">これから<small>${md(today())} 〜 ${md(until)}</small></h3>
      <div class="book">${fut.length ? fut.map(evRow).join('') : '<div class="empty">予定はありません。</div>'}</div>
      <h3 class="h3">これまで<small>${md(from)} 〜 ${md(today())}・新しい順</small></h3>
      <div class="book">${past.length ? (showPast ? past : past.slice(0, 8)).map(evRow).join('') : '<div class="empty">この1か月の動きはありません。</div>'}
        ${past.length > 8 && !showPast ? `<button class="btn text block" id="more">残り ${past.length - 8} 件を見る</button>` : ''}</div>`;

    root.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => { acc = b.dataset.acc || null; showPast = false; draw(); window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' }); });
    root.querySelectorAll('.calc [data-k]').forEach(c => c.onchange = () => { openK = c.dataset.k; store.saveSettings({ deduct: { ...store.settings.deduct, [c.dataset.k]: c.checked } }); });
    if (openK) { const d = root.querySelector(`[data-k="${openK}"]`)?.closest('details'); if (d) d.open = true; openK = null; }
    root.querySelector('#more')?.addEventListener('click', () => { showPast = true; draw(); });
    root.querySelector('#recon')?.addEventListener('click', () => reconcileSheet(acc));
    trend(root.querySelector('#trend'), MO);
  };

  /** 月ごとの推移。薄い緑の柱＝入った額、その中を下から使った額（固定費・デート用・ふだんの出費）で塗る */
  function trend(el, MO) {
    const W = el.parentElement.clientWidth - 28 || 320, H = 200, P = { l: 2, r: 2, t: 22, b: 22 };
    const svg = d3.select(el).attr('viewBox', `0 0 ${W} ${H}`).style('width', '100%').style('height', H + 'px').style('display', 'block');
    svg.html(`<defs><pattern id="hearts" width="12" height="11" patternUnits="userSpaceOnUse"><rect width="12" height="11" fill="#1F2A44"/>
      <path transform="translate(2 1.5) scale(.34)" fill="#fff" fill-opacity=".72" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></pattern></defs>`);
    const x = d3.scaleBand().domain(MO.map(d => d.key)).range([P.l, W - P.r]).padding(0.22);
    const y = d3.scaleLinear().domain([0, d3.max(MO, d => Math.max(d.inc, d.out)) || 1]).range([H - P.b, P.t]);
    const bw = x.bandwidth(), grow = !reduceMotion();
    const g = svg.selectAll('g.m').data(MO).join('g').attr('class', 'm').attr('tabindex', 0).attr('role', 'button')
      .attr('aria-label', d => `${d.m}月 入った ${fmt(d.inc)}円 使った ${fmt(d.out)}円`).attr('aria-pressed', d => d.key === selM)
      .on('click', (_, d) => { selM = d.key; draw(); }).on('keydown', (e, d) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selM = d.key; draw(); } });
    // 押せる範囲（選んだ月は枠で囲む）
    g.append('rect').attr('class', 'hit').attr('x', d => x(d.key) - x.step() * x.padding() / 2 + 1).attr('width', x.step() - 2).attr('y', 2).attr('height', H - 4).attr('rx', 8)
      .attr('fill', d => d.key === selM ? '#E8ECE6' : 'transparent').attr('stroke', d => d.key === selM ? '#1F2A44' : 'none').attr('stroke-width', 1.5);
    // 入った額の柱
    g.append('rect').attr('x', d => x(d.key)).attr('width', bw).attr('y', d => y(d.inc)).attr('height', d => y(0) - y(d.inc)).attr('rx', 4)
      .attr('fill', LEFT).attr('stroke', '#0B6E4F').attr('stroke-width', 1.5).attr('stroke-dasharray', d => d.now ? '4 3' : null);
    // 使った額を下から積む
    g.each(function (d) {
      let acc = 0;
      for (const [i, k] of PARTS.entries()) {
        const v = d.parts[k]; if (!v) continue;
        const r = d3.select(this).append('rect').attr('x', x(d.key) + 3).attr('width', bw - 6).attr('fill', SPEND[k].fill).attr('rx', 2)
          .attr('opacity', d.now ? .6 : 1).attr('y', y(acc)).attr('height', 0);
        r.transition().delay(grow ? i * 120 : 0).duration(grow ? 380 : 0).attr('y', y(acc + v)).attr('height', y(acc) - y(acc + v));
        acc += v;
      }
    });
    svg.append('line').attr('x1', P.l).attr('x2', W - P.r).attr('y1', y(0) + .5).attr('y2', y(0) + .5).attr('stroke', '#5C6679');
    const cx = d => x(d.key) + bw / 2;
    svg.selectAll('text.df').data(MO).join('text').attr('class', 'df').attr('x', cx).attr('y', d => y(Math.max(d.inc, d.out)) - 6).attr('text-anchor', 'middle')
      .attr('font-size', 10.5).attr('font-family', 'IBM Plex Mono').attr('font-weight', 600).attr('fill', d => d.inc - d.out >= 0 ? '#0B6E4F' : '#C23B22')
      .text(d => man(d.inc - d.out)).style('pointer-events', 'none');
    svg.selectAll('text.mm').data(MO).join('text').attr('class', 'mm').attr('x', cx).attr('y', H - 6).attr('text-anchor', 'middle').attr('font-size', 11.5)
      .attr('fill', d => d.key === selM ? '#1F2A44' : '#5C6679').attr('font-weight', d => d.key === selM ? 700 : 400).text(d => `${d.m}月${d.now ? '・途中' : ''}`).style('pointer-events', 'none');
  }

  draw();
  return store.onChange(draw);
}
