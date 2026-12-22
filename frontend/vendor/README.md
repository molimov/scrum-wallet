# 同梱している部品

外の配信元（CDN）からは読み込まず、ここに置いたファイルだけを使う。版を固定し、知らないうちに中身が変わらないようにするため。

| ファイル | 部品・版 | 取り寄せ元 | 確かめたこと |
|---|---|---|---|
| `d3-7.9.0.min.js` | d3 7.9.0（`dist/d3.min.js`） | npm 公式（registry.npmjs.org） | 配布ファイルの sha512 が npm の記録と一致 |
| `supabase-js-2.120.1.js` | @supabase/supabase-js 2.120.1（`dist/umd/supabase.js`） | npm 公式 | 同上。外の URL を読みに行く処理・eval なし。パスキー対応あり |

ライセンス：`LICENSE-d3.txt`（ISC）、`LICENSE-supabase-js.txt`（MIT）。

## 版を上げるとき
1. 公開から1週間以上たった版を選ぶ（出たばかりの版は、乗っ取りに気づかれていないことがある）
2. npm 公式から取り寄せ、sha512 が npm の記録と一致するか確かめる
3. ファイル名の版を変え、`index.html`（d3）と `js/store.js`（supabase-js）の参照を直す
4. `sw.js` の VERSION を上げる
