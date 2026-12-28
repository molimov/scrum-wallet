/** settings.js — 口座・カード・カテゴリ・繰り返し・表示の設定 */
import { store } from '../store.js';
import { getSupabaseConfig, setSupabaseConfig } from '../config.js';
import { KINDS, prefs, plan, deviceState, subscribe, unsubscribe, testLocal } from '../push.js';
import { esc, fmt, yen, seg, onSeg, sheet, snack, icon, today , num, once } from '../ui.js';
import { viaOf as viaName, institutions, balances, byId, KIND_LABEL, DEDUCT_LABEL, deductOn, catIcon, freqLabel } from '../money.js';
import { setSkip } from '../recur.js';
import { playIntro, pairNames } from '../intro.js';

const COLORS = ['#0B6E4F', '#1A7F4B', '#BF0000', '#C23B22', '#F25C54', '#E0A458', '#B88A3B', '#6BA539', '#8DA36B', '#4FA3A5', '#5B8DB8', '#1F4E9C', '#1F2A44', '#9C7BC0', '#C76B8A', '#6C7A89', '#8A93A0', '#A67C52'];
const swatches = cur => `<div class="swatches" role="radiogroup" aria-label="色">${COLORS.map(c => `<label style="--c:${c}" title="${c}"><input type="radio" name="color" value="${c}" ${c === cur ? 'checked' : ''} aria-label="${c}"></label>`).join('')}</div>`;
/** カテゴリに選べるアイコン（Material Symbols Rounded の名前と、読み上げ用の説明） */
const ICONS = [
  ['shopping_cart', '買い物'], ['restaurant', '外食'], ['local_cafe', 'カフェ'], ['ramen_dining', 'ラーメン'], ['local_bar', 'お酒'], ['bakery_dining', 'パン'],
  ['favorite', 'デート'], ['celebration', 'お祝い'], ['redeem', 'プレゼント'], ['soap', '日用品'], ['checkroom', '服'], ['content_cut', '美容'],
  ['train', '電車'], ['directions_car', '車'], ['local_gas_station', 'ガソリン'], ['flight', '旅行'], ['hotel', '宿'], ['sports_esports', 'ゲーム'],
  ['menu_book', '本'], ['movie', '映画'], ['music_note', '音楽'], ['fitness_center', '運動'], ['wifi', '通信'], ['smartphone', '携帯'],
  ['subscriptions', 'サブスク'], ['home', '住まい'], ['bolt', '電気'], ['water_drop', '水道'], ['medical_services', '医療'], ['school', '学び'],
  ['pets', 'ペット'], ['child_care', '子ども'], ['payments', '給料'], ['savings', '貯金'], ['account_balance', '銀行'], ['sell', 'その他'],
];
const iconPicker = cur => `<div class="iconpick" role="radiogroup" aria-label="アイコン">${ICONS.map(([n, l]) => `<label title="${l}"><input type="radio" name="icon" value="${n}" ${n === cur ? 'checked' : ''} aria-label="${l}">${icon(n)}</label>`).join('')}</div>`;

