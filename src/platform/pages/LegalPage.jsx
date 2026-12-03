import React from 'react';
import { Link } from 'react-router-dom';
import PageHero from './PageHero';
import './legal.css';

// Renders the Terms / Privacy text from src/platform/legal/*.js.
// Supports a small Markdown subset: "## " headings, paragraphs (single line
// breaks kept), "- " and "1. " lists, pipe tables, **bold**, *italic*, and
// [text](url) links.

// Shown until a lawyer has reviewed the text. Set to false at launch.
const SHOW_DRAFT_NOTICE = true;

function inline(text, keyBase) {
  const out = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  let m;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const key = `${keyBase}-${i++}`;
    if (m[1] !== undefined) out.push(<strong key={key}>{m[1]}</strong>);
    else if (m[2] !== undefined) out.push(<em key={key}>{m[2]}</em>);
    else if (m[4].startsWith('/')) out.push(<Link key={key} to={m[4]} className="cc-link">{m[3]}</Link>);
    else out.push(<a key={key} href={m[4]} className="cc-link" target="_blank" rel="noreferrer">{m[3]}</a>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = line => line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());

function parse(md) {
  const blocks = md.trim().split(/\n\s*\n/);
  return blocks.map((block, b) => {
    const lines = block.split('\n');
    const first = lines[0];
    if (first.startsWith('## ')) {
      const text = first.slice(3);
      const id = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      return <h2 key={b} id={id} className="cc-legal__h2">{inline(text, b)}</h2>;
    }
    if (first.startsWith('- ')) {
      return <ul key={b}>{lines.map((l, i) => <li key={i}>{inline(l.slice(2), `${b}-${i}`)}</li>)}</ul>;
    }
    if (/^\d+\. /.test(first)) {
      return <ol key={b}>{lines.map((l, i) => <li key={i}>{inline(l.replace(/^\d+\. /, ''), `${b}-${i}`)}</li>)}</ol>;
    }
    if (first.startsWith('|')) {
      const [head, , ...rows] = lines;
      return (
        <div key={b} className="cc-legal__table">
          <table>
            <thead><tr>{cells(head).map((c, i) => <th key={i}>{inline(c, `${b}-h${i}`)}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>{cells(r).map((c, i) => <td key={i}>{inline(c, `${b}-${ri}-${i}`)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    return (
      <p key={b}>
        {lines.map((l, i) => (
          <React.Fragment key={i}>{i > 0 && <br />}{inline(l, `${b}-${i}`)}</React.Fragment>
        ))}
      </p>
    );
  });
}

export default function LegalPage({ doc }) {
  return (
    <>
      <PageHero eyebrow="Legal" title={doc.title}>
        Effective {doc.effective}. Last updated {doc.updated}.
      </PageHero>
      <section className="cc-band">
        <div className="cc-wrap">
          <article className="cc-legal">
            {SHOW_DRAFT_NOTICE && (
              <p className="cc-legal__notice">
                Draft: this text is still being reviewed and may change before Cadet Cadre launches.
              </p>
            )}
            {parse(doc.body)}
          </article>
        </div>
      </section>
    </>
  );
}
