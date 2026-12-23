import { getSession } from "../lib/session";
import Dashboard from "./Dashboard";

export const dynamic = "force-dynamic";

const ERRORS = {
  not_allowed: "That Google account isn't on the Family HQ list.",
  expired: "The sign-in took too long. Please try again.",
  google: "Google didn't complete the sign-in. Please try again.",
  access_denied: "Sign-in was cancelled.",
  signin_first: "Please sign in first.",
  no_gmail: "Google didn't grant Gmail access. Link the inbox again and tick the box that lets Family HQ read your email.",
  no_refresh: "Google didn't return a long-lived permission. Please link the inbox again.",
};

export default async function Page({ searchParams }) {
  const sp = (await searchParams) || {};
  const session = await getSession();
  if (!session) {
    return (
      <div className="login-wrap">
        <main className="login">
          <span className="avatar">F</span>
          <h1>Family HQ</h1>
          <p className="lede">Private family dashboard. Sign in with an approved Google account.</p>
          {sp.error ? (
            <p className="alert">
              {ERRORS[sp.error] || "Something went wrong. Please try again."}
              {sp.who ? " (" + sp.who + ")" : ""}
              {sp.detail ? " [" + sp.detail + "]" : ""}
            </p>
          ) : null}
          <a className="primary" href="/api/auth/login?mode=signin">
            Sign in with Google
          </a>
        </main>
      </div>
    );
  }
  const notice = sp.linked
    ? "Linked " + sp.linked + ". Daycare emails from that inbox now appear in Kids & school."
    : sp.error
      ? ERRORS[sp.error] || "Something went wrong. Please try again."
      : "";
  return <Dashboard email={session.email} notice={notice} />;
}
