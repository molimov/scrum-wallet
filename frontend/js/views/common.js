/** common.js — 複数の画面で使う部品（通帳の行・取引の詳細シート） */
import { store } from '../store.js';
import { esc, fmt, yen, md, wd, sheet, snack, today, num, once, sum } from '../ui.js';
import { byId, viaOf, accountName, cardCycle, shortfalls, whenLabel, balances, fromName } from '../money.js';
import { setSkip } from '../recur.js';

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
    dlg.querySelector('#ok').onclick = once(async () => {
      if (!inp.value) { snack('残高を入力してください。'); inp.focus(); return; }
      const actual = num(inp.value), diff = actual - rec;
      if (!diff) { snack('記録と合っています。'); close(); return; }
      try { await store.add('balance_checks', { account_id: accountId, date: today(), actual, diff, reason }); close(); snack(`${a.name}を ${yen(actual)} にそろえました。`); } catch (e) { snack(e.message); }
    });
    setTimeout(() => inp.focus(), 50);
  });
}

export function txRow(t, clickable = false) {
  const cat = byId('categories', t.category_id);
  let main, sub, sign = '−', cls = '';
  if (t.kind === 'spend') { main = t.memo || cat?.name || '支出'; sub = viaOf(t).name; }
  if (t.kind === 'income') { main = t.memo || cat?.name || '収入'; sub = accountName(t.account_id); sign = '+'; cls = 'inc'; }
  if (t.kind === 'move') { main = t.memo || '移動'; sub = `${fromName(t)} → ${accountName(t.to_account_id)}${t.card_id ? '・カードでチャージ' : ''}${t.fee ? `・手数料 ${fmt(t.fee)}` : ''}`; sign = ''; }
  return `<div class="r ${t.planned ? 'plan' : ''} ${cls}" ${clickable ? `role="button" tabindex="0" data-tx="${t.id}"` : ''}>
    <span class="d">${md(t.date)}<br>${wd(t.date)}</span>
    <span class="m">${cat ? `<i class="dot" style="--c:${cat.color}"></i>` : ''}${esc(main)}${t.planned ? '<span class="tag plan">予定</span>' : ''}${t.joint ? '<span class="tag">共同</span>' : ''}${t._pending ? '<span class="tag">未送信</span>' : ''}<small>${esc(sub)}</small></span>
    <span class="a">${sign}${fmt(t.amount)}</span></div>`;
}

