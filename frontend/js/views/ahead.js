/** ahead.js — 残高タブ（口座を選ぶ → 今・真のお金・毎月の増え方 → 給料日ごとの棒と線 → 真のお金の内訳 → 口座ごと → 詳細） */
import { store } from '../store.js';
import { esc, fmt, yen, sum, today, md, wd, reduceMotion, icon, parse, iso, addMonths, num, sheet } from '../ui.js';
import { warnHtml, reconcileSheet } from './common.js';
import { confirmDue } from '../recur.js';
import { cycles, trueMoney, institutions, potBalance, ledger, byId, DEDUCT_LABEL, deductOn } from '../money.js';

// 色は CSS の色の名前から読む（ダークモードでも読めるように）
let INK, SUB, RULE, MOSS, PAPER;
const tok = (k, d) => getComputedStyle(document.documentElement).getPropertyValue(k).trim() || d;
const palette = () => { INK = tok('--ink', '#1F2A44'); SUB = tok('--sub', '#5C6679'); RULE = tok('--rule', '#E9ECEA'); MOSS = tok('--moss', '#4F6B2A'); PAPER = tok('--surface', '#FFFFFF'); };
const man = v => `${v < 0 ? '−' : ''}${(Math.abs(v) / 10000).toFixed(1).replace(/\.0$/, '')}万`;
const signed = v => `${v >= 0 ? '+' : '−'}${fmt(Math.abs(v))}`;
const addDay = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** 日ごとの残高を線1本で。今日より先は点線。給料の前の日に点と額（押すと中身）。目盛りが0からでないときは、そう書く */
function chart(C, sel) {
  palette();
  const list = C.list, t = today();
  const days = [];
  for (let d = list[0].prev; d <= list.at(-1).prev; d = addDay(d, 1)) days.push({ d, v: Math.round(C.at(d)) });
  const W = 330, T = 22, B = 150, H = 172, n = days.length;
  const hi = Math.max(...days.map(x => x.v)), lo = Math.min(...days.map(x => x.v));
  const step = [10000, 50000, 100000, 200000, 500000, 1000000, 2000000, 5000000].find(s => (hi - Math.min(0, lo)) / s <= 6) || 10000000;
  const floor = lo > 0 && lo - step > 0 ? Math.floor((lo - step / 2) / step) * step : Math.min(0, Math.floor(lo / step) * step);
  const top = Math.ceil(hi / step) * step;
  const x = i => 6 + i / (n - 1) * (W - 12), y = v => B - (v - floor) / (top - floor || 1) * (B - T);
  const ti = days.findIndex(p => p.d > t);
  const path = a => a.map(([i, p], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const all = days.map((p, i) => [i, p]);
  let g = `<line x1="0" x2="${W}" y1="${B}" y2="${B}" stroke="${INK}"/>`;
  [top, (top + floor) / 2].forEach(v => { g += `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="${RULE}"/><text x="0" y="${y(v) - 3}" font-size="12" fill="${SUB}" paint-order="stroke" stroke="${PAPER}" stroke-width="3">${man(v)}</text>`; });
  const past = ti < 0 ? all : all.slice(0, ti + 1), fut = ti < 0 ? [] : all.slice(Math.max(0, ti));
  if (past.length > 1) g += `<path d="${path(past)}" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`;
  if (fut.length > 1) g += `<path d="${path(fut)}" fill="none" stroke="${INK}" stroke-width="1.5" stroke-dasharray="2 3" stroke-linejoin="round"/>`;
  if (ti > 0) g += `<line x1="${x(ti - 1)}" x2="${x(ti - 1)}" y1="${T - 12}" y2="${B}" stroke="${MOSS}"/><text x="${x(ti - 1) + 4}" y="${T - 4}" font-size="12" font-weight="700" fill="${INK}">今日</text>`;
  list.forEach((c, k) => {
    const i = days.findIndex(p => p.d === c.prev); if (i < 0) return;
    const X = x(i), Y = y(days[i].v), anchor = i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle';
    g += `<g class="cy" tabindex="0" role="button" data-i="${k}" aria-pressed="${k === sel}" aria-label="${md(c.prev)}（給料の前）の残高 ${fmt(c.before)}円、真のお金 ${fmt(c.true)}円">
      <circle class="bg" cx="${X}" cy="${Y}" r="14"/>
      <circle cx="${X}" cy="${Y}" r="${k === sel ? 4 : 3}" fill="${k === sel ? INK : PAPER}" stroke="${INK}" stroke-width="1.5"/></g>
      <text x="${X}" y="${Math.min(B - 4, Y + 16)}" font-size="12" text-anchor="${anchor}" fill="${INK}" font-weight="${k === sel ? 700 : 500}">${man(days[i].v)}</text>
      <text x="${X}" y="${B + 14}" font-size="12" text-anchor="${anchor}" fill="${k === sel ? INK : SUB}" font-weight="${k === sel ? 700 : 400}">${md(c.prev)}</text>`;
  });
  return `<svg class="cychart" viewBox="0 0 ${W} ${H}" width="100%" role="group" aria-label="日ごとの口座残高">${g}</svg>
    ${floor > 0 ? `<p class="muted cy-note">目盛りは${man(floor)}円からです。</p>` : ''}`;
}

/** 選んだ給料日の中身：前の給料後 → 出入り → 給料の前 → 真のお金 → 給料後 */
function cycleDetail(c, prev, ded) {
  const row = r => `<div class="cd-r ${r.future ? 'est' : ''}"><span class="d">${md(r.date)}</span><span>${esc(r.label)}${r.future ? '<em>見込み</em>' : ''}${r.items?.length > 1 || (r.items?.length === 1 && r.items[0].label !== r.label) ? `<small>${r.items.map(x => `${esc(x.label)} ${fmt(Math.abs(x.amt))}`).join('・')}</small>` : ''}</span><span class="num ${r.amt > 0 ? 'pos' : ''}">${signed(r.amt)}</span></div>`;
  const dedRows = [['給料の後に落ちるカード', c.later], ['先取り貯金', ded.saving], ['デート用', ded.pots]].filter(x => x[1]);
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
    const evRow = r => `<div class="fc-ev"><span class="d">${md(r.date)} ${wd(r.date)}</span><span>${esc(r.label)}${r.items?.length ? `<small class="muted" style="display:block;font-size:12px">${r.items.map(x => esc(x.label)).join('・')}</small>` : ''}</span><span class="num" style="color:${r.amt > 0 ? '#0B6E4F' : 'inherit'}">${signed(r.amt)}</span></div>`;

    // 真のお金の内訳（今 → 次の給料の前）
    const P = TM.parts, nx = TM.next;
    const pots = store.data.pots.filter(p => !p.closed && (!acc || p.account_id === acc)).map(p => ({ p, v: Math.max(0, potBalance(p)) })).filter(x => x.v);
    const cardRows = (nx?.rows || []).filter(r => r.kind === 'card' && r.date > today());
    // 給料の後に落ちるカードの分は、カード・落ちる日ごとにまとめる
    const laterRows = Object.values(TM.later.reduce((m, x) => { const k = x.card + x.due; (m[k] ||= { name: byId('cards', x.card)?.name || 'カード', due: x.due, amt: 0 }).amt += x.amt; return m; }, {}));
    const fixRows = (nx?.rows || []).filter(r => ['fixed', 'plan'].includes(r.kind) && r.date > today());
    const minus = [
      { k: 'card', v: P.card, items: [...cardRows.map(r => [r.label + (r.items.length ? `（${r.items.map(x => x.label).join('・')}）` : ''), r.date, -r.amt, r.future]),
        ...laterRows.map(r => [`${r.name} 引き落とし（給料の後）`, r.due, r.amt])] },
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
        <div class="tile main"><span>真のお金</span><b>${yen(TM.value)}</b><small>${nx ? `${md(nx.prev)}（給料の前）の見込み` : ''}</small></div>
        <div class="tile"><span>毎月の増え方</span><b>${up == null ? '—' : `${up >= 0 ? '+' : '−'}${man(Math.abs(up)).replace('−', '')}`}</b><small>${up == null ? '' : 'このままなら（見込み）'}</small></div>
      </div>

      <div class="pad" style="padding-top:0"><button type="button" class="btn tonal" id="whatif">${icon('science')}もしも、を試す</button></div>

      <div class="card cycard">
        <div class="lgd"><span>日ごとの残高</span><span>実線はこれまで、点線は見込み</span><span>点は給料の前の日</span></div>
        ${list.length ? chart(C, sel) : '<div class="empty">口座を登録すると、ここに残高の見込みが出ます。</div>'}
        <p class="muted cy-note">${C.main ? `${esc(C.main.name)}の日（毎月${C.day}日）で区切っています。` : '毎月の収入が登録されていないので、1日で区切っています。'}点を押すと中身が出ます。</p>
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
    root.querySelector('#whatif')?.addEventListener('click', whatIfSheet);
  };

  draw();
  return store.onChange(draw);
}

/** もしも試算：大きな買い物やサブスクを仮に置いて、給料日ごとの真のお金がどう変わるかを見る。保存はしない */
function whatIfSheet() {
  const T = parse(today()), tomorrow = iso(new Date(T.getFullYear(), T.getMonth(), T.getDate() + 1));
  const ways = [...store.data.accounts.filter(a => !a.archived).map(a => [`a:${a.id}`, a.name]), ...store.data.cards.filter(c => !c.archived).map(c => [`c:${c.id}`, c.name])];
  sheet('もしも、を試す', `
    <p class="muted">仮に置いてみるだけで、記入はされません。</p>
    <label class="field"><span>なにを</span><input class="input" id="wName" maxlength="24" placeholder="例：冷蔵庫、新しいサブスク"></label>
    <label class="field"><span>金額</span><input class="input big-in" id="wAmt" inputmode="numeric" autocomplete="off" placeholder="0"></label>
    <div class="row" style="gap:8px;align-items:flex-end">
      <label class="field grow"><span>いつ</span><input class="input" id="wDate" type="date" min="${tomorrow}" value="${tomorrow}"></label>
      <label class="field grow"><span>払い方</span><select class="input" id="wVia">${ways.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('')}</select></label>
    </div>
    <label class="switch">毎月くり返す（半年分）<input type="checkbox" id="wRep"></label>
    <div id="wOut" role="status" aria-live="polite"></div>`, dlg => {
    const $ = s => dlg.querySelector(s);
    const calc = () => {
      const amount = num($('#wAmt').value), out = $('#wOut');
      const base = cycles({ past: 0, ahead: 6 }).list;
      if (!amount || !ways.length) { out.innerHTML = base.length ? '' : '<p class="muted">口座を登録すると試せます。</p>'; return; }
      const [t, id] = $('#wVia').value.split(':'), d0 = $('#wDate').value < tomorrow ? tomorrow : $('#wDate').value;
      const extra = ($('#wRep').checked ? [0, 1, 2, 3, 4, 5] : [0]).map(k => ({ id: `whatif-${k}`, kind: 'spend', planned: true, date: addMonths(d0, k), amount,
        account_id: t === 'a' ? id : null, card_id: t === 'c' ? id : null, category_id: null, memo: '' }));
      store.data.txs.push(...extra);   // 計算のあいだだけ置いて、すぐ外す（保存も画面の更新もしない）
      let alt; try { alt = cycles({ past: 0, ahead: 6 }).list; } finally { store.data.txs.splice(store.data.txs.length - extra.length, extra.length); }
      const rows = base.map((c, i) => ({ c, a: alt[i] })).filter(r => r.a);
      const worst = Math.min(...rows.map(r => r.a.true));
      const W = 300, H = 84, all = rows.flatMap(r => [r.c.true, r.a.true]), lo = Math.min(0, ...all), hi = Math.max(...all, 1);
      const X = i => 8 + i * ((W - 16) / Math.max(1, rows.length - 1)), Y = v => 8 + (hi - v) / (hi - lo || 1) * (H - 16);
      const line = k => rows.map((r, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(r[k].true).toFixed(1)}`).join(' ');
      out.innerHTML = `
        <svg class="wi-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="給料の前の真のお金。いまの見込みと、もしもの見込み">
          ${lo < 0 ? `<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" class="zero"/>` : ''}
          <path d="${line('c')}" class="now"/><path d="${line('a')}" class="alt"/>
        </svg>
        <div class="wi-key"><span><i class="now"></i>いまの見込み</span><span><i class="alt"></i>もしも${esc($('#wName').value.trim()) ? `：${esc($('#wName').value.trim())}` : ''}</span></div>
        <div class="wi-rows">${rows.map(({ c, a }) => `<div><span>${md(c.prev)}（給料の前）</span><span class="num">${fmt(c.true)}</span><span class="num ${a.true < 0 ? 'neg' : ''}">${fmt(a.true)}</span><span class="num muted">${a.true - c.true ? '−' + fmt(c.true - a.true) : '±0'}</span></div>`).join('')}</div>
        <p class="${worst < 0 ? 'alert' : 'muted'}" style="margin-top:8px">${worst < 0 ? `真のお金がマイナスになる月があります（いちばん低いとき ${yen(worst)}）。` : `いちばん低いときでも真のお金は ${yen(worst)} 残ります。`}</p>`;
    };
    dlg.querySelectorAll('input, select').forEach(e => e.addEventListener('input', calc));
    dlg.querySelector('#wRep').addEventListener('change', calc);
    calc(); setTimeout(() => $('#wAmt').focus(), 50);
  });
}
