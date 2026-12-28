/** kickoff.js — 二人の目標キックオフ：相手が新しい積み立てを始めたら、こちらの端末で一度だけ、
 *  短いスクラムの動き（二人の棒人間が組む → ロゴのアーチ）と「一緒に積み立てる」を出す。
 *  動きは CSS だけ（動きを減らす設定では、最後の形だけ出る） */
import { store } from './store.js';
import { esc, sheet } from './ui.js';
import { potSheet } from './views/pair.js';

const KEY = id => `wallet.kick.${id}`, INIT = 'wallet.kick.init';

function joinable() {
  const mine = store.data.pots.filter(p => p.kind === 'trip' && !p.closed);
  return (store.partner?.pots || []).filter(hp => hp.kind === 'trip' && hp.pair_ref && !mine.some(p => p.pair_ref === hp.pair_ref));
}

const stick = (cls, color) => `<g class="${cls}" stroke="${color}" stroke-width="2.4" stroke-linecap="round" fill="none">
  <circle cx="0" cy="-20" r="6" fill="var(--surface)"/><path d="M0,-14 L14,-6 M14,-6 L20,10 M14,-6 L8,12 M0,-14 L10,-2 M0,-14 L6,-4"/></g>`;

function show(hp) {
  const her = esc(store.partner.profile.display_name || '相手');
  sheet(`${her}さんが積み立てを始めました`, `
    <svg class="kick" viewBox="0 0 200 90" role="img" aria-label="二人が組んで、アーチになる">
      <line x1="10" y1="72" x2="190" y2="72" stroke="var(--line)" stroke-width="2"/>
      <g class="k-l">${stick('', 'var(--me)')}</g>
      <g class="k-r">${stick('', 'var(--her)')}</g>
      <g class="k-arch">
        <g fill="var(--me)"><circle cx="76" cy="62" r="6"/><circle cx="84" cy="48" r="6"/><circle cx="93" cy="35" r="6"/></g>
        <g fill="var(--her)"><circle cx="124" cy="62" r="6"/><circle cx="116" cy="48" r="6"/><circle cx="107" cy="35" r="6"/></g>
        <circle class="k-coin" cx="100" cy="58" r="8" fill="var(--gold)"/>
      </g>
    </svg>
    <p style="text-align:center;font-family:var(--display);font-size:18px;font-weight:700;margin:4px 0 2px">「${esc(hp.name)}」</p>
    <p class="muted" style="text-align:center">${hp.target ? `二人で ¥${Number(hp.target).toLocaleString('ja-JP')}` : ''}${hp.due_date ? `・${hp.due_date.slice(5).replace('-', '/')} まで` : ''}</p>
    <div class="row" style="margin-top:12px"><button class="btn text" id="later">あとで</button><button class="btn" id="join">一緒に積み立てる</button></div>`,
  (dlg, close) => {
    dlg.querySelector('#later').onclick = close;
    dlg.querySelector('#join').onclick = () => { close(); setTimeout(() => potSheet('trip', null, hp), 50); };
  });
}

export function kickoffWatch() {
  const check = () => {
    const list = joinable();
    if (!store.partner) return;
    // 初めてこの仕組みが動いたとき、すでにある積み立てはキックオフしない（新しく始めたものだけ）
    if (!localStorage.getItem(INIT)) { list.forEach(hp => localStorage.setItem(KEY(hp.id), '1')); localStorage.setItem(INIT, '1'); return; }
    const hp = list.find(h => !localStorage.getItem(KEY(h.id)));
    if (!hp || document.querySelector('.intro') || document.querySelector('#sheet').open) return;   // 動画やシートの最中は、あとで
    localStorage.setItem(KEY(hp.id), '1');
    show(hp);
  };
  check();
  store.onChange(check);
  setInterval(check, 4000);   // 動画やシートが終わったあとに拾う
}
