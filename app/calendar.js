"use client";

import { useState } from "react";
import "./calendar.css";

// Here We Grow (HWG-Cadence Education) 2027 closing calendar, from the school's PDF/Word calendar.
export const SCHOOL = "Here We Grow";
export const CLOSURES = [
  { date: "2027-01-01", what: "New Year's Day" },
  { date: "2027-01-18", what: "Martin Luther King Jr. Day" },
  { date: "2027-02-15", what: "Staff development day" },
  { date: "2027-03-26", what: "Good Friday" },
  { date: "2027-05-31", what: "Memorial Day" },
  { date: "2027-06-18", what: "Juneteenth (observed)" },
  { date: "2027-07-05", what: "Independence Day (observed)" },
  { date: "2027-08-27", what: "Staff development day" },
  { date: "2027-09-06", what: "Labor Day" },
  { date: "2027-10-11", what: "Columbus Day" },
  { date: "2027-11-11", what: "Veterans Day" },
  { date: "2027-11-25", what: "Thanksgiving" },
  { date: "2027-11-26", what: "Day after Thanksgiving" },
  { date: "2027-12-24", what: "Christmas Eve" },
  { date: "2027-12-27", what: "Christmas (observed)" },
  { date: "2027-12-31", what: "New Year's Eve" },
];
const CLOSED = new Map(CLOSURES.map((c) => [c.date, c.what]));

const iso = (y, m, d) => y + "-" + String(m + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
function todayIso() {
  const n = new Date();
  return iso(n.getFullYear(), n.getMonth(), n.getDate());
}
const nice = (d, opts = { weekday: "short", month: "short", day: "numeric" }) =>
  new Date(d + "T00:00:00").toLocaleDateString(undefined, opts);

function daysUntil(d) {
  const t = new Date(todayIso() + "T00:00:00");
  return Math.round((new Date(d + "T00:00:00") - t) / 86400000);
}

export function upcomingClosures(n = 3) {
  const t = todayIso();
  return CLOSURES.filter((c) => c.date >= t).slice(0, n);
}

export function MiniCalendar({ dueDates = [] }) {
  const now = new Date();
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const { y, m } = view;
  const first = new Date(y, m, 1);
  const days = new Date(y, m + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const due = new Set(dueDates);
  const t = todayIso();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const move = (k) => setView(({ y, m }) => ({ y: m + k < 0 ? y - 1 : m + k > 11 ? y + 1 : y, m: (m + k + 12) % 12 }));
  const next = upcomingClosures(1)[0];
  return (
    <section className="card cal-card">
      <div className="card-head">
        <h3>{first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h3>
        <span className="cal-nav">
          <button onClick={() => move(-1)} aria-label="Previous month">‹</button>
          <button onClick={() => move(1)} aria-label="Next month">›</button>
        </span>
      </div>
      <div className="cal">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={"h" + i} className="cal-h">
            {d}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={i} className="cal-d blank" />;
          const key = iso(y, m, d);
          const closed = CLOSED.get(key);
          return (
            <span
              key={i}
              className={"cal-d" + (key === t ? " today" : "") + (due.has(key) ? " due" : "") + (closed ? " closed" : "")}
              title={closed ? SCHOOL + " closed: " + closed : undefined}
            >
              {d}
            </span>
          );
        })}
      </div>
      <p className="cal-legend">
        <span className="lg">
          <span className="sw closed" /> School closed
        </span>
        <span className="lg">
          <span className="sw due" /> Due
        </span>
      </p>
      {next ? (
        <p className="cal-next">
          Next closure: <strong>{nice(next.date)}</strong> · {next.what}
        </p>
      ) : null}
    </section>
  );
}

export function ClosuresCard() {
  const t = todayIso();
  const upcoming = upcomingClosures(99);
  return (
    <section className="card scroll-card">
      <div className="card-head">
        <div>
          <h3>School closed in 2027</h3>
          <p className="card-sub">{SCHOOL} closing calendar · {upcoming.length} days left this year</p>
        </div>
      </div>
      <div className="scroll-box short">
      <ul className="closures">
        {CLOSURES.map((c) => {
          const n = daysUntil(c.date);
          return (
            <li key={c.date} className={c.date < t ? "past" : n <= 14 ? "soon" : ""}>
              <span className="cl-date">{nice(c.date)}</span>
              <span className="cl-what">{c.what}</span>
              <span className="cl-when">{c.date < t ? "" : n === 0 ? "Today" : n === 1 ? "Tomorrow" : "in " + n + " days"}</span>
            </li>
          );
        })}
      </ul>
      </div>
      <p className="hint">The school can change this calendar during the year.</p>
    </section>
  );
}