export function txSheet(id) {
  const t = byId('txs', id); if (!t) return;
  const cat = byId('categories', t.category_id);
  const card = t.card_id && byId('cards', t.card_id);
  const due = card && card.kind === 'credit' ? cardCycle(card, t.date).due : null;
  const rec = t.planned && t.recurring_id ? byId('recurrings', t.recurring_id) : null;   // 繰り返しの予定（消しても作り直されないよう、月を「なし」にする）
  sheet(t.memo || cat?.name || '記入', `
    <div class="big">${t.kind === 'income' ? '+' : t.kind === 'spend' ? '−' : ''}${yen(t.amount)}</div>
    <div class="card stack" style="margin:0">
      <div class="row"><span class="label">日付</span><span>${md(t.date)}（${wd(t.date)}）</span></div>
      ${cat ? `<div class="row"><span class="label">カテゴリ</span><span>${esc(cat.name)}</span></div>` : ''}
      ${t.kind === 'spend' ? `<div class="row"><span class="label">払い方</span><span>${esc(viaOf(t).name)}</span></div>` : ''}
      ${due ? `<div class="row"><span class="label">引き落とし</span><span>${md(due)}・${esc(accountName(card.account_id))}</span></div>` : ''}
      ${t.kind === 'move' ? `<div class="row"><span class="label">${t.card_id ? 'チャージ' : '移動'}</span><span>${esc(fromName(t))} → ${esc(accountName(t.to_account_id))}</span></div>` : ''}
      ${t.pot_id ? `<div class="row"><span class="label">デート用のお金から</span><span>${esc(byId('pots', t.pot_id)?.name || '')}</span></div>` : ''}
      ${t.joint ? `<div class="row"><span class="label">共同財布</span><span>相手にも見えます</span></div>` : ''}
    </div>
    ${rec ? `<p class="muted">繰り返し「${esc(rec.name)}」の予定です。消すと、この月だけなしになります（設定で戻せます）。</p>` : ''}
    <div class="row">
      <button class="btn danger" id="del">${rec ? 'この月だけなし' : '削除'}</button>
      ${t.planned ? '<button class="btn" id="done">使った（確定にする）</button>' : ''}
    </div>
    ${rec ? '<button class="btn text block" id="stop">繰り返しごとやめる</button>' : ''}
    ${t.recurring_id ? '' : '<button class="btn text block" id="again">同じ内容で記入（日付は今日）</button>'}`, (dlg, close) => {
    dlg.querySelector('#again')?.addEventListener('click', () => {
      const p = t.kind === 'spend' ? { kind: 'spend', amount: +t.amount, cat: t.category_id, via: t.card_id ? `c:${t.card_id}` : `a:${t.account_id}`, memo: t.memo || '', joint: !!t.joint, pot: t.pot_id || null }
        : t.kind === 'income' ? { kind: 'income', amount: +t.amount, incCat: t.category_id, incAcc: t.account_id, memo: t.memo || '' }
        : { kind: 'move', amount: +t.amount, from: t.account_id || null, fromCard: t.card_id || null, to: t.to_account_id, fee: t.fee ? String(t.fee) : '', memo: t.memo || '' };
      sessionStorage.setItem('wallet.prefill', JSON.stringify(p));
      close();
      if (location.hash === '#/add') dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = '#/add';
    });
    dlg.querySelector('#del').onclick = once(async () => {
      const copy = { ...t };   // 同じ番号で戻すので、「元に戻す」を2回押しても1件
      if (rec) {
        const key = t.date.slice(0, 7);
        await setSkip(rec, key, true); await store.del('txs', t.id); close();
        snack(`${+key.slice(5)}月の${rec.name}は、なしにしました。`, { label: '元に戻す', run: async () => { await setSkip(byId('recurrings', rec.id), key, false); store._afterLoad?.(); } });
        return;
      }
      await store.del('txs', t.id); close();
      snack('削除しました。', { label: '元に戻す', run: () => store.add('txs', copy) });
    });
    dlg.querySelector('#stop')?.addEventListener('click', once(async () => {
      if (!confirm(`「${rec.name}」の繰り返しをやめますか？これから先の予定も消えます。`)) return;
      await store.put('recurrings', rec.id, { active: false }); close(); store._afterLoad?.();
      snack(`${rec.name}の繰り返しをやめました。設定の「繰り返し」から再開できます。`);
    }));
    const d = dlg.querySelector('#done');
    if (d) d.onclick = once(async () => { await store.put('txs', t.id, { planned: false, date: t.date > today() ? today() : t.date }); close(); snack('確定にしました。'); });
  });
}

/** 記入を探す：メモ・カテゴリ・払い方の名前・金額で、すべての記入から探す（新しい順、最大200件） */
export function searchSheet() {
  sheet('記入を探す', `
    <label class="field"><span>メモ・カテゴリ・口座やカードの名前・金額</span><input class="input" id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="例：スタバ、食費、1280"></label>
    <p class="label" id="qsum" role="status"></p>
    <div class="book" id="qres"></div>`, (dlg, close) => {
    const inp = dlg.querySelector('#q'), out = dlg.querySelector('#qres'), info = dlg.querySelector('#qsum');
    const norm = v => String(v || '').normalize('NFKC').toLowerCase();
    const text = t => norm([t.memo, byId('categories', t.category_id)?.name, t.kind === 'spend' ? viaOf(t).name : t.kind === 'move' ? fromName(t) : accountName(t.account_id), t.to_account_id && accountName(t.to_account_id)].join(' '));
    const run = () => {
      const q = norm(inp.value).trim();
      if (!q) { info.textContent = ''; out.innerHTML = ''; return; }
      const digits = q.replace(/[,¥円\s]/g, ''), isNum = /^\d+$/.test(digits);
      const words = q.split(/\s+/);
      const hit = store.data.txs.filter(t => (isNum && String(Math.round(+t.amount)).includes(digits)) || words.every(w => text(t).includes(w)))
        .sort((a, b) => b.date.localeCompare(a.date));
      const spend = sum(hit.filter(t => t.kind === 'spend' && !t.planned), t => +t.amount);
      info.textContent = hit.length ? `${hit.length}件${spend ? `・支出の合計 ${yen(spend)}` : ''}${hit.length > 200 ? '（新しい200件を表示）' : ''}` : '見つかりませんでした。ことばを短くするか、金額で探してみてください。';
      out.innerHTML = hit.slice(0, 200).map(t => txRow(t, true)).join('');
    };
    let timer; inp.oninput = () => { clearTimeout(timer); timer = setTimeout(run, 120); };
    out.onclick = e => { const r = e.target.closest('[data-tx]'); if (!r) return; close(); txSheet(r.dataset.tx); };
    out.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { const r = e.target.closest('[data-tx]'); if (r) { e.preventDefault(); close(); txSheet(r.dataset.tx); } } };
    setTimeout(() => inp.focus(), 50);
  });
}
