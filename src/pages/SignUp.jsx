import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Loader2, MailCheck, Building2 } from 'lucide-react';
import {
  JROTC_RANKS, JROTC_POSITIONS, BATTALION_POSITIONS, POSITION_RANKS,
  COMPANY_HQ_LOCKED_POSITIONS, COMPANY_HQ_DEFAULT_POSITIONS, NO_SQUAD_POSITIONS,
  rankExceedsMax,
  MILITARY_RANKS, INSTRUCTOR_POSITIONS,
} from '../constants';
import { usePageMeta } from '../hooks/usePageMeta';
import Turnstile from '../components/Turnstile';
import { authRedirectUrl, getSite } from '../lib/site';
import { Lockup } from '../platform/Brand';
import { ClubLockup } from '../clubcadre/Brand';
import { inClubCadre, CLUB_MARKETING_URL } from '../clubcadre/product';
import AuthFooter from '../platform/AuthFooter';
import ResendConfirmation from '../platform/ResendConfirmation';
import '../platform/platform.css';

import {
  checkNamePart, rosterName, checkEmail as validateEmail, checkPhone, formatPhone, checkConfirm, checkRequired, isStrongPassword, isLeakedPassword, LEAKED_MSG,
} from '../platform/validate';
import { FieldError, PasswordChecklist } from '../platform/FormBits';
import OAuthButtons from '../platform/OAuthButtons';
import { AgeQuestion, UnderAge } from '../platform/AgeGate';
import { readAgeAnswer, saveAgeAnswer } from '../platform/age';
import { useAuth } from '../contexts/AuthContext';
import { takeOAuthError, providerNames, destinationAfterSignIn, OAUTH_PENDING_KEY } from '../lib/oauth';
import { useTouched, useLeakCheck, focusFirstInvalid } from '../platform/useTouched';
import { reportError } from '../lib/monitoring';
import { useShake } from '../hooks/useShake';
import { live } from '../lib/db';
import LoadRetry from '../components/LoadRetry';

// Every field is checked when the person leaves it (see platform/validate.js),
// so problems show next to the field instead of only at the end.

// What the person picked before leaving for Google/Microsoft, restored when
// they come back to finish signing up.
const OAUTH_DRAFT_KEY = 'signupDraft';
const readDraft = () => {
  try { return JSON.parse(sessionStorage.getItem(OAUTH_DRAFT_KEY) || 'null') || {}; } catch { return {}; }
};

