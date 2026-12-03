import React, { useState, useEffect, useRef } from 'react';
import SmoothInput from '../components/SmoothInput';
import { supabase } from '../lib/supabase';
import { useNavigate, Link } from 'react-router-dom';
import { 
  ShieldCheck, 
  Mail, 
  Lock, 
  User, 
  Phone, 
  Briefcase, 
  Medal, 
  KeyRound, 
  ArrowLeft,
  Loader2,
  School,
} from 'lucide-react';
import {
  JROTC_RANKS, JROTC_POSITIONS, BATTALION_POSITIONS, POSITION_RANKS,
  COMPANY_HQ_LOCKED_POSITIONS, COMPANY_HQ_DEFAULT_POSITIONS, NO_SQUAD_POSITIONS,
  rankExceedsMax,
  MILITARY_RANKS, INSTRUCTOR_POSITIONS,
} from '../constants';
import { usePageMeta } from '../hooks/usePageMeta';
import Turnstile from '../components/Turnstile';

// Requires the military roster convention: "LASTNAME, FIRSTNAME" (each side
// may be multiple words, e.g. "DE ALMEIDA, ARTHURO").
const FULL_NAME_PATTERN = /^[A-Za-z'-]+(?:\s+[A-Za-z'-]+)*,\s*[A-Za-z'-]+(?:\s+[A-Za-z'-]+)*$/;

// Firebase's own minimum is just 6 characters with no complexity requirement.
const isStrongPassword = (pw) => pw.length >= 8 && /[A-Za-z]/.test(pw) && /[0-9]/.test(pw);

