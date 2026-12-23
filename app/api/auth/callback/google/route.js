import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createSession, getSession, isAllowed } from "../../../../../lib/session";
import { APP_URL, exchangeCode, idTokenEmail } from "../../../../../lib/google";
import { encrypt } from "../../../../../lib/crypto";
import { db } from "../../../../../lib/db";

const back = (q) => NextResponse.redirect(APP_URL + "/?" + q);

export async function GET(request) {
  const url = new URL(request.url);
  const jar = await cookies();
  const saved = jar.get("fhq_oauth")?.value || "";
  jar.delete("fhq_oauth");
  const [mode, state] = saved.split(":");

  if (url.searchParams.get("error")) return back("error=" + encodeURIComponent(url.searchParams.get("error")));
  if (!state || state !== url.searchParams.get("state")) return back("error=expired");

  let tokens;
  try {
    tokens = await exchangeCode(url.searchParams.get("code") || "");
  } catch (e) {
    console.error("google_token_exchange_failed", e.code || e.message);
    return back("error=google&detail=" + encodeURIComponent(e.code || "unknown"));
  }
  const email = idTokenEmail(tokens.id_token || "");
  if (!email) {
    console.error("google_no_email_in_id_token");
    return back("error=google&detail=no_email");
  }

  if (mode === "signin") {
    if (!isAllowed(email)) return back("error=not_allowed&who=" + encodeURIComponent(email));
    await createSession(email);
    return back("welcome=1");
  }

  const session = await getSession();
  if (!session) return back("error=signin_first");
  if (!String(tokens.scope || "").includes("gmail.readonly")) return back("error=no_gmail");
  if (!tokens.refresh_token) return back("error=no_refresh");
  const sql = await db();
  await sql`INSERT INTO linked_accounts (email, refresh_token_enc, linked_by, needs_relink)
            VALUES (${email}, ${encrypt(tokens.refresh_token)}, ${session.email}, FALSE)
            ON CONFLICT (email) DO UPDATE SET refresh_token_enc = EXCLUDED.refresh_token_enc,
              linked_by = EXCLUDED.linked_by, needs_relink = FALSE, linked_at = now()`;
  return back("linked=" + encodeURIComponent(email));
}
