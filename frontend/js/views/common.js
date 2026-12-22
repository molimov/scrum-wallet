/** common.js — 複数の画面で使う部品（通帳の行・取引の詳細シート） */
import { store } from '../store.js';
import { esc, fmt, yen, md, wd, sheet, snack, today, num } from '../ui.js';
import { byId, viaOf, accountName, cardCycle, shortfalls, whenLabel, balances } from '../money.js';

/** 引き落とし前の残高不足の警告（7日前から当日まで） */
export const warnHtml = () => shortfalls().map(s => `<div class="banner warn" role="alert">
  <div><b>${whenLabel(s.days)}（${md(s.date)}）${esc(s.a.name)}が ${yen(s.short)} 足りません</b><br><span>${esc(s.label)}の時点で、残高がマイナスになる見込みです。</span></div></div>`).join('');

/** 残高合わせ：通帳やアプリに出ている額を入れて、記録との差を「調整」として残す */
export function reconcileSheet(accountId) {
  const a = byId('accounts', accountId), rec = balances().get(accountId) || 0;
  const last = (store.data.balance_checks || []).filter(c => c.account_id === accountId).sort((x, y) => y.date.localeCompare(x.date))[0];
  sheet(`${a.name}の残高を合わせる`, `
    <label class="field"><span>いま通帳・アプリに出ている残高</span><input class="input big-in" id="act" inputmode="numeric" autocomplete="off" placeholder="${fmt(rec)}"></label>
    <div class="recon"><div><span>記録の残高</span><span class="num">${fmt(rec)}</span></div><div class="d"><span>差</span><span class="num" id="diff">—</span></div></div>
    <div class="field"><span>差のわけ（わかれば）</span><div class="chips" id="why">${['記入漏れ', '利息・ポイント', '手数料', 'わからない'].map(r => `<button type="button" class="chip" data-r="${r}" aria-pressed="false">${r}</button>`).join('')}</div></div>
    <p class="muted">差は「調整」として今日の日付で残し、残高をそろえます。${last ? `前回合わせた日：${md(last.date)}` : ''}</p>
    <div class="row"><span></span><button class="btn" id="ok">この額にそろえる</button></div>`,
  (dlg, close) => {
    let reason = '';
    const inp = dlg.querySelector('#act'), out = dlg.querySelector('#diff');
    inp.oninput = () => { const v = num(inp.value); inp.value = inp.value ? fmt(v) : ''; const d = v - rec; out.textContent = inp.value ? (d > 0 ? '+' : d < 0 ? '−' : '') + fmt(Math.abs(d)) : '—'; out.className = 'num ' + (d < 0 ? 'neg' : d > 0 ? 'pos' : ''); };
    dlg.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { reason = b.dataset.r; dlg.querySelectorAll('[data-r]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
    dlg.querySelector('#ok').onclick = async () => {
      if (!inp.value) { snack('残高を入力してください。'); inp.focus(); return; }
      const actual = num(inp.value), diff = actual - rec;
      if (!diff) { snack('記録と合っています。'); close(); return; }
      try { await store.add('balance_checks', { account_id: accountId, date: today(), actual, diff, reason }); close(); snack(`${a.name}を ${yen(actual)} にそろえました。`); } catch (e) { snack(e.message); }
    };
    setTimeout(() => inp.focus(), 50);
  });
}

export function txRow(t, clickable = false) {
  const cat = byId('categories', t.category_id);
  let main, sub, sign = '−', cls = '';
  if (t.kind === 'spend') { main = t.memo || cat?.name || '支出'; sub = viaOf(t).name; }
  if (t.kind === 'income') { main = t.memo || cat?.name || '収入'; sub = accountName(t.account_id); sign = '+'; cls = 'inc'; }
  if (t.kind === 'move') { main = t.memo || '移動'; sub = `${accountName(t.account_id)} → ${accountName(t.to_account_id)}${t.fee ? `・手数料 ${fmt(t.fee)}` : ''}`; sign = ''; }
  return `<div class="r ${t.planned ? 'plan' : ''} ${cls}" ${clickable ? `role="button" tabindex="0" data-tx="${t.id}"` : ''}>
    <span class="d">${md(t.date)}<br>${wd(t.date)}</span>
    <span class="m">${cat ? `<i class="dot" style="--c:${cat.color}"></i>` : ''}${esc(main)}${t.planned ? '<span class="tag plan">予定</span>' : ''}${t.joint ? '<span class="tag">共同</span>' : ''}<small>${esc(sub)}</small></span>
    <span class="a">${sign}${fmt(t.amount)}</span></div>`;
}

export function txSheet(id) {
  const t = byId('txs', id); if (!t) return;
  const cat = byId('categories', t.category_id);
  const card = t.card_id && byId('cards', t.card_id);
  const due = card && card.kind === 'credit' ? cardCycle(card, t.date).due : null;
  sheet(t.memo || cat?.name || '記入', `
    <div class="big">${t.kind === 'income' ? '+' : t.kind === 'spend' ? '−' : ''}${yen(t.amount)}</div>
    <div class="card stack" style="margin:0">
      <div class="row"><span class="label">日付</span><span>${md(t.date)}（${wd(t.date)}）</span></div>
      ${cat ? `<div class="row"><span class="label">カテゴリ</span><span>${esc(cat.name)}</span></div>` : ''}
      ${t.kind === 'spend' ? `<div class="row"><span class="label">払い方</span><span>${esc(viaOf(t).name)}</span></div>` : ''}
      ${due ? `<div class="row"><span class="label">引き落とし</span><span>${md(due)}・${esc(accountName(card.account_id))}</span></div>` : ''}
      ${t.kind === 'move' ? `<div class="row"><span class="label">移動</span><span>${esc(accountName(t.account_id))} → ${esc(accountName(t.to_account_id))}</span></div>` : ''}
      ${t.pot_id ? `<div class="row"><span class="label">デート用のお金から</span><span>${esc(byId('pots', t.pot_id)?.name || '')}</span></div>` : ''}
      ${t.joint ? `<div class="row"><span class="label">共同財布</span><span>相手にも見えます</span></div>` : ''}
    </div>
    <div class="row">
      <button class="btn danger" id="del">削除</button>
      ${t.planned ? '<button class="btn" id="done">使った（確定にする）</button>' : ''}
    </div>`, (dlg, close) => {
    dlg.querySelector('#del').onclick = async () => {
      const copy = { ...t }; delete copy.id;
      await store.del('txs', t.id); close();
      snack('削除しました。', { label: '元に戻す', run: () => store.add('txs', copy) });
    };
    const d = dlg.querySelector('#done');
    if (d) d.onclick = async () => { await store.put('txs', t.id, { planned: false, date: t.date > today() ? today() : t.date }); close(); snack('確定にしました。'); };
  });
}
