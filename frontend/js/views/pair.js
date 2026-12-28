/** pair.js — 共同財布（お付き合い申請 → 旅行の積み立て・普段のデート・これまでの共同の支出） */
import { store } from '../store.js';
import { esc, fmt, yen, sum, today, ym, md, wd, seg, onSeg, sheet, snack, icon, once } from '../ui.js';
import { potBalance, tripStatus, byId, accountName } from '../money.js';
import { txRow, txSheet } from './common.js';
import { play, picture, SCENES, sceneSrc } from '../bank.js';

const rolled = new Set();   // 同じ月の処理を二重に走らせない
let justIn = null;           // 積み立てた直後の { id, mine, hers }（貯金箱に金貨が落ちる動きを一度だけ出す）

export default function pair(root) {
  let tab = 'trip';
  const draw = () => {
    const ps = store.partnership, me = store.me;
    if (!ps) return drawRequest();
    if (ps.status === 'pending') return drawPending();
    rollover();
    root.innerHTML = `
      <div class="pad" style="padding-top:8px">${seg('tab', [['trip', '旅行など'], ['date', '普段のデート'], ['log', 'これまで']], tab)}</div>
      <div id="body"></div>
      <div class="pad" style="margin-top:24px"><button class="btn text" id="end">${esc(store.partner.profile.display_name)}さんとの共有をやめる</button></div>`;
    onSeg(root, 'tab', v => { tab = v; draw(); });
    root.querySelector('#end').onclick = once(async () => { if (confirm('共有をやめると、お互いの共同財布が見えなくなります。よろしいですか？')) { await store.endPartner(); snack('共有をやめました。'); } });
    const body = root.querySelector('#body');
    if (tab === 'trip') drawTrip(body);
    if (tab === 'date') drawDate(body);
    if (tab === 'log') drawLog(body);
  };

  /* ---------- 申請前 ---------- */
  function drawRequest() {
    root.innerHTML = `
      <div class="card stack" style="margin-top:12px">
        <b style="font-family:var(--display);font-size:17px">二人の財布をつくる</b>
        <p class="muted">相手にお付き合い申請を送り、承諾されると共同財布が使えるようになります。相手に見えるのは、共同のラベルを付けた支出と旅行などの積み立てだけです。口座の残高や普段の支出は見えません。</p>
        <span class="label">あなたのフレンドコード（相手に伝えてください）</span>
        <div class="code">${esc(store.me.friend_code)}</div>
        <label class="field"><span>相手のフレンドコード</span><input class="input" id="code" maxlength="12" autocapitalize="characters" autocomplete="off" placeholder="${store.mode === 'demo' ? 'デモでは MIDORI01' : ''}"></label>
        <button class="btn" id="find">相手を探す</button>
        <div id="found"></div>
      </div>`;
    root.querySelector('#find').onclick = once(async () => {
      try {
        const p = await store.findByCode(root.querySelector('#code').value);
        const box = root.querySelector('#found');
        if (!p) { box.innerHTML = '<p class="muted">見つかりませんでした。コードを確かめてください。</p>'; return; }
        box.innerHTML = `<div class="row"><span><b>${esc(p.display_name)}</b> さん</span><button class="btn" id="send">お付き合い申請を送る</button></div>`;
        box.querySelector('#send').onclick = once(async () => { try { await store.requestPartner(p.id); snack('申請を送りました。'); } catch (e) { snack(e.message); } });
      } catch (e) { snack(e.message); }
    });
  }
  function drawPending() {
    const ps = store.partnership, mine = ps.requester === store.me.id;
    root.innerHTML = `<div class="card stack" style="margin-top:12px">
      ${mine ? `<p>申請を送りました。相手が承諾すると、共同財布が使えるようになります。</p>
        <button class="btn text" id="cancel">申請を取り消す</button>
        ${store.mode === 'demo' ? '<button class="btn tonal" id="demoAccept">（デモ）相手が承諾したことにする</button>' : ''}`
      : `<p>お付き合い申請が届いています。承諾すると、共同のラベルを付けた支出と旅行などの積み立てを、お互いに見られるようになります。</p>
        <div class="row"><button class="btn text" id="cancel">断る</button><button class="btn" id="accept">承諾する</button></div>`}
    </div>`;
    root.querySelector('#cancel').onclick = () => store.endPartner();
    root.querySelector('#accept')?.addEventListener('click', () => store.acceptPartner());
    root.querySelector('#demoAccept')?.addEventListener('click', () => store.acceptPartner());
  }

  /* ---------- 旅行など（お互いに見える） ---------- */
  function drawTrip(body) {
    const mine = store.data.pots.filter(p => p.kind === 'trip' && !p.closed);
    const joinable = (store.partner?.pots || []).filter(hp => !mine.some(p => p.pair_ref === hp.pair_ref));
    const her = store.partner.profile.display_name;
    body.innerHTML = `
      <p class="muted pad" style="padding-top:10px">${icon('group', '')} ここは${esc(her)}さんにも見えます。お互いの積み立て額が並びます。</p>
      ${mine.map(p => {
        const s = tripStatus(p), target = +p.target || 1;
        const from = justIn?.id === p.id ? justIn : null;
        return `<div class="card trip-card">
          <div class="row"><b style="font-family:var(--display)">${esc(p.name)}</b><span class="label">${p.due_date ? `${md(p.due_date)} まで` : ''}</span></div>
          ${p.scene ? picture({ pot: p, ratio: s.total / target, fromRatio: from ? (from.mine + from.hers) / target : null }) : `<button type="button" class="pic-empty" data-edit="${p.id}">${icon('image')}行き先の絵を選ぶ</button>`}
          <div class="arch-row">${arch(s, target, her)}<div class="grow"><span class="big" style="font-size:26px">${yen(s.total)}</span><span class="label" style="display:block">目標 ${yen(target)}</span></div><span class="trip-pct num">${Math.min(100, Math.floor(s.total / target * 100))}<small>%</small></span></div>
          <div class="legend" style="padding:6px 0 0"><span><i style="--c:var(--me)"></i>あなた ${fmt(s.mine)}</span><span><i style="--c:var(--her)"></i>${esc(her)} ${fmt(s.hers)}</span></div>
          <p class="muted" style="margin-top:6px">${s.left ? `あと ${yen(s.left)}${s.monthly ? `・一人 月 ${yen(s.monthly)} で間に合います` : ''}` : '目標に届きました。'}　${esc(accountName(p.account_id))} から積み立て中</p>
          <div class="row" style="justify-content:flex-end;gap:6px;margin-top:6px"><button class="btn text" data-edit="${p.id}">編集</button><button class="btn tonal" data-in="${p.id}">積み立てる</button></div>
        </div>`;
      }).join('')}
      ${joinable.map(hp => `<div class="card row"><span>${esc(her)}さんの「${esc(hp.name)}」</span><button class="btn tonal" data-join="${hp.id}">一緒に積み立てる</button></div>`).join('')}
      ${!mine.length && !joinable.length ? '<div class="empty">' + icon('flight') + 'まだ積み立てはありません。</div>' : ''}
      <div class="pad" style="margin-top:10px"><button class="btn" id="new">${icon('add')}積み立てを作る</button></div>`;
    justIn = null;
    body.querySelector('#new').onclick = () => potSheet('trip');
    body.querySelectorAll('[data-in]').forEach(b => b.onclick = () => moveSheet(byId('pots', b.dataset.in)));
    body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => potSheet('trip', byId('pots', b.dataset.edit)));
    body.querySelectorAll('[data-join]').forEach(b => b.onclick = () => { const hp = store.partner.pots.find(p => p.id === b.dataset.join); potSheet('trip', null, hp); });
  }

  /* ---------- 普段のデート（自分だけ） ---------- */
  function drawDate(body) {
    const pot = store.data.pots.find(p => p.kind === 'date' && !p.closed);
    if (!pot) {
      body.innerHTML = `<p class="muted pad" style="padding-top:10px">${icon('lock')} ここはあなただけに見えます。</p>
        <div class="empty">${icon('favorite')}普段のデート用のお金を、毎月いくら分けておくか決めましょう。</div>
        <div class="pad"><button class="btn" id="new">${icon('add')}普段のデート用を作る</button></div>`;
      body.querySelector('#new').onclick = () => potSheet('date');
      return;
    }
    const mon = ym(today());
    const used = store.data.txs.filter(t => t.pot_id === pot.id && ym(t.date) === mon);
    const spent = sum(used.filter(t => !t.planned), t => +t.amount), planned = sum(used.filter(t => t.planned), t => +t.amount);
    const bal = potBalance(pot), budget = +pot.target || 0;
    const avail = bal + spent;                      // 今月使えるお金（今月の予算＋繰り越し）
    const carried = Math.max(0, avail - budget);
    const after = bal - planned;                    // 予定まで払ったあとの残り
    const trips = store.data.pots.filter(p => p.kind === 'trip' && !p.closed);
    const W = Math.max(avail, spent + planned, 1), pc = v => `${Math.max(0, v) / W * 100}%`;
    const lastD = new Date(+mon.slice(0, 4), +mon.slice(5, 7), 0).getDate(), daysLeft = lastD - +today().slice(8) + 1;
    body.innerHTML = `
      <p class="muted pad" style="padding-top:10px">${icon('lock')} ここはあなただけに見えます。共同のラベルを付けた支出そのものは相手にも見えます。</p>
      <div class="card">
        <div class="row"><b style="font-family:var(--display)">${esc(pot.name)}</b><span class="label">${esc(accountName(pot.account_id))} から</span></div>
        <div class="left-now">
          <span class="label">今月あと使えるお金</span>
          <span class="big ${bal < 0 ? 'neg' : ''}">${yen(bal)}</span>
          <span class="label">月末まであと${daysLeft}日${bal > 0 ? `・1日あたり約 ${yen(Math.floor(bal / daysLeft))}` : ''}</span>
        </div>
        <div class="budget-bar" role="img" aria-label="使えるお金 ${fmt(avail)}円のうち、使った ${fmt(spent)}円、予定 ${fmt(planned)}円、残り ${fmt(Math.max(0, after))}円">
          <i class="used" style="width:${pc(spent)}"></i><i class="planned-seg" style="width:${pc(Math.min(planned, Math.max(0, bal)))}"></i>${after < 0 ? `<i class="over" style="width:${pc(-after)}"></i>` : ''}
        </div>
        <div class="budget-legend">
          <span><i class="used"></i>使った<b class="num">${fmt(spent)}</b></span>
          ${planned ? `<span><i class="planned-seg"></i>予定<b class="num">${fmt(planned)}</b></span>` : ''}
          <span><i></i>残り<b class="num">${fmt(Math.max(0, after))}</b></span>
        </div>
        <p class="muted" style="margin-top:8px">${carried ? `今月使えるお金は ${yen(avail)}（月の予算 ${yen(budget)}＋先月からの繰り越し ${yen(carried)}）。そこから` : `今月の予算 ${yen(avail)} から`}使った ${yen(spent)} を引いた残りが、上の ${yen(bal)} です。</p>
        ${after < 0 ? `<div class="alert" style="margin-top:8px">予定まで払うと ${yen(-after)} 足りません（赤の部分）。</div>` : planned ? `<p class="muted">予定 ${yen(planned)} まで払うと、残りは ${yen(after)} です。</p>` : ''}
        <div class="row" style="justify-content:flex-end;gap:6px;margin-top:8px"><button class="btn text" id="edit">編集</button><button class="btn tonal" id="topup">予算を足す</button></div>
      </div>
      <h2 class="h2">月末に余ったら</h2>
      <div class="card stack">
        ${seg('rule', [['carry', '翌月へ繰り越す'], ['return', '口座に戻す'], ['trip', '旅行へ移す']], pot.leftover_rule)}
        ${pot.leftover_rule === 'trip' ? (trips.length ? `<select class="input" id="lp">${trips.map(t => `<option value="${t.id}" ${t.id === pot.leftover_pot ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
          <p class="muted">旅行の積み立ては相手にも見えるので、移した額も相手に見えるようになります。</p>` : '<p class="muted">移し先の旅行の積み立てがありません。</p>') : ''}
        <p class="muted">${{ carry: '余りはそのまま翌月に乗ります。', return: '月が替わると、余りは元の口座に戻り、真のお金に加わります。', trip: '月が替わると、余りを旅行の積み立てへ移します。' }[pot.leftover_rule]}</p>
      </div>
      <h2 class="h2">今月この財布から払ったもの</h2>
      <div class="book">${used.length ? used.sort((a, b) => a.date.localeCompare(b.date)).map(t => txRow(t, true)).join('') : '<div class="empty">まだありません。記入するときに共同財布をオンにして「普段のデートの予算から」を選ぶと、ここに入ります。</div>'}</div>`;
    onSeg(body, 'rule', v => store.put('pots', pot.id, { leftover_rule: v, leftover_pot: v === 'trip' ? (pot.leftover_pot || trips[0]?.id || null) : null }));
    body.querySelector('#lp')?.addEventListener('change', e => store.put('pots', pot.id, { leftover_pot: e.target.value }));
    body.querySelector('#topup').onclick = () => moveSheet(pot);
    body.querySelector('#edit').onclick = () => potSheet('date', pot);
    body.querySelectorAll('[data-tx]').forEach(r => r.onclick = () => txSheet(r.dataset.tx));
  }

  /* ---------- これまでの共同の支出（お互いに見える） ---------- */
  function drawLog(body) {
    const mon = ym(today()), her = store.partner;
    const mine = store.data.txs.filter(t => t.joint && t.kind === 'spend' && !t.planned && ym(t.date) === mon);
    const theirs = her.txs.filter(t => t.joint && !t.planned && ym(t.date) === mon);
    const a = sum(mine, t => +t.amount), b = sum(theirs, t => +t.amount), all = a + b || 1;
    const hcat = id => her.categories.find(c => c.id === id);
    const rows = [...mine.map(t => ({ t, who: 'me' })), ...theirs.map(t => ({ t, who: 'her' }))].sort((x, y) => y.t.date.localeCompare(x.t.date));
    body.innerHTML = `
      <p class="muted pad" style="padding-top:10px">${icon('group')} ここは${esc(her.profile.display_name)}さんにも同じ内容が見えます。</p>
      <div class="card">
        <div class="row"><span class="label">今月の共同の支出</span><span class="big" style="font-size:24px">${yen(a + b)}</span></div>
        <div class="ratio" style="margin-top:8px"><i style="flex:${a};background:var(--me)"></i><i style="flex:${b};background:var(--her)"></i></div>
        <div class="row" style="margin-top:6px;font-size:13px"><span>あなた ${fmt(a)}（${Math.round(a / all * 100)}%）</span><span>${esc(her.profile.display_name)} ${fmt(b)}（${Math.round(b / all * 100)}%）</span></div>
      </div>
      <div class="book">${rows.length ? rows.map(({ t, who }) => who === 'me' ? txRow(t, true) :
        `<div class="r"><span class="d">${md(t.date)}<br>${wd(t.date)}</span><span class="m"><i class="dot" style="--c:var(--her)"></i>${esc(t.memo || hcat(t.category_id)?.name || '支出')}<small>${esc(her.profile.display_name)}</small></span><span class="a">−${fmt(t.amount)}</span></div>`).join('')
        : '<div class="empty">今月の共同の支出はまだありません。</div>'}</div>`;
    body.querySelectorAll('[data-tx]').forEach(r => r.onclick = () => txSheet(r.dataset.tx));
  }

  /** 月が替わったら、普段のデートの余りをルールどおりに処理する（1か月に1回） */
  function rollover() {
    const mon = ym(today()), mark = `月替わり ${mon}`;
    for (const pot of store.data.pots.filter(p => p.kind === 'date' && !p.closed)) {
      const moves = store.data.pot_moves.filter(m => m.pot_id === pot.id);
      if (rolled.has(pot.id + mon) || !moves.some(m => ym(m.date) < mon) || moves.some(m => m.note === mark)) continue;
      rolled.add(pot.id + mon);
      const before = potBalance(pot, moves.filter(m => ym(m.date) < mon), store.data.txs.filter(t => ym(t.date) < mon));
      const left = Math.max(0, before);
      (async () => {
        if (pot.leftover_rule === 'carry' || !left) { await store.add('pot_moves', { pot_id: pot.id, date: today(), amount: 0, note: mark }); return; }
        await store.add('pot_moves', { pot_id: pot.id, date: today(), amount: -left, note: mark });
        if (pot.leftover_rule === 'trip' && pot.leftover_pot) await store.add('pot_moves', { pot_id: pot.leftover_pot, date: today(), amount: left, note: `${pot.name}の余り` });
        snack(`先月の${pot.name}の余り ${yen(left)} を${pot.leftover_rule === 'trip' ? '旅行の積み立てへ移しました' : '口座に戻しました'}。`);
      })();
    }
  }

  draw();
  return store.onChange(draw);
}

/* ---------- 取り分けを作る・編集する ---------- */
export function potSheet(kind, pot, joinFrom) {
  const isNew = !pot;
  const banks = store.data.accounts.filter(a => !a.archived);
  pot = pot || { name: joinFrom?.name || (kind === 'date' ? '普段のデート' : ''), account_id: banks[0]?.id, target: joinFrom?.target || (kind === 'date' ? 30000 : ''), due_date: joinFrom?.due_date || '', scene: joinFrom?.scene || null };
  sheet(isNew ? (kind === 'trip' ? '積み立てを作る' : '普段のデート用を作る') : '編集', `
    <label class="field"><span>名前</span><input class="input" id="name" value="${esc(pot.name)}" maxlength="24" ${joinFrom ? 'readonly' : ''}></label>
    <label class="field"><span>どの口座のお金を割り当てるか</span><select class="input" id="acc">${banks.map(a => `<option value="${a.id}" ${a.id === pot.account_id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
    <label class="field"><span>${kind === 'trip' ? '二人の目標額' : '毎月の予算'}</span><input class="input" id="target" inputmode="numeric" autocomplete="off" placeholder="例：80,000" value="${pot.target ? fmt(pot.target) : ''}" ${joinFrom ? 'readonly' : ''}></label>
    ${kind === 'trip' ? `<label class="field"><span>期日</span><input class="input" id="due" type="date" value="${pot.due_date || ''}" ${joinFrom ? 'readonly' : ''}></label>` : ''}
    ${kind === 'trip' ? `<div class="field"><span>旅の一番の目的（積み立てが進むと、この絵が現れます）</span>
      <div class="scene-pick" role="radiogroup">${SCENES.map(([k, n]) => `<button type="button" role="radio" data-scene="${k}" aria-checked="${pot.scene === k}" ${joinFrom ? 'disabled' : ''}><img src="${sceneSrc(k, pot.due_date)}" alt="" loading="lazy"><span>${n}</span></button>`).join('')}</div>
      <p class="muted">季節は期日の月で決まります。</p></div>` : ''}
    <p class="muted">割り当てたお金は口座から動きません。元の画面では斜線で表され、真のお金から引かれます。${kind === 'trip' ? '積み立て額は相手にも見えます。' : '予算と残りはあなただけに見えます。'}</p>
    <div class="row">${isNew ? '<span></span>' : '<button class="btn danger" id="close">終わりにする</button>'}<button class="btn" id="ok">保存</button></div>`,
  (dlg, close) => {
    let scene = pot.scene || null;
    const pics = () => dlg.querySelectorAll('[data-scene]').forEach(b => { b.setAttribute('aria-checked', b.dataset.scene === scene); b.querySelector('img').src = sceneSrc(b.dataset.scene, dlg.querySelector('#due')?.value); });
    dlg.querySelectorAll('[data-scene]').forEach(b => b.onclick = () => { scene = b.dataset.scene; pics(); });
    dlg.querySelector('#due')?.addEventListener('change', pics);
    dlg.querySelector('#ok').onclick = once(async () => {
      const row = { kind, ...(kind === 'trip' ? { scene } : {}), name: dlg.querySelector('#name').value.trim(), account_id: dlg.querySelector('#acc').value,
                    target: +dlg.querySelector('#target').value.replace(/[^\d]/g, '') || null, due_date: dlg.querySelector('#due')?.value || null };
      if (!row.name || !row.account_id) { snack('名前と口座を入力してください。'); return; }
      if (!row.target) { snack(kind === 'trip' ? '二人の目標額を数字で入れてください。' : '毎月の予算を数字で入れてください。'); dlg.querySelector('#target').focus(); return; }
      try {
        if (isNew) {
          const r = await store.add('pots', { ...row, leftover_rule: 'carry', leftover_pot: null, closed: false, pair_ref: joinFrom?.pair_ref || null });
          if (kind === 'trip' && !joinFrom) await store.put('pots', r.id, { pair_ref: r.id });
          if (kind === 'date' && row.target) await store.add('pot_moves', { pot_id: r.id, date: today(), amount: row.target, note: '今月の予算' });
        } else await store.put('pots', pot.id, row);
        close();
      } catch (e) { snack(e.message); }
    });
    dlg.querySelector('#close')?.addEventListener('click', once(async () => {
      if (!confirm('このデート用のお金を終わりにします。残りは口座に戻ります。よろしいですか？')) return;
      await store.put('pots', pot.id, { closed: true }); close(); snack('終わりにしました。');
    }));
  });
}

/** 積み立てる・予算を足す（＋）／口座に戻す（−） */
function moveSheet(pot) {
  const s = pot.kind === 'trip' ? tripStatus(pot) : null;
  const suggest = s?.monthly || (pot.kind === 'date' ? +pot.target : '') || '';
  const verb = pot.kind === 'trip' ? '積み立てる' : '予算に足す';
  sheet(`${pot.name}：${verb}`, `
    <label class="amount" style="padding:0"><span>¥</span><input id="amt" inputmode="numeric" value="${suggest ? fmt(suggest) : ''}"></label>
    <p class="muted">${esc(accountName(pot.account_id))} のお金を割り当てます。${s?.monthly ? `目安は一人 月 ${yen(s.monthly)} です。` : ''}</p>
    ${s ? `<label class="switch small">ミニゲームで貯金箱に入れる<input type="checkbox" id="game" ${store.settings.bank_game !== false ? 'checked' : ''}></label>
    <p class="muted" style="margin-top:-4px">金額が大きいほど金貨が大きくなり、入れにくくなります。外れても積み立ての額は変わりません。</p>` : ''}
    <div class="row"><button class="btn text" id="back">口座に戻す</button><button class="btn" id="ok">${verb}</button></div>`,
  (dlg, close) => {
    const val = () => +dlg.querySelector('#amt').value.replace(/[^\d]/g, '');
    dlg.querySelector('#game')?.addEventListener('change', e => store.saveSettings({ bank_game: e.target.checked }));
    dlg.querySelector('#ok').onclick = once(async () => {
      const v = val(); if (!v) return;
      const game = s && dlg.querySelector('#game').checked;
      close();
      // 先に記録してから遊ぶ（ゲームを途中で閉じても、積み立ては残る）
      if (game) { await store.add('pot_moves', { pot_id: pot.id, date: today(), amount: v, note: '' }); await play(v, pot.name); justIn = { id: pot.id, mine: s.mine, hers: s.hers }; store.emit(); }
      else { if (s) justIn = { id: pot.id, mine: s.mine, hers: s.hers }; await store.add('pot_moves', { pot_id: pot.id, date: today(), amount: v, note: '' }); }
      snack(pot.kind === 'trip' ? '積み立てました。' : '予算に足しました。');
    });
    dlg.querySelector('#back').onclick = once(async () => { if (!val()) return; await store.add('pot_moves', { pot_id: pot.id, date: today(), amount: -val(), note: '口座に戻す' }); close(); snack('口座に戻しました。'); });
  });
}

/** 二人のアーチ：ロゴと同じ並び。一人の分（目標の半分）を3つに分け、届いた分だけ丸が埋まる（紺＝あなた、若草＝相手）。
 *  二人で目標に届いたら、真ん中に金貨が入る */
function arch(s, target, her) {
  const half = target / 2, n = v => Math.min(3, Math.floor((v / half) * 3 + 1e-9));
  const me = n(s.mine), you = n(s.hers), done = s.total >= target;
  const L = [[12, 46], [19, 34], [26.5, 22.5]], R = [[52, 46], [45, 34], [37.5, 22.5]];
  const dot = ([x, y], on, c) => `<circle cx="${x}" cy="${y}" r="5.4" fill="${on ? c : 'none'}" stroke="${c}" stroke-width="${on ? 0 : 1.6}"/>`;
  return `<svg class="arch" viewBox="0 0 64 64" role="img" aria-label="あなた ${me}/3、${esc(her)} ${you}/3${done ? '、目標に届きました' : ''}">
    ${L.map((p, i) => dot(p, i < me, 'var(--me)')).join('')}${R.map((p, i) => dot(p, i < you, 'var(--her)')).join('')}
    <circle cx="32" cy="42" r="7.6" fill="${done ? 'var(--gold)' : 'none'}" stroke="var(--gold)" stroke-width="${done ? 0 : 1.4}" stroke-dasharray="${done ? '' : '2 2.4'}"/></svg>`;
}
