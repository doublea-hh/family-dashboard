// Links to family records kept in Google Drive. Files stay in Drive; the dashboard only links to them.
export const DOC_LINKS = [
  {
    title: "Kids' health records",
    what: "Growth charts and immunizations",
    url: "https://drive.google.com/drive/folders/1OXnNb-bp4RWWBceukqcNHwpvANeS7mbN?usp=drive_link",
    areas: ["kids", "health"],
  },
];

export function DocumentsCard({ area }) {
  const links = DOC_LINKS.filter((d) => d.areas.includes(area));
  if (!links.length) return null;
  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h3>Documents</h3>
          <p className="card-sub">Kept in Google Drive. Opens in Drive, only for people it's shared with.</p>
        </div>
      </div>
      <ul className="connections">
        {links.map((d) => (
          <li key={d.url}>
            <span>
              <strong>{d.title}</strong>
              <span className="hint"> · {d.what}</span>
            </span>
            <a className="status ok" href={d.url} target="_blank" rel="noreferrer">
              Open in Drive
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
