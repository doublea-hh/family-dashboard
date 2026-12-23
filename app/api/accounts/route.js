import { NextResponse } from "next/server";
import { getSession } from "../../../lib/session";
import { db } from "../../../lib/db";
import { decrypt } from "../../../lib/crypto";
import { revoke } from "../../../lib/google";

export async function GET() {
  if (!(await getSession())) return NextResponse.json({ error: "signin" }, { status: 401 });
  const sql = await db();
  const rows = await sql`SELECT email, needs_relink, linked_at FROM linked_accounts ORDER BY linked_at`;
  return NextResponse.json({ accounts: rows });
}

export async function DELETE(request) {
  if (!(await getSession())) return NextResponse.json({ error: "signin" }, { status: 401 });
  const email = (new URL(request.url).searchParams.get("email") || "").toLowerCase();
  const sql = await db();
  const rows = await sql`DELETE FROM linked_accounts WHERE email = ${email} RETURNING refresh_token_enc`;
  if (rows[0]) {
    try {
      await revoke(decrypt(rows[0].refresh_token_enc));
    } catch {
      /* already unusable */
    }
  }
  return NextResponse.json({ ok: true });
}
