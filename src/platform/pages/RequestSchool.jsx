import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, CheckCircle2, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import Turnstile from '../../components/Turnstile';
import PageHero from './PageHero';
import { checkNamePart, checkEmail, checkPhone, formatPhone, checkRequired } from '../validate';
import { FieldError } from '../FormBits';
import { reportError } from '../../lib/monitoring';
import { US_STATES, US_TERRITORIES, OVERSEAS, toStateCode, OTHER_ROLE, roleOptions, roleChoiceFor } from '../requestOptions';
import { barFill } from '../../lib/barFill';
import StepSlide from '../../components/StepSlide';

// "Request your school": one question at a time, no password and no account.
// Each answer is saved as soon as the visitor moves on (Worker
// /api/school-request -> public.school_leads), so a half-finished request
// still reaches CadetCadre. After a platform admin approves it at
// /admin/platform, the instructor gets an email with a link to set up their
// account (RequestAccept.jsx). This browser remembers its request in
// localStorage, so coming back picks up where they stopped.
//
// /request?lead=<id>&t=<token> is the "check your details" link an admin
// sends ("Let them set it up" on /admin/platform): the form opens with every
// answer the admin filled in, so the school only checks each one and sends.

const STORE = 'cc-school-request';

const PROGRAMS = [
  { value: 'army', label: 'Army JROTC' },
  { value: 'air_force', label: 'Air Force JROTC' },
  { value: 'navy', label: 'Navy JROTC' },
  { value: 'marine_corps', label: 'Marine Corps JROTC' },
];
const SIZES = [
  { value: 'under_50', label: 'Under 50' },
  { value: '50_100', label: '50 to 100' },
  { value: '100_200', label: '100 to 200' },
  { value: '200_plus', label: 'More than 200' },
];
const STEPS = ['program', 'school', 'size', 'you', 'email', 'finish'];

const EMPTY = {
  branch: '', school_name: '', city: '', state: '', district_name: '', cadet_range: '',
  first_name: '', last_name: '', title: '', email: '', phone: '', message: '', agree: false,
  title_choice: '', // which "Your role" entry is picked; stays in this browser, only title is saved
};

// The fields each step saves.
const STEP_FIELDS = {
  program: ['branch'],
  school: ['school_name', 'city', 'state', 'district_name'],
  size: ['cadet_range'],
  you: ['first_name', 'last_name', 'title'],
  email: ['email', 'phone'],
  finish: ['message'],
};

// The first step with something still missing, for "Looks right, skip ahead".
function firstGap(v) {
  if (!v.branch) return 'program';
  if (v.school_name.trim().length < 3 || !v.city.trim() || !v.state) return 'school';
  if (!v.first_name.trim() || !v.last_name.trim() || !v.title.trim()) return 'you';
  if (!v.email.trim()) return 'email';
  return 'finish';
}

// ?lead=&t= from an admin's "check your details" email, if present.
function linkFromUrl() {
  try {
    const q = new URLSearchParams(window.location.search);
    const id = q.get('lead');
    const token = q.get('t');
    return id && token ? { id, token } : null;
  } catch { return null; }
}

function loadSaved() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (s && typeof s === 'object') return s;
  } catch { /* ignore */ }
  return null;
}

async function callApi(body) {
  const res = await fetch('/api/school-request', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong. Try again.');
    err.code = data.code;
    err.status = res.status;
    throw err;
  }
  return data;
}

