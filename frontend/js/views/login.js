/** login.js — 本番のログイン（パスキー。メール＋パスワードは登録と予備用）。デモでは使わない */
import { store, passkeySupported } from '../store.js';
import { keySheet } from './keys.js';
import { esc, snack } from '../ui.js';

export default function login(root) {
  let mode = 'in';
  const draw = () => {
    root.innerHTML = `
      <div class="card stack" style="margin-top:24px">
        <p class="muted">口座番号やカード番号は入力しません。登録するのは、口座・カードの種類と金額だけです。</p>
        ${mode === 'in' && passkeySupported() ? `<button class="btn block" id="pk">パスキーでログイン</button>
        <div class="or"><span>またはメールアドレスで</span></div>` : ''}
        <label class="field"><span>メールアドレス</span><input class="input" id="em" type="email" autocomplete="email" required></label>
        <label class="field"><span>パスワード（12文字以上）</span><input class="input" id="pw" type="password" minlength="12" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}" required></label>
        ${mode === 'up' ? '<label class="field"><span>表示名（相手に見える名前）</span><input class="input" id="nm" maxlength="20" required></label>' : ''}
        <button class="btn ${mode === 'in' && passkeySupported() ? 'tonal' : ''} block" id="go">${mode === 'in' ? 'ログイン' : '登録する'}</button>
        <button class="btn text" id="sw">${mode === 'in' ? 'はじめての方は登録' : 'ログインに戻る'}</button>
      </div>`;
    root.querySelector('#sw').onclick = () => { mode = mode === 'in' ? 'up' : 'in'; draw(); };
    root.querySelector('#pk')?.addEventListener('click', async () => {
      try { await store.signInPasskey(); await done(); } catch (e) { snack(e.message); }
    });
    root.querySelector('#go').onclick = async () => {
      const em = root.querySelector('#em').value.trim(), pw = root.querySelector('#pw').value;
      if (!em || pw.length < 12) { snack('メールアドレスと12文字以上のパスワードを入力してください。'); return; }
      try {
        if (mode === 'in') await store.signIn(em, pw);
        else {
          const nm = root.querySelector('#nm').value.trim(); if (!nm) { snack('表示名を入力してください。'); return; }
          const r = await store.signUp(em, pw, nm);
          if (r.needsConfirm) { mode = 'in'; draw(); snack('確認のメールを送りました。メールのリンクを開いてから、ここでログインしてください。'); return; }
          // 登録したら、この端末のパスキーを作る（次からは指紋・顔でログイン）
          if (passkeySupported()) try { await store.registerPasskey(); } catch (e) { snack(e.message); }
        }
        await done();
      } catch (e) { snack(e.message); }
    };
  };
  const done = async () => { await store.load(); location.hash = '#/settings'; if (store.keyState) keySheet(); };
  draw();
}
