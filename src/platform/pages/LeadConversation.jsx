import React, { useState } from 'react';
import { Loader2, Send, X, Inbox } from 'lucide-react';

// The emails between Cadre Systems and a school, on its request card
// (/admin/platform). Messages the admin sends go out through the Worker,
// branded like the other CadetCadre emails, with Reply-To set to the admin
// inbox. Their answers land in that inbox; "Add their reply" pastes one in so
// the whole conversation stays with the request (public.school_lead_messages).

const fmt = (d) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');

export function MessageThread({ messages, lead }) {
  if (!messages?.length) return null;
  const them = lead.first_name || lead.email || 'School';
  return (
    <ol className="cc-thread" aria-label="Emails with this school">
      {messages.map((m) => (
        <li key={m.id} className={`cc-thread__msg cc-thread__msg--${m.direction}`}>
          <p className="cc-thread__meta">
            <b>{m.direction === 'outbound' ? 'You' : them}</b> · {fmt(m.sent_at)}
            {m.direction === 'outbound' && m.emailed === false && <span className="cc-hint cc-hint--bad"> · not sent{m.email_error ? `: ${m.email_error}` : ''}</span>}
          </p>
          {m.subject && m.direction === 'outbound' && <p className="cc-thread__subject">{m.subject}</p>}
          <p className="cc-thread__body">{m.body}</p>
        </li>
      ))}
    </ol>
  );
}

export function ReplyBox({ lead, onSend, onLog, onClose, busy }) {
  const [mode, setMode] = useState('reply');
  const [subject, setSubject] = useState(`About ${lead.school_name || 'your CadetCadre request'}`);
  const [body, setBody] = useState(() => (lead.first_name ? `Hi ${lead.first_name},\n\n` : ''));
  const [pasted, setPasted] = useState('');

  const send = async (e) => {
    e.preventDefault();
    if (mode === 'reply') {
      if (!body.trim()) return;
      if (await onSend({ subject: subject.trim(), body })) setBody(lead.first_name ? `Hi ${lead.first_name},\n\n` : '');
    } else {
      if (!pasted.trim()) return;
      if (await onLog({ body: pasted })) setPasted('');
    }
  };

  return (
    <form className="cc-req__actions cc-form" onSubmit={send} noValidate>
      {mode === 'reply' ? (
        <>
          <p className="cc-body" style={{ margin: 0 }}>
            Goes to <b>{lead.email}</b> as a CadetCadre email. Their answer comes to your inbox.
          </p>
          <label className="cc-field">
            <span>Subject</span>
            <span className="cc-input"><input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} /></span>
          </label>
          <label className="cc-field">
            <span>Message</span>
            <span className="cc-input"><textarea autoFocus rows={6} value={body} onChange={(e) => setBody(e.target.value)} maxLength={10000} /></span>
          </label>
        </>
      ) : (
        <label className="cc-field">
          <span>Their reply</span>
          <span className="cc-input"><textarea autoFocus rows={5} value={pasted} onChange={(e) => setPasted(e.target.value)} maxLength={10000}
            placeholder="Paste what they wrote back, so it's kept with the request" /></span>
        </label>
      )}
      <div className="cc-hero__ctas" style={{ marginTop: 0 }}>
        <button type="submit" className="cc-btn cc-btn--primary" disabled={busy || !(mode === 'reply' ? body.trim() : pasted.trim())}>
          {busy ? <Loader2 className="animate-spin" size={16} /> : mode === 'reply' ? <Send size={16} /> : <Inbox size={16} />}
          {mode === 'reply' ? ' Send email' : ' Add to conversation'}
        </button>
        <button type="button" className="cc-btn cc-btn--ghost" disabled={busy} onClick={() => setMode(mode === 'reply' ? 'log' : 'reply')}>
          {mode === 'reply' ? <><Inbox size={16} /> Add their reply</> : <><Send size={16} /> Write an email</>}
        </button>
        <button type="button" className="cc-btn cc-btn--ghost" disabled={busy} onClick={onClose}>
          <X size={16} /> Close
        </button>
      </div>
    </form>
  );
}