export default function settings(root) {
  if (store.mode === 'live' && !store.me) { drawConnect(root); return; }
  // 設定は「保存」を押すまで送らない。画面の中では store.settings を下書きとして書きかえ、saved と比べて変更があるかを出す
  let saved = structuredClone(store.settings);
  const dirty = () => JSON.stringify(store.settings) !== JSON.stringify(saved);
  const stage = (patch, redraw = true) => { Object.assign(store.settings, patch); redraw ? draw() : bar(); };
  const save = async () => {
    try { await store.saveSettings({}); saved = structuredClone(store.settings); bar(true); }   // 保存バーが「保存しました」に変わる（通知は重なるので出さない）
    catch (e) { snack(e.message); }
  };
  const discard = () => { store.settings = structuredClone(saved); draw(); snack('変更を取り消しました。'); };
  const bar = (justSaved = false) => {
    const el = root.querySelector('#saveBar'); if (!el) return;
    const d = dirty();
    el.hidden = !d && !justSaved;
    el.classList.toggle('done', !d && justSaved);
    el.innerHTML = d
      ? `<span>まだ保存していません</span><button class="btn text" id="sbUndo">取り消す</button><button class="btn" id="sbSave">保存</button>`
      : `<span>${icon('check_circle')}保存しました</span>`;
    el.querySelector('#sbSave')?.addEventListener('click', save);
    el.querySelector('#sbUndo')?.addEventListener('click', discard);
    if (!d && justSaved) { clearTimeout(bar.t); bar.t = setTimeout(() => { if (!dirty()) el.hidden = true; }, 2500); }
  };
  const draw = () => {
    const bal = balances();
    const D = store.data, S = store.settings;
    // 銀行口座とカードは金融機関ごとに、現金・電子マネー・交通系ICは別の欄に並べる
    const groups = institutions().map(g => ({ ...g, accounts: g.accounts.filter(a => a.kind === 'bank') })).filter(g => g.accounts.length || g.cards.length);
    const banks = D.accounts.filter(a => !a.archived && a.kind === 'bank');
    const wallets = D.accounts.filter(a => !a.archived && a.kind !== 'bank');
    root.innerHTML = `
      <h2 class="h2">口座とカード<small>番号は入れません</small></h2>
      ${groups.map(g => `<div class="card">
        <div class="row"><b>${esc(g.name)}</b></div>
        ${g.accounts.map(a => `<div class="list-item"><i class="dot" style="--c:${a.color}"></i><div class="grow">${esc(a.name)}<small>${KIND_LABEL[a.kind]}・いまの残高 ${yen(bal.get(a.id) || 0)}</small></div><button class="btn text" data-acc="${a.id}">編集</button></div>`).join('')}
        ${g.cards.map(c => `<div class="list-item"><span class="material-symbols-rounded" style="color:${c.color};font-size:20px">credit_card</span><div class="grow">${esc(c.name)}<small>${KIND_LABEL[c.kind]}・${c.kind === 'credit' ? `${c.closing_day ? c.closing_day + '日' : '月末'}締め・${c.pay_month_offset === 2 ? '翌々月' : '翌月'}${c.pay_day}日に` : '使った日に'} ${esc(byId('accounts', c.account_id)?.name || '')} から</small></div><button class="btn text" data-card="${c.id}">編集</button></div>`).join('')}
      </div>`).join('') || '<div class="card empty">まだ口座がありません。まず銀行口座を追加してください。</div>'}
      <div class="pad row" style="justify-content:flex-start;gap:8px;margin-top:10px"><button class="btn tonal" id="addAcc">${icon('add')}銀行口座</button><button class="btn tonal" id="addCard" ${banks.length ? '' : 'disabled'}>${icon('add')}カード</button></div>

      <h2 class="h2">現金・電子マネー・交通系IC<small>手元で使うお金</small></h2>
      <div class="card">
        ${wallets.map(a => `<div class="list-item"><span class="material-symbols-rounded" style="color:${a.color};font-size:20px">${WALLET_ICON[a.kind]}</span><div class="grow">${esc(a.name)}<small>${KIND_LABEL[a.kind]}・いまの残高 ${yen(bal.get(a.id) || 0)}</small></div><button class="btn text" data-acc="${a.id}">編集</button></div>`).join('') || '<p class="muted">まだありません。財布の現金や、PayPay・Suica などの残高を登録できます。</p>'}
        <div class="chips" style="margin-top:10px">${Object.entries(WALLET_KINDS).map(([k, w]) => `<button class="chip" data-addw="${k}">${icon('add')}${w.label}</button>`).join('')}</div>
      </div>

      <h2 class="h2">真のお金<small>給料の前の残高から引くもの</small></h2>
      <div class="card">
        <label class="field"><span>先取り貯金（毎月の額）</span><input class="input" id="saving" inputmode="numeric" value="${fmt(S.saving_plan)}"></label>
        <p class="muted" style="margin-top:10px">真のお金は、次の給料日の前日の残高（カードの支払い・固定費が済んだあと）です。そこからさらに引くもの</p>
        ${Object.entries(DEDUCT_LABEL).map(([k, l]) => `<label class="switch">${l}<input type="checkbox" data-deduct="${k}" ${deductOn()[k] ? 'checked' : ''}></label>`).join('')}
        <p class="muted" style="margin-top:12px">ふだんの買い物として見込むカテゴリ</p>
        <div class="chips" id="usualCats">${store.data.categories.filter(c => c.kind === 'spend').map(c => `<button type="button" class="chip" data-ucat="${c.id}" aria-pressed="${!S.deduct?.usual_cats || S.deduct.usual_cats.includes(c.id)}"><i class="dot" style="--c:${c.color || '#8A93A0'}"></i>${esc(c.name)}</button>`).join('')}</div>
        <p class="muted" style="margin-top:6px">選んだカテゴリの、直近3か月の1か月の平均を、これから使う見込みとして残高の見込みから引きます。家賃などの繰り返しと、デート用から使った分は入れません。</p>
      </div>

      <h2 class="h2">記入の選び方</h2>
      <div class="pad">${seg('pick', [['auto', 'カテゴリで自動'], ['freq', 'よく使う順'], ['inst', '金融機関から']], S.pick_mode || 'auto')}</div>
      <p class="muted pad" style="padding-top:6px">${{ auto: 'カテゴリを選ぶと、そのカテゴリで前回使った払い方が入ります。違うときだけ「変える」で選びます。', freq: 'よく使うカテゴリ4つと払い方3つだけを出し、残りは「ほか」から選びます。', inst: '金融機関を選び、カードが複数あるときだけ「クレカ／デビット／口座から」を選びます。' }[S.pick_mode || 'auto']}</p>

      <div class="card"><label class="switch">ひとことで記入を使う<input type="checkbox" id="quickT" ${S.quick_text ? 'checked' : ''}></label>
        <p class="muted">「昨日 スタバ 680 PayPay」のように書くと、日付・金額・カテゴリ・払い方に分けて入れます。読み取りはこの端末の中だけで行います。</p></div>

      <h2 class="h2">出費の画面</h2>
      <div class="pad">${seg('view', [['both', '両方'], ['treemap', 'カテゴリ'], ['calendar', 'カレンダー']], S.spend_view || 'both')}</div>
      <div class="card"><label class="switch">カレンダーに日ごとの金額を出す<input type="checkbox" id="calAmt" ${S.cal_amount !== false ? 'checked' : ''}></label></div>

      <h2 class="h2">繰り返し<small>給料・固定費・サブスク</small></h2>
      <div class="card">
        ${[...D.recurrings].sort((a, b) => (a.freq === 'yearly') - (b.freq === 'yearly') || a.day - b.day).map(r => `<div class="list-item"><div class="grow">${esc(r.name)}<small>${freqLabel(r)}・${r.kind === 'income' ? '収入' : '支出'}${r.variable ? '・額はその日に確認' : ''}${r.active === false ? '・止めています' : ''}${(r.skips || []).filter(k => k >= today().slice(0, 7)).map(k => `・${+k.slice(5)}月はなし`).join('')}・${esc(r.card_id ? byId('cards', r.card_id)?.name : byId('accounts', r.account_id)?.name || '')}</small></div><span class="num">${fmt(r.amount)}</span><button class="btn text" data-rec="${r.id}">編集</button></div>`).join('') || '<p class="muted">まだありません。</p>'}
        <button class="btn tonal" id="addRec" style="margin-top:8px" ${D.accounts.length ? '' : 'disabled'}>${icon('add')}追加</button>
      </div>
      ${yearlyTable(D.recurrings)}

      <h2 class="h2">カテゴリ</h2>
      <div class="card">
        ${['spend', 'income'].map(k => `<p class="label" style="margin-top:4px">${k === 'spend' ? '支出' : '収入'}</p><div class="chips" style="margin-top:4px">${D.categories.filter(c => c.kind === k && !c.archived).sort((a, b) => a.sort - b.sort).map(c => `<button class="chip catchip" data-cat="${c.id}" style="--c:${c.color}">${icon(catIcon(c))}${esc(c.name)}</button>`).join('')}<button class="chip" data-newcat="${k}">${icon('add')}</button></div>`).join('')}
      </div>

      <h2 class="h2">通知</h2>
      <div class="card stack" id="ntf"></div>

      <h2 class="h2">書き出し<small>この端末に保存します</small></h2>
      <div class="card"><div class="list-item"><div class="grow">記入をCSVで保存<small>日付・種類・カテゴリ・メモ・金額・口座やカード。Excel や Numbers で開けます。どこにも送りません</small></div><button class="btn text" id="csv">保存する</button></div></div>

      <h2 class="h2">はじめの動画</h2>
      <div class="card"><div class="list-item"><div class="grow">最初に開いたときの動画<small>約8秒。見終わるとこの画面に戻ります</small></div><button class="btn text" id="intro">最初から見る</button></div></div>

      <h2 class="h2">アカウント</h2>
      <div class="card stack">
        <div class="row"><span>表示名</span><b>${esc(store.me?.display_name || '')}</b></div>
        <div class="row"><span>フレンドコード</span><span class="num">${esc(store.me?.friend_code || '')}</span></div>
        ${store.mode === 'demo'
          ? `<p class="muted">いまはデモです（この端末の中だけに保存されます）。本番の Supabase には接続していません。</p><button class="btn danger" id="reset">デモのデータを最初に戻す</button>`
          : `<button class="btn tonal" id="conn">Supabase の接続先</button><button class="btn danger" id="out">ログアウト</button>`}
      </div>

      <h2 class="h2">安全</h2>
      <div class="card stack">
        <div class="row"><span>名前とメモ</span><b>${store.mode === 'demo' ? '本番では端末で暗号化' : store.keyState ? 'この端末では読めません' : '端末で暗号化しています'}</b></div>
        <p class="muted">口座・カード・カテゴリ・固定費・積み立ての名前とメモは、送る前にこの端末で暗号化します。鍵はこの端末の中だけにあり、サーバーには届きません。相手にも見えるもの（共同の支出・旅行の積み立て）は、二人だけが読める鍵でも包みます。金額と日付は、計算と確認のために暗号化していません。</p>
        ${store.mode === 'demo' ? '' : `${store.keyState ? '<button class="btn" id="keys">回復コードを入れる</button>' : ''}
        ${store.partner ? `<div id="pairCheck"></div>` : ''}
        <button class="btn tonal" id="pkAdd">この端末のパスキーを追加</button>
        <p class="muted">スマホとパソコンなど、使う端末ごとに追加すると、次から指紋や顔でログインできます。</p>`}
      </div>`;
    root.insertAdjacentHTML('beforeend', '<div class="savebar" id="saveBar" role="status" hidden></div>');
    bind();
    notifyCard(root.querySelector('#ntf'), stage);
    bar();
  };

  const bind = () => {
    root.querySelector('#addAcc').onclick = () => accSheet(null, 'bank');
    root.querySelectorAll('[data-addw]').forEach(b => b.onclick = () => accSheet(null, b.dataset.addw));
    root.querySelector('#addCard').onclick = () => cardSheet();
    root.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => accSheet(byId('accounts', b.dataset.acc)));
    root.querySelectorAll('[data-card]').forEach(b => b.onclick = () => cardSheet(byId('cards', b.dataset.card)));
    root.querySelectorAll('[data-rec]').forEach(b => b.onclick = () => recSheet(byId('recurrings', b.dataset.rec)));
    root.querySelector('#addRec').onclick = () => recSheet();
    root.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => catSheet(byId('categories', b.dataset.cat)));
    root.querySelectorAll('[data-newcat]').forEach(b => b.onclick = () => catSheet(null, b.dataset.newcat));
    const sv = root.querySelector('#saving');
    sv.addEventListener('input', () => stage({ saving_plan: num(sv.value) }, false));
    root.querySelectorAll('[data-deduct]').forEach(c => c.onchange = () => stage({ deduct: { ...store.settings.deduct, [c.dataset.deduct]: c.checked } }, false));
    root.querySelectorAll('[data-ucat]').forEach(b => b.onclick = () => {
      const all = store.data.categories.filter(c => c.kind === 'spend').map(c => c.id);
      const cur = new Set(store.settings.deduct?.usual_cats || all);
      cur.has(b.dataset.ucat) ? cur.delete(b.dataset.ucat) : cur.add(b.dataset.ucat);
      b.setAttribute('aria-pressed', String(cur.has(b.dataset.ucat)));
      stage({ deduct: { ...store.settings.deduct, usual_cats: all.every(id => cur.has(id)) ? null : [...cur] } }, false);
    });
    onSeg(root, 'view', v => stage({ spend_view: v }));
    onSeg(root, 'pick', v => stage({ pick_mode: v }));
    root.querySelector('#calAmt').onchange = e => stage({ cal_amount: e.target.checked }, false);
    root.querySelector('#quickT').onchange = e => stage({ quick_text: e.target.checked }, false);
    root.querySelector('#csv')?.addEventListener('click', exportCsv);
    root.querySelector('#intro')?.addEventListener('click', () => playIntro({ names: pairNames() }));
    root.querySelector('#reset')?.addEventListener('click', () => { if (confirm('デモのデータを最初の状態に戻します。よろしいですか？')) { store.resetDemo(); snack('デモのデータを戻しました。'); } });
    root.querySelector('#pkAdd')?.addEventListener('click', once(async () => { try { await store.registerPasskey(); snack('この端末のパスキーを追加しました。'); } catch (e) { snack(e.message); } }));
    root.querySelector('#keys')?.addEventListener('click', async () => (await import('./keys.js')).keySheet());
    pairCheck(root.querySelector('#pairCheck'));
    root.querySelector('#out')?.addEventListener('click', once(async () => { await store.signOut(); location.hash = '#/login'; }));
    root.querySelector('#conn')?.addEventListener('click', () => connSheet());
  };

  draw();
  const off = store.onChange(draw);
  const warn = e => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } };
  addEventListener('beforeunload', warn);
  return () => {
    off(); removeEventListener('beforeunload', warn);
    if (!dirty()) return;
    // ほかの画面へ移るとき、保存していない変更があれば聞く
    if (confirm('設定に保存していない変更があります。保存しますか？\n（「キャンセル」で変更を取り消します）')) save();
    else store.settings = structuredClone(saved);
  };
}

