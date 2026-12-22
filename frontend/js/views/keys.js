/** keys.js — メモの鍵の画面（はじめての回復コード／新しい端末での取り出し）。本番のみ */
import { store } from '../store.js';
import { esc, sheet, snack } from '../ui.js';
import { newRecoveryCode } from '../crypto.js';

export function keySheet() {
  if (store.keyState === 'new') return createSheet();
  if (store.keyState === 'restore') return restoreSheet();
}

function createSheet(again = false) {
  const code = newRecoveryCode();
  sheet('回復コード', `
    <p>メモは、この端末の中で暗号化してから保存します。${again ? '' : 'サーバーが乗っ取られても読めません。'}</p>
    <div class="rcode" aria-label="回復コード">${esc(code)}</div>
    <p class="muted">別の端末（パソコンなど）や機種変更のときに使います。紙に書くか、パスワード管理アプリに保存してください。この画面を閉じると、二度と表示されません。</p>
    ${again ? '<p class="muted">前の鍵で暗号化したメモは読めなくなります（🔒と表示）。</p>' : ''}
    <label class="switch">書き留めました<input type="checkbox" id="ack"></label>
    <div class="row"><span></span><button class="btn" id="ok" disabled>はじめる</button></div>`,
  (dlg, close) => {
    dlg.oncancel = e => e.preventDefault();
    dlg.onclick = null;
    const ack = dlg.querySelector('#ack'), ok = dlg.querySelector('#ok');
    ack.onchange = () => { ok.disabled = !ack.checked; };
    ok.onclick = async () => { ok.disabled = true; try { await store.createKeys(code); close(); snack('メモの暗号化を始めました。'); } catch (e) { ok.disabled = false; snack(e.message); } };
  });
}

function restoreSheet() {
  sheet('この端末で使えるようにする', `
    <p>メモの鍵がこの端末にありません。はじめに表示された回復コードを入れてください。</p>
    <label class="field"><span>回復コード</span><input class="input mono" id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"></label>
    <div class="row"><button class="btn text" id="lost">コードを失くした</button><button class="btn" id="ok">使えるようにする</button></div>`,
  (dlg, close) => {
    dlg.oncancel = e => e.preventDefault();
    dlg.onclick = null;
    dlg.querySelector('#ok').onclick = async () => {
      try { await store.restoreKeys(dlg.querySelector('#code').value); close(); snack('この端末でメモが読めるようになりました。'); } catch (e) { snack(e.message); }
    };
    dlg.querySelector('#lost').onclick = () => { close(); createSheet(true); };
  });
}
