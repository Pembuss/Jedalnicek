// PeZe: správa používateľov pre správcu (vytvorenie, zoznam, zmazanie, reset hesla).
// Volá ju appka s prihlasovacím tokenom správcu. Účty sa vytvárajú bez e-mailov: meno -> meno@peze.invalid.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const NAME = /^[a-z0-9._-]{3,30}$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "Nepodporovaná metóda." }, 405);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = await sb.auth.getUser(jwt);
  const caller = who?.user;
  if (!caller) return json({ error: "Neplatné prihlásenie." }, 401);

  const { data: adm } = await sb.from("admins").select("user_id").eq("user_id", caller.id).maybeSingle();
  const isAdmin = !!adm;

  let body: Record<string, string>;
  try { body = await req.json(); } catch { return json({ error: "Neplatná požiadavka." }, 400); }
  if (body.action === "whoami") return json({ admin: isAdmin });
  if (!isAdmin) return json({ error: "Len správca." }, 403);

  const pw = String(body.password ?? "");
  if (body.action === "list") {
    const { data, error } = await sb.auth.admin.listUsers({ perPage: 200 });
    if (error) return json({ error: error.message }, 500);
    const { data: admins } = await sb.from("admins").select("user_id");
    const set = new Set((admins ?? []).map((a) => a.user_id));
    const users = data.users
      .filter((u) => (u.email ?? "").endsWith("@peze.invalid"))
      .map((u) => ({ id: u.id, username: (u.email ?? "").split("@")[0], admin: set.has(u.id), created_at: u.created_at }));
    return json({ users });
  }
  if (body.action === "create") {
    const name = String(body.username ?? "").toLowerCase();
    if (!NAME.test(name)) return json({ error: "Neplatné meno (3 až 30 znakov: a-z, 0-9, . _ -)." }, 400);
    if (pw.length < 8) return json({ error: "Heslo musí mať aspoň 8 znakov." }, 400);
    const { data: created, error } = await sb.auth.admin.createUser({ email: `${name}@peze.invalid`, password: pw, email_confirm: true });
    if (error) return json({ error: /already|exists|registered/i.test(error.message) ? "Používateľ s týmto menom už existuje." : error.message }, 400);
    // Nový používateľ vstúpi do domácnosti správcu (ak ešte neexistuje, vytvorí sa).
    const { data: mem } = await sb.from("members").select("household_id").eq("user_id", caller.id).maybeSingle();
    let hid = mem?.household_id as string | undefined;
    if (!hid) {
      const { data: h, error: he } = await sb.from("households").insert({}).select("id").single();
      if (he) return json({ error: he.message }, 500);
      hid = h.id as string;
      await sb.from("members").insert({ user_id: caller.id, household_id: hid });
    }
    const { error: me } = await sb.from("members").insert({ user_id: created.user!.id, household_id: hid });
    if (me) return json({ error: me.message }, 500);
    return json({ ok: true });
  }
  if (body.action === "delete") {
    if (body.id === caller.id) return json({ error: "Seba zmazať nemôžete." }, 400);
    const { error } = await sb.auth.admin.deleteUser(body.id);
    return error ? json({ error: error.message }, 400) : json({ ok: true });
  }
  if (body.action === "password") {
    if (pw.length < 8) return json({ error: "Heslo musí mať aspoň 8 znakov." }, 400);
    const { error } = await sb.auth.admin.updateUserById(body.id, { password: pw });
    return error ? json({ error: error.message }, 400) : json({ ok: true });
  }
  return json({ error: "Neznáma akcia." }, 400);
});
