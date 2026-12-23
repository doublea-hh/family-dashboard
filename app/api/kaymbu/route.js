import { NextResponse } from "next/server";
import { getSession } from "../../../lib/session";
import { db } from "../../../lib/db";
import { decrypt } from "../../../lib/crypto";
import { refreshAccess } from "../../../lib/google";
import { MODEL, digestEmail } from "../../../lib/ai";

export const maxDuration = 120;

const QUERY = "kaymbu newer_than:60d";
const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";

function header(msg, name) {
  const h = (msg.payload?.headers || []).find((x) => x.name.toLowerCase() === name.toLowerCase());
  return h ? h.value : "";
}

function decode(data) {
  return Buffer.from(data || "", "base64url").toString("utf8");
}

function bodyText(part) {
  if (!part) return "";
  if (part.mimeType === "text/plain" && part.body?.data) return decode(part.body.data);
  for (const p of part.parts || []) {
    const t = bodyText(p);
    if (t) return t;
  }
  if (part.mimeType === "text/html" && part.body?.data) {
    return decode(part.body.data)
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"');
  }
  return "";
}

function clean(text) {
  return text
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim()
    .slice(0, 2000);
}

async function fetchJson(url, auth, tries = 3) {
  for (let i = 0; ; i++) {
    const res = await fetch(url, auth);
    const data = await res.json().catch(() => ({}));
    const busy = res.status === 429 || (res.status === 403 && /rate|limit|concurrent/i.test(JSON.stringify(data.error || "")));
    if (busy && i < tries - 1) {
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
      continue;
    }
    return { res, data, busy };
  }
}

async function forAccount(sql, acct) {
  let access;
  try {
    access = (await refreshAccess(decrypt(acct.refresh_token_enc))).access_token;
  } catch (e) {
    console.error("gmail_refresh_failed", acct.email, e.code || e.message);
    if (e.code === "invalid_grant") {
      await sql`UPDATE linked_accounts SET needs_relink = TRUE WHERE email = ${acct.email}`;
      return { email: acct.email, needsRelink: true, error: "Google sign-in expired", messages: [] };
    }
    return { email: acct.email, needsRelink: false, error: "Google didn't respond, try again", messages: [] };
  }
  const auth = { headers: { Authorization: "Bearer " + access } };
  const { res, data: list, busy } = await fetchJson(GMAIL + "/messages?maxResults=25&q=" + encodeURIComponent(QUERY), auth);
  if (!res.ok) {
    const reason = list.error?.errors?.[0]?.reason || list.error?.status || "HTTP " + res.status;
    console.error("gmail_list_failed", acct.email, res.status, reason);
    const scopeProblem = res.status === 401 || /insufficient|scope/i.test(JSON.stringify(list.error || ""));
    if (scopeProblem && !busy) {
      await sql`UPDATE linked_accounts SET needs_relink = TRUE WHERE email = ${acct.email}`;
      return { email: acct.email, needsRelink: true, error: "Gmail permission missing", messages: [] };
    }
    return { email: acct.email, needsRelink: false, error: "Gmail busy, refresh in a minute", messages: [] };
  }
  if (acct.needs_relink) await sql`UPDATE linked_accounts SET needs_relink = FALSE WHERE email = ${acct.email}`;
  const ids = (list.messages || []).map((m) => m.id);
  const messages = [];
  for (let i = 0; i < ids.length; i += 5) {
    const chunk = await Promise.all(
      ids.slice(i, i + 5).map(async (id) => {
        const { res: r, data: m } = await fetchJson(GMAIL + "/messages/" + id + "?format=full", auth);
        if (!r.ok) return null;
        return {
          id,
          account: acct.email,
          subject: header(m, "Subject") || "(no subject)",
          from: header(m, "From").replace(/<[^>]*>/, "").replace(/"/g, "").trim(),
          date: new Date(Number(m.internalDate || 0)).toISOString(),
          body: clean(bodyText(m.payload)) || m.snippet || "",
          link: "https://mail.google.com/mail/?authuser=" + encodeURIComponent(acct.email) + "#all/" + id,
        };
      })
    );
    messages.push(...chunk.filter(Boolean));
  }
  return { email: acct.email, needsRelink: false, messages };
}

async function addDigests(sql, messages) {
  if (!messages.length) return { aiError: null };
  const ids = messages.map((m) => m.id);
  const rows = await sql`SELECT account, message_id, digest FROM email_digests WHERE message_id = ANY(${ids})`;
  const cached = new Map(rows.map((r) => [r.account + "|" + r.message_id, r.digest]));
  const todo = [];
  for (const m of messages) {
    const d = cached.get(m.account + "|" + m.id);
    if (d) m.digest = d;
    else todo.push(m);
  }
  let aiError = null;
  const batch = todo.slice(0, 15);
  for (let i = 0; i < batch.length; i += 5) {
    await Promise.all(
      batch.slice(i, i + 5).map(async (m) => {
        try {
          const d = await digestEmail(m);
          m.digest = d;
          await sql`INSERT INTO email_digests (account, message_id, digest, model)
                    VALUES (${m.account}, ${m.id}, ${JSON.stringify(d)}::jsonb, ${MODEL})
                    ON CONFLICT DO NOTHING`;
        } catch (e) {
          console.error("digest_failed", e.status || "", e.message);
          aiError = e.message;
        }
      })
    );
  }
  return { aiError, pending: todo.length - batch.length };
}

export async function GET() {
  if (!(await getSession())) return NextResponse.json({ error: "signin" }, { status: 401 });
  const sql = await db();
  const accounts = await sql`SELECT email, refresh_token_enc, needs_relink FROM linked_accounts`;
  const results = await Promise.all(accounts.map((a) => forAccount(sql, a)));
  const messages = results.flatMap((r) => r.messages).sort((a, b) => b.date.localeCompare(a.date));
  const { aiError, pending } = await addDigests(sql, messages);
  const keys = messages.flatMap((m) => (m.digest?.actions || []).map((_, i) => m.account + "|" + m.id + "|" + i));
  const states = keys.length ? await sql`SELECT key, state FROM action_state WHERE key = ANY(${keys})` : [];
  const stateMap = Object.fromEntries(states.map((s) => [s.key, s.state]));
  return NextResponse.json({
    messages,
    linked: accounts.length,
    needsRelink: results.filter((r) => r.needsRelink).map((r) => r.email),
    aiError,
    pending: pending || 0,
    actionState: stateMap,
    searched: results.map((r) => ({ email: r.email, found: r.messages.length, error: r.error || null })),
  });
}
