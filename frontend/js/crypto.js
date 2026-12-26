/**
 * crypto.js — メモの暗号化（端末の中だけで鍵を持つ）
 *
 * 考え方
 * - 一人ひとつ「鍵の組（ECDH P-256）」を持つ。秘密の鍵は端末の IndexedDB に「取り出せない鍵」として置く。
 *   Supabase に届くのは暗号化したメモだけ。サーバーが乗っ取られても、メモは読めない。
 * - 自分だけのメモ：自分の鍵の組から作った鍵で暗号化。
 * - 共同のメモ：自分の秘密の鍵 × 相手の公開鍵（ECDH）で作った鍵で暗号化。相手も同じ鍵を作れるので、鍵を送り合わなくてよい。
 * - 別の端末（スマホ⇔パソコン）や機種変更：秘密の鍵を「回復コード」で包んで Supabase に置いておき、
 *   新しい端末で回復コードを入れて取り出す。回復コードはサーバーに送らない。
 *
 * 形式："e1:<iv base64>:<暗号文 base64>"。e1 で始まらない文字列は、暗号化前の古いメモとしてそのまま扱う。
 */
const subtle = crypto.subtle;
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
const PBKDF2_ITER = 600000;
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // 見まちがえやすい I O 0 1 を除く

/* ---------- 端末の保管庫（IndexedDB） ---------- */
const idb = (mode, fn) => new Promise((res, rej) => {
  const open = indexedDB.open('wallet-keys', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('k');
  open.onerror = () => rej(open.error);
  open.onsuccess = () => { const tx = open.result.transaction('k', mode), st = tx.objectStore('k'); const r = fn(st); tx.oncomplete = () => res(r?.result); tx.onerror = () => rej(tx.error); };
});
const idbGet = key => idb('readonly', st => st.get(key));
const idbPut = (key, v) => idb('readwrite', st => st.put(v, key));
export const forgetDevice = userId => idb('readwrite', st => st.delete(userId));

/** 回復コード：20文字（約100ビット）。4文字ずつ区切って見せる */
export function newRecoveryCode() {
  const r = crypto.getRandomValues(new Uint8Array(20));
  return [...r].map(x => CODE_ABC[x % 32]).join('').replace(/(.{4})(?!$)/g, '$1-');
}
const normCode = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

async function codeKey(code, salt) {
  const base = await subtle.importKey('raw', enc.encode(normCode(code)), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
}

/** はじめて：鍵の組を作り、回復コードで包む。戻り値の public は profiles に、vault は user_keys に置く */
export async function createKeys(userId, code) {
  const pair = await subtle.generateKey(ECDH, true, ['deriveBits']);
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = await subtle.wrapKey('jwk', pair.privateKey, await codeKey(code, salt), { name: 'AES-GCM', iv });
  const pub = await subtle.exportKey('jwk', pair.publicKey);
  await saveLocal(userId, await subtle.exportKey('jwk', pair.privateKey), pub);
  return { public: pub, vault: { wrapped: b64(wrapped), salt: b64(salt), iv: b64(iv) } };
}

/** 新しい端末：回復コードで秘密の鍵を取り出す。コードが違えば例外。
 *  公開鍵はサーバーの値を信じず、取り出した秘密の鍵から作り直す（秘密の鍵に x・y が入っている）。
 *  戻り値の public がサーバーの値と違えば、サーバー側で差しかえられたか古い値 */
export async function restoreKeys(userId, code, vault, serverPub) {
  let jwk;
  try {
    const priv = await subtle.unwrapKey('jwk', unb64(vault.wrapped), await codeKey(code, unb64(vault.salt)), { name: 'AES-GCM', iv: unb64(vault.iv) }, ECDH, true, ['deriveBits']);
    jwk = await subtle.exportKey('jwk', priv);
  } catch { throw new Error('回復コードが違います。'); }
  const pub = { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, ext: true };
  await saveLocal(userId, jwk, pub);
  const same = !!serverPub && serverPub.crv === pub.crv && serverPub.x === pub.x && serverPub.y === pub.y;
  return { public: pub, same };
}
/** この端末に置いた自分の公開鍵（サーバーの値ではなく、手元の値） */
export const localPub = async userId => (await idbGet(userId))?.pub || null;

/** 端末には「取り出せない鍵」として置く（画面のスクリプトからも中身を読み出せない） */
async function saveLocal(userId, privJwk, pubJwk) {
  const priv = await subtle.importKey('jwk', privJwk, ECDH, false, ['deriveBits']);
  await idbPut(userId, { priv, pub: pubJwk });
}
export const hasLocalKey = async userId => !!(await idbGet(userId));

/* ---------- メモの鍵 ---------- */
let keys = null;    // { own: CryptoKey, pair: CryptoKey|null }

async function aesFrom(priv, pubJwk, info, salt) {
  const pub = await subtle.importKey('jwk', pubJwk, ECDH, false, []);
  const bits = await subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256);
  const hk = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode(salt), info: enc.encode(info) }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** 読み込みのたびに呼ぶ。partner = { id, public_key } か null */
export async function unlock(userId, partner) {
  const local = await idbGet(userId);
  if (!local) { keys = null; return false; }
  keys = {
    own: await aesFrom(local.priv, local.pub, 'scrum-wallet/own/v1', userId),
    pair: partner?.public_key ? await aesFrom(local.priv, partner.public_key, 'scrum-wallet/pair/v1', [userId, partner.id].sort().join('|')) : null,
  };
  return true;
}
export const unlocked = () => !!keys;
export const hasKeyFor = joint => !!(joint ? keys?.pair : keys?.own);
/** 二人の確認コード：二人の公開鍵から作る。二人の画面で同じなら、間に誰も入っていない */
export async function pairCode(a, b) {
  const k = [a, b].map(j => `${j.crv}|${j.x}|${j.y}`).sort().join('#');
  const h = new Uint8Array(await subtle.digest('SHA-256', enc.encode(k)));
  return [...h.slice(0, 6)].map(x => String(x % 100).padStart(2, '0')).join('').replace(/(.{4})(?!$)/g, '$1 ');
}
/** 公開鍵の指紋（SHA-256 の先頭を 4文字ずつ）。二人の画面で同じなら、すり替えられていない */
export async function fingerprint(jwk) {
  const h = new Uint8Array(await subtle.digest('SHA-256', enc.encode(`${jwk.crv}|${jwk.x}|${jwk.y}`)));
  return [...h.slice(0, 8)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase().replace(/(.{4})(?!$)/g, '$1-');
}
export const lock = () => { keys = null; };

/** 暗号化。joint なら二人の鍵。鍵がないとき・空文字はそのまま */
export async function seal(text, joint = false) {
  const k = joint ? keys?.pair : keys?.own;
  if (!text || !k) return text;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `e1:${b64(iv)}:${b64(await subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(text)))}`;
}

/* ---------- 名前・メモ（形式 e2） ----------
 * "e2:" のあとに鍵ごとの暗号文を "~" でつなぐ。o.<iv>.<暗号文> は自分の鍵、p.<iv>.<暗号文> は二人の鍵。
 * 相手にも見せるもの（共同の支出・旅行の積み立て・カテゴリ名）は両方の鍵で包む。
 * 自分の鍵の分が必ずあるので、相手との鍵が変わっても、自分のデータは読める。 */
const segment = async (tag, k, text) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `${tag}.${b64(iv)}.${b64(await subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(text)))}`;
};
export async function seal2(text, shared = false) {
  if (!text) return text;
  if (!keys?.own) throw new Error('NO_KEY');
  const parts = [await segment('o', keys.own, text)];
  if (shared && keys.pair) parts.push(await segment('p', keys.pair, text));
  return 'e2:' + parts.join('~');
}
export const isSealed = s => typeof s === 'string' && (s.startsWith('e1:') || s.startsWith('e2:'));
export const hasPairPart = s => typeof s === 'string' && s.startsWith('e2:') && s.slice(3).split('~').some(x => x.startsWith('p.'));
export const hasPairKey = () => !!keys?.pair;
export async function open2(s, joint = false) {
  if (typeof s !== 'string') return s;
  if (s.startsWith('e1:')) return open(s, joint);
  if (!s.startsWith('e2:')) return s;
  for (const part of s.slice(3).split('~')) {
    const [tag, iv, ct] = part.split('.'), k = tag === 'o' ? keys?.own : tag === 'p' ? keys?.pair : null;
    if (!k) continue;
    try { return dec.decode(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, k, unb64(ct))); } catch { /* ほかの鍵で試す */ }
  }
  return '🔒';
}

/** 復号。読めないものは「🔒」にして画面を壊さない */
export async function open(s, joint = false) {
  if (typeof s !== 'string' || !s.startsWith('e1:')) return s;
  const k = joint ? keys?.pair : keys?.own;
  if (!k) return '🔒';
  const [, iv, ct] = s.split(':');
  try { return dec.decode(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, k, unb64(ct))); } catch { return '🔒'; }
}
