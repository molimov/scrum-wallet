/**
 * fields.js — サーバーに置く「名前・メモ」を端末で暗号化する
 *
 * 金額・日付・種類は平文のまま（サーバーで形を確かめるため）。
 * 文字で書くもの（口座・カード・カテゴリ・繰り返し・取り分けの名前、メモ、理由）は、送る前に暗号化する。
 * 相手にも見せる行は、二人の鍵でも包む（crypto.js の e2 形式）。
 */
import * as vault from './crypto.js';

export const FIELDS = {
  accounts: ['institution', 'name'],
  cards: ['institution', 'name'],
  categories: ['name'],
  recurrings: ['name'],
  pots: ['name'],
  pot_moves: ['note'],
  balance_checks: ['reason'],
  txs: ['memo'],
};

/** 相手にも見せる行か（RLS で相手が読める行と同じ） */
export function shared(table, row, pots = []) {
  if (table === 'txs') return !!row.joint;
  if (table === 'pots') return row.kind === 'trip';
  if (table === 'pot_moves') return pots.find(p => p.id === row.pot_id)?.kind === 'trip';
  if (table === 'categories') return true;     // 相手が読めるのは、共同の支出に付いたカテゴリだけ（RLS）
  return false;
}

/** 送る直前に暗号化する。row は送る分、current は今の行（更新のとき） */
export async function sealRow(table, row, current = {}, pots = []) {
  const fs = FIELDS[table];
  if (!fs) return row;
  const merged = { ...current, ...row };
  const sh = shared(table, merged, pots);
  // 共同かどうかが変わったら、包む鍵も変わるので、文字の欄をすべて包み直す
  if (current.id && sh !== shared(table, current, pots)) fs.forEach(f => { if (!(f in row)) row = { ...row, [f]: current[f] }; });
  const out = { ...row };
  for (const f of fs) {
    if (!(f in row) || !row[f]) continue;
    if (row[f] === '🔒') { delete out[f]; continue; }     // 読めなかった値で上書きしない
    try { out[f] = await vault.seal2(row[f], sh); }
    catch { throw new Error('この端末に鍵がないので、保存できません。設定の「安全」で回復コードを入れてください。'); }
  }
  return out;
}

/** 読み込んだ行を端末で復号する。戻り値は「包み直したい行の id」（平文のまま・古い形式・二人の鍵の分がまだない） */
export async function openRows(table, rows, pots = [], mine = true) {
  const fs = FIELDS[table], redo = [];
  if (!fs) return redo;
  for (const r of rows) {
    const sh = shared(table, r, pots);
    let again = false;
    for (const f of fs) {
      const v = r[f];
      if (!v) continue;
      if (!vault.isSealed(v) || v.startsWith('e1:') || (sh && vault.hasPairKey() && !vault.hasPairPart(v))) again = true;
      r[f] = await vault.open2(v, table === 'txs' ? r.joint : sh);
    }
    if (mine && again) redo.push(r.id);
  }
  return redo;
}

/** 返ってきた行の暗号文を、手元の平文に戻す */
export function keepPlain(table, data, row, current = {}) {
  for (const f of FIELDS[table] || []) if (f in data) data[f] = f in row ? row[f] : current[f];
  return data;
}