/* ---------- 口座（銀行）と、現金・電子マネー・交通系IC ---------- */
const WALLET_KINDS = {
  cash: { label: '現金', name: '現金', ph: '例: 財布', color: '#B88A3B' },
  emoney: { label: '電子マネー', name: '', ph: '例: PayPay', color: '#BF0000' },
  transit: { label: '交通系IC', name: '', ph: '例: Suica', color: '#1A7F4B' },
};
const WALLET_ICON = { cash: 'payments', emoney: 'smartphone', transit: 'train' };

function accSheet(a, newKind) {
  const isNew = !a;
  const kind = a?.kind || newKind || 'bank', bank = kind === 'bank', W = WALLET_KINDS[kind];
  a = a || { name: W?.name || '', institution: '', kind, color: W?.color || COLORS[0], opening_balance: 0, opening_date: today() };
  const what = bank ? '銀行口座' : W.label;
  sheet(isNew ? `${what}を追加` : `${what}を編集`, `
    ${bank ? `<label class="field"><span>金融機関名（同じ名前の口座とカードがまとめて表示されます）</span><input class="input" id="inst" value="${esc(a.institution)}" placeholder="例: ゆうちょ銀行" maxlength="30"></label>` : ''}
    <label class="field"><span>${bank ? '呼び名' : kind === 'cash' ? '呼び名' : 'サービス名'}</span><input class="input" id="name" value="${esc(a.name)}" placeholder="${bank ? '例: ゆうちょ 通常貯金' : W.ph}" maxlength="30"></label>
    <div class="grid2">
      <label class="field"><span>いまの残高</span><input class="input" id="bal" inputmode="numeric" value="${fmt(a.opening_balance)}"></label>
      <label class="field"><span>その残高の日付</span><input class="input" id="od" type="date" value="${a.opening_date}"></label>
    </div>
    <div class="field"><span>色</span>${swatches(a.color)}</div>
    <p class="muted">${bank ? '口座番号・支店名は入力しません。' : kind === 'cash' ? '財布に入っている額を入れます。' : 'アプリに出ている残高を入れます。ID や電話番号は入力しません。'}</p>
    <div class="row">${isNew ? '<span></span>' : '<button class="btn danger" id="del">削除</button>'}<button class="btn" id="ok">保存</button></div>`,
  (dlg, close) => {
    dlg.querySelector('#ok').onclick = once(async () => {
      const row = { kind, institution: bank ? dlg.querySelector('#inst').value.trim() : '', name: dlg.querySelector('#name').value.trim(),
                    opening_balance: num(dlg.querySelector('#bal').value), opening_date: dlg.querySelector('#od').value || today(),
                    color: dlg.querySelector('input[name=color]:checked')?.value || COLORS[0] };
      if (!row.name) { snack(bank || kind === 'cash' ? '呼び名を入力してください。' : 'サービス名を入力してください。'); return; }
      try { isNew ? await store.add('accounts', { ...row, sort: 0, archived: false }) : await store.put('accounts', a.id, row); close(); snack(`${row.name}を保存しました。`); } catch (e) { snack(e.message); }
    });
    dlg.querySelector('#del')?.addEventListener('click', once(async () => {
      const used = store.data.txs.some(t => [t.account_id, t.to_account_id].includes(a.id)) || store.data.cards.some(c => c.account_id === a.id);
      try {
        if (used) { await store.put('accounts', a.id, { archived: true }); snack('記入やカードで使われているので、非表示にしました。'); }
        else { await store.del('accounts', a.id); snack('削除しました。'); }
        close();
      } catch (e) { snack(e.message); }
    }));
  });
}

