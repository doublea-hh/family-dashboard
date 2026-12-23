import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSession } from "../../../../lib/session";
import { APP_URL, GMAIL_READONLY, authUrl } from "../../../../lib/google";

export async function GET(request) {
  const mode = new URL(request.url).searchParams.get("mode") === "link" ? "link" : "signin";
  if (mode === "link" && !(await getSession())) return NextResponse.redirect(APP_URL + "/?error=signin_first");

  const state = randomBytes(16).toString("hex");
  (await cookies()).set("fhq_oauth", mode + ":" + state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  const url =
    mode === "signin"
      ? authUrl({ state, scopes: ["openid", "email", "profile"], prompt: "select_account" })
      : authUrl({
          state,
          scopes: ["openid", "email", GMAIL_READONLY],
          offline: true,
          prompt: "consent select_account",
        });
  return NextResponse.redirect(url);
}
