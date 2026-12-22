// 通知の鍵（VAPID）を作る。手元で一度だけ実行する：
//   deno run supabase/functions/notify/gen-keys.ts
// 1行目（秘密・JSON）→ supabase secrets set VAPID_KEYS='…'
// 2行目（公開）      → アプリの設定「Supabase の接続先」の「通知の公開鍵（VAPID）」へ
import * as webpush from "jsr:@negrel/webpush@0.5.0";
const keys = await webpush.generateVapidKeys({ extractable: true });
console.log(JSON.stringify(await webpush.exportVapidKeys(keys)));
console.log(await webpush.exportApplicationServerKey(keys));