export default function RequestSchool() {
  const saved = useRef(loadSaved()).current;
  const [f, setF] = useState(() => {
    const v = { ...EMPTY, ...(saved?.f || {}) };
    // Answers saved before State was a dropdown: keep it when it names a state.
    if (v.state && v.state !== toStateCode(v.state)) v.state = toStateCode(v.state);
    return v;
  });
  const [step, setStep] = useState(() => (STEPS.includes(saved?.step) ? saved.step : 'program'));
  const [lead, setLead] = useState(() => (saved?.id && saved?.token ? { id: saved.id, token: saved.token } : null));
  const [touched, setTouched] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(saved?.done ? { email: saved.f?.email } : null);
  const [website, setWebsite] = useState(''); // honeypot
  const captchaRef = useRef(null);
  const headingRef = useRef(null);
  const firstStep = useRef(true);
  const link = useRef(linkFromUrl()).current;
  const [loadingLink, setLoadingLink] = useState(!!link);
  const [prefilled, setPrefilled] = useState(false);

  // Opened from a "check your details" email: load what the admin filled in.
  useEffect(() => {
    if (!link) return;
    let live = true;
    callApi({ action: 'load', id: link.id, token: link.token })
      .then((data) => {
        if (!live) return;
        const v = { ...EMPTY };
        for (const [k, val] of Object.entries(data.fields || {})) if (k in v) v[k] = val ?? '';
        v.state = toStateCode(v.state);
        setF(v);
        setLead({ id: data.id, token: link.token });
        setStep('program');
        setDone(null);
        setPrefilled(true);
      })
      .catch((err) => {
        if (!live) return;
        if (err.code === 'sent') setDone({ email: '' });
        else setError(err.code === 'lost'
          ? 'This link no longer works. Use the newest email from CadetCadre, or fill in the questions below.'
          : err.message);
      })
      .finally(() => {
        if (!live) return;
        setLoadingLink(false);
        // Keep the token out of the address bar and history; this browser remembers it.
        try { window.history.replaceState(null, '', window.location.pathname); } catch { /* ignore */ }
      });
    return () => { live = false; };
  }, [link]);

  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify({ ...(lead || {}), step, f, done: !!done })); } catch { /* ignore */ }
  }, [lead, step, f, done]);

  // Move focus to the new question so keyboard and screen reader users follow.
  useEffect(() => {
    if (firstStep.current) { firstStep.current = false; return; }
    headingRef.current?.focus();
  }, [step]);

  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setF((p) => ({ ...p, [k]: v }));
  };
  const touch = (k) => () => setTouched((t) => ({ ...t, [k]: true }));

  // "Your role": a list for the program, with "Other" opening a text box.
  const roles = roleOptions(f.branch);
  const roleChoice = (f.title_choice === OTHER_ROLE || roles.includes(f.title_choice))
    ? f.title_choice : roleChoiceFor(f.title, f.branch);
  const otherRole = roleChoice === OTHER_ROLE;
  const pickRole = (e) => {
    const v = e.target.value;
    setF((p) => ({
      ...p,
      title_choice: v,
      // Switching to Other clears a listed role so they type their own;
      // a role they typed earlier is kept.
      title: v === OTHER_ROLE ? (roles.includes(p.title) ? '' : p.title) : v,
    }));
  };

  const errors = {
    school_name: f.school_name.trim().length < 3 ? 'Enter your school\'s full name.' : '',
    city: checkRequired(f.city, 'Enter your city.'),
    state: checkRequired(f.state, 'Choose your state.'),
    first_name: checkNamePart(f.first_name, 'first'),
    last_name: checkNamePart(f.last_name, 'last'),
    title_choice: roleChoice ? '' : 'Choose your role.',
    title: otherRole ? checkRequired(f.title, 'Type your role.') : '',
    email: checkEmail(f.email),
    phone: checkPhone(f.phone, { required: false }),
    agree: f.agree ? '' : 'Confirm you are an instructor or administrator for this program.',
  };
  const bad = (k) => (touched[k] && errors[k]) || '';
  const fieldProps = (k) => ({
    onBlur: touch(k),
    'aria-invalid': bad(k) ? true : undefined,
    'aria-describedby': bad(k) ? `err-${k}` : undefined,
  });
  const showErr = (k) => <FieldError id={`err-${k}`} msg={bad(k)} />;

  const pick = (fields, values) => Object.fromEntries(fields.map((k) => [k, values[k]]));

  // Saves this step's answers; starts the request on the first save.
  const saveStep = async (name, values) => {
    const fields = pick(STEP_FIELDS[name], values);
    if (lead) {
      try {
        await callApi({ action: 'save', id: lead.id, token: lead.token, step: name, fields });
        return lead;
      } catch (err) {
        if (err.code === 'sent') { setDone({ email: values.email }); return null; }
        if (err.code !== 'lost') throw err;
        // The saved request is gone: start a new one with everything so far.
      }
    }
    const captchaToken = await captchaRef.current?.getToken();
    const all = pick(STEPS.slice(0, STEPS.indexOf(name) + 1).flatMap((s) => STEP_FIELDS[s]), values);
    const data = await callApi({ action: 'save', step: name, fields: all, captchaToken, website });
    captchaRef.current?.reset();
    const next = { id: data.id, token: data.token };
    setLead(next);
    return next;
  };

  const go = async (name, values = f, check = []) => {
    setError('');
    setTouched((t) => ({ ...t, ...Object.fromEntries(check.map((k) => [k, true])) }));
    if (check.some((k) => errors[k])) return;
    setBusy(true);
    try {
      const ok = await saveStep(name, values);
      if (ok) setStep(STEPS[STEPS.indexOf(name) + 1]);
    } catch (err) {
      reportError(err, 'school_request.save');
      setError(err.message);
      captchaRef.current?.reset();
    } finally {
      setBusy(false);
    }
  };

  const choose = (k, name) => (value) => {
    const values = { ...f, [k]: value };
    setF(values);
    go(name, values);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setTouched((t) => ({ ...t, agree: true }));
    if (errors.agree) return;
    setBusy(true);
    try {
      let current = lead;
      if (!current) current = await saveStep('finish', f);
      if (!current) return;
      try {
        await callApi({ action: 'submit', id: current.id, token: current.token, fields: { message: f.message }, agree: true });
      } catch (err) {
        if (err.code !== 'lost') throw err;
        const fresh = await saveStep('finish', f); // saveStep starts a new request when it's lost
        await callApi({ action: 'submit', id: fresh.id, token: fresh.token, fields: { message: f.message }, agree: true });
      }
      setDone({ email: f.email.trim() });
    } catch (err) {
      reportError(err, 'school_request.submit');
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  // Only offered while a request is in progress. The "request received"
  // screen has no way to start another, so it can't be used to spam requests.
  const startOver = () => {
    try { localStorage.removeItem(STORE); } catch { /* ignore */ }
    setF(EMPTY); setLead(null); setStep('program'); setDone(null); setTouched({}); setError(''); setPrefilled(false);
  };

  if (done) {
    return (
      <>
        <PageHero eyebrow="Request received" title="Your request is in" />
        <section className="cc-band">
          <div className="cc-wrap cc-narrow">
            <div className="cc-card cc-reqform">
              <CheckCircle2 size={28} style={{ color: 'var(--action)' }} />
              <h2 className="cc-h3" style={{ marginTop: 12 }}>What happens next</h2>
              <ul className="cc-checklist" style={{ marginTop: 16 }}>
                <li>1. We review your request and confirm it comes from your program, usually within two school days.</li>
                <li>2. Once it's approved, we email {done.email || 'you'} a link to set up your account.</li>
                <li>3. You choose a password and walk through a short setup of your unit. That's when your account is created, not before.</li>
              </ul>
              <p style={{ marginTop: 24 }}>
                <Link to="/" className="cc-link">Back to home</Link>
              </p>
            </div>
          </div>
        </section>
      </>
    );
  }

  const index = STEPS.indexOf(step);
  const program = PROGRAMS.find((p) => p.value === f.branch)?.label || 'JROTC';
  const school = f.school_name.trim() || 'your school';
  const back = index > 0 && (
    <button type="button" className="cc-btn cc-btn--ghost" onClick={() => { setError(''); setStep(STEPS[index - 1]); }} disabled={busy}>
      <ArrowLeft size={16} /> Back
    </button>
  );
  const next = (label = 'Continue') => (
    <button type="submit" className="cc-btn cc-btn--primary" disabled={busy}>
      {busy ? <Loader2 className="animate-spin" size={18} /> : <>{label} <ArrowRight size={16} /></>}
    </button>
  );
  const onNext = (name, check) => (e) => { e.preventDefault(); go(name, f, check); };

  let body;
  if (step === 'program') {
    body = (
      <div className="cc-ask">
        <Question n={index} heading="Which program do you lead?" headingRef={headingRef}>
          So your unit starts with the right ranks, positions and terms.
        </Question>
        <div className="cc-choices">
          {PROGRAMS.map((p) => (
            <button key={p.value} type="button" className={`cc-choice${f.branch === p.value ? ' on' : ''}`}
              onClick={() => choose('branch', 'program')(p.value)} disabled={busy} aria-pressed={f.branch === p.value}>
              {p.label}{f.branch === p.value && <Check size={16} />}
            </button>
          ))}
        </div>
        {f.branch && (
          <div className="cc-ask__nav">
            <button type="button" className="cc-btn cc-btn--primary" onClick={() => choose('branch', 'program')(f.branch)} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" size={18} /> : <>Continue <ArrowRight size={16} /></>}
            </button>
          </div>
        )}
      </div>
    );
  } else if (step === 'school') {
    body = (
      <form className="cc-ask cc-form" onSubmit={onNext('school', ['school_name', 'city', 'state'])} noValidate>
        <Question n={index} heading="Which school is your unit at?" headingRef={headingRef}>
          Your {program} unit gets its own public site and portal under your school's name.
        </Question>
        <label className="cc-field">
          <span>School name</span>
          <span className="cc-input"><input autoFocus required maxLength={120} value={f.school_name} onChange={set('school_name')} placeholder="Lincoln High School" {...fieldProps('school_name')} /></span>
          {showErr('school_name')}
        </label>
        <div className="cc-row2">
          <label className="cc-field">
            <span>City</span>
            <span className="cc-input"><input required maxLength={80} autoComplete="address-level2" value={f.city} onChange={set('city')} {...fieldProps('city')} /></span>
            {showErr('city')}
          </label>
          <label className="cc-field">
            <span>State</span>
            <span className="cc-input">
              <select required autoComplete="address-level1" value={f.state}
                onChange={(e) => { set('state')(e); touch('state')(); }} {...fieldProps('state')}>
                <option value="" disabled>Choose a state</option>
                {US_STATES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                <optgroup label="U.S. territories">
                  {US_TERRITORIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </optgroup>
                <optgroup label="Overseas">
                  {OVERSEAS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </optgroup>
              </select>
            </span>
            {showErr('state')}
          </label>
        </div>
        <label className="cc-field">
          <span>School district <small>(optional)</small></span>
          <span className="cc-input"><input maxLength={120} value={f.district_name} onChange={set('district_name')} /></span>
        </label>
        <div className="cc-ask__nav">{back}{next()}</div>
      </form>
    );
  } else if (step === 'size') {
    body = (
      <div className="cc-ask">
        <Question n={index} heading={`About how many cadets are at ${school}?`} headingRef={headingRef}>
          So we can point you to the plan that fits your unit. A rough guess is fine.
        </Question>
        <div className="cc-choices">
          {SIZES.map((s) => (
            <button key={s.value} type="button" className={`cc-choice${f.cadet_range === s.value ? ' on' : ''}`}
              onClick={() => choose('cadet_range', 'size')(s.value)} disabled={busy} aria-pressed={f.cadet_range === s.value}>
              {s.label}{f.cadet_range === s.value && <Check size={16} />}
            </button>
          ))}
        </div>
        <div className="cc-ask__nav">{back}
          {f.cadet_range ? (
            <button type="button" className="cc-btn cc-btn--primary" onClick={() => choose('cadet_range', 'size')(f.cadet_range)} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" size={18} /> : <>Continue <ArrowRight size={16} /></>}
            </button>
          ) : (
            <button type="button" className="cc-btn cc-btn--ghost" onClick={() => choose('cadet_range', 'size')('')} disabled={busy}>Not sure, skip</button>
          )}
        </div>
      </div>
    );
  } else if (step === 'you') {
    body = (
      <form className="cc-ask cc-form" onSubmit={onNext('you', ['first_name', 'last_name', 'title_choice', 'title'])} noValidate>
        <Question n={index} heading="Who leads the unit?" headingRef={headingRef}>
          The person we approve becomes the unit's first admin and can add the rest of the staff.
        </Question>
        <div className="cc-row2">
          <label className="cc-field">
            <span>First name</span>
            <span className="cc-input"><input autoFocus required maxLength={60} autoComplete="given-name" value={f.first_name} onChange={set('first_name')} {...fieldProps('first_name')} /></span>
            {showErr('first_name')}
          </label>
          <label className="cc-field">
            <span>Last name</span>
            <span className="cc-input"><input required maxLength={60} autoComplete="family-name" value={f.last_name} onChange={set('last_name')} {...fieldProps('last_name')} /></span>
            {showErr('last_name')}
          </label>
        </div>
        <label className="cc-field">
          <span>Your role</span>
          <span className="cc-input">
            <select required value={roleChoice} onChange={(e) => { pickRole(e); touch('title_choice')(); }} {...fieldProps('title_choice')}>
              <option value="" disabled>Choose your role</option>
              {roles.map((r) => <option key={r} value={r}>{r}</option>)}
              <option value={OTHER_ROLE}>Other</option>
            </select>
          </span>
          {showErr('title_choice')}
        </label>
        {otherRole && (
          <label className="cc-field">
            <span>Type your role</span>
            <span className="cc-input"><input autoFocus={f.title_choice === OTHER_ROLE && !f.title} required maxLength={80} autoComplete="organization-title"
              value={f.title} onChange={set('title')} placeholder="Like JROTC program coordinator" {...fieldProps('title')} /></span>
            {showErr('title')}
          </label>
        )}
        <div className="cc-ask__nav">{back}{next()}</div>
      </form>
    );
  } else if (step === 'email') {
    body = (
      <form className="cc-ask cc-form" onSubmit={onNext('email', ['email', 'phone'])} noValidate>
        <Question n={index} heading={`Where should we send ${school}'s approval?`} headingRef={headingRef}>
          No password now. Once we approve your unit, we'll email you a link to set up your account.
        </Question>
        <label className="cc-field">
          <span>School email</span>
          <span className="cc-input"><input autoFocus required type="email" autoComplete="email" value={f.email} onChange={set('email')} placeholder="you@school.edu" {...fieldProps('email')} /></span>
          {bad('email') ? showErr('email') : <small>A school address helps us confirm the request comes from your program.</small>}
        </label>
        <label className="cc-field">
          <span>Phone <small>(optional)</small></span>
          <span className="cc-input"><input type="tel" autoComplete="tel" maxLength={40} value={f.phone} placeholder="(561) 555-1234"
            onChange={(e) => setF((p) => ({ ...p, phone: formatPhone(e.target.value) }))} {...fieldProps('phone')} /></span>
          {bad('phone') ? showErr('phone') : <small>Only if we need a quick call to confirm it's you.</small>}
        </label>
        <div className="cc-ask__nav">{back}{next()}</div>
      </form>
    );
  } else {
    body = (
      <form className="cc-ask cc-form" onSubmit={submit} noValidate>
        <Question n={index} heading="Anything we should know before we review it?" headingRef={headingRef}>
          A start date, an old system you're moving from, other programs at your school. Or leave it blank.
        </Question>
        <label className="cc-field">
          <span>Notes <small>(optional)</small></span>
          <span className="cc-input"><textarea autoFocus maxLength={2000} value={f.message} onChange={set('message')} /></span>
        </label>
        <dl className="cc-ask__summary">
          <div><dt>Program</dt><dd>{program}</dd></div>
          <div><dt>School</dt><dd>{f.school_name}{f.city && `, ${f.city}`}{f.state && `, ${f.state}`}</dd></div>
          <div><dt>You</dt><dd>{f.first_name} {f.last_name}{f.title && `, ${f.title}`}</dd></div>
          <div><dt>Email</dt><dd>{f.email}</dd></div>
        </dl>
        <label className="cc-check">
          <input type="checkbox" checked={f.agree} onChange={set('agree')} {...fieldProps('agree')} />
          <span>
            I'm an instructor or administrator for this JROTC program, and I agree to the{' '}
            <Link to="/terms" className="cc-link">Terms</Link> and <Link to="/privacy" className="cc-link">Privacy Policy</Link>.
          </span>
        </label>
        {showErr('agree')}
        <div className="cc-ask__nav">{back}{next('Send request')}</div>
      </form>
    );
  }

  return (
    <>
      <PageHero eyebrow="Request your school" title="Bring your unit to CadetCadre">
        {prefilled
          ? 'Your answers are already filled in. Check them, then send. We\'ll email you a link to set up your account.'
          : 'Six quick questions, no password. We review each request, then email you a link to set up your account.'}
      </PageHero>
      <section className="cc-band">
        <div className="cc-wrap cc-narrow">
          <div className="cc-card cc-reqform">
            <div className="cc-progress" role="progressbar" aria-label="Request progress"
              aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={index + 1}>
              <span style={barFill(((index + 1) / STEPS.length) * 100)} />
            </div>
            {prefilled && step !== 'finish' && (
              <div className="cc-req__msg cc-prefilled" role="status">
                <b>We filled this in for you.</b> Check each answer and press Continue, or change anything that isn't right.
                <br />
                <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" style={{ marginTop: 10 }} onClick={() => { setError(''); setStep(firstGap(f)); }}>
                  {firstGap(f) === 'finish' ? 'Looks right, skip to the end' : 'Skip to what\'s missing'}
                </button>
              </div>
            )}
            {loadingLink ? <p className="cc-body" role="status">Loading your details…</p> : <StepSlide step={index}>{body}</StepSlide>}
            {/* Bots fill this in; people never see it. */}
            <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website}
              onChange={(e) => setWebsite(e.target.value)} className="cc-honeypot" aria-hidden="true" />
            <Turnstile ref={captchaRef} className="flex justify-center" />
            {error && <div className="cc-alert" role="alert" style={{ marginTop: 16 }}>{error}</div>}
            <p className="cc-ask__foot">
              {lead ? 'Your answers are saved as you go.' : 'Already have an account?'}{' '}
              {lead
                ? <button type="button" className="cc-link cc-linkbtn" onClick={startOver}>Start over</button>
                : <Link to="/login" className="cc-link">Log in</Link>}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

function Question({ n, heading, headingRef, children }) {
  return (
    <div className="cc-ask__q">
      <p className="cc-eyebrow">Question {n + 1} of {STEPS.length}</p>
      <h2 className="cc-h3" tabIndex={-1} ref={headingRef}>{heading}</h2>
      <p className="cc-body">{children}</p>
    </div>
  );
}
