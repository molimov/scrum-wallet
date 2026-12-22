# SCRUM WALLET — 二人で使える家計簿

静的SPA（GitHub Pages）＋ Supabase（Postgres / Auth / RLS）。SCRUM FIT と同じ構成。

- 口座番号・カード番号は入力欄そのものがない。登録するのは名前・種類・金額・日付だけ
- 口座（銀行・現金・電子マネー・交通系IC）とカード（クレジット・デビット）を分けて登録し、金融機関ごとにまとめて表示
- クレジットの支出は締め日と引き落とし日から、引き落とされる日に口座から減る
- 真のお金 ＝ 実際の残高 − 選んだ項目（貯金予定額・取り分け・クレカ確定／締め前・固定費）
- 共同財布はお付き合い申請 → 承諾のあとで使える。相手に見えるのは共同ラベルの支出と旅行などの積み立てだけ

## ローカルで動かす

`frontend/` をそのまま配信する（例: `python3 -m http.server` を frontend/ で）。
localhost で開くと本番には繋がず、端末の中だけで動くデモ（架空のデータ入り）になる。

## 本番

1. Supabase で新しいプロジェクトを作る
2. SQL Editor で `supabase/schema.sql` を実行する
3. Authentication → Providers → Email を有効にする
4. 公開URLでアプリを開き、設定画面で Project URL と anon キーを入力して登録する
5. 二人ともアカウントを作ったら、Authentication の「Allow new users to sign up」をオフにする（以後、新しい登録はできない）

## ディレクトリ

```
frontend/            GitHub Pages に置く静的サイト
  index.html         シェル（上のバー・下部タブ・ボトムシート）
  css/style.css      トークンと部品
  js/app.js          起動とルーター
  js/store.js        データ（デモ＝localStorage／本番＝Supabase）
  js/money.js        残高・引き落とし・真のお金・予測の計算
  js/views/          記入・支出・これから・共同財布・設定・ログイン
supabase/schema.sql  テーブルと RLS
docs/DECISIONS.md    決めたことの記録
design/              デザインの叩き台と試作
```