const SignUp = () => {
  usePageMeta({ title: 'Create Account' });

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
        if (data?.length === 1) setSchoolSlug(data[0].slug);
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
      setError("FULL NAME MUST BE FORMATTED AS: LASTNAME, FIRSTNAME");
      return;
    }

    if (!schoolSlug) {
      setError("SELECT YOUR SCHOOL.");
      return;
    }
    const { data: codeOk } = await supabase.rpc('check_signup_code', { p_slug: schoolSlug, p_code: formData.secretCode });
    if (!codeOk) {
      setError("INVALID ACCESS CODE: ACCESS DENIED.");
      return;
    }

    if (!isStrongPassword(formData.password)) {
      setError("PASSWORD MUST BE AT LEAST 8 CHARACTERS AND INCLUDE A LETTER AND A NUMBER.");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError("PASSWORDS DO NOT MATCH.");
      return;
    }

    if (accountType === 'cadet') {
      // LET 1 → Squad Member only; LET 2+ → cannot be Squad Member.
      if (formData.letLevel === 'LET 1' && formData.position !== 'Squad Member') {
        setError("LET 1 CADETS MAY ONLY SELECT SQUAD MEMBER AS THEIR POSITION.");
        return;
      }
      if (formData.letLevel !== 'LET 1' && formData.position === 'Squad Member') {
        setError("SQUAD MEMBER IS ONLY AVAILABLE FOR LET 1 CADETS. LET 2–4 CADETS MUST SELECT A DIFFERENT POSITION.");
        return;
      }
      // Rank ceiling: selected rank cannot exceed the authorized max for position
      if (rankExceedsMax(formData.rank, formData.position)) {
        setError(`${formData.rank} EXCEEDS THE AUTHORIZED MAX RANK (${POSITION_RANKS[formData.position]}) FOR ${formData.position}. PLEASE SELECT A LOWER RANK.`);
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
          emailRedirectTo: `${window.location.origin}/admin`,
        },
      });
      if (signUpError) throw signUpError;
      if (data.session) {
        navigate('/admin/dashboard');
      } else {
        setCheckEmail(true);
      }
    } catch (err) {
      const msg = err?.code === 'user_already_exists' ? 'EMAIL ALREADY REGISTERED.'
        : (err?.message || 'SIGN-UP FAILED').toUpperCase();
      setError(msg);
    } finally {
      captchaRef.current?.reset();
      setLoading(false);
    }
  };

  if (checkEmail) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 font-sans">
        <div className="w-full max-w-md bg-slate-900 p-8 rounded-3xl border border-white/5 text-center space-y-4">
          <Mail className="mx-auto text-yellow-500" size={36} />
          <h2 className="text-2xl font-black uppercase italic text-yellow-500">Check your email</h2>
          <p className="text-sm text-slate-400">
            We sent a confirmation link to {formData.email.trim()}. Open it to finish creating your account.
            Your instructor or staff will then approve your access.
          </p>
          <Link to="/admin" className="inline-block text-xs font-black uppercase tracking-widest text-slate-400 hover:text-white">Back to Login</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 font-sans">
      <div className="w-full max-w-2xl">
        <Link to="/admin" className="text-slate-500 hover:text-white flex items-center gap-2 mb-6 text-xs font-bold uppercase tracking-widest transition-all">
          <ArrowLeft size={14} /> Back to Login
        </Link>

        <form onSubmit={handleSignUpAttempt} className="bg-slate-900 p-8 rounded-3xl border border-white/5 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-yellow-500 to-transparent opacity-50"></div>

          <div className="mb-8">
            <h2 className="text-3xl font-black uppercase italic text-yellow-500 tracking-tighter">Sign Up</h2>
            <p className="text-[10px] text-slate-500 font-black uppercase tracking-[0.3em] mt-1">
              {accountType === 'instructor' ? 'Create Your Instructor Account' : 'Create Your Cadet Account'}
            </p>
          </div>

          {/* Account type toggle */}
          <div className="flex gap-2 mb-6 p-1 bg-black/40 border border-white/5 rounded-xl">
            {[
              { key: 'cadet', label: 'Cadet' },
              { key: 'instructor', label: 'Instructor / Cadre' },
            ].map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setAccountType(key);
                  setFormData(f => ({ ...f, rank: '', position: '', letLevel: 'LET 1', company: '', platoon: '1st Platoon', squad: '1st Squad', secondaryCompany: '' }));
                  setError('');
                }}
                className={`flex-1 py-2.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${
                  accountType === key
                    ? 'bg-yellow-500 text-slate-950'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-500 p-4 rounded-xl text-[10px] font-black mb-6 flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="relative col-span-full">
              <User className="absolute left-3 top-3 text-slate-600" size={18} />
              <SmoothInput type="text" placeholder="FULL NAME (LAST, FIRST)" required className="w-full bg-black/40 border border-white/10 rounded-xl p-3 pl-10 text-sm focus:border-yellow-500 outline-none transition-all uppercase font-bold text-white" onChange={(e) => setFormData({...formData, name: e.target.value})} />
            </div>

            <div className="relative">
              <Mail className="absolute left-3 top-3 text-slate-600" size={18} />
              <SmoothInput type="email" placeholder="EMAIL ADDRESS" required className="w-full bg-black/40 border border-white/10 rounded-xl p-3 pl-10 text-sm focus:border-yellow-500 outline-none transition-all font-bold text-white" onChange={(e) => setFormData({...formData, email: e.target.value})} />
            </div>

            <div className="relative">
              <Phone className="absolute left-3 top-3 text-slate-600" size={18} />
              <SmoothInput type="tel" placeholder="PHONE NUMBER" required className="w-full bg-black/40 border border-white/10 rounded-xl p-3 pl-10 text-sm focus:border-yellow-500 outline-none transition-all font-bold text-white" onChange={(e) => setFormData({...formData, phone: e.target.value})} />
            </div>

            <div className="relative">
              <Lock className="absolute left-3 top-3 text-slate-600" size={18} />
              <SmoothInput type="password" placeholder="PASSWORD" required minLength={8} className="w-full bg-black/40 border border-white/10 rounded-xl p-3 pl-10 text-sm focus:border-yellow-500 outline-none transition-all font-bold text-white" onChange={(e) => setFormData({...formData, password: e.target.value})} />
              <p className="text-slate-600 text-[9px] font-bold uppercase tracking-widest mt-1.5 ml-1">8+ Characters, 1 Letter, 1 Number</p>
            </div>

            <div className="relative">
              <KeyRound className="absolute left-3 top-3 text-slate-600" size={18} />
              <SmoothInput type="password" placeholder="CONFIRM PASSWORD" required className="w-full bg-black/40 border border-white/10 rounded-xl p-3 pl-10 text-sm focus:border-yellow-500 outline-none transition-all font-bold text-white" onChange={(e) => setFormData({...formData, confirmPassword: e.target.value})} />
            </div>

            {/* Rank — cadet ranks vs. military ranks */}
            <div className="relative">
              <Medal className="absolute left-3 top-3 text-slate-600" size={18} />
              <select required value={formData.rank} className="w-full bg-black/40 border border-white/10 rounded-xl p-3 pl-10 text-sm focus:border-yellow-500 outline-none appearance-none font-bold text-white" onChange={(e) => setFormData({...formData, rank: e.target.value})}>
                <option value="" disabled>SELECT RANK</option>
                {accountType === 'instructor'
                  ? MILITARY_RANKS.map(r => <option key={r} value={r} className="bg-slate-900">{r}</option>)
                  : JROTC_RANKS.map(r => <option key={r} value={r} className="bg-slate-900">{r}</option>)
                }
              </select>
              {accountType === 'cadet' && (
                <p className="text-amber-400 text-[9px] font-black uppercase tracking-widest mt-1.5 ml-1">
                  ⚠ Enter your current issued rank — not your max rank or position-associated rank. If unsure, select C/PVT.
                </p>
              )}
            </div>

            {/* LET level — cadets only */}
            {accountType === 'cadet' && (
              <div className="relative">
                <select required value={formData.letLevel} className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-sm focus:border-yellow-500 outline-none appearance-none font-bold text-white" onChange={(e) => setFormData(f => ({...f, letLevel: e.target.value}))}>
                  <option value="" disabled>SELECT LET LEVEL</option>
                  {["LET 1", "LET 2", "LET 3", "LET 4"].map(l => <option key={l} value={l} className="bg-slate-900">{l}</option>)}
                </select>
              </div>
            )}

            {/* Position — cadet positions vs. instructor positions */}
            <div className={`relative ${accountType === 'instructor' ? 'col-span-full md:col-span-1' : ''}`}>
              <Briefcase className="absolute left-3 top-3 text-slate-600" size={18} />
              {accountType === 'instructor' ? (
                <select
                  required
                  value={formData.position}
                  className="w-full bg-black/40 border border-white/10 rounded-xl p-3 pl-10 text-sm focus:border-yellow-500 outline-none appearance-none font-bold text-white"
                  onChange={(e) => setFormData(f => ({ ...f, position: e.target.value }))}
                >
                  <option value="" disabled>SELECT POSITION</option>
                  {INSTRUCTOR_POSITIONS.map(p => <option key={p} value={p} className="bg-slate-900">{p}</option>)}
                </select>
              ) : (
                <select
                  required
                  value={formData.position}
                  className="w-full bg-black/40 border border-white/10 rounded-xl p-3 pl-10 text-sm focus:border-yellow-500 outline-none appearance-none font-bold text-white"
                  onChange={(e) => {
                    const newPos = e.target.value;
                    const isHqPos   = COMPANY_HQ_LOCKED_POSITIONS.includes(newPos) || COMPANY_HQ_DEFAULT_POSITIONS.includes(newPos);
                    const isNoSquad = NO_SQUAD_POSITIONS.includes(newPos);
                    setFormData(f => ({
                      ...f,
                      position: newPos,
                      ...(isHqPos && !BATTALION_COMPANIES.includes(f.company)
                        ? { platoon: 'Company HQ', squad: '' }
                        : {}),
                      ...(!isHqPos && isNoSquad ? { squad: '' } : {}),
                    }));
                  }}
                >
                  <option value="" disabled>SELECT POSITION</option>
                  {JROTC_POSITIONS
                    .filter(p => !BATTALION_POSITIONS.includes(p))
                    .map(p => <option key={p} value={p} className="bg-slate-900">{p}</option>)}
                </select>
              )}
              {accountType === 'cadet' && (() => {
                const authRank = POSITION_RANKS[formData.position] || '';
                if (!authRank) return null;
                const isOver = formData.rank && rankExceedsMax(formData.rank, formData.position);
                return (
                  <p className={`text-[9px] font-black uppercase tracking-widest mt-1.5 ml-1 ${isOver ? 'text-rose-400' : 'text-slate-500'}`}>
                    {isOver
                      ? `⛔ ${formData.rank} exceeds max rank for this position (${authRank})`
                      : `Max authorized rank for this position: ${authRank}`
                    }
                  </p>
                );
              })()}
            </div>

            {/* Platoon / Squad — hidden for Battalion members and instructors */}
            {accountType === 'cadet' && !BATTALION_COMPANIES.includes(formData.company) && (
              <div className="relative">
                <select required value={formData.platoon} className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-sm focus:border-yellow-500 outline-none appearance-none font-bold text-white" onChange={(e) => {
                  const newPlatoon = e.target.value;
                  setFormData(f => ({
                    ...f,
                    platoon: newPlatoon,
                    // Clear squad when platoon is Company HQ — no squad for HQ
                    ...(newPlatoon === 'Company HQ' ? { squad: '' } : {})
                  }));
                }}>
                  {platoons.map(p => <option key={p} value={p} className="bg-slate-900">{p}</option>)}
                </select>
              </div>
            )}

            {accountType === 'cadet' && !BATTALION_COMPANIES.includes(formData.company) && formData.platoon !== 'Company HQ' && !NO_SQUAD_POSITIONS.includes(formData.position) && (
              <div className="relative">
                <select required value={formData.squad} className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-sm focus:border-yellow-500 outline-none appearance-none font-bold text-white" onChange={(e) => setFormData({...formData, squad: e.target.value})}>
                  {squads.map(s => <option key={s} value={s} className="bg-slate-900">{s}</option>)}
                </select>
              </div>
            )}

            {/* Secondary Company — only for Battalion cadet members */}
            {accountType === 'cadet' && BATTALION_COMPANIES.includes(formData.company) && (
              <div className="relative col-span-full">
                <select
                  required
                  value={formData.secondaryCompany}
                  className="w-full bg-black/40 border border-yellow-500/20 rounded-xl p-3 text-sm focus:border-yellow-500 outline-none appearance-none font-bold text-yellow-400"
                  onChange={(e) => setFormData({...formData, secondaryCompany: e.target.value})}
                >
                  <option value="" disabled>— CLASS PERIOD (SECONDARY COMPANY) —</option>
                  {companies.map(c => (
                    <option key={c} value={c} className="bg-slate-900 text-white">{c} Company (Class Period)</option>
                  ))}
                </select>
                <p className="text-[9px] text-slate-500 font-bold uppercase mt-1.5 ml-1 tracking-widest">
                  The company whose class you attend — you observe, not a member.
                </p>
              </div>
            )}

            {/* Company — cadets only */}
            {accountType === 'cadet' && <div className="relative col-span-full">
              <select required value={formData.company} className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-sm focus:border-yellow-500 outline-none appearance-none text-center font-black text-white" onChange={(e) => {
                const nextCompany = e.target.value;
                const isNextBattalion = BATTALION_COMPANIES.includes(nextCompany);
                const isPrevBattalion = BATTALION_COMPANIES.includes(formData.company);
                setFormData({
                  ...formData,
                  company: nextCompany,
                  secondaryCompany: isNextBattalion ? formData.secondaryCompany : '',
                  ...(isNextBattalion
                    ? { platoon: 'Company HQ', squad: 'Staff' }
                    : (isPrevBattalion ? { platoon: '1st Platoon', squad: '1st Squad' } : {}))
                });
              }}>
                <option value="" disabled>— ASSIGN COMPANY —</option>
                {/* Battalion is not a company — separate HQ designation */}
                <option value="Battalion" className="bg-slate-900">Battalion (HQ)</option>
                {companies.map(c => <option key={c} value={c} className="bg-slate-900">{c} Company</option>)}
              </select>
            </div>}

            <div className="relative col-span-full">
              <School className="absolute left-3 top-3 text-slate-500" size={18} />
              <select required value={schoolSlug} onChange={(e) => setSchoolSlug(e.target.value)} className="w-full bg-black/40 border border-white/5 rounded-xl p-3 pl-10 text-sm text-white outline-none focus:border-yellow-500">
                <option value="" className="bg-slate-900">SELECT YOUR SCHOOL</option>
                {schools.map(sc => <option key={sc.slug} value={sc.slug} className="bg-slate-900">{sc.name}</option>)}
              </select>
            </div>

            <div className="relative col-span-full">
              <ShieldCheck className="absolute left-3 top-3 text-yellow-500" size={18} />
              <SmoothInput type="text" placeholder="UNIT ACCESS CODE" required className="w-full bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-3 pl-10 text-sm focus:border-yellow-500 outline-none text-yellow-500 font-black" onChange={(e) => setFormData({...formData, secretCode: e.target.value})} />
            </div>
          </div>

          <Turnstile ref={captchaRef} className="flex justify-center mt-6" />
          <button type="submit" disabled={loading} className="w-full bg-yellow-500 text-slate-950 font-black uppercase py-4 rounded-xl mt-6 hover:bg-yellow-400 transition-all disabled:opacity-50 flex items-center justify-center gap-2">
            {loading ? <Loader2 className="animate-spin" size={18} /> : "Request Access"}
          </button>
        </form>
      </div>

    </div>
  );
};

export default SignUp;