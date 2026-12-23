import { NextResponse } from "next/server";
import { allowedEmails, getSession } from "../../../lib/session";
import { db } from "../../../lib/db";
import { MODEL } from "../../../lib/ai";

export async function GET() {
  if (!(await getSession())) return NextResponse.json({ error: "signin" }, { status: 401 });
  let database = { ok: false };
  try {
    const sql = await db();
    const [t] = await sql`SELECT count(*)::int AS n FROM tasks`;
    const [d] = await sql`SELECT count(*)::int AS n FROM email_digests`;
    database = { ok: true, tasks: t.n, digests: d.n };
  } catch (e) {
    database = { ok: false, error: String(e.message || e).slice(0, 120) };
  }
  return NextResponse.json({
    allowed: allowedEmails(),
    database,
    ai: { model: MODEL },
    google: { configured: !!process.env.GOOGLE_CLIENT_ID },
  });
}