const SignUp = () => {
  usePageMeta({ title: 'Create your account' });
  const [draft] = useState(readDraft);

  // Signed in with Google or Microsoft but no account yet: "finish" mode asks
  // for the school, code and details only (no email or password).
  const { user: currentUser, loading: authLoading } = useAuth();
  const [finishing, setFinishing] = useState(null); // null = checking, true/false
  const [done, setDone] = useState(false);
  // The age question comes before anything else (platform/age.js).
  const [age, setAge] = useState(readAgeAnswer);
  const [ageError, setAgeError] = useState('');

  // Schools that accept sign-ups (active schools are public), and the
  // chosen school's company names (its public `companies` setting).
  const [schools, setSchools] = useState([]);
  const [schoolSlug, setSchoolSlug] = useState('');
  const [companies, setCompanies] = useState(['Alpha', 'Bravo', 'Charlie', 'Delta']);
  const [checkEmail, setCheckEmail] = useState(false);
  useEffect(() => {
    return live(
      () => supabase.from('schools').select('id, slug, name').eq('status', 'active').order('name'), [],
      (data) => {
        setSchools(data || []);
        // ?unit=<slug> (the link from school setup, or a school site's
        // sign-up button) picks the school.
        const fromLink = new URLSearchParams(window.location.search).get('unit')?.trim().toLowerCase();
        const fromSite = fromLink || draft.schoolSlug || getSite().slug;
        if (fromSite && data?.some(sc => sc.slug === fromSite)) setSchoolSlug(fromSite);
        else if (data?.length === 1) setSchoolSlug(data[0].slug);
      });
  }, [draft.schoolSlug]);
  useEffect(() => {
    const school = schools.find(sc => sc.slug === schoolSlug);
    if (!school) return;
    supabase.from('school_settings').select('value').eq('school_id', school.id).eq('key', 'companies').maybeSingle()
      .then(({ data }) => { if (data?.value?.names?.length) setCompanies(data.value.names); });
  }, [schoolSlug, schools]);

  // ClubCadre's sign-up (/club/signup) makes a club member account (NHS, Key
  // Club…) with the club's own sign-up code. CadetCadre's (/admin/signup)
  // makes a cadet or instructor account; clubs aren't offered there.
  const [clubProduct] = useState(() => inClubCadre());
  const [accountType, setAccountType] = useState(() =>
    clubProduct ? 'club'
      : ['cadet', 'instructor'].includes(draft.accountType) ? draft.accountType : 'cadet');
  const isClub = accountType === 'club';
  const loginPath = clubProduct ? '/club/login' : '/admin';
  const BrandLockup = clubProduct ? ClubLockup : Lockup;
  const brandName = clubProduct ? 'ClubCadre' : 'CadetCadre';
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    rank: '',
    position: '',
    letLevel: 'LET 1',
    company: '',
    platoon: '1st Platoon',
    squad: '1st Squad',
    secondaryCompany: '',
    phone: '',
    secretCode: ''
  });

  // Battalion members are HQ staff — they don't belong to a lettered company,
  // but they still attend a class period with one (secondaryCompany).
  // Legacy 'Zulu' entries are treated the same as 'Battalion'.
  const BATTALION_COMPANIES = ['Battalion', 'Zulu'];
  
  const [error, setError] = useState('');
  const [oauthError, setOauthError] = useState(() => takeOAuthError());
  const [loading, setLoading] = useState(false);
  const captchaRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (authLoading) return undefined;
    if (!currentUser) { setFinishing(false); return undefined; }
    let alive = true;
    destinationAfterSignIn(currentUser.id).then((dest) => {
      if (!alive) return;
      if (dest !== '/admin/signup' && !done) { navigate(clubProduct ? '/club' : dest, { replace: true }); return; }
      sessionStorage.removeItem(OAUTH_PENDING_KEY);
      const n = providerNames(currentUser);
      setFormData(f => ({ ...f, firstName: f.firstName || n.first, lastName: f.lastName || n.last, email: currentUser.email || '' }));
      setFinishing(true);
    });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, authLoading]);
  const formRef = useRef(null);
  const { touched, touch, touchAll } = useTouched();
  const leak = useLeakCheck(formData.password);
  const [passwordRef, shakePassword] = useShake();
  const [confirmRef, shakeConfirm] = useShake();

  // The access code is checked against the chosen school when the person
  // leaves the field (and again by the database at sign-up).
  const [codeCheck, setCodeCheck] = useState({ key: '', ok: null, club: '' });
  const codeKey = `${accountType === 'club' ? 'club' : 'unit'}|${schoolSlug}|${formData.secretCode.trim()}`;
  const verifyCode = async () => {
    const code = formData.secretCode.trim();
    if (!schoolSlug || !code) return null;
    if (codeCheck.key === codeKey && codeCheck.ok !== null) return codeCheck.ok;
    const { data, error: err } = accountType === 'club'
      ? await supabase.rpc('check_club_code', { p_slug: schoolSlug, p_code: code })
      : await supabase.rpc('check_signup_code', { p_slug: schoolSlug, p_code: code });
    const ok = err ? null : !!data;
    setCodeCheck({ key: codeKey, ok, club: typeof data === 'string' ? data : '' });
    return ok;
  };
  const codeBad = codeCheck.key === codeKey && codeCheck.ok === false;

  // JROTC_RANKS and JROTC_POSITIONS imported from constants.js (single source of truth).
  const platoons = ["1st Platoon", "2nd Platoon", "3rd Platoon", "Company HQ"];
  const squads = ["1st Squad", "2nd Squad", "3rd Squad", "4th Squad", "Staff"];

  const isCadet = accountType === 'cadet';
  let positionError = checkRequired(formData.position, 'Select your position.');
  if (!positionError && isCadet) {
    if (formData.letLevel === 'LET 1' && formData.position !== 'Squad Member') positionError = 'LET 1 cadets can only be Squad Member.';
    else if (formData.letLevel !== 'LET 1' && formData.position === 'Squad Member') positionError = 'Squad Member is only for LET 1. Pick your current position.';
  }
  const errors = {
    school: checkRequired(schoolSlug, 'Select your school.'),
    code: checkRequired(formData.secretCode, isClub ? 'Enter your club\'s sign-up code.' : 'Enter your unit access code.')
      || (codeBad ? (isClub ? 'That code doesn\'t match a club at this school. Ask your club\'s officers or adviser.'
                            : 'That code doesn\'t match this school. Ask your instructors for the current code.') : ''),
    firstName: checkNamePart(formData.firstName, 'first'),
    lastName: checkNamePart(formData.lastName, 'last'),
    email: finishing ? '' : validateEmail(formData.email),
    phone: checkPhone(formData.phone),
    password: finishing ? '' : !isStrongPassword(formData.password) ? 'Your password needs everything on the list.'
      : leak.leaked ? LEAKED_MSG : '',
    confirm: finishing ? '' : checkConfirm(formData.password, formData.confirmPassword),
    rank: isClub ? '' : checkRequired(formData.rank, 'Select your rank.')
      || (isCadet && formData.rank && rankExceedsMax(formData.rank, formData.position) ? 'rank-over' : ''),
    position: isClub ? '' : positionError,
    company: isCadet ? checkRequired(formData.company, 'Select your company.') : '',
    secondaryCompany: isCadet && BATTALION_COMPANIES.includes(formData.company)
      ? checkRequired(formData.secondaryCompany, 'Select the company whose class you attend.') : '',
  };
  const FIELD_KEYS = Object.keys(errors);
  const bad = (k) => (touched[k] && errors[k]) || '';
  const fieldProps = (k) => ({
    onBlur: touch(k),
    'aria-invalid': bad(k) ? true : undefined,
    'aria-describedby': bad(k) ? `err-${k}` : undefined,
  });
  // 'rank-over' blocks sign-up; the hint under Position already explains it.
  const showErr = (k) => <FieldError id={`err-${k}`} msg={bad(k) === 'rank-over' ? '' : bad(k)} />;

  const handleSignUpAttempt = async (e) => {
    e.preventDefault();
    setError('');

    touchAll(FIELD_KEYS);
    if (Object.values(errors).some(Boolean)) {
      setError('Fix the fields marked in red.');
      if (errors.password) shakePassword();
      if (errors.confirm) shakeConfirm();
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    // Busy from here, so a second tap during these checks can't send twice.
    setLoading(true);
    if (!finishing && await isLeakedPassword(formData.password)) {
      setLoading(false);
      setError(LEAKED_MSG);
      shakePassword();
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    const codeOk = await verifyCode();
    if (codeOk === false) {
      setLoading(false);
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }

    const targetEmail = formData.email.trim().toLowerCase();
    const profile = isClub
      ? { full_name: rosterName(formData.firstName, formData.lastName), phone: formData.phone }
      : accountType === 'instructor'
      ? {
          account_type: 'instructor',
          full_name: rosterName(formData.firstName, formData.lastName),
          phone: formData.phone,
          rank: formData.rank,
          position: formData.position,
        }
      : {
          account_type: 'cadet',
          full_name: rosterName(formData.firstName, formData.lastName),
          phone: formData.phone,
          rank: formData.rank,
          position: formData.position,
          let_level: formData.letLevel,
          company: formData.company,
          platoon: formData.platoon,
          squad: formData.squad,
          secondary_company: formData.secondaryCompany || null,
        };

    if (finishing) {
      // Signed in with Google/Microsoft: the database checks the code and makes
      // the same unapproved profile (supabase/migrations/*_oauth_signin.sql).
      const meta = isClub
        ? { age_13_plus: true, club_signup: { school_slug: schoolSlug, code: formData.secretCode.trim() }, profile }
        : { age_13_plus: true, school_slug: schoolSlug, signup_code: formData.secretCode.trim(), profile };
      const { error: rpcError } = await supabase.rpc('complete_signup', { p_meta: meta });
      setLoading(false);
      if (rpcError) {
        setError(/code/i.test(rpcError.message)
          ? (isClub ? 'That code doesn\'t match a club at this school.' : 'That code doesn\'t match this school. Ask your instructors for the current code.')
          : rpcError.message.includes('already set up') ? 'This account is already set up. Go to log in.'
          : 'Could not create your account. Try again.');
        return;
      }
      sessionStorage.removeItem(OAUTH_DRAFT_KEY);
      setDone(true);
      return;
    }

    try {
      // The database checks the access code again and creates the unapproved
      // profile (supabase/migrations/*_signup.sql); the code is never stored.
      const captchaToken = await captchaRef.current?.getToken();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: targetEmail,
        password: formData.password,
        options: {
          captchaToken,
          data: isClub
            ? { age_13_plus: true, club_signup: { school_slug: schoolSlug, code: formData.secretCode.trim() }, profile }
            : { age_13_plus: true, school_slug: schoolSlug, signup_code: formData.secretCode.trim(), profile },
          emailRedirectTo: authRedirectUrl(loginPath),
        },
      });
      if (signUpError) throw signUpError;
      if (data.session) {
        navigate(clubProduct ? '/club' : '/admin/dashboard');
      } else {
        setCheckEmail(true);
      }
    } catch (err) {
      reportError(err, 'auth.signup');
      const msg = err?.code === 'user_already_exists' ? 'That email already has an account. Log in instead.'
        : (err?.message || 'Sign-up failed. Try again.');
      setError(msg);
    } finally {
      captchaRef.current?.reset();
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="cc cc-auth">
        <div className="cc-auth__inner">
          <a href={clubProduct ? CLUB_MARKETING_URL : '/'} className="cc-auth__brand" aria-label={`${brandName} home`}><BrandLockup size={34} /></a>
          <div className="cc-card cc-auth__card">
            <MailCheck size={28} style={{ color: 'var(--action)' }} aria-hidden />
            <h1 className="cc-h2" style={{ marginTop: 12 }}>Account created</h1>
            <p className="cc-body">
              {isClub ? 'Your club\'s officers will approve your membership.' : 'Your instructors or staff will approve your access.'}{' '}
              Next time, log in with the same {currentUser?.app_metadata?.provider === 'azure' ? 'Microsoft' : 'Google'} account.
            </p>
            {/* A full load so the portal picks up the new profile. */}
            <a href={clubProduct ? '/club' : '/admin/dashboard'} className="cc-btn cc-btn--primary cc-btn--block" style={{ marginTop: 24 }}>Continue</a>
          </div>
        </div>
        <AuthFooter />
      </div>
    );
  }

  if (finishing === null) {
    return (
      <div className="cc cc-auth">
        <div className="cc-auth__inner" style={{ display: 'flex', justifyContent: 'center' }}>
          <Loader2 className="animate-spin" size={28} style={{ color: 'var(--on-navy)' }} aria-label="Loading" />
        </div>
      </div>
    );
  }

  if (checkEmail) {
    return (
      <div className="cc cc-auth">
        <div className="cc-auth__inner">
          <a href={clubProduct ? CLUB_MARKETING_URL : '/'} className="cc-auth__brand" aria-label={`${brandName} home`}><BrandLockup size={34} /></a>
          <div className="cc-card cc-auth__card">
            <MailCheck size={28} style={{ color: 'var(--action)' }} aria-hidden />
            <h1 className="cc-h2" style={{ marginTop: 12 }}>Check your email</h1>
            <p className="cc-body">
              We sent a confirmation link to <b>{formData.email.trim()}</b>. Open it to finish creating your account.{' '}
              {isClub ? 'Your club\'s officers will then approve your membership.' : 'Your instructors or staff will then approve your access.'}
            </p>
            <ResendConfirmation email={formData.email} style={{ marginTop: 20 }} />
            <Link to={loginPath} className="cc-btn cc-btn--ghost cc-btn--block" style={{ marginTop: 12 }}>Back to log in</Link>
          </div>
        </div>
        <AuthFooter />
      </div>
    );
  }

  // Someone under 13 who already came through Google or Microsoft has a login
  // by now: delete it before telling them they can't sign up.
  const answerAge = async (answer) => {
    setAgeError('');
    if (answer === 'under' && currentUser) {
      const { error: err } = await supabase.rpc('decline_underage_signup');
      if (err) {
        reportError(err, 'auth.signup_age');
        setAgeError('Something went wrong. Try again.');
        return;
      }
      await supabase.auth.signOut({ scope: 'local' });
    }
    if (answer === 'under') sessionStorage.removeItem(OAUTH_DRAFT_KEY);
    saveAgeAnswer(answer);
    setAge(answer);
    window.scrollTo(0, 0);
  };

  if (age !== 'ok') {
    return (
      <div className="cc cc-auth">
        <div className="cc-auth__inner">
          <a href={clubProduct ? CLUB_MARKETING_URL : '/'} className="cc-auth__brand" aria-label={`${brandName} home`}><BrandLockup size={34} /></a>
          <div className="cc-card cc-auth__card">
            {age === 'under' ? <UnderAge brandName={brandName} isClub={isClub} /> : (
              <>
                <p className="cc-eyebrow">{isClub ? 'Join your club' : 'Join your unit'}</p>
                <h1 className="cc-h2">{finishing ? 'Finish creating your account' : 'Create your account'}</h1>
                <AgeQuestion onAnswer={answerAge} />
                {ageError && <div className="cc-alert" role="alert">{ageError}</div>}
                <div className="cc-auth__alt">
                  <Link to={loginPath} className="cc-link">Already have an account? Log in</Link>
                  {!clubProduct && <Link to="/request" className="cc-link"><Building2 size={16} /> Your school isn't listed? Request your school</Link>}
                </div>
              </>
            )}
          </div>
          <p className="cc-auth__foot">{clubProduct
            ? <a href={CLUB_MARKETING_URL} className="cc-link"><ArrowLeft size={14} /> Back to clubcadre.com</a>
            : <Link to="/" className="cc-link"><ArrowLeft size={14} /> Back to cadetcadre.com</Link>}</p>
        </div>
        <AuthFooter />
      </div>
    );
  }

  const set = (k) => (e) => setFormData(f => ({ ...f, [k]: e.target.value }));
  const isBattalion = BATTALION_COMPANIES.includes(formData.company);
  const authRank = accountType === 'cadet' ? (POSITION_RANKS[formData.position] || '') : '';
  const rankOver = authRank && formData.rank && rankExceedsMax(formData.rank, formData.position);

  return (
    <div className="cc cc-auth">
      <div className="cc-auth__inner cc-auth__inner--wide">
        <a href={clubProduct ? CLUB_MARKETING_URL : '/'} className="cc-auth__brand" aria-label={`${brandName} home`}><BrandLockup size={34} /></a>
        <LoadRetry />

        <form ref={formRef} onSubmit={handleSignUpAttempt} noValidate className="cc-card cc-auth__card">
          <p className="cc-eyebrow">{isClub ? 'Join your club' : 'Join your unit'}</p>
          <h1 className="cc-h2">{finishing ? 'Finish creating your account' : 'Create your account'}</h1>
          {finishing && (
            <p className="cc-body">
              You're signed in as <b>{currentUser?.email}</b>, but that email doesn't have a CadetCadre account yet.{' '}
              <button type="button" className="cc-link" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }}
                onClick={() => supabase.auth.signOut()}>Use a different account</button>
            </p>
          )}
          <p className="cc-body">{isClub
            ? 'You\'ll need your club\'s sign-up code from its officers or adviser. They approve each new member.'
            : 'You\'ll need your unit\'s access code from your instructors. Staff approve each account before it can sign in.'}</p>

          {!clubProduct && <div className="cc-seg" role="radiogroup" aria-label="Account type">
            {[{ key: 'cadet', label: 'Cadet' }, { key: 'instructor', label: 'Instructor / Cadre' }].map(({ key, label }) => (
              <button key={key} type="button" role="radio" aria-checked={accountType === key}
                className={accountType === key ? 'on' : ''}
                onClick={() => {
                  setAccountType(key);
                  setFormData(f => ({ ...f, rank: '', position: '', letLevel: 'LET 1', company: '', platoon: '1st Platoon', squad: '1st Squad', secondaryCompany: '' }));
                  setError('');
                }}>
                {label}
              </button>
            ))}
          </div>}

          {oauthError && <div className="cc-alert" role="alert" style={{ marginTop: 16 }}>{oauthError}</div>}
          {!finishing && (
            <div style={{ marginTop: 20 }}>
              <OAuthButtons returnPath={clubProduct ? '/club/signup' : '/admin/signup'} verb="Sign up" onError={setOauthError} dividerText="or sign up with your email"
                beforeLeave={() => sessionStorage.setItem(OAUTH_DRAFT_KEY, JSON.stringify({ accountType, schoolSlug }))} />
            </div>
          )}

          <div className="cc-form">
            <h2 className="cc-h3">{isClub ? 'Your club' : 'Your unit'}</h2>
            <div className="cc-row2">
              <label className="cc-field">
                <span>School</span>
                <span className="cc-input">
                  <select required value={schoolSlug} {...fieldProps('school')} onChange={(e) => { setSchoolSlug(e.target.value); touch('school')(); }}>
                    <option value="">Select your school</option>
                    {schools.map(sc => <option key={sc.slug} value={sc.slug}>{sc.name}</option>)}
                  </select>
                </span>
                {showErr('school')}
              </label>
              <label className="cc-field">
                <span>{isClub ? 'Club sign-up code' : 'Unit access code'}</span>
                <span className="cc-input">
                  <input type="text" required autoComplete="off" autoCapitalize="characters" spellCheck={false}
                    value={formData.secretCode} onChange={set('secretCode')}
                    {...fieldProps('code')} onBlur={() => { touch('code')(); verifyCode(); }} />
                </span>
                {showErr('code')}
                {!bad('code') && codeCheck.key === codeKey && codeCheck.ok === true && <small className="cc-hint cc-hint--ok">{codeCheck.club ? `Code accepted: ${codeCheck.club}.` : 'Code accepted.'}</small>}
              </label>
            </div>

            <h2 className="cc-h3 cc-reqform__section">You</h2>
            <div className="cc-row2">
              <label className="cc-field">
                <span>First name</span>
                <span className="cc-input">
                  <input type="text" required autoComplete="given-name" maxLength={60}
                    value={formData.firstName} onChange={set('firstName')} {...fieldProps('firstName')} />
                </span>
                {showErr('firstName')}
              </label>
              <label className="cc-field">
                <span>Last name</span>
                <span className="cc-input">
                  <input type="text" required autoComplete="family-name" maxLength={60}
                    value={formData.lastName} onChange={set('lastName')} {...fieldProps('lastName')} />
                </span>
                {showErr('lastName')}
              </label>
            </div>
            <div className="cc-row2">
              <label className="cc-field">
                <span>Email</span>
                <span className="cc-input"><input type="email" required autoComplete="email" value={formData.email} onChange={set('email')} readOnly={!!finishing} {...fieldProps('email')} /></span>
                {finishing ? <small>From your sign-in account.</small> : showErr('email')}
              </label>
              <label className="cc-field">
                <span>Phone</span>
                <span className="cc-input"><input type="tel" required autoComplete="tel" value={formData.phone} placeholder="(561) 555-1234"
                  onChange={(e) => setFormData(f => ({ ...f, phone: formatPhone(e.target.value) }))} {...fieldProps('phone')} /></span>
                {showErr('phone')}
              </label>
            </div>
            {!finishing && <div className="cc-row2">
              <label className="cc-field">
                <span>Password</span>
                <span className="cc-input" ref={passwordRef}><input type="password" required minLength={12} autoComplete="new-password" value={formData.password} onChange={set('password')} {...fieldProps('password')} /></span>
                <PasswordChecklist password={formData.password} confirm={formData.confirmPassword} showMatch={!!touched.confirm || (!!formData.confirmPassword && formData.confirmPassword === formData.password)} leak={leak} />
              </label>
              <label className="cc-field">
                <span>Confirm password</span>
                <span className="cc-input" ref={confirmRef}><input type="password" required autoComplete="new-password" value={formData.confirmPassword} onChange={set('confirmPassword')} {...fieldProps('confirm')} /></span>
                {formData.confirmPassword ? null : showErr('confirm')}
              </label>
            </div>}

            {!isClub && (<>
            <h2 className="cc-h3 cc-reqform__section">{accountType === 'instructor' ? 'Rank and position' : 'Rank and assignment'}</h2>
            <div className="cc-row2">
              <label className="cc-field">
                <span>Rank</span>
                <span className="cc-input">
                  <select required value={formData.rank} {...fieldProps('rank')} onChange={(e) => { set('rank')(e); touch('rank')(); }}>
                    <option value="" disabled>Select rank</option>
                    {(accountType === 'instructor' ? MILITARY_RANKS : JROTC_RANKS).map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </span>
                {bad('rank') && bad('rank') !== 'rank-over' ? showErr('rank') : accountType === 'cadet' && <small>Your current issued rank. If you're not sure, choose C/PVT.</small>}
              </label>

              {accountType === 'cadet' ? (
                <label className="cc-field">
                  <span>LET level</span>
                  <span className="cc-input">
                    <select required value={formData.letLevel} onChange={set('letLevel')}>
                      {['LET 1', 'LET 2', 'LET 3', 'LET 4'].map(l => <option key={l} value={l}>{l}</option>)}
                    </select>
                  </span>
                </label>
              ) : (
                <label className="cc-field">
                  <span>Position</span>
                  <span className="cc-input">
                    <select required value={formData.position} {...fieldProps('position')} onChange={(e) => { set('position')(e); touch('position')(); }}>
                      <option value="" disabled>Select position</option>
                      {INSTRUCTOR_POSITIONS.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </span>
                  {showErr('position')}
                </label>
              )}
            </div>

            {accountType === 'cadet' && (
              <>
                <div className="cc-row2">
                  <label className="cc-field">
                    <span>Company</span>
                    <span className="cc-input">
                      <select required value={formData.company} {...fieldProps('company')} onChange={(e) => {
                        touch('company')();
                        const nextCompany = e.target.value;
                        const isNextBattalion = BATTALION_COMPANIES.includes(nextCompany);
                        const isPrevBattalion = BATTALION_COMPANIES.includes(formData.company);
                        setFormData({
                          ...formData,
                          company: nextCompany,
                          secondaryCompany: isNextBattalion ? formData.secondaryCompany : '',
                          ...(isNextBattalion
                            ? { platoon: 'Company HQ', squad: 'Staff' }
                            : (isPrevBattalion ? { platoon: '1st Platoon', squad: '1st Squad' } : {})),
                        });
                      }}>
                        <option value="" disabled>Select company</option>
                        {/* Battalion is not a company: separate HQ designation */}
                        <option value="Battalion">Battalion (HQ)</option>
                        {companies.map(c => <option key={c} value={c}>{c} Company</option>)}
                      </select>
                    </span>
                    {showErr('company')}
                  </label>
                  <label className="cc-field">
                    <span>Position</span>
                    <span className="cc-input">
                      <select required value={formData.position} {...fieldProps('position')} onChange={(e) => {
                        touch('position')();
                        const newPos = e.target.value;
                        const isHqPos = COMPANY_HQ_LOCKED_POSITIONS.includes(newPos) || COMPANY_HQ_DEFAULT_POSITIONS.includes(newPos);
                        const isNoSquad = NO_SQUAD_POSITIONS.includes(newPos);
                        setFormData(f => ({
                          ...f,
                          position: newPos,
                          ...(isHqPos && !BATTALION_COMPANIES.includes(f.company) ? { platoon: 'Company HQ', squad: '' } : {}),
                          ...(!isHqPos && isNoSquad ? { squad: '' } : {}),
                        }));
                      }}>
                        <option value="" disabled>Select position</option>
                        {JROTC_POSITIONS.filter(p => !BATTALION_POSITIONS.includes(p)).map(p => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </span>
                    {showErr('position')}
                    {authRank && (
                      <small className={rankOver ? 'cc-hint cc-hint--bad' : undefined}>
                        {rankOver ? `${formData.rank} is above the highest rank for this position (${authRank}).` : `Highest rank for this position: ${authRank}.`}
                      </small>
                    )}
                  </label>
                </div>

                {isBattalion ? (
                  <label className="cc-field">
                    <span>Class period company</span>
                    <span className="cc-input">
                      <select required value={formData.secondaryCompany} {...fieldProps('secondaryCompany')} onChange={(e) => { set('secondaryCompany')(e); touch('secondaryCompany')(); }}>
                        <option value="" disabled>Select the company whose class you attend</option>
                        {companies.map(c => <option key={c} value={c}>{c} Company</option>)}
                      </select>
                    </span>
                    {bad('secondaryCompany') ? showErr('secondaryCompany') : <small>Battalion staff attend one company's class period without being a member of it.</small>}
                  </label>
                ) : (
                  <div className="cc-row2">
                    <label className="cc-field">
                      <span>Platoon</span>
                      <span className="cc-input">
                        <select required value={formData.platoon} onChange={(e) => {
                          const newPlatoon = e.target.value;
                          // No squad for Company HQ
                          setFormData(f => ({ ...f, platoon: newPlatoon, ...(newPlatoon === 'Company HQ' ? { squad: '' } : {}) }));
                        }}>
                          {platoons.map(p => <option key={p} value={p}>{p}</option>)}
                        </select>
                      </span>
                    </label>
                    {formData.platoon !== 'Company HQ' && !NO_SQUAD_POSITIONS.includes(formData.position) && (
                      <label className="cc-field">
                        <span>Squad</span>
                        <span className="cc-input">
                          <select required value={formData.squad} onChange={set('squad')}>
                            {squads.map(sq => <option key={sq} value={sq}>{sq}</option>)}
                          </select>
                        </span>
                      </label>
                    )}
                  </div>
                )}
              </>
            )}
            </>)}

            {!finishing && <Turnstile ref={captchaRef} className="flex justify-center" />}

            {error && <div className="cc-alert" role="alert">{error}</div>}

            <button type="submit" disabled={loading} className="cc-btn cc-btn--primary cc-btn--block">
              {loading ? <Loader2 className="animate-spin" size={18} /> : finishing ? 'Finish sign-up' : 'Create account'}
            </button>
          </div>

          <div className="cc-auth__alt">
            <Link to={loginPath} className="cc-link">Already have an account? Log in</Link>
            {!clubProduct && <Link to="/request" className="cc-link"><Building2 size={16} /> Your school isn't listed? Request your school</Link>}
          </div>
        </form>

        <p className="cc-auth__foot">{clubProduct
          ? <a href={CLUB_MARKETING_URL} className="cc-link"><ArrowLeft size={14} /> Back to clubcadre.com</a>
          : <Link to="/" className="cc-link"><ArrowLeft size={14} /> Back to cadetcadre.com</Link>}</p>
      </div>
      <AuthFooter />
    </div>
  );
};

export default SignUp;