# 通知（Web Push）を本番で動かす手順

アプリの側（PWA・設定画面・予定表づくり）はできています。Supabase をつないだあと、次の4つで通知が届くようになります。

1. **鍵を作る**（手元で1回だけ。Deno が必要）
   ```bash
   deno run supabase/functions/notify/gen-keys.ts
   ```
   出力の1行目は秘密鍵を含む JSON、2行目は公開鍵です。
2. **秘密の設定を入れて、関数を置く**
   ```bash
   supabase secrets set VAPID_KEYS='（1行目）' VAPID_SUBJECT='mailto:（連絡先）'
   supabase functions deploy notify --no-verify-jwt
   ```
   関数の中で、service_role キー以外からの呼び出しを断っています。
3. **5分ごとに呼ぶ**：Supabase の Database → Extensions で `pg_cron` と `pg_net` を有効にし、`supabase/schema.sql` の最後にあるコメントの SQL を実行します。
4. **アプリに公開鍵を入れる**：設定 →「Supabase の接続先」→「通知の公開鍵（VAPID）」に2行目を入れます。

## 端末ごとに
- **iPhone・iPad**（iOS 16.4 以降）：Safari で開き、共有 →「ホーム画面に追加」。ホーム画面のアイコンから開いて、設定 → 通知 →「この端末で受け取る」。
- **パソコン・Android**：設定 → 通知 →「この端末で受け取る」。Chrome / Edge ではアドレスバーからアプリとして入れることもできます。

## 安全のための決まり
- 通知に載るのは種類（例 `short1`）と重複よけの印だけです。金額・口座名・メモは、Supabase の予定表にも、Apple / Google の通知の仕組みにも、ロック画面にも出ません。
- 予定表は端末が作ります。サーバーはお金の計算をしません。
- 秘密鍵は Supabase の秘密の設定にだけ置き、アプリやリポジトリには入れません。
