"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AREAS, BANKS, OWNERS, VERSION } from "./data";
import { Icon } from "./icons";
import { ClosuresCard, MiniCalendar } from "./calendar";
import { DocumentsCard } from "./docs";

const TABS = [{ id: "today", name: "Today" }, ...AREAS.map((a) => ({ id: a.id, name: a.name })), { id: "finance", name: "Finance" }];
const ICON = { today: "today", kids: "kids", health: "health", home: "home", business: "business", finance: "finance", connections: "connections" };

function firstName(email) {
  const base = (email || "").split("@")[0].split(/[._-]/)[0] || "";
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function Card({ title, sub, action, className, children }) {
  return (
    <section className={"card " + (className || "")}>
      {title ? (
        <div className="card-head">
          <div>
            <h3>{title}</h3>
            {sub ? <p className="card-sub">{sub}</p> : null}
          </div>
          {action || null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

async function api(path, opts) {
  const res = await fetch(path, { ...opts, headers: { "Content-Type": "application/json" } });
  if (res.status === 401) {
    window.location.href = "/";
    return null;
  }
  return res.json().catch(() => null);
}

function dueLabel(due) {
  if (!due) return { text: "No date", tone: "muted" };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(due + "T00:00:00");
  const days = Math.round((d - today) / 86400000);
  if (days < 0) return { text: `${-days}d overdue`, tone: "late" };
  if (days === 0) return { text: "Today", tone: "soon" };
  if (days === 1) return { text: "Tomorrow", tone: "soon" };
  if (days <= 7) return { text: `In ${days} days`, tone: "soon" };
  return { text: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }), tone: "muted" };
}

function isoDay(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

// The next weekday after the email arrived (or after today, if that has passed): when "please bring" items are due.
function nextDropOff(fromIso) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let d = new Date(fromIso);
  d.setHours(0, 0, 0, 0);
  if (d < today) d = new Date(today);
  do d.setDate(d.getDate() + 1);
  while (d.getDay() === 0 || d.getDay() === 6);
  return isoDay(d);
}

function DueEditor({ task, onSetDue }) {
  const [editing, setEditing] = useState(false);
  const due = dueLabel(task.due);
  if (editing)
    return (
      <input
        type="date"
        className="due-input"
        autoFocus
        defaultValue={task.due || ""}
        onBlur={() => setEditing(false)}
        onChange={(e) => {
          onSetDue(task, e.target.value);
          setEditing(false);
        }}
        aria-label={"Due date for " + task.title}
      />
    );
  return (
    <button className={"due-btn due " + due.tone} onClick={() => setEditing(true)} title="Change date">
      {task.due ? due.text : "Add date"}
    </button>
  );
}

function TaskRow({ task, onToggle, onRemove, onSetDue, compact }) {
  if (compact)
    return (
      <li className="task compact">
        <label>
          <input type="checkbox" checked={task.done} onChange={() => onToggle(task)} />
          <span className="task-title">{task.title}</span>
        </label>
        <span className="task-meta">
          <DueEditor task={task} onSetDue={onSetDue} />
          <button className="x" onClick={() => onRemove(task)} aria-label={"Remove " + task.title} title="Remove">
            ×
          </button>
        </span>
      </li>
    );
  return (
    <li className={"task" + (task.done ? " done" : "")}>
      <label>
        <input type="checkbox" checked={task.done} onChange={() => onToggle(task)} />
        <span className="task-title">{task.title}</span>
      </label>
      <span className="task-meta">
        {task.source ? (
          <a className="pill" href={task.source} target="_blank" rel="noreferrer">
            Email
          </a>
        ) : null}
        <span className="pill">{task.owner}</span>
        {!task.done ? <DueEditor task={task} onSetDue={onSetDue} /> : null}
        <button className="ghost" onClick={() => onRemove(task)} aria-label={"Remove " + task.title}>
          Remove
        </button>
      </span>
    </li>
  );
}

function AddTask({ area, onAdd }) {
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [owner, setOwner] = useState(OWNERS[0]);
  const listId = "suggest-" + area.id;

  async function submit(e) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    await onAdd({ title: t, due, owner, area: area.id, source: null });
    setTitle("");
    setDue("");
  }

  return (
    <form className="add" onSubmit={submit}>
      <input
        className="grow"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Create a new task…"
        aria-label="Task"
        list={listId}
      />
      <datalist id={listId}>
        {area.starters.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
      <select value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Owner">
        {OWNERS.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
      <button type="submit">Add</button>
    </form>
  );
}

const KIND = {
  daily_sheet: "Daily sheet",
  announcement: "Announcement",
  registration: "Registration",
  billing: "Billing",
  event: "Event",
  photos: "Photos",
  other: "Message",
};

function daycareActions(feed) {
  const out = [];
  for (const m of feed?.messages || []) {
    (m.digest?.actions || []).forEach((a, i) => {
      const key = m.account + "|" + m.id + "|" + i;
      const state = feed.actionState?.[key] || "open";
      const guessed = !a.due && a.type === "bring";
      out.push({
        ...a,
        due: a.due || (guessed ? nextDropOff(m.date) : null),
        guessed,
        key,
        state,
        child: m.digest.child,
        subject: m.subject,
        link: m.link,
        date: m.date,
        urgent: m.digest.urgent,
      });
    });
  }
  return out.sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || b.date.localeCompare(a.date));
}

function DaycareFeed({ feed }) {
  const [open, setOpen] = useState(null);
  if (!feed) return <p className="hint">Reading daycare emails… the first time can take up to a minute.</p>;
  if (!feed.linked)
    return (
      <p className="empty">
        No inbox linked yet. Link annadath@gmail.com in the <strong>Connections</strong> tab to see Kaymbu messages here.
      </p>
    );
  const searched = (
    <p className="hint">
      Searched:{" "}
      {(feed.searched || [])
        .map((s) => s.email + (s.error ? " (error: " + s.error + ")" : " (" + s.found + " found)"))
        .join(", ")}
      {feed.pending ? " · " + feed.pending + " more still to read, refresh in a moment" : ""}
    </p>
  );
  if (!feed.messages.length)
    return (
      <>
        <p className="empty">No Kaymbu emails in the last 60 days.</p>
        {searched}
      </>
    );
  return (
    <>
      {feed.aiError ? <p className="alert">Some emails couldn't be summarized yet ({feed.aiError}).</p> : null}
      <ul className="feed">
        {feed.messages.map((m) => {
          const d = m.digest;
          return (
            <li key={m.account + m.id}>
              <button className="feed-head" onClick={() => setOpen(open === m.id ? null : m.id)}>
                <span className="feed-subject">
                  {d ? <span className="pill">{KIND[d.kind] || "Message"}</span> : null}
                  {d?.urgent ? <span className="pill urgent">Soon</span> : null} {m.subject}
                </span>
                <span className="hint">
                  {d?.child ? d.child + " · " : ""}
                  {new Date(m.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                </span>
                {d?.summary ? <span className="feed-summary">{d.summary}</span> : null}
              </button>
              {open === m.id ? (
                <div className="feed-body">
                  {d?.notes?.length ? (
                    <>
                      <strong>Worth knowing</strong>
                      <ul className="bullets">
                        {d.notes.map((n, i) => (
                          <li key={i}>{n}</li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                  {d?.dates?.length ? (
                    <>
                      <strong>Dates</strong>
                      <ul className="bullets">
                        {d.dates.map((x, i) => (
                          <li key={i}>
                            {new Date(x.date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}: {x.what}
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                  <details>
                    <summary>Full email</summary>
                    <p>{m.body}</p>
                  </details>
                  <div className="feed-actions">
                    <a className="link" href={m.link} target="_blank" rel="noreferrer">
                      Open in Gmail
                    </a>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {searched}
    </>
  );
}

function AreaView({ area, tasks, actions, feed }) {
  const open = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);
  const taskCard = (
    <Card title="Tasks" sub={area.id === "kids" ? "Yours plus anything daycare asks for, added automatically." : area.blurb}>
      <AddTask area={area} onAdd={actions.add} />
      {open.length ? (
        <ul className="tasks">
          {open.map((t) => (
            <TaskRow key={t.id} task={t} onToggle={actions.toggle} onRemove={actions.remove} onSetDue={actions.setDue} />
          ))}
        </ul>
      ) : (
        <p className="empty">Nothing open here.</p>
      )}
      {done.length ? (
        <details>
          <summary>Done ({done.length})</summary>
          <ul className="tasks">
            {done.map((t) => (
              <TaskRow key={t.id} task={t} onToggle={actions.toggle} onRemove={actions.remove} onSetDue={actions.setDue} />
            ))}
          </ul>
        </details>
      ) : null}
    </Card>
  );
  if (area.id !== "kids")
    return (
      <div className="stack">
        {taskCard}
        <DocumentsCard area={area.id} />
      </div>
    );
  return (
    <div className="grid-2">
      {taskCard}
      <div className="stack">
        <DocumentsCard area="kids" />
        <ClosuresCard />
        <Card title="From daycare" sub="Kaymbu messages, newest first" className="scroll-card">
          <div className="scroll-box">
            <DaycareFeed feed={feed} />
          </div>
        </Card>
      </div>
    </div>
  );
}

function Inboxes({ accounts, onUnlink }) {
  return (
    <>
      <ul className="connections">
        {accounts.map((a) => (
          <li key={a.email}>
            <span>
              <strong>{a.email}</strong>
              <span className="hint"> · read-only</span>
            </span>
            <span className="task-meta">
              {a.needs_relink ? (
                <a className="status" href="/api/auth/login?mode=link">
                  Reconnect
                </a>
              ) : (
                <span className="status ok">Connected</span>
              )}
              <button className="ghost" onClick={() => onUnlink(a.email)}>
                Unlink
              </button>
            </span>
          </li>
        ))}
      </ul>
      <a className="primary small" href="/api/auth/login?mode=link">
        Link a Gmail inbox
      </a>
    </>
  );
}

function TodayView({ tasks, actions, goTo, feed }) {
  const open = tasks.filter((t) => !t.done).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
  const today = new Date().toISOString().slice(0, 10);
  const late = open.filter((t) => t.due && t.due < today).length;
  const daycareOpen = open.filter((t) => t.area === "kids" && t.source);
  const latest = (feed?.messages || []).filter((m) => m.digest).slice(0, 3);
  return (
    <div className="today-grid">
      <Card title="Today's timeline" sub="What's due next, across everything" className="timeline">
        {open.length ? (
          AREAS.filter((a) => open.some((t) => t.area === a.id)).map((a) => (
            <div key={a.id} className="tl-section">
              <h4>
                {a.name}
                <span className="tl-count">{open.filter((t) => t.area === a.id).length}</span>
              </h4>
              <ul className="tasks">
                {open
                  .filter((t) => t.area === a.id)
                  .map((t) => (
                    <TaskRow key={t.id} task={t} onToggle={actions.toggle} onRemove={actions.remove} onSetDue={actions.setDue} compact />
                  ))}
              </ul>
            </div>
          ))
        ) : (
          <p className="empty">No tasks yet. Add some in Kids & school or Home & bills.</p>
        )}
        <div className="card-foot">
          <button className="btn ghost-btn" onClick={() => goTo("kids")}>
            Kids & school
          </button>
          <button className="btn" onClick={() => goTo("home")}>
            Home & bills
          </button>
        </div>
      </Card>

      <div className="today-right">
        <div className="stats">
          <div className="stat">
            <span className="num">{open.length}</span>
            <span>open tasks</span>
          </div>
          <div className={"stat" + (late ? " warn" : "")}>
            <span className="num">{late}</span>
            <span>overdue</span>
          </div>
          <button className="stat" onClick={() => goTo("kids")}>
            <span className="num">{daycareOpen.length}</span>
            <span>daycare to-dos</span>
          </button>
        </div>

        <div className="brief-row">
          <Card title="Daycare brief" sub="What daycare has asked for" className="brief" action={<button className="link" onClick={() => goTo("kids")}>View all</button>}>
            {daycareOpen.length ? (
              <ul className="brief-list">
                {daycareOpen.slice(0, 5).map((t) => {
                  const due = dueLabel(t.due);
                  return (
                    <li key={t.id}>
                      <span>{t.title}</span>
                      {t.due ? <span className={"due " + due.tone}>{due.text}</span> : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="empty">{feed ? "Nothing daycare needs right now." : "Reading daycare emails…"}</p>
            )}
          </Card>
          <MiniCalendar dueDates={open.map((t) => t.due).filter(Boolean)} />
        </div>

        <Card title="Latest from daycare" sub="One-line summaries" action={<button className="link" onClick={() => goTo("kids")}>Open</button>}>
          {latest.length ? (
            <div className="tiles">
              {latest.map((m) => (
                <div key={m.account + m.id} className="tile">
                  <span className="pill">{KIND[m.digest.kind] || "Message"}</span>
                  <strong>{m.digest.child || m.subject}</strong>
                  <p>{m.digest.summary}</p>
                  <span className="hint">{new Date(m.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="empty">{feed ? "No summaries yet." : "Loading…"}</p>
          )}
        </Card>
      </div>
    </div>
  );
}

function FinanceView() {
  return (
    <div className="stack">
      <Card title="Accounts" sub="Read-only. Fills in once the banks are connected.">
        <ul className="connections">
          {BANKS.map((b) => (
            <li key={b}>
              <strong>{b}</strong>
              <span className="status">Not connected yet</span>
            </li>
          ))}
        </ul>
      </Card>
      <div className="tiles three">
        <div className="tile">
          <strong>Leak hunt</strong>
          <p>Forgotten subscriptions, food delivery, bank fees, impulse buys and small repeat purchases.</p>
        </div>
        <div className="tile">
          <strong>Monthly cash flow</strong>
          <p>Income against fixed bills and everything else, month by month.</p>
        </div>
        <div className="tile">
          <strong>6-month plan</strong>
          <p>January to June budget, debt payments and how the February bonus is used.</p>
        </div>
      </div>
    </div>
  );
}

function ConnectionsView({ email, accounts, onUnlink, status }) {
  return (
    <div className="grid-2">
      <div className="stack">
        <Card title="Linked inboxes" sub="Read-only. Family HQ can't send, delete or change email.">
          <Inboxes accounts={accounts} onUnlink={onUnlink} />
        </Card>
        <Card title="Sign-in" sub="Google accounts allowed into Family HQ">
          <ul className="connections">
            <li>
              <span>Signed in as</span>
              <strong>{email}</strong>
            </li>
            {(status?.allowed || []).map((a) => (
              <li key={a}>
                <span>Allowed</span>
                <strong>{a}</strong>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <div className="stack">
        <Card title="Data & services" sub="Where things are stored and processed">
          <ul className="connections">
            <li>
              <span>
                <strong>Database</strong>
                <span className="hint"> · Neon Postgres on Vercel</span>
              </span>
              {status ? (
                <span className={"status" + (status.database?.ok ? " ok" : "")}>
                  {status.database?.ok ? status.database.tasks + " tasks · " + status.database.digests + " emails read" : "Error"}
                </span>
              ) : (
                <span className="status">Checking…</span>
              )}
            </li>
            <li>
              <span>
                <strong>Email reader</strong>
                <span className="hint"> · {status?.ai?.model || "…"} via Vercel AI Gateway</span>
              </span>
              <a className="link" href="https://vercel.com/double-a-hh/~/ai-gateway" target="_blank" rel="noreferrer">
                Credit & usage
              </a>
            </li>
            <li>
              <span>
                <strong>Google sign-in</strong>
                <span className="hint"> · project Family HQ</span>
              </span>
              <a className="link" href="https://console.cloud.google.com/auth/audience?project=family-hq-518603" target="_blank" rel="noreferrer">
                Test users
              </a>
            </li>
            <li>
              <span>
                <strong>Hosting</strong>
                <span className="hint"> · Vercel project family-dashboard</span>
              </span>
              <a className="link" href="https://vercel.com/double-a-hh/family-dashboard" target="_blank" rel="noreferrer">
                Open
              </a>
            </li>
          </ul>
        </Card>
        <Card title="Banks" sub="Coming next, through Plaid">
          <ul className="connections">
            {BANKS.map((b) => (
              <li key={b}>
                <strong>{b}</strong>
                <span className="status">Not connected yet</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

export default function Dashboard({ email, notice }) {
  const [tab, setTab] = useState("today");
  const [tasks, setTasks] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [feed, setFeed] = useState(null);
  const [status, setStatus] = useState(null);
  const [banner, setBanner] = useState(notice);
  const [tasksReady, setTasksReady] = useState(false);
  const handled = useRef(new Set());

  const loadTasks = useCallback(async () => {
    const d = await api("/api/tasks");
    if (d?.tasks) {
      setTasks(d.tasks);
      setTasksReady(true);
    }
  }, []);
  const loadAccounts = useCallback(async () => {
    const d = await api("/api/accounts");
    if (d?.accounts) setAccounts(d.accounts);
  }, []);
  const loadFeed = useCallback(async () => {
    const d = await api("/api/kaymbu");
    setFeed(d && d.messages ? d : { messages: [], linked: 0 });
  }, []);

  useEffect(() => {
    loadTasks();
    loadAccounts();
    loadFeed();
    if (notice) {
      window.history.replaceState(null, "", "/");
      if (notice.startsWith("Linked")) setTab("connections");
    }
  }, [loadTasks, loadAccounts, loadFeed, notice]);

  useEffect(() => {
    if (tab === "connections" && !status) api("/api/status").then((d) => d && setStatus(d));
  }, [tab, status]);

  const actions = {
    add: async (t) => {
      await api("/api/tasks", { method: "POST", body: JSON.stringify(t) });
      loadTasks();
    },
    toggle: async (t) => {
      setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)));
      await api("/api/tasks/" + t.id, { method: "PATCH", body: JSON.stringify({ done: !t.done }) });
    },
    setDue: async (t, due) => {
      setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, due: due || null } : x)));
      await api("/api/tasks/" + t.id, { method: "PATCH", body: JSON.stringify({ due: due || "" }) });
    },
    remove: async (t) => {
      setTasks((prev) => prev.filter((x) => x.id !== t.id));
      await api("/api/tasks/" + t.id, { method: "DELETE" });
    },
  };

  // Daycare asks become tasks automatically: recent or still-upcoming ones, skipping titles already open.
  useEffect(() => {
    if (!feed?.messages?.length || !tasksReady) return;
    const today = isoDay(new Date());
    const weekAgo = isoDay(new Date(Date.now() - 7 * 86400000));
    const openTitles = new Set(tasks.filter((t) => !t.done).map((t) => t.title.toLowerCase()));
    const todo = daycareActions(feed).filter(
      (a) => a.state === "open" && !handled.current.has(a.key) && (a.due ? a.due >= today : a.date.slice(0, 10) >= weekAgo)
    );
    todo.forEach((a) => handled.current.add(a.key));
    if (!todo.length) return;
    (async () => {
      const states = {};
      for (const a of todo) {
        const dup = openTitles.has(a.title.toLowerCase());
        if (!dup) {
          openTitles.add(a.title.toLowerCase());
          await api("/api/tasks", {
            method: "POST",
            body: JSON.stringify({ title: a.title, due: a.due || "", owner: "Both", area: "kids", source: a.link }),
          });
        }
        await api("/api/kaymbu/action", { method: "POST", body: JSON.stringify({ key: a.key, state: "added" }) });
        states[a.key] = "added";
      }
      setFeed((f) => ({ ...f, actionState: { ...(f.actionState || {}), ...states } }));
      loadTasks();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed?.messages, tasksReady]);

  async function unlink(addr) {
    if (!window.confirm("Unlink " + addr + "? Family HQ will stop reading it.")) return;
    await api("/api/accounts?email=" + encodeURIComponent(addr), { method: "DELETE" });
    loadAccounts();
    loadFeed();
  }

  const area = AREAS.find((a) => a.id === tab);
  const counts = Object.fromEntries(AREAS.map((a) => [a.id, tasks.filter((t) => t.area === a.id && !t.done).length]));
  const todayStr = isoDay(new Date());
  const urgent = tasks.filter((t) => !t.done && t.due && t.due <= todayStr).length;
  const name = firstName(email);
  const title =
    tab === "today" ? name + "'s Dashboard" : tab === "connections" ? "Connections" : TABS.find((t) => t.id === tab)?.name;
  const relink = feed?.needsRelink?.length || accounts.some((a) => a.needs_relink);

  return (
    <div className="page">
      <div className="app">
        <aside className="rail">
          <div className="me">
            <span className="avatar">{name.charAt(0)}</span>
            <span className="me-name">{name}</span>
          </div>
          <nav aria-label="Sections">
            {[...TABS, { id: "connections", name: "Connections" }].map((t) => (
              <button
                key={t.id}
                className={"nav" + (tab === t.id ? " active" : "") + (t.id === "connections" ? " bottom" : "")}
                onClick={() => setTab(t.id)}
              >
                <Icon name={ICON[t.id]} />
                <span>{t.name}</span>
                {counts[t.id] ? <span className="count">{counts[t.id]}</span> : null}
                {t.id === "connections" && relink ? <span className="dot" /> : null}
              </button>
            ))}
          </nav>
          <form method="post" action="/api/auth/logout">
            <button className="nav signout">
              <Icon name="out" />
              <span>Sign out</span>
            </button>
          </form>
        </aside>

        <div className="content">
          <header className="topbar">
            <div>
              <p className="date">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
              <h1>{title}</h1>
            </div>
            <div className="topbar-right">
              <span className="version">{VERSION}</span>
              <button className="bell" onClick={() => setTab("today")} title={urgent ? urgent + " tasks due today or overdue" : "Nothing due today"}>
                <Icon name="bell" />
                {urgent ? <span className="badge">{urgent}</span> : null}
              </button>
            </div>
          </header>

          {banner ? (
            <p className="alert" onClick={() => setBanner("")}>
              {banner}
            </p>
          ) : null}
          {relink ? (
            <p className="alert">
              Google needs you to reconnect an inbox.{" "}
              <button className="link" onClick={() => setTab("connections")}>
                Go to Connections
              </button>
            </p>
          ) : null}

          <main>
            {tab === "today" ? (
              <TodayView tasks={tasks} actions={actions} goTo={setTab} feed={feed} />
            ) : tab === "finance" ? (
              <FinanceView />
            ) : tab === "connections" ? (
              <ConnectionsView email={email} accounts={accounts} onUnlink={unlink} status={status} />
            ) : (
              <AreaView key={area.id} area={area} tasks={tasks.filter((t) => t.area === area.id)} actions={actions} feed={feed} />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
