/** ahead.js — 残高タブ（口座を選ぶ → 今・真のお金・毎月の増え方 → 給料日ごとの棒と線 → 真のお金の内訳 → 口座ごと → 詳細） */
import { store } from '../store.js';
import { esc, fmt, yen, sum, today, md, wd, reduceMotion, icon } from '../ui.js';
import { warnHtml, reconcileSheet } from './common.js';
import { confirmDue } from '../recur.js';
import { cycles, trueMoney, institutions, potBalance, ledger, byId, DEDUCT_LABEL, deductOn } from '../money.js';

/* 色はグラフの作法（dataviz スキル）の検査を通したもの：青と金は色覚の違いでも見分けられる。薄い青は凡例と表で補う */
const BLUE = '#3D5FA8', LIGHT = '#C3CFEA', GOLD = '#B88A3B';
const man = v => `${v < 0 ? '−' : ''}${(Math.abs(v) / 10000).toFixed(1).replace(/\.0$/, '')}万`;
const signed = v => `${v >= 0 ? '+' : '−'}${fmt(Math.abs(v))}`;

/** 給料日ごとの棒（給料の前・給料後）と、真のお金の線。目盛りは1つ（円）だけ */
function chart(list, sel) {
  const W = 330, L = 34, R = 6, T = 26, B = 206, H = 236;
  const top = Math.max(...list.map(c => Math.max(c.after, c.before)), 1);
  const lo = Math.min(0, ...list.map(c => Math.min(c.true, c.before)));
  const step = [50000, 100000, 200000, 500000, 1000000, 2000000, 5000000].find(s => (top - lo) / s <= 5) || 10000000;
  const max = Math.ceil(top * 1.08 / step) * step, min = Math.floor(lo / step) * step;
  const y = v => B - (v - min) / (max - min) * (B - T);
  const slot = (W - L - R) / list.length, bw = Math.min(16, slot / 2 - 4), gap = 2;
  const cx = i => L + slot * i + slot / 2, xb = i => cx(i) - bw - gap / 2, xa = i => cx(i) + gap / 2;
  const bar = (x, v, fill) => {
    const y0 = y(0), y1 = y(v), r = Math.min(4, Math.abs(y0 - y1));
    return v >= 0 ? `<path d="M${x},${y0}V${y1 + r}q0,-${r} ${r},-${r}h${bw - 2 * r}q${r},0 ${r},${r}V${y0}Z" fill="${fill}"/>`
      : `<path d="M${x},${y0}V${y1 - r}q0,${r} ${r},${r}h${bw - 2 * r}q${r},0 ${r},-${r}V${y0}Z" fill="${fill}"/>`;
  };
  let g = `<defs>
    <pattern id="hb" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#7F96C8"/><rect width="2.5" height="5" fill="${BLUE}"/></pattern>
    <pattern id="hl" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#E2E8F5"/><rect width="2.5" height="5" fill="${LIGHT}"/></pattern></defs>`;
  for (let v = min; v <= max; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${v ? '#E9ECEA' : '#1F2A44'}"/><text x="${L - 5}" y="${y(v) + 3}" font-size="9" text-anchor="end" fill="#5C6679">${man(v)}</text>`;
  list.forEach((c, i) => {
    g += `<g class="cy" tabindex="0" role="button" data-i="${i}" aria-pressed="${i === sel}" aria-label="${md(c.pay)} の給料日。給料の前 ${fmt(c.before)}円、給料後 ${fmt(c.after)}円、真のお金 ${fmt(c.true)}円">
      <rect class="bg" x="${L + slot * i + 1}" y="${T - 10}" width="${slot - 2}" height="${B - T + 10}" rx="8"/>
      ${bar(xb(i), c.before, c.est ? 'url(#hb)' : BLUE)}${bar(xa(i), c.after, c.payEst ? 'url(#hl)' : LIGHT)}</g>
      <text x="${cx(i)}" y="${B + 14}" font-size="10" text-anchor="middle" fill="#1F2A44" font-weight="${i === sel ? 700 : 500}">${md(c.pay)}</text>
      <text x="${cx(i)}" y="${B + 26}" font-size="8.5" text-anchor="middle" fill="#5C6679">${c.today ? '今日' : !c.est && c.payEst ? '次の給料' : ''}</text>`;
  });
  const ti = list.findIndex(c => c.today);
  if (ti >= 0) g += `<text x="${xa(ti) + bw / 2}" y="${y(list[ti].after) - 5}" font-size="9" text-anchor="middle" font-weight="700" fill="#1F2A44">今</text>`;
  // 真のお金の線（今日より先は点線）と、前の月からの増減
  const pts = list.map((c, i) => [xb(i) + bw / 2, y(c.true)]);
  for (let i = 1; i < pts.length; i++) {
    g += `<line x1="${pts[i - 1][0]}" y1="${pts[i - 1][1]}" x2="${pts[i][0]}" y2="${pts[i][1]}" stroke="${GOLD}" stroke-width="2" stroke-linecap="round" ${list[i].est ? 'stroke-dasharray="5 4"' : ''}/>`;
    const d = list[i].true - list[i - 1].true, mx = (pts[i - 1][0] + pts[i][0]) / 2, my = Math.max(T + 4, Math.min(pts[i - 1][1], pts[i][1]) - 10);
    g += `<rect x="${mx - 21}" y="${my - 9}" width="42" height="14" rx="7" fill="#fff" stroke="${GOLD}"/><text x="${mx}" y="${my + 1.5}" font-size="9" text-anchor="middle" font-weight="700" fill="#1F2A44">${d >= 0 ? '+' : ''}${man(d)}</text>`;
  }
  pts.forEach(([px, py]) => { g += `<circle cx="${px}" cy="${py}" r="4" fill="${GOLD}" stroke="#fff" stroke-width="2"/>`; });
  return `<svg class="cychart" viewBox="0 0 ${W} ${H}" width="100%" role="group" aria-label="給料日ごとの残高と真のお金">${g}</svg>`;
}

/** 選んだ給料日の中身：前の給料後 → 出入り → 給料の前 → 真のお金 → 給料後 */
function cycleDetail(c, prev, ded) {
  const row = r => `<div class="cd-r ${r.future ? 'est' : ''}"><span class="d">${md(r.date)}</span><span>${esc(r.label)}${r.future ? '<em>見込み</em>' : ''}${r.items?.length > 1 || (r.items?.length === 1 && r.items[0].label !== r.label) ? `<small>${r.items.map(x => `${esc(x.label)} ${fmt(Math.abs(x.amt))}`).join('・')}</small>` : ''}</span><span class="num ${r.amt > 0 ? 'pos' : ''}">${signed(r.amt)}</span></div>`;
  const dedRows = [['先取り貯金', ded.saving], ['デート用', ded.pots]].filter(x => x[1]);
  return `<div class="cdetail">
    <b>${md(c.pay)} の給料日${c.payEst ? '（見込み）' : ''}</b>
    ${prev ? `<div class="cd-r sum"><span></span><span>前の給料後（${md(prev.pay)}）</span><span class="num">${fmt(prev.after)}</span></div>` : ''}
    ${c.rows.length ? c.rows.map(row).join('') : '<div class="cd-r"><span></span><span class="muted">出入りはありません</span><span></span></div>'}
    <div class="cd-r sum strong"><span></span><span>給料の前（${md(c.prev)}）</span><span class="num">${fmt(c.before)}</span></div>
    ${dedRows.map(([n, v]) => `<div class="cd-r"><span></span><span>− ${n}</span><span class="num">${fmt(v)}</span></div>`).join('')}
    ${dedRows.length ? `<div class="cd-r sum strong gold"><span></span><span>＝ 真のお金</span><span class="num">${fmt(c.true)}</span></div>` : ''}
    <div class="cd-r"><span></span><span>＋ 給料が入る${c.payEst ? '（目安）' : ''}</span><span class="num pos">${signed(c.after - c.before)}</span></div>
    <div class="cd-r sum"><span></span><span>給料後（${md(c.pay)}）</span><span class="num">${fmt(c.after)}</span></div>
  </div>`;
}

export default function ahead(root) {
  let acc = null;          // null = 全部の口座
  let sel = null;          // 選んでいる給料日（null なら次の給料日）
  let showPast = false, showMore = false;
  let openK = null;        // 切り替えたあとも、その行を開いたままにする

  const draw = () => {
    const due = confirmDue();
    const accounts = store.data.accounts.filter(a => !a.archived);
    if (acc && !accounts.some(a => a.id === acc)) acc = null;
    const A = acc && byId('accounts', acc);
    const C = cycles({ past: 2, ahead: 3, account: acc }), list = C.list;
    const TM = trueMoney(acc), on = deductOn();
    const ni = Math.max(0, list.findIndex(c => c.est));
    if (sel == null || sel >= list.length) sel = ni;
    // 毎月の増え方：次の給料日から先の、真のお金の差の平均
    const ups = list.slice(ni).map((c, i, a) => i ? c.true - a[i - 1].true : null).filter(v => v != null);
    const up = ups.length ? Math.round(sum(ups) / ups.length) : null;
    const until = list.at(-1)?.prev || today(), from = list.find(c => !c.est)?.pay || today();
    const L = ledger(from, until, acc);
    const fut = L.rows.filter(r => r.future), past = L.rows.filter(r => !r.future).reverse();
    const chip = (id, name, c) => `<button type="button" class="chip" data-acc="${id}" aria-pressed="${(acc || '') === id}">${c ? `<i class="dot" style="--c:${c}"></i>` : ''}${esc(name)}</button>`;
    const evRow = r => `<div class="fc-ev"><span class="d">${md(r.date)} ${wd(r.date)}</span><span>${esc(r.label)}${r.items?.length ? `<small class="muted" style="display:block;font-size:11px">${r.items.map(x => esc(x.label)).join('・')}</small>` : ''}</span><span class="num" style="color:${r.amt > 0 ? '#0B6E4F' : 'inherit'}">${signed(r.amt)}</span></div>`;

    // 真のお金の内訳（今 → 次の給料の前）
    const P = TM.parts, nx = TM.next;
    const pots = store.data.pots.filter(p => !p.closed && (!acc || p.account_id === acc)).map(p => ({ p, v: Math.max(0, potBalance(p)) })).filter(x => x.v);
    const cardRows = (nx?.rows || []).filter(r => r.kind === 'card' && r.date > today());
    const fixRows = (nx?.rows || []).filter(r => ['fixed', 'plan'].includes(r.kind) && r.date > today());
    const minus = [
      { k: 'card', v: P.card, items: cardRows.map(r => [r.label + (r.items.length ? `（${r.items.map(x => x.label).join('・')}）` : ''), r.date, -r.amt, r.future]) },
      { k: 'fixed', v: P.fixed, items: fixRows.map(r => [r.label, r.date, -r.amt]) },
      { k: 'other', v: P.other, items: [] },
      { k: 'usual', v: on.usual ? P.usual : 0, sw: true, items: [] },
      { k: 'saving', v: acc ? 0 : +store.settings.saving_plan || 0, sw: true, items: [['毎月の額', '', +store.settings.saving_plan || 0]] },
      { k: 'pots', v: sum(pots, x => x.v), sw: true, items: pots.map(x => [x.p.name, '', x.v]) },
    ].filter(r => r.v > 0 || (r.sw && r.k === 'usual'));
    const NAME = { card: 'カードの支払い', fixed: '固定費・予定（口座から）', other: '移動の手数料など', ...DEDUCT_LABEL };
    const isOn = k => !(k in on) || on[k];

    root.innerHTML = `
      ${warnHtml()}
      ${due.map(({ tx, r }) => `<a class="banner" href="#/add" style="text-decoration:none"><div><b>${md(tx.date)} は${esc(r.name)}の日です。</b> 記入タブで今月の額を入れてください。</div></a>`).join('')}
      <div class="acc-pick" role="group" aria-label="口座を選ぶ">${chip('', '全部')}${accounts.map(a => chip(a.id, a.name, a.color)).join('')}</div>

      <div class="tiles3">
        <div class="tile"><span>${A ? esc(A.name) + 'の残高' : '今の口座残高'}</span><b>${yen(C.now)}</b><small>${md(today())} 時点</small></div>
        <div class="tile gold"><span>真のお金</span><b>${yen(TM.value)}</b><small>${nx ? `${md(nx.prev)}（給料の前）の見込み` : ''}</small></div>
        <div class="tile"><span>毎月の増え方</span><b>${up == null ? '—' : `${up >= 0 ? '+' : '−'}${man(Math.abs(up)).replace('−', '')}`}</b><small>${up == null ? '' : 'このままなら（見込み）'}</small></div>
      </div>

      <div class="card cycard">
        <div class="lgd"><span><i class="sw" style="background:${BLUE}"></i>給料の前</span><span><i class="sw" style="background:${LIGHT}"></i>給料後</span><span><i class="ln"></i>真のお金</span><span><i class="sw hatch"></i>見込み</span></div>
        ${list.length ? chart(list, sel) : '<div class="empty">口座を登録すると、ここに残高の見込みが出ます。</div>'}
        <p class="muted cy-note">${C.main ? `${esc(C.main.name)}の日（毎月${C.day}日）で区切っています。` : '毎月の収入が登録されていないので、1日で区切っています。'}棒を押すと中身が出ます。</p>
        ${list[sel] ? cycleDetail(list[sel], list[sel - 1], C.ded) : ''}
        <details class="cytable"><summary>表で見る</summary>
          <table><tr><th>給料日</th><th>給料の前</th><th>真のお金</th><th>給料後</th><th>前の月から</th></tr>
          ${list.map((c, i) => `<tr class="${c.est ? 'est' : ''}"><td>${md(c.pay)}${c.est ? '<em>見込み</em>' : ''}</td><td>${fmt(c.before)}</td><td>${fmt(c.true)}</td><td>${fmt(c.after)}</td><td>${i ? signed(c.true - list[i - 1].true) : '—'}</td></tr>`).join('')}</table>
        </details>
      </div>

      <h2 class="h2">真のお金の内訳<small>今 → ${nx ? md(nx.prev) : ''}（給料の前）</small></h2>
      <div class="card calc">
        <div class="eq start"><span class="op"></span><span class="nm">${A ? '今の口座残高' : '今の口座残高の合計'}</span><span class="num">${fmt(C.now)}</span></div>
        ${A ? `<button type="button" class="recon-btn" id="recon">${icon('sync_alt')}<span>通帳・アプリの残高と合わせる</span><span class="chev" aria-hidden="true">›</span></button>` : ''}
        ${P.income > 0 ? `<div class="eq"><span class="op inc">＋</span><span class="nm">給料の前に入るお金</span><span class="num">${fmt(P.income)}</span><span></span></div>` : ''}
        ${minus.map(r => `<details class="eq minus ${isOn(r.k) ? '' : 'off'}">
          <summary><span class="op" style="background:${r.k === 'card' ? '#F6E3DE' : r.k === 'usual' ? '#EDE6F3' : '#EFE6D3'}">−</span><span class="nm">${NAME[r.k]}</span><span class="num">${fmt(r.k === 'usual' ? P.usual : r.v)}</span><span class="chev" aria-hidden="true">›</span></summary>
          <div class="eq-body">
            ${r.items.map(([n, d, v, est]) => `<div class="it"><span>${esc(n)}</span><span class="d">${d ? md(d) : ''}</span><span class="num">${fmt(v)}</span><span class="est">${est ? '見込み' : ''}</span></div>`).join('')}
            ${r.k === 'usual' ? `<p class="muted" style="margin:2px 0 6px">選んだカテゴリの、直近3か月の1か月の平均から見込んでいます。どのカテゴリを入れるかは設定で選べます。</p>` : ''}
            ${r.sw ? `<label class="switch small">真のお金から引く<input type="checkbox" data-k="${r.k}" ${isOn(r.k) ? 'checked' : ''}></label>` : ''}
          </div></details>`).join('')}
        <div class="eq result"><span class="op">＝</span><span class="nm">真のお金</span><span class="num">${fmt(TM.value)}</span></div>
      </div>

      ${A ? '' : `<h2 class="h2">口座ごと<small>押すとその口座だけ見られます</small></h2>
      ${institutions().filter(g => g.accounts.length).map(g => `<div class="card">
        <b style="font-size:13px">${esc(g.name)}</b>
        ${g.accounts.map(a => { const t = trueMoney(a.id); return `<button type="button" class="acct" data-acc="${a.id}"><span><i class="dot" style="--c:${a.color}"></i> ${esc(a.name)}</span><span class="num">${fmt(t.now)}</span>
          <span class="label">真のお金（給料の前）</span><span class="num muted">${fmt(t.value)}</span></button>`; }).join('')}</div>`).join('')}`}

      <h2 class="h2">詳細<small>${A ? esc(A.name) : '全口座'}の入出金</small></h2>
      <h3 class="h3">これから<small>${md(today())} 〜 ${md(until)}</small></h3>
      <div class="book">${fut.length ? (showMore ? fut : fut.slice(0, 10)).map(evRow).join('') : '<div class="empty">予定はありません。</div>'}
        ${fut.length > 10 && !showMore ? `<button class="btn text block" id="moreF">残り ${fut.length - 10} 件を見る</button>` : ''}</div>
      <h3 class="h3">これまで<small>${md(from)} 〜 ${md(today())}・新しい順</small></h3>
      <div class="book">${past.length ? (showPast ? past : past.slice(0, 8)).map(evRow).join('') : '<div class="empty">この間の動きはありません。</div>'}
        ${past.length > 8 && !showPast ? `<button class="btn text block" id="more">残り ${past.length - 8} 件を見る</button>` : ''}</div>`;

    root.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => { acc = b.dataset.acc || null; sel = null; showPast = showMore = false; draw(); window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' }); });
    root.querySelectorAll('.cy').forEach(g => {
      const pick = () => { sel = +g.dataset.i; draw(); root.querySelector(`.cy[data-i="${sel}"]`)?.focus({ preventScroll: true }); };
      g.addEventListener('click', pick);
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    });
    root.querySelectorAll('.calc [data-k]').forEach(c => c.onchange = () => { openK = c.dataset.k; store.saveSettings({ deduct: { ...store.settings.deduct, [c.dataset.k]: c.checked } }); });
    if (openK) { const d = root.querySelector(`[data-k="${openK}"]`)?.closest('details'); if (d) d.open = true; openK = null; }
    root.querySelector('#more')?.addEventListener('click', () => { showPast = true; draw(); });
    root.querySelector('#moreF')?.addEventListener('click', () => { showMore = true; draw(); });
    root.querySelector('#recon')?.addEventListener('click', () => reconcileSheet(acc));
  };

  draw();
  return store.onChange(draw);
}
