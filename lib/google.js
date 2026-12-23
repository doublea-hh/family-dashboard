export const APP_URL = "https://family-dashboard-double-a-hh.vercel.app";
export const REDIRECT_URI = APP_URL + "/api/auth/callback/google";
export const GMAIL_READONLY = "https://www.googleapis.com/auth/gmail.readonly";
const clientId = () => (process.env.GOOGLE_CLIENT_ID || "").trim();

export function authUrl({ state, scopes, offline, prompt, loginHint }) {
  const p = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: scopes.join(" "),
    state,
    prompt,
  });
  if (offline) p.set("access_type", "offline");
  if (loginHint) p.set("login_hint", loginHint);
  return "https://accounts.google.com/o/oauth2/v2/auth?" + p.toString();
}

async function tokenRequest(params) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId(),
      client_secret: (process.env.GOOGLE_CLIENT_SECRET || "").trim(),
      ...params,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "token_error");
    err.code = data.error;
    throw err;
  }
  return data;
}

export const exchangeCode = (code) =>
  tokenRequest({ code, redirect_uri: REDIRECT_URI, grant_type: "authorization_code" });

export const refreshAccess = (refresh_token) => tokenRequest({ refresh_token, grant_type: "refresh_token" });

// The id_token comes straight from Google's token endpoint over TLS, so reading its claims is safe here.
export function idTokenEmail(idToken) {
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
    return payload.email_verified === false ? null : (payload.email || "").toLowerCase();
  } catch {
    return null;
  }
}

export async function revoke(token) {
  try {
    await fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(token), { method: "POST" });
  } catch {
    /* best effort */
  }
}
