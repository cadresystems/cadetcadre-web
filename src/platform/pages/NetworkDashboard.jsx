import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Loader2, Check, X, Download, Users, ChevronDown, ChevronUp } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { downloadCsv } from '../../lib/orgs';
import { Lockup } from '../Brand';
import '../platform.css';
import { LEVELS, BRANCH_NAMES, rankOf } from '../networkLevels';
import { useUndoableDelete } from '../../contexts/UndoContext';

// Dashboard for people above the school: JROTC brigades / regions, national
// organizations (honor society offices) and districts. Works for accounts with
// no school profile. Everything comes from security-definer functions that
// return totals, plus names only where a school chose to share them.
// See docs/NETWORKS.md.

const BRANCH = { army: 'Army', air_force: 'Air Force', navy: 'Navy', marine_corps: 'Marine Corps' };
const COMMAND = { army: 'Brigade', air_force: 'Region', navy: 'Area', marine_corps: 'Region' };
const ROLE = {
  network_admin: 'Admin', network_staff: 'Staff', network_viewer: 'Viewer',
  district_admin: 'District admin', district_viewer: 'District viewer', jrotc_district: 'JROTC district',
};
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '');
const num = (v) => (v === null || v === undefined ? '' : Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 }));

function kindLabel(n) {
  if (n.kind === 'jrotc_command') {
    const lvl = LEVELS[n.level] || COMMAND[n.branch] || 'command';
    return n.branch ? `${BRANCH[n.branch]} JROTC ${lvl.toLowerCase()}` : `JROTC ${lvl.toLowerCase()}, all branches`;
  }
  if (n.kind === 'national_org') return n.parent_name ? `Chapter network under ${n.parent_name}` : 'National organization';
  return 'District';
}
// Highest first: National Organization, Brigade, Regiment / District (and
// old-style districts), club organizations, then Other.
const tabRank = (n) => (n.kind === 'jrotc_command' ? (n.level === 'other' ? -1 : rankOf(n.level))
  : n.kind === 'district' ? 1 : 0);
const byHierarchy = (a, b) => tabRank(b) - tabRank(a) || a.name.localeCompare(b.name);

const unitWord = (n) => (n.kind === 'jrotc_command' ? 'units' : n.kind === 'national_org' ? 'chapters' : 'organizations');

