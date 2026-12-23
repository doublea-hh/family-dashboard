import { NextResponse } from "next/server";
import { getSession } from "../../../../lib/session";
import { db } from "../../../../lib/db";

export async function POST(request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "signin" }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const key = String(b.key || "").slice(0, 300);
  const state = ["added", "dismissed", "open"].includes(b.state) ? b.state : null;
  if (!key || !state) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const sql = await db();
  await sql`INSERT INTO action_state (key, state, updated_by) VALUES (${key}, ${state}, ${session.email})
            ON CONFLICT (key) DO UPDATE SET state = EXCLUDED.state, updated_by = EXCLUDED.updated_by, updated_at = now()`;
  return NextResponse.json({ ok: true });
}
