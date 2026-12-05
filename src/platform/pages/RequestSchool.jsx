import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, CheckCircle2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { authRedirectUrl, RESERVED_SLUGS } from '../../lib/site';
import Turnstile from '../../components/Turnstile';
import PageHero from './PageHero';
import {
  checkNamePart, rosterName, checkEmail, checkPhone, formatPhone, checkConfirm, checkRequired, isStrongPassword, isLeakedPassword, LEAKED_MSG,
} from '../validate';
import { FieldError, PasswordChecklist } from '../FormBits';
import { useTouched, useLeakCheck, focusFirstInvalid } from '../useTouched';

// Any school can ask to join. The instructor creates their account here; the
// sign-up trigger (supabase/migrations/*_school_requests.sql) creates the
// school as pending, and a CadetCadre admin approves it from /admin/platform.

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;

function suggestSlug(name) {
  return name.toLowerCase()
    .replace(/\b(high school|senior high|school|jrotc|the)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/-{2,}/g, '-').slice(0, 40);
}

function slugProblem(slug) {
  if (!slug) return 'Pick an address for your unit.';
  if (!SLUG_RE.test(slug) || /--/.test(slug) || slug.endsWith('-')) return 'Use 2 to 63 lowercase letters, numbers or single dashes.';
  if (RESERVED_SLUGS.includes(slug)) return 'That address is reserved.';
  return null;
}

const EMPTY = {
  name: '', slug: '', branch: 'army', city: '', state: '', district: '', cadets: '', message: '',
  firstName: '', lastName: '', title: '', email: '', phone: '', password: '', confirm: '', agree: false,
};

