/**
 * config.js — Supabase への接続設定
 *
 * URL と anon キーは「公開してよい値」。誰が何を読めるかは Supabase 側の RLS だけで決まる
 * （supabase/schema.sql）。空のままなら、設定画面から入力した値（localStorage）を使う。
 *
 * ローカル（localhost など）で開いたときは本番を見ず、端末の中だけで動くデモで動かす。
 * 手元から本番を見たいときだけ ?live=1 を付ける（?live=0 で戻る）。
 */
/** vapid：通知の公開鍵（公開してよい値。秘密鍵は Supabase の Edge Function の秘密の設定にだけ置く） */
export const DEFAULT_SUPABASE = { url: 'https://viviwqrnlfxxflojsjcv.supabase.co', anonKey: 'sb_publishable_wp_UYlXiKLsP_CcRwPmGpA_JUlmqqrK', vapid: '' };

const LS_KEY = 'wallet.supabase';
const LS_LIVE = 'wallet.live';

const isLocalHost = () => {
  const h = location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '' || h === '::1'
      || h.endsWith('.localhost') || h.endsWith('.test');
};

function liveOverride() {
  try {
    const q = new URLSearchParams(location.search).get('live');
    if (q === '1') localStorage.setItem(LS_LIVE, '1');
    if (q === '0') localStorage.removeItem(LS_LIVE);
    return localStorage.getItem(LS_LIVE) === '1';
  } catch { return false; }
}

export const isDemo = () => isLocalHost() && !liveOverride();

export function getSupabaseConfig() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch { /* noop */ }
  const url = (s.url || DEFAULT_SUPABASE.url || '').trim().replace(/\/(rest|auth)\/v1\/?.*$/, '').replace(/\/$/, '');
  return { url, anonKey: (s.anonKey || DEFAULT_SUPABASE.anonKey || '').trim(), vapid: (s.vapid || DEFAULT_SUPABASE.vapid || '').trim() };
}
export function setSupabaseConfig(cfg) { localStorage.setItem(LS_KEY, JSON.stringify(cfg)); }
export const isConfigured = () => { const c = getSupabaseConfig(); return /^https:\/\//.test(c.url) && c.anonKey.length > 20; };
