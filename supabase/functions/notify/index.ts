// notify — 時刻が来た通知を Web Push で送る（pg_cron が5分ごとに呼ぶ）
//
// 送るのは { k: 種類, t: 重複よけの印 } だけ。文はスマホのサービスワーカーが種類から組み立てるので、
// 金額・口座名・メモは、この関数にも、Apple / Google の通知の仕組みにも渡らない。
//
// 秘密の設定（supabase secrets set）：
//   VAPID_KEYS   … gen-keys.ts が出す JSON（秘密鍵を含む。ここ以外に置かない）
//   VAPID_SUBJECT … 連絡先（例 mailto:you@example.com）
// SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY は Supabase が自動で入れる。
import { createClient } from "npm:@supabase/supabase-js@2";
import * as webpush from "jsr:@negrel/webpush@0.5.0";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(URL_, SERVICE, { auth: { persistSession: false } });

const vapidKeys = await webpush.importVapidKeys(JSON.parse(Deno.env.get("VAPID_KEYS")!), { extractable: false });
const app = await webpush.ApplicationServer.new({ contactInformation: Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@example.com", vapidKeys });

// 種類ごとの設定名（settings.notify.kinds のキー）。量のプリセットは push.js と同じ
const PREF: Record<string, string> = { short7: "short", short3: "short", short1: "short", short0: "short", payday: "payday", card: "card", yearly: "yearly", datelow: "datelow", forgot: "forgot", partner: "partner", monthly: "monthly" };
const LV: Record<string, string[]> = { few: ["short", "payday"], mid: ["short", "payday", "card", "yearly", "datelow"], many: ["short", "payday", "card", "yearly", "datelow", "forgot", "partner", "monthly"] };
const wants = (n: any, kind: string) => {
  if (!n?.on) return false;
  const k = PREF[kind];
  if (n.kinds && k in n.kinds) return !!n.kinds[k];
  return (LV[n.level] ?? LV.mid).includes(k);
};

Deno.serve(async (req) => {
  if (req.headers.get("Authorization") !== `Bearer ${SERVICE}`) return new Response("forbidden", { status: 403 });

  // 時刻が来た行を取る（遅れても12時間以内のものだけ送る。それより古いものは送らずに閉じる）
  const now = new Date(), stale = new Date(now.getTime() - 12 * 3600e3);
  const { data: due, error } = await db.from("push_queue").select("id,user_id,kind,tag,send_at").is("sent_at", null).lte("send_at", now.toISOString()).limit(500);
  if (error) return new Response(error.message, { status: 500 });
  if (!due?.length) return Response.json({ sent: 0 });

  const users = [...new Set(due.map((r) => r.user_id))];
  const [{ data: subs }, { data: sets }] = await Promise.all([
    db.from("push_subs").select("id,user_id,endpoint,p256dh,auth").in("user_id", users),
    db.from("settings").select("user_id,notify").in("user_id", users),
  ]);
  const pref = new Map((sets ?? []).map((s) => [s.user_id, s.notify]));
  let sent = 0;
  const gone: string[] = [];
  for (const r of due) {
    if (new Date(r.send_at) >= stale && wants(pref.get(r.user_id), r.kind)) {
      for (const s of (subs ?? []).filter((s) => s.user_id === r.user_id)) {
        try {
          await app.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } })
            .pushTextMessage(JSON.stringify({ k: r.kind, t: r.tag }), { ttl: 6 * 3600 } as webpush.PushMessageOptions);
          sent++;
        } catch (e) {
          if (e instanceof webpush.PushMessageError && e.isGone()) gone.push(s.id);
          else console.error("push", r.kind, String(e));
        }
      }
    }
    await db.from("push_queue").update({ sent_at: now.toISOString() }).eq("id", r.id);
  }
  if (gone.length) await db.from("push_subs").delete().in("id", [...new Set(gone)]);
  // 送ってから60日たった行は消す
  await db.from("push_queue").delete().lt("sent_at", new Date(now.getTime() - 60 * 864e5).toISOString());
  return Response.json({ sent, gone: gone.length });
});