export default function RequestSchool() {
  const [f, setF] = useState(EMPTY);
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugState, setSlugState] = useState({ slug: '', available: null });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const captchaRef = useRef(null);
  const formRef = useRef(null);
  const { touched, touch, touchAll } = useTouched();
  const leak = useLeakCheck(f.password);

  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setF(prev => {
      const next = { ...prev, [k]: v };
      if (k === 'name' && !slugTouched) next.slug = suggestSlug(v);
      return next;
    });
  };

  // Live check that <slug>.cadetcadre.com is free.
  const slug = f.slug.trim().toLowerCase();
  const localProblem = slugProblem(slug);
  useEffect(() => {
    if (localProblem) return undefined;
    let live = true;
    const t = setTimeout(async () => {
      const { data, error: err } = await supabase.rpc('school_slug_available', { p_slug: slug });
      if (live) setSlugState({ slug, available: err ? null : !!data });
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [slug, localProblem]);
  const available = slugState.slug === slug ? slugState.available : null;

  // Each field is checked when the person leaves it (see platform/validate.js).
  const cadets = f.cadets.trim();
  const errors = {
    name: f.name.trim().length < 3 ? 'Enter your school\'s full name.' : '',
    slug: localProblem || (available === false ? 'That address is taken. Try another.' : ''),
    cadets: cadets && (!/^\d+$/.test(cadets) || +cadets < 1 || +cadets > 5000) ? 'Enter a number of cadets, like 120.' : '',
    city: checkRequired(f.city, 'Enter your city.'),
    state: checkRequired(f.state, 'Enter your state.'),
    firstName: checkNamePart(f.firstName, 'first'),
    lastName: checkNamePart(f.lastName, 'last'),
    title: checkRequired(f.title, 'Enter your role, like Senior Army Instructor.'),
    email: checkEmail(f.email),
    phone: checkPhone(f.phone, { required: false }),
    password: !isStrongPassword(f.password) ? 'Your password needs everything on the list.'
      : leak.leaked ? LEAKED_MSG : '',
    confirm: checkConfirm(f.password, f.confirm),
    agree: f.agree ? '' : 'Confirm you are an instructor or administrator for this program.',
  };
  const bad = (k) => (touched[k] && errors[k]) || '';
  const fieldProps = (k) => ({
    onBlur: touch(k),
    'aria-invalid': bad(k) ? true : undefined,
    'aria-describedby': bad(k) ? `err-${k}` : undefined,
  });
  const showErr = (k) => <FieldError id={`err-${k}`} msg={bad(k)} />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    touchAll(Object.keys(errors));
    if (Object.values(errors).some(Boolean)) {
      setError('Fix the fields marked in red.');
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    if (await isLeakedPassword(f.password)) {
      setError(LEAKED_MSG);
      return;
    }

    setBusy(true);
    try {
      const captchaToken = await captchaRef.current?.getToken();
      const { error: err } = await supabase.auth.signUp({
        email: f.email.trim(),
        password: f.password,
        options: {
          captchaToken,
          emailRedirectTo: authRedirectUrl('/admin'),
          data: {
            school_request: {
              name: f.name.trim(), slug, branch: f.branch, city: f.city.trim(), state: f.state.trim(),
              district_name: f.district.trim(), cadet_count: f.cadets.trim(), message: f.message.trim(),
            },
            profile: { full_name: rosterName(f.firstName, f.lastName), title: f.title.trim(), phone: f.phone.trim() },
          },
        },
      });
      if (err) throw err;
      setDone({ email: f.email.trim(), slug });
    } catch (err) {
      const msg = err?.message || '';
      if (/address is not available/i.test(msg)) setError('That address was just taken. Pick another one.');
      else if (/already registered/i.test(msg)) setError('That email already has a CadetCadre account. Log in instead, or use another email.');
      else setError(msg ? `Your request couldn't be sent: ${msg}` : 'Your request couldn\'t be sent. Try again.');
      captchaRef.current?.reset();
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <>
        <PageHero eyebrow="Request received" title="Your request is in" />
        <section className="cc-band">
          <div className="cc-wrap cc-narrow">
            <div className="cc-card">
              <CheckCircle2 size={28} style={{ color: 'var(--action)' }} />
              <h2 className="cc-h3" style={{ marginTop: 12 }}>What happens next</h2>
              <ul className="cc-checklist" style={{ marginTop: 16 }}>
                <li>1. Confirm your email from the message we sent to {done.email}.</li>
                <li>2. We review your request and confirm it comes from your program.</li>
                <li>3. Once approved, {done.slug}.cadetcadre.com goes live and you can log in to set up your unit.</li>
              </ul>
              <p style={{ marginTop: 24 }}><Link to="/" className="cc-link">Back to home</Link></p>
            </div>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <PageHero eyebrow="Request your school" title="Bring your unit to CadetCadre">
        Instructors and program administrators can request a unit. We review each request before the unit goes live.
      </PageHero>
      <section className="cc-band">
        <div className="cc-wrap cc-narrow">
          <form ref={formRef} className="cc-card cc-form cc-reqform" onSubmit={submit} noValidate>
            <h2 className="cc-h3">Your school</h2>
            <label className="cc-field">
              <span>School name</span>
              <span className="cc-input"><input required minLength={3} maxLength={120} value={f.name} onChange={set('name')} placeholder="Lincoln High School" {...fieldProps('name')} /></span>
              {showErr('name')}
            </label>
            <label className="cc-field">
              <span>Unit address</span>
              <span className="cc-input">
                <input required value={f.slug} maxLength={63} autoCapitalize="none" spellCheck={false}
                  onChange={(e) => { setSlugTouched(true); set('slug')(e); }} placeholder="lincoln"
                  onBlur={touch('slug')} aria-invalid={slug && errors.slug ? true : undefined} />
                <span className="cc-input__suffix">.cadetcadre.com</span>
              </span>
              {slug && localProblem && <small className="cc-hint cc-hint--bad">{localProblem}</small>}
              {!localProblem && available === true && <small className="cc-hint cc-hint--ok">{slug}.cadetcadre.com is available.</small>}
              {!localProblem && available === false && <small className="cc-hint cc-hint--bad">{slug}.cadetcadre.com is taken.</small>}
              {!slug && <small>This becomes your unit's public site.</small>}
            </label>
            <div className="cc-row2">
              <label className="cc-field">
                <span>Program</span>
                <span className="cc-input">
                  <select value={f.branch} onChange={set('branch')}>
                    <option value="army">Army JROTC</option>
                    <option value="air_force">Air Force JROTC</option>
                    <option value="navy">Navy JROTC</option>
                    <option value="marine_corps">Marine Corps JROTC</option>
                  </select>
                </span>
              </label>
              <label className="cc-field">
                <span>About how many cadets?</span>
                <span className="cc-input"><input inputMode="numeric" pattern="[0-9]*" maxLength={5} value={f.cadets} onChange={set('cadets')} {...fieldProps('cadets')} /></span>
                {showErr('cadets')}
              </label>
            </div>
            <div className="cc-row2">
              <label className="cc-field">
                <span>City</span>
                <span className="cc-input"><input required maxLength={80} value={f.city} onChange={set('city')} {...fieldProps('city')} /></span>
                {showErr('city')}
              </label>
              <label className="cc-field">
                <span>State</span>
                <span className="cc-input"><input required maxLength={40} value={f.state} onChange={set('state')} {...fieldProps('state')} /></span>
                {showErr('state')}
              </label>
            </div>
            <label className="cc-field">
              <span>School district <small>(optional)</small></span>
              <span className="cc-input"><input maxLength={120} value={f.district} onChange={set('district')} /></span>
            </label>

            <h2 className="cc-h3 cc-reqform__section">You</h2>
            <div className="cc-row2">
              <label className="cc-field">
                <span>First name</span>
                <span className="cc-input"><input required maxLength={60} autoComplete="given-name" value={f.firstName} onChange={set('firstName')} {...fieldProps('firstName')} /></span>
                {showErr('firstName')}
              </label>
              <label className="cc-field">
                <span>Last name</span>
                <span className="cc-input"><input required maxLength={60} autoComplete="family-name" value={f.lastName} onChange={set('lastName')} {...fieldProps('lastName')} /></span>
                {showErr('lastName')}
              </label>
            </div>
            <label className="cc-field">
              <span>Your role</span>
              <span className="cc-input"><input required maxLength={80} value={f.title} onChange={set('title')} placeholder="Senior Army Instructor" {...fieldProps('title')} /></span>
              {showErr('title')}
            </label>
            <div className="cc-row2">
              <label className="cc-field">
                <span>School email</span>
                <span className="cc-input"><input required type="email" autoComplete="email" value={f.email} onChange={set('email')} {...fieldProps('email')} /></span>
                {showErr('email')}
              </label>
              <label className="cc-field">
                <span>Phone <small>(optional)</small></span>
                <span className="cc-input"><input type="tel" autoComplete="tel" maxLength={40} value={f.phone} placeholder="(561) 555-1234"
                  onChange={(e) => setF(p => ({ ...p, phone: formatPhone(e.target.value) }))} {...fieldProps('phone')} /></span>
                {showErr('phone')}
              </label>
            </div>
            <div className="cc-row2">
              <label className="cc-field">
                <span>Password</span>
                <span className="cc-input"><input required type="password" minLength={12} autoComplete="new-password" value={f.password} onChange={set('password')} {...fieldProps('password')} /></span>
                <PasswordChecklist password={f.password} confirm={f.confirm} showMatch={!!f.confirm || !!touched.confirm} leak={leak} />
              </label>
              <label className="cc-field">
                <span>Confirm password</span>
                <span className="cc-input"><input required type="password" minLength={12} autoComplete="new-password" value={f.confirm} onChange={set('confirm')} {...fieldProps('confirm')} /></span>
                {f.confirm ? null : showErr('confirm')}
              </label>
            </div>
            <label className="cc-field">
              <span>Anything we should know? <small>(optional)</small></span>
              <span className="cc-input"><textarea maxLength={2000} value={f.message} onChange={set('message')} /></span>
            </label>

            <label className="cc-check">
              <input type="checkbox" checked={f.agree} onChange={set('agree')} {...fieldProps('agree')} />
              <span>
                I'm an instructor or administrator for this JROTC program, and I agree to the{' '}
                <Link to="/terms" className="cc-link">Terms</Link> and <Link to="/privacy" className="cc-link">Privacy Policy</Link>.
              </span>
            </label>

            {showErr('agree')}

            <Turnstile ref={captchaRef} className="flex justify-center" />

            {error && <div className="cc-alert" role="alert">{error}</div>}

            <button type="submit" className="cc-btn cc-btn--primary cc-btn--block" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" size={18} /> : 'Send request'}
            </button>
            <p className="cc-body" style={{ textAlign: 'center' }}>
              Already have an account? <Link to="/login" className="cc-link">Log in</Link>
            </p>
          </form>
        </div>
      </section>
    </>
  );
}
