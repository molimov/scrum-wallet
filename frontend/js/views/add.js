/** add.js — 記入タブ（支出／収入／移動） */
import { store, uid } from '../store.js';
import { esc, fmt, yen, today, md, wd, addMonths, seg, onSeg, snack, sheet, icon, num, toAmount, once, sum, ym } from '../ui.js';
const PENDING = /^[\d０-９]+[.．][\d０-９]*$/;   // 「1.5」のあとに「万」を打つ途中
import { confirmDue, setSkip } from '../recur.js';
import { institutions, byId, viaOf, tripStatus, KIND_LABEL, catIcon } from '../money.js';
import { txRow, txSheet, warnHtml } from './common.js';
import { parseQuick } from '../quick.js';

const LAST = 'wallet.lastPick';
const last = () => { try { return JSON.parse(localStorage.getItem(LAST) || '{}'); } catch { return {}; } };

/** そのカテゴリで最後に使った払い方 */
function lastViaFor(catId) {
  const t = store.data.txs.filter(t => t.kind === 'spend' && t.category_id === catId && (t.card_id || t.account_id))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''))[0];
  return t ? (t.card_id ? 'c:' + t.card_id : 'a:' + t.account_id) : null;
}

/** 条件に合う最後の取引の口座 */
function lastAcct(pred, pick = t => t.account_id) {
  const t = store.data.txs.filter(pred).sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''))[0];
  return t && byId('accounts', pick(t)) ? pick(t) : null;
}

