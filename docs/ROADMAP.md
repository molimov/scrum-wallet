# SCRUM WALLET これからのアップデート案（2026-12-19 調査）

> 12/19 回答済み。採用・見送りと実装の内容は DECISIONS.md の「アップデート案への回答と実装」。
> 残り：通知（量・ロック画面の金額）、貯金箱（形・遊び方）、旅行の絵（出し方）を design/viz/9-next.html で決める。

## A. いまアップデートした方が良いもの
1. **月ごとの推移** — 最初の要件「月ごとの推移を見られる」がまだ無い。出費タブに月の棒グラフ（カテゴリ別・前の月との差）を足す。
2. **メモの暗号化** — 「乗っ取られても問題ない」方針の残り。メモだけは自由な文なので、端末で暗号化してから保存する。
3. **残高合わせ** — 記入漏れで計算と実際の残高がずれる。通帳の額を入れると差を「調整」として記録する（表は作成済み）。
4. **引き落とし前の残高不足の警告** — 残高の流れで、ある口座が引き落とし日に足りなくなるなら、残高タブの上に「12/27 三井住友 普通が ¥◯ 足りません」と出す。
5. **年払いの月割り** — 年会費・保険などを月割りにして「年払いのために毎月 ◯円」を真のお金から引けるようにする（YNAB の True Expenses と同じ考え）。

## B. 今後視野に入れたいもの
1. **ホーム画面に追加（PWA）と通知** — iOS 16.4 以降はホーム画面に追加した Web アプリに通知を送れる。給料日・引き落とし前日・デート予算の残りを知らせる。
2. **パスキーでログイン** — Supabase Auth が 2026-05 にパスキーをベータ公開。パスワードを盗まれる心配が減る（API が変わる可能性あり）。
3. **カード明細 CSV の取り込み** — 楽天 e-NAVI などは請求確定分を CSV で出せる。記入済みの支出と突き合わせて、漏れだけを足す。カード番号の列は読み込まない。
4. **ふたりの精算** — 立て替え・割り勘を記録し、月末に「どちらがいくら払えば五分五分か」を出す（Honeydue の settle up に当たる）。
5. **レシート読み取り** — Zaim などが AI OCR を強化中。画像を外に送らない方法（端末内の読み取り）を優先して検討する。

## C. イノベーティブなもの
1. **もしも線** — 買う前に金額を入れると、残高の流れに「買った場合」の点線が重なり、月末や引き落とし日にどうなるかが見える。
2. **あと何日暮らせるか** — 真のお金を、最近の1日の出費で割って「あと◯日分」を出す（YNAB の Age of Money / Days of Buffering の考え）。
3. **旅行積立の絵が完成していく** — 行き先の絵（Gemini で生成）を、二人の積立が進むほどパズルのように埋めていく。
4. **ひとことで記入** — 「昨日 スタバ 680 PayPay」と書くと、日付・金額・カテゴリ・払い方に分けて入る。解析は端末の中だけで行い、外へは送らない。
5. **デートの思い出帳** — 共同の支出に写真と場所を付けると、二人の思い出として時系列に並ぶ。家計簿を「振り返りたくなるもの」にする。

## 出典
- 家計簿アプリの AI レシート・AI 診断：https://resemom.jp/release/prtimes/20260401/176956.html ・ https://www.appbank.net/2026/05/29/iphone-news/3009539.php
- iOS の Web アプリ通知：https://webkit.org/?p=13878 ・ https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide
- Supabase のパスキー：https://supabase.com/changelog/46458-passkeys-for-supabase-auth-beta
- 楽天カードの CSV：https://www.rakuten-card.co.jp/e-navi/p/rc/e-navi/statement/popup2.html
- カップル向けアプリ（Honeydue / Monarch）：https://www.experian.com/blogs/ask-experian/honeydue-app-review/ ・ https://www.nerdwallet.com/finance/learn/monarch-money-app-review
- YNAB（True Expenses・Age of Money）：https://www.ynab.com/blog/what-is-a-sinking-fund ・ https://www.ynab.com/blog/what-is-the-ideal-age-of-money
