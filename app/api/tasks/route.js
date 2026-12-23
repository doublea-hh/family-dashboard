import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getSession } from "../../../lib/session";
import { db } from "../../../lib/db";

const AREAS = ["kids", "health", "home", "business"];
const OWNERS = ["Roopa", "Husband", "Both"];

export async function GET() {
  if (!(await getSession())) return NextResponse.json({ error: "signin" }, { status: 401 });
  const sql = await db();
  const rows = await sql`SELECT id, title, area, owner, to_char(due, 'YYYY-MM-DD') AS due, done, source
                         FROM tasks ORDER BY done, due NULLS LAST, created_at`;
  return NextResponse.json({ tasks: rows });
}

export async function POST(request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "signin" }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const title = String(b.title || "").trim().slice(0, 300);
  if (!title || !AREAS.includes(b.area)) return NextResponse.json({ error: "bad_task" }, { status: 400 });
  const owner = OWNERS.includes(b.owner) ? b.owner : "Both";
  const due = /^\d{4}-\d{2}-\d{2}$/.test(b.due || "") ? b.due : null;
  const source = b.source ? String(b.source).slice(0, 300) : null;
  const sql = await db();
  await sql`INSERT INTO tasks (id, title, area, owner, due, source, created_by)
            VALUES (${randomUUID()}, ${title}, ${b.area}, ${owner}, ${due}, ${source}, ${session.email})`;
  return NextResponse.json({ ok: true });
}