/* ---------- カード ---------- */
function cardSheet(c) {
  const isNew = !c;
  const accs = store.data.accounts.filter(a => !a.archived && a.kind === 'bank');
  c = c || { name: '', institution: '', kind: 'credit', account_id: accs[0]?.id, closing_day: 0, pay_day: 27, pay_month_offset: 1, color: COLORS[0] };
  const dayOpts = (cur, withEnd) => (withEnd ? '<option value="0">月末</option>' : '') + Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${+cur === i + 1 ? 'selected' : ''}>${i + 1}日</option>`).join('');
  sheet(isNew ? 'カードを追加' : 'カードを編集', `
    ${seg('kind', [['credit', 'クレジット'], ['debit', 'デビット']], c.kind)}
    <label class="field"><span>金融機関名</span><input class="input" id="inst" value="${esc(c.institution)}" placeholder="例: ゆうちょ銀行" maxlength="30"></label>
    <label class="field"><span>カードの呼び名</span><input class="input" id="name" value="${esc(c.name)}" placeholder="例: JP BANK カード" maxlength="30"></label>
    <label class="field"><span id="accLabel">${c.kind === 'credit' ? '引き落とし口座' : 'お金が減る口座'}</span>
      <select class="input" id="acc">${accs.map(a => `<option value="${a.id}" ${a.id === c.account_id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
    <div class="grid2" id="creditOnly" ${c.kind === 'debit' ? 'hidden' : ''}>
      <label class="field"><span>締め日</span><select class="input" id="close">${dayOpts(c.closing_day, true).replace(`value="${c.closing_day || 0}"`, `value="${c.closing_day || 0}" selected`)}</select></label>
      <label class="field"><span>引き落とし日</span><select class="input" id="pay">${dayOpts(c.pay_day)}</select></label>
      <label class="field" style="grid-column:1/-1"><span>引き落としの月</span><select class="input" id="off"><option value="1" ${c.pay_month_offset !== 2 ? 'selected' : ''}>締めた翌月</option><option value="2" ${c.pay_month_offset === 2 ? 'selected' : ''}>締めた翌々月</option></select></label>
    </div>
    <div class="field"><span>色</span>${swatches(c.color)}</div>
    <p class="muted">カード番号・有効期限・セキュリティコードは入力しません。</p>
    <div class="row">${isNew ? '<span></span>' : '<button class="btn danger" id="del">削除</button>'}<button class="btn" id="ok">保存</button></div>`,
  (dlg, close) => {
    let kind = c.kind;
    onSeg(dlg, 'kind', v => { kind = v; dlg.querySelector('#creditOnly').hidden = v === 'debit'; dlg.querySelector('#accLabel').textContent = v === 'credit' ? '引き落とし口座' : 'お金が減る口座'; });
    dlg.querySelector('#acc').onchange = e => { const inst = dlg.querySelector('#inst'); if (!inst.value) inst.value = byId('accounts', e.target.value)?.institution || ''; };
    dlg.querySelector('#ok').onclick = once(async () => {
      const row = { kind, institution: dlg.querySelector('#inst').value.trim(), name: dlg.querySelector('#name').value.trim(), account_id: dlg.querySelector('#acc').value,
                    closing_day: kind === 'credit' ? +dlg.querySelector('#close').value : null, pay_day: kind === 'credit' ? +dlg.querySelector('#pay').value : null,
                    pay_month_offset: +dlg.querySelector('#off').value, color: dlg.querySelector('input[name=color]:checked')?.value || COLORS[0] };
      if (!row.name || !row.account_id) { snack('呼び名と口座を入力してください。'); return; }
      try { isNew ? await store.add('cards', { ...row, sort: 0, archived: false }) : await store.put('cards', c.id, row); close(); snack(`${row.name}を保存しました。`); } catch (e) { snack(e.message); }
    });
    dlg.querySelector('#del')?.addEventListener('click', once(async () => {
      try {
        if (store.data.txs.some(t => t.card_id === c.id)) { await store.put('cards', c.id, { archived: true }); snack('記入で使われているので、非表示にしました。'); }
        else { await store.del('cards', c.id); snack('削除しました。'); }
        close();
      } catch (e) { snack(e.message); }
    }));
  });
}

/* ---------- 繰り返し ---------- */
const varHelp = v => v
  ? 'その日になったら、記入タブと通知で今月の額を聞きます。それまでは目安の額で、予定と残高の見込みに入れます。'
  : 'その日になったら、この額で自動で記入します。';
function recSheet(r) {
  const isNew = !r;
  r = r || { kind: 'spend', name: '', amount: '', freq: 'monthly', month: null, day: 27, category_id: null, account_id: null, card_id: null, active: true, variable: false };
  const via = r.card_id ? 'c:' + r.card_id : r.account_id ? 'a:' + r.account_id : '';
  const opts = kind => kind === 'income'
    ? store.data.accounts.filter(a => !a.archived).map(a => `<option value="a:${a.id}" ${via === 'a:' + a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')
    : [...store.data.cards.filter(c => !c.archived).map(c => `<option value="c:${c.id}" ${via === 'c:' + c.id ? 'selected' : ''}>${esc(c.name)}</option>`),
       ...store.data.accounts.filter(a => !a.archived).map(a => `<option value="a:${a.id}" ${via === 'a:' + a.id ? 'selected' : ''}>${esc(a.name)}（口座から）</option>`)].join('');
  const catOpts = kind => store.data.categories.filter(c => c.kind === kind && !c.archived).map(c => `<option value="${c.id}" ${c.id === r.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  sheet(isNew ? '繰り返しを追加' : '繰り返しを編集', `
    ${seg('kind', [['spend', '支出（固定費・サブスク）'], ['income', '収入（給料など）']], r.kind)}
    <label class="field"><span>名前</span><input class="input" id="name" value="${esc(r.name)}" maxlength="30" placeholder="例: 家賃"></label>
    <div class="field"><span>金額は</span>${seg('var', [['fixed', '毎月同じ'], ['var', '多少変わる']], r.variable ? 'var' : 'fixed')}</div>
    <label class="field"><span id="amtL">${r.variable ? '金額の目安' : '金額'}</span><input class="input" id="amt" inputmode="numeric" value="${r.amount ? fmt(r.amount) : ''}"></label>
    <p class="muted" id="varHelp">${varHelp(r.variable)}</p>
    <div class="field"><span>くり返し</span>${seg('freq', [['monthly', '毎月'], ['yearly', '毎年']], r.freq || 'monthly')}</div>
    <div class="grid2">
      <label class="field" id="monthF" ${r.freq === 'yearly' ? '' : 'hidden'}><span>月</span><select class="input" id="month">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${+r.month === i + 1 ? 'selected' : ''}>${i + 1}月</option>`).join('')}</select></label>
      <label class="field"><span>日</span><input class="input" id="day" type="number" min="1" max="31" value="${r.day}"></label>
    </div>
    <label class="field"><span>カテゴリ</span><select class="input" id="cat">${catOpts(r.kind)}</select></label>
    <label class="field"><span id="viaL">${r.kind === 'income' ? '入金先' : '払い方'}</span><select class="input" id="via">${opts(r.kind)}</select></label>
    <p class="muted">毎年のものは、決めた月だけ残高の見込みに入ります。</p>
    ${!isNew && (r.skips || []).some(k => k >= today().slice(0, 7)) ? `<div class="field"><span>なしにした月</span><div class="chips">${r.skips.filter(k => k >= today().slice(0, 7)).map(k => `<button type="button" class="chip" data-unskip="${k}">${+k.slice(0, 4)}年${+k.slice(5)}月を戻す</button>`).join('')}</div></div>` : ''}
    ${!isNew && r.active === false ? '<p class="muted">この繰り返しは止めています。保存すると再開します。</p>' : ''}
    <div class="row">${isNew ? '<span></span>' : '<button class="btn danger" id="del">削除</button>'}<button class="btn" id="ok">保存</button></div>`,
  (dlg, close) => {
    let kind = r.kind, freq = r.freq || 'monthly', variable = !!r.variable;
    onSeg(dlg, 'var', v => { variable = v === 'var'; dlg.querySelector('#amtL').textContent = variable ? '金額の目安' : '金額'; dlg.querySelector('#varHelp').textContent = varHelp(variable); });
    onSeg(dlg, 'freq', v => { freq = v; dlg.querySelector('#monthF').hidden = v !== 'yearly'; });
    onSeg(dlg, 'kind', v => { kind = v; if (isNew) { variable = v === 'income'; dlg.querySelectorAll('[data-seg=var] [data-v]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === (variable ? 'var' : 'fixed')))); dlg.querySelector('#amtL').textContent = variable ? '金額の目安' : '金額'; dlg.querySelector('#varHelp').textContent = varHelp(variable); } dlg.querySelector('#via').innerHTML = opts(v); dlg.querySelector('#cat').innerHTML = catOpts(v); dlg.querySelector('#viaL').textContent = v === 'income' ? '入金先' : '払い方'; });
    dlg.querySelector('#ok').onclick = once(async () => {
      const [t, id] = (dlg.querySelector('#via').value || ':').split(':');
      const row = { kind, name: dlg.querySelector('#name').value.trim(), amount: num(dlg.querySelector('#amt').value), freq, month: freq === 'yearly' ? +dlg.querySelector('#month').value : null, day: Math.min(31, Math.max(1, num(dlg.querySelector('#day').value))),
                    category_id: dlg.querySelector('#cat').value || null, account_id: t === 'a' ? id : null, card_id: t === 'c' ? id : null, active: true, variable };
      if (!row.name || !row.amount || !id) { snack('名前・金額・払い方を入力してください。'); return; }
      try { isNew ? await store.add('recurrings', row) : await store.put('recurrings', r.id, row); close(); snack(`${row.name}を保存しました。`); store._afterLoad?.(); } catch (e) { snack(e.message); }
    });
    dlg.querySelector('#del')?.addEventListener('click', once(async () => {
      // 確定していない予定（額を聞いている途中のものも）を先に消す。確定した記入は残す
      for (const x of store.data.txs.filter(x => x.recurring_id === r.id && x.planned)) await store.del('txs', x.id);
      await store.del('recurrings', r.id); close(); store._afterLoad?.();
    }));
    dlg.querySelectorAll('[data-unskip]').forEach(b => b.onclick = once(async () => {
      try { await setSkip(byId('recurrings', r.id), b.dataset.unskip, false); b.remove(); snack(`${+b.dataset.unskip.slice(5)}月の${r.name}を戻しました。`); store._afterLoad?.(); } catch (e) { snack(e.message); }
    }));
  });
}

/* ---------- カテゴリ ---------- */
function catSheet(c, kind) {
  const isNew = !c;
  c = c || { kind, name: '', color: COLORS[10], sort: 99 };
  sheet(isNew ? 'カテゴリを追加' : 'カテゴリを編集', `
    <label class="field"><span>名前</span><input class="input" id="name" value="${esc(c.name)}" maxlength="16"></label>
    <div class="field"><span>アイコン</span>${iconPicker(catIcon(c))}</div>
    <div class="field"><span>色</span>${swatches(c.color)}</div>
    ${c.kind === 'spend' ? `<label class="field"><span>月の上限（なくてもよい）</span><input class="input" id="limit" inputmode="numeric" autocomplete="off" value="${c.monthly_limit ? fmt(c.monthly_limit) : ''}" placeholder="例：40,000"><small class="muted">出費の画面に、今月あといくら使えるかを出します。8割を超えると色で知らせます</small></label>` : ''}
    <div class="row">${isNew ? '<span></span>' : '<button class="btn danger" id="del">非表示にする</button>'}<button class="btn" id="ok">保存</button></div>`,
  (dlg, close) => {
    dlg.querySelector('#ok').onclick = once(async () => {
      const row = { name: dlg.querySelector('#name').value.trim(), color: dlg.querySelector('input[name=color]:checked')?.value || c.color,
                    icon: dlg.querySelector('input[name=icon]:checked')?.value || null };
      if (!row.name) return;
      const lim = dlg.querySelector('#limit');
      if (lim && (num(lim.value) || null) !== (c.monthly_limit || null)) row.monthly_limit = num(lim.value) || null;   // 変えたときだけ送る
      isNew ? await store.add('categories', { ...row, kind: c.kind, sort: 99, archived: false }) : await store.put('categories', c.id, row); close(); snack(`${row.name}を保存しました。`);
    });
    dlg.querySelector('#del')?.addEventListener('click', once(async () => { await store.put('categories', c.id, { archived: true }); close(); }));
  });
}

/* ---------- Supabase の接続先（本番のみ） ---------- */
function connSheet(after) {
  const cfg = getSupabaseConfig();
  sheet('Supabase の接続先', `
    <p class="muted">URL と anon キーは公開してよい値です。読み書きできる範囲は Supabase 側の RLS で決まります。</p>
    <label class="field"><span>Project URL</span><input class="input" id="url" value="${esc(cfg.url)}" placeholder="https://xxxx.supabase.co"></label>
    <label class="field"><span>anon key</span><input class="input" id="key" value="${esc(cfg.anonKey)}"></label>
    <label class="field"><span>通知の公開鍵（VAPID）</span><input class="input mono" id="vapid" value="${esc(cfg.vapid)}" placeholder="B で始まる長い文字列"></label>
    <button class="btn" id="ok">保存して接続</button>`, (dlg, close) => {
    dlg.querySelector('#ok').onclick = () => { setSupabaseConfig({ url: dlg.querySelector('#url').value.trim(), anonKey: dlg.querySelector('#key').value.trim(), vapid: dlg.querySelector('#vapid').value.trim() }); close(); location.hash = '#/login'; location.reload(); };
  });
}
function drawConnect(root) {
  root.innerHTML = `<div class="card stack" style="margin-top:24px"><p>まず Supabase の接続先を設定してください。</p><button class="btn" id="c">接続先を入力</button></div>`;
  root.querySelector('#c').onclick = () => connSheet();
}

/* ---------- 通知（PWA） ---------- */
async function notifyCard(el, stage) {
  const P = prefs(), st = await deviceState(), up = plan().slice(0, 5);
  const fmtAt = d => `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:00`;
  const NAME = { short7: '残高不足（1週間前）', short3: '残高不足（3日前）', short1: '残高不足（前日）', short0: '残高不足（当日）', payday: '給料日', card: 'カードの引き落とし', yearly: '年払い', datelow: 'デート予算の残りわずか', forgot: '記入わすれ', monthly: '月のまとめ' };
  const device = st.why === 'install'
    ? `<div class="banner" style="margin:0"><div><b>iPhone・iPad で通知を受け取るには</b><br>Safari の共有ボタン（□↑）から「ホーム画面に追加」を押し、ホーム画面のアイコンから開いてください。そのあと、ここで「この端末で受け取る」を押します。</div></div>`
    : st.why === 'unsupported' ? '<p class="muted">このブラウザは通知に対応していません。</p>'
    : st.why === 'denied' ? '<p class="muted">この端末では通知が止められています。端末の設定の「通知」から、このアプリを許可してください。</p>'
    : `<div class="row"><span>この端末</span><b>${st.ok ? '受け取る' : '受け取らない'}</b></div>
       <div class="row" style="justify-content:flex-end;gap:6px">${st.ok ? '<button class="btn text" id="nTest">テスト通知</button><button class="btn text" id="nOff">この端末では受け取らない</button>' : '<button class="btn" id="nOn">この端末で受け取る</button>'}</div>`;
  el.innerHTML = `
    <label class="switch">通知を使う<input type="checkbox" id="nUse" ${P.on ? 'checked' : ''}></label>
    ${P.on ? `${device}
    <span class="label">通知の量</span>
    ${seg('nLv', [['few', '少なめ'], ['mid', 'ふつう'], ['many', '多め']], P.level)}
    ${P.level === 'custom' ? '<p class="muted">下で個別に選んでいます。量を選び直すと、その量のおすすめに戻ります。</p>' : ''}
    <div class="ntf-kinds">${KINDS.map(x => `<label class="switch small"><span>${x.name}<small>${x.when}</small></span><input type="checkbox" data-nk="${x.k}" ${P.kinds[x.k] ? 'checked' : ''}></label>`).join('')}</div>
    <div class="row"><span>ロック画面の文</span><b>金額を出さない</b></div>
    <p class="muted">通知には「残高が足りない口座があります」のように種類だけを書き、金額・口座名・メモは載せません。通知を運ぶ Apple や Google にも、金額は届きません。</p>
    <span class="label">これからの通知${store.mode === 'demo' ? '（デモでは送りません）' : ''}</span>
    <div class="ntf-up">${up.length ? up.map(x => `<div><span class="num">${fmtAt(x.at)}</span><span>${NAME[x.kind] || x.kind}</span><small>${esc(x.why || '')}</small></div>`).join('') : '<p class="muted">いまのところ、ありません。</p>'}</div>`
    : '<p class="muted">残高が足りなくなりそうなときや給料日などに、スマホやパソコンへ知らせます。</p>'}`;
  el.querySelector('#nUse').onchange = e => stage({ notify: { ...(store.settings.notify || {}), on: e.target.checked } });
  onSeg(el, 'nLv', v => stage({ notify: { ...(store.settings.notify || {}), level: v, kinds: {} } }));
  el.querySelectorAll('[data-nk]').forEach(c => c.onchange = () => stage({ notify: { ...(store.settings.notify || {}), level: 'custom', kinds: { ...prefs().kinds, [c.dataset.nk]: c.checked } } }));
  el.querySelector('#nOn')?.addEventListener('click', once(async () => { try { await subscribe(); snack('この端末で通知を受け取ります。'); notifyCard(el, stage); } catch (e) { snack(e.message); } }));
  el.querySelector('#nOff')?.addEventListener('click', once(async () => { await unsubscribe(); snack('この端末では受け取りません。'); notifyCard(el, stage); }));
  el.querySelector('#nTest')?.addEventListener('click', () => testLocal().catch(e => snack(e.message)));
}

/* ---------- 二人の鍵の確認（本番のみ） ---------- */
async function pairCheck(el) {
  if (!el || store.mode === 'demo') return;
  const her = store.partner.profile, name = esc(her.display_name);
  if (store.partnerKeyChanged) {
    el.innerHTML = `<div class="banner warn" role="alert" style="margin:0"><div><b>${name}さんの鍵が変わりました。</b><br>
      ${name}さんが新しい端末で鍵を作り直した場合は問題ありません。心当たりがない場合は、サーバー側で差しかえられた可能性があります。
      変わった理由を${name}さんに直接（会って・電話で）確かめるまで、新しい鍵は使いません。そのあいだに書いた共同の名前とメモは、${name}さんの画面では🔒になります。</div></div>
      <button class="btn tonal" id="trustKey">確かめたので、新しい鍵を使う</button>`;
    el.querySelector('#trustKey').onclick = once(async () => { if (confirm(`${her.display_name}さんに直接確かめましたか？`)) { await store.trustPartnerKey(); snack('新しい鍵を使います。'); } });
    return;
  }
  // 自分の公開鍵は、サーバーの値ではなく、この端末に置いた値で計算する（サーバーで差しかえられても、コードが合わなくなって気づける）
  const { pairCode, localPub } = await import('../crypto.js');
  const mine = await localPub(store.me.id);
  if (!mine || !her.public_key) { el.innerHTML = `<p class="muted">${name}さんが鍵を作ると、共同の支出や旅行の積み立ての名前・メモが、${name}さんにも読めるようになります。</p>`; return; }
  el.innerHTML = `<div class="row"><span>二人の確認コード</span><b class="num">${esc(await pairCode(mine, her.public_key))}</b></div>
    <p class="muted">${name}さんの画面のコードと同じなら、二人の間に誰も入っていません。一度、並べて確かめてください。</p>`;
}

/** 記入を CSV にして、この端末に保存する（外には送らない）。口座番号などはもともと持っていない */
function exportCsv() {
  const KIND = { spend: '支出', income: '収入', move: '移動' };
  const cell = v => { const x = String(v ?? ''); return /[",\n\r]/.test(x) || /^[=+\-@\t]/.test(x) ? `"${(/^[=+\-@\t]/.test(x) ? "'" : '') + x.replace(/"/g, '""')}"` : x; };   // 表計算の式として動かないように
  const via = t => t.kind === 'spend' || t.card_id ? (viaName(t)?.name || '') : (byId('accounts', t.account_id)?.name || '');
  const rows = [...store.data.txs].sort((a, b) => a.date.localeCompare(b.date)).map(t => [
    t.date, KIND[t.kind] || t.kind, byId('categories', t.category_id)?.name || '', t.memo || '', Math.round(+t.amount),
    via(t), t.to_account_id ? (byId('accounts', t.to_account_id)?.name || '') : '', t.fee || '', t.planned ? '予定' : '', t.joint ? '共同' : '']);
  const csv = '\uFEFF' + [['日付', '種類', 'カテゴリ', 'メモ', '金額', '口座・カード', '移動先', '手数料', '予定', '共同'], ...rows].map(r => r.map(cell).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `scrum-wallet-${today()}.csv`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  snack(`${rows.length}件をCSVで保存しました。`);
}

/** 繰り返しの支出を「年にするといくら」で並べる（見直し用）。止めているものは入れない */
function yearlyTable(recs) {
  const rows = recs.filter(r => r.kind === 'spend' && r.active !== false).map(r => ({ r, y: +r.amount * (r.freq === 'yearly' ? 1 : 12) })).sort((a, b) => b.y - a.y);
  if (!rows.length) return '';
  const total = rows.reduce((s, x) => s + x.y, 0), max = rows[0].y;
  return `<details class="card yearly"><summary><span>年にすると</span><span class="num">${yen(total)}</span><span class="muted">月あたり ${yen(Math.round(total / 12))}</span></summary>
    <p class="muted" style="margin:4px 0 8px">繰り返しの支出を、1年分の額が大きい順に並べています。やめるものを考えるときに。</p>
    ${rows.map(({ r, y }) => `<div class="yr"><span class="nm">${esc(r.name)}<small>${r.freq === 'yearly' ? '年1回' : `月 ${fmt(r.amount)}`}</small></span>
      <span class="tr" aria-hidden="true"><b style="width:${y / max * 100}%"></b></span><span class="num">${fmt(y)}</span><span class="num muted">${Math.round(y / total * 100)}%</span></div>`).join('')}
  </details>`;
}