export default function NetworkDashboard() {
  const { user, userData, loading } = useAuth();
  const [networks, setNetworks] = useState(null);
  const [isPlatform, setIsPlatform] = useState(false);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');
  const [params] = useSearchParams();
  const wanted = params.get('n');

  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    Promise.all([supabase.rpc('my_networks'), supabase.rpc('is_platform_admin')]).then(([n, p]) => {
      if (!alive) return;
      if (n.error) setError(n.error.message);
      const list = [...(n.data || [])].sort(byHierarchy);
      setNetworks(list);
      setIsPlatform(!!p.data);
      setSelected((cur) => cur || list.find(x => x.id === wanted)?.id || list[0]?.id || null);
    });
    return () => { alive = false; };
  }, [user, wanted]);

  if (loading) return null;
  if (!user) return <Navigate to="/admin" />;

  const net = (networks || []).find(n => n.id === selected);

  return (
    <div className="cc">
      <header className="cc-nav">
        <div className="cc-wrap cc-nav__row">
          <Link to="/" aria-label="CadetCadre home"><Lockup /></Link>
          <div style={{ display: 'flex', gap: 8 }}>
            {isPlatform && <Link to="/admin/platform" className="cc-btn cc-btn--ghost cc-btn--sm">Platform console</Link>}
            {userData
              ? <Link to="/admin/my" className="cc-btn cc-btn--ghost cc-btn--sm">My school portal</Link>
              : <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" onClick={() => supabase.auth.signOut()}>Sign out</button>}
          </div>
        </div>
      </header>
      <main className="cc-band">
        <div className="cc-wrap" style={{ maxWidth: 1080 }}>
          {networks === null && <p className="cc-body">Loading…</p>}
          {error && <div className="cc-alert" role="alert">{error}</div>}
          {networks && networks.length === 0 && (
            <div className="cc-narrow">
              <p className="cc-eyebrow">Networks</p>
              <h1 className="cc-h2">No network yet</h1>
              <p className="cc-body">
                This page is for brigade, district and national organization staff. Your account isn't part of one.
                If it should be, ask your network's admin to add your email.
              </p>
              {!userData && (
                <p className="cc-body">
                  Joining a unit or club? <Link to="/admin/signup" className="cc-link">Finish creating your account</Link> with your school's code.
                </p>
              )}
            </div>
          )}
          {networks && networks.length > 0 && (
            <>
              {networks.length > 1 && (
                <div className="cc-tabs" role="tablist" style={{ marginTop: 0, marginBottom: 24, flexWrap: 'wrap' }}>
                  {networks.map(n => (
                    <button key={n.id} role="tab" aria-selected={n.id === selected} className={n.id === selected ? 'on' : ''} onClick={() => setSelected(n.id)}>
                      {n.name}
                    </button>
                  ))}
                </div>
              )}
              {net && <Network key={net.id} net={net} />}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

function Network({ net }) {
  const isDistrict = net.kind === 'district';
  const canApprove = !isDistrict && ['network_admin', 'network_staff'].includes(net.role);
  const isAdmin = !isDistrict && net.role === 'network_admin';
  const [rows, setRows] = useState(null);
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);

  const [tick, setTick] = useState(0);
  const load = () => setTick(t => t + 1);

  useEffect(() => {
    let alive = true;
    (async () => {
      const r = isDistrict
        ? await supabase.rpc('district_rollup', { p_district: net.id })
        : await supabase.rpc('network_rollup', { p_network: net.id });
      const q = canApprove ? await supabase.rpc('network_requests', { p_network: net.id }) : { data: [] };
      if (!alive) return;
      setError(r.error?.message || q.error?.message || '');
      setRows(r.data || []);
      setRequests(q.data || []);
    })();
    return () => { alive = false; };
  }, [net.id, isDistrict, canApprove, tick]);

  const totals = useMemo(() => {
    const list = rows || [];
    const rates = list.filter(r => r.attendance_rate !== null);
    return {
      orgs: list.length,
      schools: new Set(list.map(r => r.school_name)).size,
      members: list.reduce((s, r) => s + (r.active_members || 0), 0),
      hours: list.reduce((s, r) => s + Number(r.hours_year || 0), 0),
      attendance: rates.length ? rates.reduce((s, r) => s + Number(r.attendance_rate), 0) / rates.length : null,
      showAttendance: list.some(r => r.template === 'jrotc'),
    };
  }, [rows]);

  const decide = async (id, approve) => {
    const { error: err } = await supabase.rpc('decide_network_link', { p_link: id, p_approve: approve });
    if (err) setError(err.message);
    load();
  };
  const links = useUndoableDelete('network_links');
  const endLink = (r) => links.removeLater(r, {
    idField: 'link_id',
    message: `Unlinked ${r.org_name} at ${r.school_name}. The school would have to ask again.`,
    commit: async () => {
      const { error: err } = await supabase.rpc('end_network_link', { p_link: r.link_id });
      if (err) throw err;
      load();
    },
    onError: (e) => setError(e.message),
  });
  const shownRows = rows && links.visible(rows, 'link_id');

  const exportCsv = () => downloadCsv(`${net.name} totals.csv`,
    ['School', 'City', 'State', 'Organization', 'Active members', 'Pending members', 'Approved hours this year',
     'Pending hours', 'Hours required each', 'Members meeting requirement', 'Attendance %', 'Sharing'],
    (rows || []).map(r => [r.school_name, r.city, r.state, r.org_name, r.active_members, r.pending_members, r.hours_year,
      r.hours_pending, r.required, r.small ? 'fewer than 10 members' : r.meeting_required,
      r.small ? 'fewer than 10 members' : r.attendance_rate, r.share_level === 'roster' ? 'totals and names' : 'totals']));

  return (
    <>
      <p className="cc-eyebrow">{kindLabel(net)} · {ROLE[net.role] || net.role}</p>
      <h1 className="cc-h2">{net.name}</h1>
      {error && <div className="cc-alert" role="alert">{error}</div>}

      <div className="cc-stats">
        <Stat label={`Linked ${unitWord(net)}`} value={rows ? totals.orgs : '…'} />
        <Stat label="Schools" value={rows ? totals.schools : '…'} />
        <Stat label="Active members" value={rows ? num(totals.members) : '…'} />
        <Stat label="Service hours this year" value={rows ? num(totals.hours) : '…'} />
        {totals.showAttendance && <Stat label="Average attendance" value={totals.attendance === null ? '—' : `${num(totals.attendance)}%`} />}
      </div>

      {canApprove && requests.length > 0 && (
        <section style={{ marginTop: 32 }}>
          <h2 className="cc-h3">Waiting to join ({requests.length})</h2>
          <div className="cc-list" style={{ marginTop: 12 }}>
            {requests.map(q => (
              <article key={q.link_id} className="cc-card cc-req" style={{ padding: 16 }}>
                <div className="cc-req__head">
                  <div>
                    <h3 className="cc-h3" style={{ fontSize: 18 }}>{q.org_name} · {q.school_name}</h3>
                    <p className="cc-listitem__meta">
                      {[q.city, q.state].filter(Boolean).join(', ')}
                      {q.requested_by_name ? ` · asked by ${q.requested_by_name}` : ''} · {fmtDate(q.requested_at)}
                      {q.network_name !== net.name ? ` · for ${q.network_name}` : ''}
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="cc-btn cc-btn--primary cc-btn--sm" onClick={() => decide(q.link_id, true)}><Check size={14} /> Approve</button>
                    <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" onClick={() => decide(q.link_id, false)}><X size={14} /> Decline</button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <section style={{ marginTop: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h2 className="cc-h3">{isDistrict ? 'Organizations' : `Linked ${unitWord(net)}`}</h2>
          {rows && rows.length > 0 && (
            <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" onClick={exportCsv}><Download size={14} /> Export CSV</button>
          )}
        </div>
        {rows === null && <p className="cc-body"><Loader2 className="animate-spin" size={16} /> Loading…</p>}
        {rows && rows.length === 0 && (
          <p className="cc-body" style={{ marginTop: 8 }}>
            {isDistrict
              ? 'No organizations at your schools use CadetCadre yet.'
              : `No ${unitWord(net)} yet. Share your join code with them; they enter it on their Clubs page and you approve the request here.`}
          </p>
        )}
        {rows && rows.length > 0 && (
          <div className="cc-table-wrap">
            <table className="cc-table">
              <thead>
                <tr>
                  <th>School</th><th>Organization</th><th className="num">Members</th><th className="num">Hours this year</th>
                  <th className="num">Meeting hours goal</th>{totals.showAttendance && <th className="num">Attendance</th>}
                  {!isDistrict && <th>Sharing</th>}{!isDistrict && <th aria-label="Actions" />}
                </tr>
              </thead>
              <tbody>
                {shownRows.map(r => (
                  <React.Fragment key={r.link_id}>
                    <tr>
                      <td><b>{r.school_name}</b><br /><small>{[r.city, r.state].filter(Boolean).join(', ')}</small></td>
                      <td>{r.org_name}{r.network_name !== net.name && !isDistrict && <><br /><small>{r.network_name}</small></>}</td>
                      <td className="num">{num(r.active_members)}{r.pending_members > 0 && <><br /><small>+{r.pending_members} pending</small></>}</td>
                      <td className="num">{num(r.hours_year)}{Number(r.hours_pending) > 0 && <><br /><small>+{num(r.hours_pending)} pending</small></>}</td>
                      <td className="num">
                        {r.required === null ? <small>no goal set</small>
                          : r.small ? <small>fewer than 10 members</small>
                          : `${r.meeting_required} of ${r.active_members}`}
                      </td>
                      {totals.showAttendance && (
                        <td className="num">
                          {r.template !== 'jrotc' ? '' : r.small ? <small>fewer than 10</small>
                            : r.attendance_rate === null ? <small>none taken</small> : `${num(r.attendance_rate)}%`}
                        </td>
                      )}
                      {!isDistrict && <td>{r.share_level === 'roster' ? 'Totals and names' : 'Totals only'}</td>}
                      {!isDistrict && (
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {r.share_level === 'roster' && (
                            <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" onClick={() => setOpen(open === r.link_id ? null : r.link_id)}>
                              <Users size={14} /> Names {open === r.link_id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            </button>
                          )}
                          {canApprove && (
                            <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" onClick={() => endLink(r)} aria-label={`Unlink ${r.org_name}`}>
                              <X size={14} />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                    {open === r.link_id && (
                      <tr><td colSpan={8}><Roster linkId={r.link_id} title={`${r.org_name} · ${r.school_name}`} /></td></tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="cc-listitem__meta" style={{ marginTop: 12 }}>
          {isDistrict
            ? (net.role === 'jrotc_district' ? 'JROTC district accounts see JROTC units only.' : 'District accounts see clubs only. JROTC records stay in the JROTC chain of command.')
            : 'Schools choose whether to share names. Rates are hidden for groups under 10 members. Each school can see when your network looked at its data.'}
        </p>
      </section>

      {isAdmin && <NetworkAdmin net={net} />}
      {!isDistrict && <WhoCanSee net={net} />}
    </>
  );
}

function Stat({ label, value }) {
  return (
    <div className="cc-stat">
      <span className="cc-stat__value">{value}</span>
      <span className="cc-stat__label">{label}</span>
    </div>
  );
}

function Roster({ linkId, title }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    supabase.rpc('network_roster', { p_link: linkId }).then(({ data, error: err }) => {
      if (!alive) return;
      if (err) setError(err.message);
      setRows(data || []);
    });
    return () => { alive = false; };
  }, [linkId]);
  if (error) return <p className="cc-body">{error}</p>;
  if (!rows) return <p className="cc-body">Loading…</p>;
  return (
    <div style={{ padding: '8px 0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <small>{rows.length} members, shared by the school. This view is logged.</small>
        <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm"
                onClick={() => downloadCsv(`${title}.csv`, ['Name', 'Role', 'Hours this year', 'Hours total'], rows.map(r => [r.full_name, r.role_label, r.hours_year, r.hours_total]))}>
          <Download size={14} /> CSV
        </button>
      </div>
      <table className="cc-table cc-table--inner">
        <thead><tr><th>Name</th><th>Role</th><th className="num">Hours this year</th><th className="num">Hours total</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}><td>{r.full_name}</td><td>{r.role_label}</td><td className="num">{num(r.hours_year)}</td><td className="num">{num(r.hours_total)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NetworkAdmin({ net }) {
  const [hasCode, setHasCode] = useState(null);
  const [code, setCode] = useState('');
  const [codeMsg, setCodeMsg] = useState('');
  const [people, setPeople] = useState([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('network_viewer');
  const [msg, setMsg] = useState('');

  const [tick, setTick] = useState(0);
  const loadPeople = () => setTick(t => t + 1);

  useEffect(() => {
    let alive = true;
    supabase.rpc('network_has_join_code', { p_network: net.id }).then(({ data }) => { if (alive) setHasCode(!!data); });
    return () => { alive = false; };
  }, [net.id]);
  useEffect(() => {
    let alive = true;
    supabase.rpc('network_people', { p_network: net.id }).then(({ data }) => { if (alive) setPeople(data || []); });
    return () => { alive = false; };
  }, [net.id, tick]);

  const saveCode = async (value) => {
    setCodeMsg('');
    const { error } = await supabase.rpc('set_network_join_code', { p_network: net.id, p_code: value });
    if (error) { setCodeMsg(error.message); return; }
    setHasCode(!!value.trim());
    setCode('');
    setCodeMsg(value.trim()
      ? `Saved. Send "${value.trim()}" to the ${unitWord(net)} you want. Their ${net.kind === 'jrotc_command' ? 'SAI or AI' : 'adviser or school admin'} enters it on the Clubs page.`
      : 'Code removed. Requests with the old code stop working.');
  };

  const add = async () => {
    setMsg('');
    const { error } = await supabase.rpc('network_add_member', { p_network: net.id, p_email: email, p_role: role });
    if (error) { setMsg(error.message); return; }
    setEmail('');
    loadPeople();
  };
  const members = useUndoableDelete('network_members');
  const remove = (p) => members.removeLater(p, {
    idField: 'user_id',
    message: `${p.email} removed from ${net.name}`,
    commit: async () => {
      const { error } = await supabase.rpc('network_remove_member', { p_network: net.id, p_user: p.user_id });
      if (error) throw error;
      loadPeople();
    },
    onError: (e) => setMsg(e.message),
  });

  return (
    <section style={{ marginTop: 40, display: 'grid', gap: 24 }}>
      <div className="cc-card">
        <h2 className="cc-h3">Join code</h2>
        <p className="cc-body" style={{ marginTop: 8 }}>
          {hasCode === null ? 'Checking…' : hasCode
            ? 'A code is set. Enter a new one to replace it. Codes are stored scrambled, so write it down.'
            : `No code yet. Make one and send it to the ${unitWord(net)} you want to join.`}
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
          <span className="cc-input" style={{ flex: 1, minWidth: 200 }}>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="8 to 40 characters, e.g. 6BDE-2027" autoComplete="off" />
          </span>
          <button type="button" className="cc-btn cc-btn--primary cc-btn--sm" disabled={code.trim().length < 8} onClick={() => saveCode(code)}>Save code</button>
          {hasCode && <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" onClick={() => saveCode('')}>Remove</button>}
        </div>
        {codeMsg && <p className="cc-listitem__meta" style={{ marginTop: 8 }}>{codeMsg}</p>}
      </div>

      <div className="cc-card">
        <h2 className="cc-h3">People</h2>
        <p className="cc-body" style={{ marginTop: 8 }}>
          Admins manage people and the code. Staff approve requests. Viewers only look. Everyone needs a CadetCadre account first.
        </p>
        <div className="cc-list" style={{ marginTop: 12 }}>
          {members.visible(people, 'user_id').map(p => (
            <div key={p.user_id} style={{ display: 'flex', alignItems: 'center', gap: 12, justifyContent: 'space-between', borderBottom: '1px solid var(--border)', padding: '8px 0' }}>
              <span>{p.full_name ? `${p.full_name} · ` : ''}{p.email}<br /><small className="cc-listitem__meta">{ROLE[p.role]}{p.title ? ` · ${p.title}` : ''}</small></span>
              <button type="button" className="cc-btn cc-btn--ghost cc-btn--sm" onClick={() => remove(p)}>Remove</button>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
          <span className="cc-input" style={{ flex: 1, minWidth: 200 }}>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.org" />
          </span>
          <span className="cc-input">
            <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
              <option value="network_viewer">Viewer</option>
              <option value="network_staff">Staff</option>
              <option value="network_admin">Admin</option>
            </select>
          </span>
          <button type="button" className="cc-btn cc-btn--primary cc-btn--sm" disabled={!email.includes('@')} onClick={add}>Add</button>
        </div>
        {msg && <p className="cc-listitem__meta" style={{ marginTop: 8 }}>{msg}</p>}
      </div>
    </section>
  );
}

// Everyone who can open this dashboard: its own people, then the people of
// each level above it (a level sees everything under it), highest first.
function WhoCanSee({ net }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    let alive = true;
    supabase.rpc('network_viewers', { p_network: net.id }).then(({ data }) => { if (alive) setRows(data || []); });
    return () => { alive = false; };
  }, [net.id]);

  const groups = [];
  (rows || []).forEach((r) => {
    const last = groups[groups.length - 1];
    if (last && last.via_id === r.via_id) last.people.push(r);
    else groups.push({ ...r, people: [r] });
  });
  const levelName = (g) => (g.via_kind === 'jrotc_command' ? LEVELS[g.via_level] || 'Level' : 'Organization');

  return (
    <section className="cc-card" style={{ marginTop: 24 }}>
      <h2 className="cc-h3">Who can see this</h2>
      <p className="cc-body" style={{ marginTop: 8 }}>
        Everyone here can open this dashboard. Each level sees everything under it, so people from the levels above
        {` ${net.name}`} see it too. CadetCadre admins can also open it.
      </p>
      {rows === null && <p className="cc-body"><Loader2 className="animate-spin" size={16} /> Loading…</p>}
      {rows && groups.length === 0 && <p className="cc-listitem__meta" style={{ marginTop: 12 }}>No one has been added yet.</p>}
      <div className="cc-list" style={{ marginTop: 12 }}>
        {groups.map((g) => (
          <div key={g.via_id} style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
            <p className="cc-eyebrow" style={{ margin: 0 }}>
              {g.steps === 0 ? `${levelName(g)} · this one` : `${levelName(g)} above · ${g.via_name}`}
              {g.steps > 0 && g.scope && ` · ${BRANCH_NAMES[g.scope]} units only`}
            </p>
            {g.people.map((p) => (
              <p key={p.email} className="cc-body" style={{ margin: '6px 0 0' }}>
                {p.full_name ? `${p.full_name} · ` : ''}{p.email} <small className="cc-listitem__meta">{ROLE[p.role]}</small>
              </p>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
