// PeZe: odosiela push upozornenia. Volá ho plánovač (pg_cron) každú minútu.
// Tajné hodnoty (VAPID_*, CRON_SECRET) sú v Edge Functions → Secrets, nikdy v kóde.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

type Rule = { id: string; dow: number; t: string; title: string; body: string };

const DOW: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

function localParts(now: Date, tz: string) {
  const f = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(now)) p[x.type] = x.value;
  return { dow: DOW[p.weekday], t: `${p.hour}:${p.minute}`, d: `${p.year}-${p.month}-${p.day}` };
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) {
    return new Response("forbidden", { status: 403 });
  }
  webpush.setVapidDetails(
    Deno.env.get("VAPID_SUBJECT")!,
    Deno.env.get("VAPID_PUBLIC_KEY")!,
    Deno.env.get("VAPID_PRIVATE_KEY")!,
  );
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const now = new Date();
  const { data: users, error } = await sb.from("reminders").select("user_id, tz, rules");
  if (error) return new Response(error.message, { status: 500 });

  let sent = 0, removed = 0;
  for (const u of users ?? []) {
    let lp;
    try { lp = localParts(now, u.tz); } catch { continue; }
    const due = ((u.rules ?? []) as Rule[]).filter((r) => r.dow === lp.dow && r.t === lp.t);
    if (!due.length) continue;
    const { data: subs } = await sb.from("push_subs").select("id, endpoint, p256dh, auth").eq("user_id", u.user_id);
    if (!subs?.length) continue;
    for (const r of due) {
      // Zápis do push_sent je zámok: ak už riadok existuje, upozornenie sa neposiela druhýkrát.
      const ins = await sb.from("push_sent").insert({ user_id: u.user_id, rule_id: r.id, d: lp.d });
      if (ins.error) continue;
      const payload = JSON.stringify({ title: r.title, body: r.body, tag: r.id });
      for (const s of subs) {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
          sent++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) { await sb.from("push_subs").delete().eq("id", s.id); removed++; }
        }
      }
    }
  }
  return new Response(JSON.stringify({ sent, removed }), { headers: { "Content-Type": "application/json" } });
});