export default function add(root) {
  const L = last();
  const f = { kind: 'spend', amount: '', date: today(), cat: L.spendCat || null, via: L.via || null, from: L.from || null, fromCard: L.fromCard || null, to: L.to || null,
              fee: '', joint: false, pot: null, planned: false, memo: '', incCat: L.incCat || null, incAcc: L.incAcc || null,
              inst: null, change: false, auto: false, moreCat: false, moreWay: false, incAuto: false, incAccEdit: false };
  // 明細の「同じ内容で記入」から来たとき：日付だけ今日にして、ほかを引き継ぐ（一度だけ）
  try {
    const p = JSON.parse(sessionStorage.getItem('wallet.prefill') || 'null'); sessionStorage.removeItem('wallet.prefill');
    if (p) Object.assign(f, p, { date: today(), planned: false });
  } catch { /* 読めなければ普通に開く */ }

  /** 移動の元を選んだら、その元から前回移した先を入れる（自動のとき） */
  const afterAcct = key => {
    if (key === 'incAcc') f.incAuto = false;
    if (key === 'from') {
      if (f.to === f.from) f.to = null;
      if ((store.settings.pick_mode || 'auto') !== 'inst') { const v = lastAcct(t => t.kind === 'move' && t.account_id === f.from, t => t.to_account_id); if (v) { f.to = v; f.toInst = null; } }
    }
  };

  const draw = () => {
    const D = store.data, accounts = D.accounts.filter(a => !a.archived);
    const cats = D.categories.filter(c => !c.archived && c.kind === (f.kind === 'income' ? 'income' : 'spend')).sort((a, b) => a.sort - b.sort);
    const due = confirmDue();
    const pots = D.pots.filter(p => !p.closed);
    const groups = institutions();

    /** 口座の選び方（収入の入金先・移動の元と先）：金融機関 → 口座が複数あるときだけ口座。key は f の項目名 */
    const acctPick = (key, exclude = null) => {
      const gs = groups.map(g => ({ name: g.name, accounts: g.accounts.filter(a => a.id !== exclude) })).filter(g => g.accounts.length);
      const cur = f[key], open = f[key + 'Inst'] || gs.find(g => g.accounts.some(a => a.id === cur))?.name;
      const G = gs.find(g => g.name === open);
      return `<div class="chips">${gs.map(g => `<button type="button" class="chip" data-ainst="${key}|${esc(g.name)}" aria-pressed="${open === g.name}"><i class="dot" style="--c:${g.accounts[0].color}"></i>${esc(g.name)}${g.accounts.length === 1 && g.accounts[0].name !== g.name ? `<small class="muted">${esc(g.accounts[0].name.replace(g.name.replace(/銀行$/, ''), '').trim() || '')}</small>` : ''}</button>`).join('')}</div>
        ${G && G.accounts.length > 1 ? `<div class="subways">${G.accounts.map(a => `<button type="button" data-acct="${key}|${a.id}" aria-pressed="${cur === a.id}">${esc(a.name)}<small>${KIND_LABEL[a.kind]}</small></button>`).join('')}</div>` : ''}`;
    };
    /** 自動で入った口座を1行で見せる（「変える」で acctPick に切り替える） */
    const acctAuto = (key, why) => {
      const a = byId('accounts', f[key]);
      return `<div class="autoway" style="--c:${a.color}"><i class="dot"></i><div>${esc(a.name)}<small>${esc(a.institution || KIND_LABEL[a.kind])}${why ? '・' + why : ''}</small></div><button type="button" class="btn text" data-achange="${key}">変える</button></div>`;
    };
    const pairs = [...D.txs.filter(t => t.kind === 'move' && byId('accounts', t.account_id) && byId('accounts', t.to_account_id))
      .reduce((m, t) => { const k = t.account_id + '|' + t.to_account_id; m.set(k, (m.get(k) || 0) + 1); return m; }, new Map())]
      .sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k.split('|'));

    /* ---- カテゴリと払い方の選び方（設定で切り替え）：auto＝カテゴリで自動（C）／freq＝よく使うもの（B）／inst＝金融機関→種類（A） ---- */
    const mode = store.settings.pick_mode || 'auto';
    const wayName = { credit: 'クレカ', debit: 'デビット' };
    const inst = groups.map(g => ({
      name: g.name, color: (g.cards[0] || g.accounts[0])?.color || '#5C6679',
      ways: [
        ...g.cards.map(c => ({ v: 'c:' + c.id, label: wayName[c.kind], name: c.name })),
        ...g.accounts.map(a => ({ v: 'a:' + a.id, label: a.kind === 'bank' ? '口座から' : a.kind === 'cash' ? '現金' : '残高', name: a.name })),
      ],
    })).filter(g => g.ways.length);
    const wayOf = v => { for (const g of inst) { const w = g.ways.find(w => w.v === v); if (w) return { g, w }; } return null; };
    if (f.via && !wayOf(f.via)) f.via = null;
    const spends = D.txs.filter(t => t.kind === 'spend' && t.date >= addMonths(today(), -3));
    const rank = key => [...spends.reduce((m, t) => { const k = key(t); if (k) m.set(k, (m.get(k) || 0) + 1); return m; }, new Map())].sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const vOf = t => t.card_id ? 'c:' + t.card_id : t.account_id ? 'a:' + t.account_id : null;
    const topCats = [...rank(t => t.category_id).filter(id => cats.some(c => c.id === id)), ...cats.map(c => c.id)].filter((x, i, a) => a.indexOf(x) === i).slice(0, 4);
    const topWays = [...rank(vOf).filter(wayOf), ...inst.flatMap(g => g.ways.map(w => w.v))].filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
    if (mode === 'freq' && f.cat && !topCats.includes(f.cat)) f.moreCat = true;
    if (mode === 'freq' && f.via && !topWays.includes(f.via)) f.moreWay = true;

    const tile = c => `<button type="button" class="tile" data-cat="${c.id}" style="--c:${c.color}" aria-pressed="${f.cat === c.id}">${icon(catIcon(c))}<span>${esc(c.name)}</span></button>`;
    const catPicker = mode === 'freq' && !f.moreCat
      ? `<div class="tiles">${topCats.map(id => tile(cats.find(c => c.id === id))).join('')}</div><button type="button" class="chip more" data-more="cat">ほかのカテゴリ</button>`
      : `<div class="tiles">${cats.map(tile).join('')}</div>`;
    const twoStep = () => {
      const open = f.inst || wayOf(f.via)?.g.name;
      const G = inst.find(g => g.name === open);
      return `<div class="chips">${inst.map(g => `<button type="button" class="chip" data-inst="${esc(g.name)}" aria-pressed="${open === g.name}"><i class="dot" style="--c:${g.color}"></i>${esc(g.name)}</button>`).join('')}</div>
        ${G && G.ways.length > 1 ? `<div class="subways">${G.ways.map(w => `<button type="button" data-via="${w.v}" aria-pressed="${f.via === w.v}">${w.label}<small>${esc(w.name)}</small></button>`).join('')}</div>` : ''}`;
    };
    const cur = f.via && wayOf(f.via), curCat = cats.find(c => c.id === f.cat);
    let wayPicker;
    if (mode === 'inst' || f.change) wayPicker = twoStep();
    else if (mode === 'freq') wayPicker = f.moreWay ? twoStep()
      : `<div class="chips">${topWays.map(v => { const x = wayOf(v); return `<button type="button" class="chip" data-via="${v}" aria-pressed="${f.via === v}"><i class="dot" style="--c:${x.g.color}"></i>${esc(x.w.name)}</button>`; }).join('')}<button type="button" class="chip more" data-more="way">ほか</button></div>`;
    else wayPicker = cur
      ? `<div class="autoway" style="--c:${cur.g.color}"><i class="dot"></i><div>${esc(cur.w.name)}<small>${esc(cur.g.name)}・${cur.w.label}${f.auto && curCat ? `・前回の${esc(curCat.name)}と同じ` : ''}</small></div><button type="button" class="btn text" data-change>変える</button></div>`
      : (f.cat ? twoStep() : '<p class="muted">カテゴリを選ぶと、そのカテゴリで前回使った払い方が入ります。</p>');

    // 最近の記入：記入した順（新しいものが上）。繰り返しから自動で作った予定は入れない
    const recent = D.txs.filter(t => !(t.planned && t.recurring_id))
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '') || b.date.localeCompare(a.date)).slice(0, 12);

    root.innerHTML = `
      ${warnHtml()}
      ${due.map(({ tx, r }) => `<div class="banner confirm" data-cf="${tx.id}">
        <div><b>${md(tx.date)} は${esc(r.name)}の日です。</b><br>今月の${r.kind === 'income' ? '入った' : '請求の'}額を入れてください。目安は ${yen(r.amount)} です。</div>
        <label class="field cf-amt"><span>今月の額</span><input class="input" inputmode="numeric" data-cfamt="${tx.id}" value="${fmt(tx.amount)}"></label>
        <div class="row" style="justify-content:flex-start;gap:8px"><button class="btn" data-cfok="${tx.id}">この額で確定</button><button class="btn text" data-cfnone="${tx.id}">今月はなし</button></div></div>`).join('')}
      <div class="pad entry-top">${seg('kind', [['spend', '支出'], ['income', '収入'], ['move', '移動']], f.kind)}
        <label class="datechip" title="日付を変える">${icon('calendar_today')}<span>${f.date === today() ? '今日' : ''} ${md(f.date)}（${wd(f.date)}）</span><input type="date" id="date" value="${f.date}" aria-label="日付"></label>
      </div>
      ${f.kind === 'spend' && store.settings.quick_text ? `<div class="pad quick"><label class="field"><span>ひとことで記入</span><input class="input" id="quick" enterkeyhint="done" autocomplete="off" placeholder="例：昨日 スタバ 680 PayPay" value="${esc(f.quick || '')}"></label>
        ${f.quickHit ? `<p class="muted">${f.quickHit}。下で確かめて「記入する」を押してください。</p>` : ''}</div>` : ''}
      <label class="amount"><span>¥</span><input id="amt" inputmode="numeric" autocomplete="off" placeholder="0" aria-label="金額" value="${f.amount ? fmt(f.amount) : ''}"></label>
      <div class="card stack">
        ${f.kind === 'spend' ? `
          <div class="field"><span>カテゴリ</span>${catPicker}<p class="lim-note" id="limNote" aria-live="polite"></p></div>
          <div class="field"><span>払い方</span>${wayPicker}</div>
          <label class="switch">予定として記入（まだ使っていない）<input type="checkbox" id="planned" ${f.planned ? 'checked' : ''}></label>
          ${store.partner ? `<label class="switch"><span>${icon('favorite')} 共同財布（${esc(store.partner.profile.display_name)}さんにも見える）</span><input type="checkbox" id="joint" ${f.joint ? 'checked' : ''}></label>
          ${f.joint && pots.length ? `<div class="field sub-of"><span>どの予算から払う？</span><div class="chips">
            ${[...pots].sort((a, b) => (a.kind !== "date") - (b.kind !== "date")).map(p => `<button type="button" class="chip" data-pot="${p.id}" aria-pressed="${f.pot === p.id}">${icon("favorite")}${esc(p.name)}${p.kind === 'trip' ? 'の積み立て' : 'の予算'}から</button>`).join('')}
            <button type="button" class="chip" data-pot="" aria-pressed="${!f.pot}">予算に含めない</button></div>
            <p class="muted">${f.pot ? `${esc(D.pots.find(p => p.id === f.pot)?.name || '')}の残りから引きます。先に取り分けてあるお金なので、真のお金は減りません。` : '共同財布の記録には残りますが、デートの予算は減りません。そのぶん真のお金が減ります。'}</p></div>` : ''}` : ''}
        ` : ''}
        ${f.kind === 'income' ? `
          <div class="field"><span>種類</span><div class="tiles">${cats.map(c => `<button type="button" class="tile" data-inccat="${c.id}" style="--c:${c.color}" aria-pressed="${f.incCat === c.id}">${icon(catIcon(c))}<span>${esc(c.name)}</span></button>`).join('')}</div></div>
          <div class="field"><span>入金先</span>${mode !== 'inst' && f.incAcc && byId('accounts', f.incAcc) && !f.incAccEdit ? acctAuto('incAcc', f.incAuto && cats.find(c => c.id === f.incCat) ? `前回の${esc(cats.find(c => c.id === f.incCat).name)}と同じ` : '') : acctPick('incAcc')}</div>
          <label class="switch">予定として記入（まだ入っていない）<input type="checkbox" id="planned" ${f.planned ? 'checked' : ''}></label>
        ` : ''}
        ${f.kind === 'move' ? `
          ${pairs.length ? `<div class="field"><span>よく使う移動</span><div class="chips">${pairs.map(([fr, to]) => `<button type="button" class="chip" data-pair="${fr}|${to}" aria-pressed="${f.from === fr && f.to === to}">${esc(byId('accounts', fr).name)} → ${esc(byId('accounts', to).name)}</button>`).join('')}</div></div>` : ''}
          <div class="field"><span>どこから</span>${acctPick('from')}
            ${D.cards.some(c => !c.archived) ? `<div class="chips from-card"><span class="label">カードからチャージ</span>${D.cards.filter(c => !c.archived).map(c => `<button type="button" class="chip" data-fromcard="${c.id}" aria-pressed="${f.fromCard === c.id}"><span class="material-symbols-rounded" style="font-size:16px;color:${c.color}" aria-hidden="true">credit_card</span>${esc(c.name)}</button>`).join('')}</div>` : ''}</div>
          <div class="field"><span>どこへ</span>${f.from || f.fromCard ? acctPick('to', f.from) : '<p class="muted">先に「どこから」を選んでください。</p>'}</div>
          ${f.fromCard ? (() => { const c = byId('cards', f.fromCard); return `<p class="muted">${c.kind === 'credit' ? `チャージした額は、${esc(c.name)}の引き落とし日に ${esc(byId('accounts', c.account_id)?.name || '')} から減ります。それまでは「カードの支払い」として真のお金から引きます。` : `チャージした額は、今日 ${esc(byId('accounts', c.account_id)?.name || '')} から減ります。`}出費には数えません（使ったときに数えます）。</p>`; })() : ''}
          <label class="field"><span>手数料（ATM など）</span><input class="input" id="fee" inputmode="numeric" placeholder="0" value="${f.fee}"></label>
          ${f.fromCard ? '' : '<p class="muted">PayPay へのチャージや ATM での引き出しは「移動」です。合計のお金は変わらず、手数料だけが減ります。クレジットカードからチャージしたときは、上の「カードからチャージ」を選びます。</p>'}
        ` : ''}
        <label class="field"><span>メモ（任意）</span><input class="input" id="memo" maxlength="60" value="${esc(f.memo)}"></label>
        <div class="save-pin"><button class="btn block" id="save">${icon('check')}<span id="saveLbl">${saveLabel()}</span></button></div>
      </div>
      <h2 class="h2">最近の記入<small>記入した順・押すと詳細</small></h2>
      <div class="book">${recent.length ? recent.map(t => txRow(t, true)).join('') : '<div class="empty">まだ記入がありません。</div>'}</div>`;
    bind();
  };

  const bind = () => {
    onSeg(root, 'kind', v => { f.kind = v; f.planned = false; draw(); });
    const amt = root.querySelector('#amt');
    // 欄の文字は ui.js の共通処理（「1.5万」「8万」・全角）に任せ、ここでは読むだけ。「1.5」のように単位を待っている間は未入力とみなす
    const readAmt = el => PENDING.test(el.value) ? '' : (toAmount(el.value).v || '');
    amt.oninput = () => { f.amount = readAmt(amt); limNote(); const l = root.querySelector('#saveLbl'); if (l) l.textContent = saveLabel(); };
    limNote();
    // 日付：押したらカレンダーを開く（パソコンの Chrome などは、透明な欄を押しても開かないため）。選んだらすぐ反映
    const dt = root.querySelector('#date');
    dt.closest('.datechip').addEventListener('click', e => { e.preventDefault(); try { dt.showPicker(); } catch { dt.focus(); } });
    const setDate = e => { const v = e.target.value; if (!v || v === f.date) return; f.date = v; f.planned = f.date > today() && f.kind !== 'move'; draw(); };
    dt.addEventListener('change', setDate); dt.addEventListener('input', setDate);
    root.querySelector('#memo').oninput = e => { f.memo = e.target.value; };
    const tg = (attr, key, redraw = false) => root.querySelectorAll(`[data-${attr}]`).forEach(b => b.onclick = () => { f[key] = b.dataset[attr] || null; if (redraw) draw(); else root.querySelectorAll(`[data-${attr}]`).forEach(x => x.setAttribute('aria-pressed', x === b)); });
    root.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => {
      f.cat = b.dataset.cat;
      if ((store.settings.pick_mode || 'auto') === 'auto' && !f.change) { const v = lastViaFor(f.cat); if (v) { f.via = v; f.auto = true; } }
      draw();
    });
    root.querySelectorAll('[data-via]').forEach(b => b.onclick = () => { f.via = b.dataset.via; f.auto = false; draw(); });
    root.querySelectorAll('[data-inst]').forEach(b => b.onclick = () => {
      const g = institutions().find(g => g.name === b.dataset.inst); f.inst = b.dataset.inst; f.auto = false;
      const ways = [...g.cards.map(c => 'c:' + c.id), ...g.accounts.map(a => 'a:' + a.id)];
      if (ways.length === 1) f.via = ways[0]; else if (!ways.includes(f.via)) f.via = null;
      draw();
    });
    root.querySelectorAll('[data-more]').forEach(b => b.onclick = () => { f[b.dataset.more === 'cat' ? 'moreCat' : 'moreWay'] = true; draw(); });
    root.querySelector('[data-change]')?.addEventListener('click', () => { f.change = true; f.inst = null; draw(); });
    tg('pot', 'pot');
    root.querySelectorAll('[data-inccat]').forEach(b => b.onclick = () => {
      f.incCat = b.dataset.inccat;
      if ((store.settings.pick_mode || 'auto') !== 'inst' && !f.incAccEdit) {
        const v = lastAcct(t => t.kind === 'income' && t.category_id === f.incCat); if (v) { f.incAcc = v; f.incAuto = true; }
      }
      draw();
    });
    root.querySelectorAll('[data-ainst]').forEach(b => b.onclick = () => {
      const [key, name] = b.dataset.ainst.split('|');
      const g = institutions().find(g => g.name === name), exclude = key === 'to' ? f.from : null;
      const accs = g.accounts.filter(a => !a.archived && a.id !== exclude);
      f[key + 'Inst'] = name;
      if (accs.length === 1) f[key] = accs[0].id; else if (!accs.some(a => a.id === f[key])) f[key] = null;
      afterAcct(key); draw();
    });
    root.querySelectorAll('[data-acct]').forEach(b => b.onclick = () => { const [key, id] = b.dataset.acct.split('|'); f[key] = id; if (key === 'from') f.fromCard = null; afterAcct(key); draw(); });
    // カードからチャージ：元の口座の代わりにカードを選ぶ。先は前回そのカードでチャージした先
    root.querySelectorAll('[data-fromcard]').forEach(b => b.onclick = () => {
      f.fromCard = f.fromCard === b.dataset.fromcard ? null : b.dataset.fromcard; f.from = null; f.fromInst = null;
      if (f.fromCard && !f.to) { const v = lastAcct(t => t.kind === 'move' && t.card_id === f.fromCard, t => t.to_account_id); if (v) f.to = v; }
      draw();
    });
    root.querySelectorAll('[data-achange]').forEach(b => b.onclick = () => { f[b.dataset.achange + 'Edit'] = true; f.incAuto = false; draw(); });
    root.querySelectorAll('[data-pair]').forEach(b => b.onclick = () => { [f.from, f.to] = b.dataset.pair.split('|'); f.fromInst = f.toInst = null; draw(); });
    const p = root.querySelector('#planned'); if (p) p.onchange = () => { f.planned = p.checked; };
    const j = root.querySelector('#joint'); if (j) j.onchange = () => { f.joint = j.checked; f.pot = f.joint ? (store.data.pots.find(p => p.kind === 'date' && !p.closed)?.id || null) : null; draw(); };
    const q = root.querySelector('#quick');
    if (q) q.onchange = () => {
      const r = parseQuick(q.value); f.quick = q.value;
      if (r.date) f.date = r.date; if (r.amount) f.amount = r.amount; if (r.cat) f.cat = r.cat; if (r.via) f.via = r.via; if (r.memo) f.memo = r.memo;
      f.auto = false; f.change = false;
      const n = ['date', 'amount', 'cat', 'via', 'memo'].filter(k => r[k]).length;
      f.quickHit = n ? `${n}つの項目に入れました` : '読み取れませんでした';
      draw();
    };
    root.querySelectorAll('[data-pot]').forEach(b => b.onclick = () => { f.pot = b.dataset.pot || null; draw(); });
    const fee = root.querySelector('#fee'); if (fee) fee.oninput = () => { f.fee = String(readAmt(fee)); };
    root.querySelector('#save').onclick = once(save);
    root.querySelectorAll('[data-tx]').forEach(r => r.onclick = () => txSheet(r.dataset.tx));
    // 多少変わる繰り返し（光熱費・給料など）の額を確かめる
    root.querySelectorAll('[data-cfok]').forEach(b => b.onclick = once(async () => {
      const tx = byId('txs', b.dataset.cfok), r = byId('recurrings', tx.recurring_id);
      const amount = num(root.querySelector(`[data-cfamt="${tx.id}"]`).value);
      if (!amount) { snack('今月の額を数字で入れてください。'); return; }
      try {
        await store.put('txs', tx.id, { amount, planned: false });
        draw(); snack(`${r.name}を ${yen(amount)} で記入しました。`);
        if (tx.kind === 'income') askTrips();
      } catch (e) { snack(e.message); }
    }));
    root.querySelectorAll('[data-cfnone]').forEach(b => b.onclick = once(async () => {
      const tx = byId('txs', b.dataset.cfnone), r = byId('recurrings', tx.recurring_id);
      if (!confirm(`今月の${r.name}は、なしにしますか？`)) return;
      try { await setSkip(r, tx.date.slice(0, 7), true); await store.del('txs', tx.id); draw(); snack(`今月の${r.name}は、なしにしました。`); } catch (e) { snack(e.message); }
    }));
  };

  /** 記入ボタンの文字：金額が入っていれば「¥3,120 を記入」 */
  function saveLabel() { return f.amount ? `${yen(+f.amount)} を記入` : '記入する'; }

  /** 月の上限を決めたカテゴリを選んでいたら、その月の残りと、記入したあとの残りを出す */
  function limNote() {
    const el = root.querySelector('#limNote'); if (!el) return;
    const c = f.kind === 'spend' && f.cat && byId('categories', f.cat), lim = +(c?.monthly_limit || 0);
    if (!lim) { el.textContent = ''; el.className = 'lim-note'; return; }
    const used = sum(store.data.txs.filter(t => t.kind === 'spend' && t.category_id === c.id && ym(t.date) === ym(f.date) && t.id !== f.txid), t => +t.amount);
    const left = lim - used, after = left - (+f.amount || 0), M = +f.date.slice(5, 7);
    el.textContent = `${c.name}の${M}月の上限：${left >= 0 ? `あと ${yen(left)}` : `${yen(-left)} 超えています`}${f.amount ? `　→ 記入すると ${after >= 0 ? `あと ${yen(after)}` : `${yen(-after)} 超え`}` : ''}`;
    el.className = 'lim-note ' + (after < 0 ? 'over' : after < lim * .2 ? 'near' : '');
  }

  async function save() {
    if (!f.amount) { snack('金額を入力してください。'); root.querySelector('#amt').focus(); return; }
    f.txid ||= uid();   // この記入の番号。保存できるまで同じ番号で送るので、送り直しても1件になる
    const base = { id: f.txid, kind: f.kind, date: f.date, amount: f.amount, memo: f.memo.trim(), planned: f.planned, joint: false, pot_id: null, fee: 0,
                   category_id: null, account_id: null, card_id: null, to_account_id: null, recurring_id: f.recurring || null };
    if (f.kind === 'spend') {
      if (!f.cat || !f.via) { snack('カテゴリと払い方を選んでください。'); return; }
      const [t, id] = f.via.split(':');
      Object.assign(base, { category_id: f.cat, [t === 'c' ? 'card_id' : 'account_id']: id, joint: !!(store.partner && f.joint), pot_id: f.pot });
    }
    if (f.kind === 'income') {
      if (!f.incCat || !f.incAcc) { snack('種類と入金先を選んでください。'); return; }
      Object.assign(base, { category_id: f.incCat, account_id: f.incAcc, planned: f.planned });
    }
    if (f.kind === 'move') {
      if (!(f.from || f.fromCard) || !f.to || f.from === f.to) { snack('移動の元と先を選んでください。'); return; }
      Object.assign(base, f.fromCard ? { account_id: null, card_id: f.fromCard } : { account_id: f.from }, { to_account_id: f.to, fee: +f.fee || 0, planned: false });
    }
    try {
      const row = await store.add('txs', base);
      localStorage.setItem(LAST, JSON.stringify({ spendCat: f.cat, via: f.via, incCat: f.incCat, incAcc: f.incAcc, from: f.from, fromCard: f.fromCard, to: f.to }));
      Object.assign(f, { txid: null, quick: '', quickHit: '', amount: '', memo: '', joint: false, pot: null, planned: false, fee: '', recurring: null, date: today(), inst: null, change: false, auto: false, moreCat: false, moreWay: false, incAuto: false, incAccEdit: false, fromInst: null, toInst: null, incAccInst: null });
      draw();
      snack(row._pending ? '電波がないので端末に取っておきました。つながったら送ります。' : '記入しました。', { label: '取り消す', run: () => store.del('txs', row.id).then(draw) });
      if (base.kind === 'income' && base.recurring_id) askTrips();
    } catch (e) { snack(e.message); }
  }

  /** 給料の額を確かめたあとに一度だけ、旅行の積み立てを確認する（Q4-A） */
  function askTrips() {
    const trips = store.data.pots.filter(p => p.kind === 'trip' && !p.closed).map(p => ({ p, s: tripStatus(p) })).filter(x => x.s.monthly > 0);
    if (!trips.length) return;
    sheet('今月の積み立て', trips.map(({ p, s }) => `
      <div class="card stack" style="margin:0">
        <b>${esc(p.name)}</b>
        <span class="muted">目標まであと ${yen(s.left)}・期日まで ${s.months}か月。二人で割ると、一人 月 ${yen(s.monthly)} が目安です。</span>
        <label class="field"><span>今月積み立てる額（${esc(byId('accounts', p.account_id)?.name || '')} から）</span><input class="input" data-trip="${p.id}" inputmode="numeric" value="${s.monthly}"></label>
      </div>`).join('') + `<div class="row"><button class="btn text" id="skip">今月はやめる</button><button class="btn" id="ok">積み立てる</button></div>`,
    (dlg, close) => {
      dlg.querySelector('#skip').onclick = close;
      dlg.querySelector('#ok').onclick = once(async () => {
        for (const i of dlg.querySelectorAll('[data-trip]')) { const n = +i.value.replace(/[^\d]/g, ''); if (n) await store.add('pot_moves', { pot_id: i.dataset.trip, date: today(), amount: n, note: '給料日の積み立て' }); }
        close(); snack('積み立てました。');
      });
    });
  }

  draw();
  return store.onChange(draw);
}
