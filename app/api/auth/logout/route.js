import { NextResponse } from "next/server";
import { clearSession } from "../../../../lib/session";
import { APP_URL } from "../../../../lib/google";

export async function POST() {
  await clearSession();
  return NextResponse.redirect(APP_URL + "/", 303);
}
