import { NextResponse } from "next/server";
import { getSession } from "../../../../lib/session";
import { db } from "../../../../lib/db";

export async function PATCH(request, { params }) {
  if (!(await getSession())) return NextResponse.json({ error: "signin" }, { status: 401 });
  const { id } = await params;
  const b = await request.json().catch(() => ({}));
  const sql = await db();
  if ("done" in b) await sql`UPDATE tasks SET done = ${!!b.done} WHERE id = ${id}`;
  if ("due" in b) {
    const due = /^\d{4}-\d{2}-\d{2}$/.test(b.due || "") ? b.due : null;
    await sql`UPDATE tasks SET due = ${due} WHERE id = ${id}`;
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request, { params }) {
  if (!(await getSession())) return NextResponse.json({ error: "signin" }, { status: 401 });
  const { id } = await params;
  const sql = await db();
  await sql`DELETE FROM tasks WHERE id = ${id}`;
  return NextResponse.json({ ok: true });
}
