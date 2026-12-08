import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, CheckCircle2, Building2, Landmark, LifeBuoy } from 'lucide-react';
import Turnstile from '../../components/Turnstile';
import PageHero from './PageHero';
import { reportError } from '../../lib/monitoring';

// Messages go to /api/contact (worker/api/contact.js), which stores them for
// CadetCadre admins to read at /admin/platform.

const TOPICS = [
  { value: 'general', label: 'General question' },
  { value: 'school', label: 'Bringing my school on' },
  { value: 'district', label: 'District plans' },
  { value: 'pricing', label: 'Pricing' },
  { value: 'support', label: 'Help with my account' },
  { value: 'other', label: 'Something else' },
];

const EMPTY = { name: '', email: '', school: '', role: '', topic: 'general', message: '', website: '', updates: false };

export default function Contact() {
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const captchaRef = useRef(null);
  const set = (k) => (e) => setF(prev => ({ ...prev, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const captchaToken = await captchaRef.current?.getToken();
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...f, updates: undefined, captchaToken,
          // The optional "Keep me updated" box: recorded with the message only.
          updatesOptIn: f.updates, updatesProduct: 'cadetcadre',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(data.error || 'Your message couldn\'t be sent. Try again.'), { status: res.status });
      setSent(true);
    } catch (err) {
      reportError(err, 'contact.send');
      setError(err.message);
      captchaRef.current?.reset();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHero eyebrow="Contact" title="Talk to CadetCadre">
        Questions about bringing your unit on, district plans or pricing? Send us a message and we'll get back to you by email.
      </PageHero>

      <section className="cc-band">
        <div className="cc-wrap cc-contact">
          <aside className="cc-contact__side">
            <div className="cc-contact__item">
              <span className="cc-card__icon"><Building2 size={20} /></span>
              <div>
                <h2 className="cc-h3">Ready to start?</h2>
                <p className="cc-body">Instructors can request a unit right away. <Link to="/request" className="cc-link">Request your school</Link></p>
              </div>
            </div>
            <div className="cc-contact__item">
              <span className="cc-card__icon"><Landmark size={20} /></span>
              <div>
                <h2 className="cc-h3">Districts</h2>
                <p className="cc-body">Tell us how many units you have and we'll set up your district view.</p>
              </div>
            </div>
            <div className="cc-contact__item">
              <span className="cc-card__icon"><LifeBuoy size={20} /></span>
              <div>
                <h2 className="cc-h3">Cadets</h2>
                <p className="cc-body">For your access code or account approval, ask your unit's instructors or staff first.</p>
              </div>
            </div>
          </aside>

          {sent ? (
            <div className="cc-card cc-reqform">
              <CheckCircle2 size={28} style={{ color: 'var(--action)' }} aria-hidden />
              <h2 className="cc-h2" style={{ marginTop: 12 }}>Message sent</h2>
              <p className="cc-body">Thanks, {f.name.trim().split(/\s+/)[0]}. We'll reply to {f.email.trim()}.</p>
              <p style={{ marginTop: 24 }}><Link to="/" className="cc-link">Back to home</Link></p>
            </div>
          ) : (
            <form className="cc-card cc-form cc-reqform" onSubmit={submit}>
              <div className="cc-row2">
                <label className="cc-field">
                  <span>Name</span>
                  <span className="cc-input"><input required maxLength={120} autoComplete="name" value={f.name} onChange={set('name')} /></span>
                </label>
                <label className="cc-field">
                  <span>Email</span>
                  <span className="cc-input"><input required type="email" maxLength={254} autoComplete="email" value={f.email} onChange={set('email')} /></span>
                </label>
              </div>
              <div className="cc-row2">
                <label className="cc-field">
                  <span>School or district <small>(optional)</small></span>
                  <span className="cc-input"><input maxLength={160} value={f.school} onChange={set('school')} /></span>
                </label>
                <label className="cc-field">
                  <span>Your role <small>(optional)</small></span>
                  <span className="cc-input"><input maxLength={80} value={f.role} onChange={set('role')} placeholder="SAI, AI, cadet, district staff" /></span>
                </label>
              </div>
              <label className="cc-field">
                <span>Topic</span>
                <span className="cc-input">
                  <select value={f.topic} onChange={set('topic')}>
                    {TOPICS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </span>
              </label>
              <label className="cc-field">
                <span>Message</span>
                <span className="cc-input"><textarea required minLength={5} maxLength={5000} rows={6} value={f.message} onChange={set('message')} /></span>
              </label>
              <label className="cc-check">
                <input type="checkbox" checked={f.updates} onChange={(e) => setF(prev => ({ ...prev, updates: e.target.checked }))} />
                <span>Keep me updated about CadetCadre<small>News and feature updates by email, now and then. Unsubscribe any time.</small></span>
              </label>
              {/* Honeypot: hidden from people, filled in by bots. */}
              <label className="cc-hp" aria-hidden="true">
                Website <input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} />
              </label>

              <Turnstile ref={captchaRef} className="flex justify-center" />
              {error && <div className="cc-alert" role="alert">{error}</div>}

              <button type="submit" className="cc-btn cc-btn--primary cc-btn--block" disabled={busy}>
                {busy ? <Loader2 className="animate-spin" size={18} /> : 'Send message'}
              </button>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
