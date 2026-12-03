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
import { getSite, platformUrl } from '../lib/site';
import { Lockup } from '../platform/Brand';
import '../platform/platform.css';

// Requires the military roster convention: "LASTNAME, FIRSTNAME" (each side
// may be multiple words, e.g. "DE ALMEIDA, ARTHURO").
const FULL_NAME_PATTERN = /^[A-Za-z'-]+(?:\s+[A-Za-z'-]+)*,\s*[A-Za-z'-]+(?:\s+[A-Za-z'-]+)*$/;

// Firebase's own minimum is just 6 characters with no complexity requirement.
const isStrongPassword = (pw) => pw.length >= 8 && /[A-Za-z]/.test(pw) && /[0-9]/.test(pw);

const SignUp = () => {
  usePageMeta({ title: 'Create your account' });

  // Schools that accept sign-ups (active schools are public), and the
  // chosen school's company names (its public `companies` setting).
  const [schools, setSchools] = useState([]);
  const [schoolSlug, setSchoolSlug] = useState('');
  const [companies, setCompanies] = useState(['Alpha', 'Bravo', 'Charlie', 'Delta']);
  const [checkEmail, setCheckEmail] = useState(false);
  useEffect(() => {
    supabase.from('schools').select('id, slug, name').eq('status', 'active').order('name')
      .then(({ data }) => {
        setSchools(data || []);
        const fromSite = getSite().slug;
        if (fromSite && data?.some(sc => sc.slug === fromSite)) setSchoolSlug(fromSite);
        else if (data?.length === 1) setSchoolSlug(data[0].slug);
      });
  }, []);
  useEffect(() => {
    const school = schools.find(sc => sc.slug === schoolSlug);
    if (!school) return;
    supabase.from('school_settings').select('value').eq('school_id', school.id).eq('key', 'companies').maybeSingle()
      .then(({ data }) => { if (data?.value?.names?.length) setCompanies(data.value.names); });
  }, [schoolSlug, schools]);

  const [accountType, setAccountType] = useState('cadet'); // 'cadet' | 'instructor'
  const [formData, setFormData] = useState({
    name: '',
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
  const [loading, setLoading] = useState(false);
  const captchaRef = useRef(null);
  const navigate = useNavigate();

  // JROTC_RANKS and JROTC_POSITIONS imported from constants.js (single source of truth).
  const platoons = ["1st Platoon", "2nd Platoon", "3rd Platoon", "Company HQ"];
  const squads = ["1st Squad", "2nd Squad", "3rd Squad", "4th Squad", "Staff"];

  const handleSignUpAttempt = async (e) => {
    e.preventDefault();
    setError('');

    if (!FULL_NAME_PATTERN.test(formData.name.trim())) {
      setError("Enter your name as LASTNAME, FIRSTNAME.");
      return;
    }

    if (!schoolSlug) {
      setError("Select your school.");
      return;
    }
    const { data: codeOk } = await supabase.rpc('check_signup_code', { p_slug: schoolSlug, p_code: formData.secretCode });
    if (!codeOk) {
      setError("That access code doesn't match your school. Ask your instructors for the current code.");
      return;
    }

    if (!isStrongPassword(formData.password)) {
      setError("Use a password of at least 8 characters with a letter and a number.");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError("The passwords don't match.");
      return;
    }

    if (accountType === 'cadet') {
      // LET 1 → Squad Member only; LET 2+ → cannot be Squad Member.
      if (formData.letLevel === 'LET 1' && formData.position !== 'Squad Member') {
        setError("LET 1 cadets can only select Squad Member as their position.");
        return;
      }
      if (formData.letLevel !== 'LET 1' && formData.position === 'Squad Member') {
        setError("Squad Member is only for LET 1 cadets. LET 2 to 4 cadets need a different position.");
        return;
      }
      // Rank ceiling: selected rank cannot exceed the authorized max for position
      if (rankExceedsMax(formData.rank, formData.position)) {
        setError(`${formData.rank} is above the highest rank for ${formData.position} (${POSITION_RANKS[formData.position]}). Select a lower rank.`);
        return;
      }
    }

    setLoading(true);
    const targetEmail = formData.email.trim().toLowerCase();
    const profile = accountType === 'instructor'
      ? {
          account_type: 'instructor',
          full_name: formData.name,
          phone: formData.phone,
          rank: formData.rank,
          position: formData.position,
        }
      : {
          account_type: 'cadet',
          full_name: formData.name,
          phone: formData.phone,
          rank: formData.rank,
          position: formData.position,
          let_level: formData.letLevel,
          company: formData.company,
          platoon: formData.platoon,
          squad: formData.squad,
          secondary_company: formData.secondaryCompany || null,
        };

    try {
      // The database checks the access code again and creates the unapproved
      // profile (supabase/migrations/*_signup.sql); the code is never stored.
      const captchaToken = await captchaRef.current?.getToken();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: targetEmail,
        password: formData.password,
        options: {
          captchaToken,
          data: { school_slug: schoolSlug, signup_code: formData.secretCode.trim(), profile },
          emailRedirectTo: platformUrl('/admin'),
        },
      });
      if (signUpError) throw signUpError;
      if (data.session) {
        navigate('/admin/dashboard');
      } else {
        setCheckEmail(true);
      }
    } catch (err) {
      const msg = err?.code === 'user_already_exists' ? 'That email already has an account. Log in instead.'
        : (err?.message || 'Sign-up failed. Try again.');
      setError(msg);
    } finally {
      captchaRef.current?.reset();
      setLoading(false);
    }
  };

  if (checkEmail) {
    return (
      <div className="cc cc-auth">
        <div className="cc-auth__inner">
          <Link to="/" className="cc-auth__brand" aria-label="Cadet Cadre home"><Lockup size={34} /></Link>
          <div className="cc-card cc-auth__card">
            <MailCheck size={28} style={{ color: 'var(--action)' }} aria-hidden />
            <h1 className="cc-h2" style={{ marginTop: 12 }}>Check your email</h1>
            <p className="cc-body">
              We sent a confirmation link to <b>{formData.email.trim()}</b>. Open it to finish creating your account.
              Your instructors or staff will then approve your access.
            </p>
            <Link to="/admin" className="cc-btn cc-btn--ghost cc-btn--block" style={{ marginTop: 24 }}>Back to log in</Link>
          </div>
        </div>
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
        <Link to="/" className="cc-auth__brand" aria-label="Cadet Cadre home"><Lockup size={34} /></Link>

        <form onSubmit={handleSignUpAttempt} className="cc-card cc-auth__card">
          <p className="cc-eyebrow">Join your unit</p>
          <h1 className="cc-h2">Create your account</h1>
          <p className="cc-body">You'll need your unit's access code from your instructors. Staff approve each account before it can sign in.</p>

          <div className="cc-seg" role="radiogroup" aria-label="Account type">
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
          </div>

          <div className="cc-form">
            <h2 className="cc-h3">Your unit</h2>
            <div className="cc-row2">
              <label className="cc-field">
                <span>School</span>
                <span className="cc-input">
                  <select required value={schoolSlug} onChange={(e) => setSchoolSlug(e.target.value)}>
                    <option value="">Select your school</option>
                    {schools.map(sc => <option key={sc.slug} value={sc.slug}>{sc.name}</option>)}
                  </select>
                </span>
              </label>
              <label className="cc-field">
                <span>Unit access code</span>
                <span className="cc-input">
                  <input type="text" required autoComplete="off" autoCapitalize="characters" spellCheck={false}
                    value={formData.secretCode} onChange={set('secretCode')} />
                </span>
              </label>
            </div>

            <h2 className="cc-h3 cc-reqform__section">You</h2>
            <label className="cc-field">
              <span>Full name</span>
              <span className="cc-input">
                <input type="text" required autoComplete="name" placeholder="LASTNAME, FIRSTNAME" style={{ textTransform: 'uppercase' }}
                  value={formData.name} onChange={set('name')} />
              </span>
              <small>Last name first, as it appears on the roster.</small>
            </label>
            <div className="cc-row2">
              <label className="cc-field">
                <span>Email</span>
                <span className="cc-input"><input type="email" required autoComplete="email" value={formData.email} onChange={set('email')} /></span>
              </label>
              <label className="cc-field">
                <span>Phone</span>
                <span className="cc-input"><input type="tel" required autoComplete="tel" value={formData.phone} onChange={set('phone')} /></span>
              </label>
            </div>
            <div className="cc-row2">
              <label className="cc-field">
                <span>Password</span>
                <span className="cc-input"><input type="password" required minLength={8} autoComplete="new-password" value={formData.password} onChange={set('password')} /></span>
                <small>8 or more characters, with a letter and a number.</small>
              </label>
              <label className="cc-field">
                <span>Confirm password</span>
                <span className="cc-input"><input type="password" required autoComplete="new-password" value={formData.confirmPassword} onChange={set('confirmPassword')} /></span>
              </label>
            </div>

            <h2 className="cc-h3 cc-reqform__section">{accountType === 'instructor' ? 'Rank and position' : 'Rank and assignment'}</h2>
            <div className="cc-row2">
              <label className="cc-field">
                <span>Rank</span>
                <span className="cc-input">
                  <select required value={formData.rank} onChange={set('rank')}>
                    <option value="" disabled>Select rank</option>
                    {(accountType === 'instructor' ? MILITARY_RANKS : JROTC_RANKS).map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </span>
                {accountType === 'cadet' && <small>Your current issued rank. If you're not sure, choose C/PVT.</small>}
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
                    <select required value={formData.position} onChange={set('position')}>
                      <option value="" disabled>Select position</option>
                      {INSTRUCTOR_POSITIONS.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </span>
                </label>
              )}
            </div>

            {accountType === 'cadet' && (
              <>
                <div className="cc-row2">
                  <label className="cc-field">
                    <span>Company</span>
                    <span className="cc-input">
                      <select required value={formData.company} onChange={(e) => {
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
                  </label>
                  <label className="cc-field">
                    <span>Position</span>
                    <span className="cc-input">
                      <select required value={formData.position} onChange={(e) => {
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
                      <select required value={formData.secondaryCompany} onChange={set('secondaryCompany')}>
                        <option value="" disabled>Select the company whose class you attend</option>
                        {companies.map(c => <option key={c} value={c}>{c} Company</option>)}
                      </select>
                    </span>
                    <small>Battalion staff attend one company's class period without being a member of it.</small>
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

            <Turnstile ref={captchaRef} className="flex justify-center" />

            {error && <div className="cc-alert" role="alert">{error}</div>}

            <button type="submit" disabled={loading} className="cc-btn cc-btn--primary cc-btn--block">
              {loading ? <Loader2 className="animate-spin" size={18} /> : 'Create account'}
            </button>
          </div>

          <div className="cc-auth__alt">
            <Link to="/admin" className="cc-link">Already have an account? Log in</Link>
            <Link to="/request" className="cc-link"><Building2 size={16} /> Your school isn't listed? Request your school</Link>
          </div>
        </form>

        <p className="cc-auth__foot"><Link to="/" className="cc-link"><ArrowLeft size={14} /> Back to cadetcadre.com</Link></p>
      </div>
    </div>
  );
};

export default SignUp;