// src/pages/ClubHome.jsx
//
// Home page of the club picked in the sidebar's organization switcher: the
// member's role, shortcuts to the club's features, and the member list.
// Members whose role manages members or settings, and school admins, also get the club's management tools.
// JROTC has its own home (My Record), so it never shows here.

import React, { useEffect, useState } from 'react';
import { hasPermission } from '../lib/permissions';
import { Link, Navigate } from 'react-router-dom';
import { CalendarDays, Clock, Loader2, Users2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { live } from '../lib/db';
import { useActiveOrg } from '../contexts/OrgContext';
import { useIsSchoolAdmin, useOrgRoles, managesOrg, hoursRules } from '../lib/orgs';
import { isJrotc } from '../lib/orgSwitch';
import AdminPageHeader from '../components/AdminPageHeader';
import PageLoader from '../platform/Loading';
import { ManageOrg } from './Organizations';

const card = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl';

// The organization's own row (description, join policy…) for the manage tools.
function useOrgRow(orgId) {
  const [state, setState] = useState({ id: null, row: null });
  useEffect(() => {
    if (!orgId) return undefined;
    return live(
      () => supabase.from('organizations').select('*').eq('id', orgId).maybeSingle(),
      ['organizations'],
      (row) => setState({ id: orgId, row }),
      () => setState({ id: orgId, row: null }),
    );
  }, [orgId]);
  return state.id === orgId ? state.row : null;
}

function useMembers(orgId) {
  const [state, setState] = useState({ id: null, rows: null });
  useEffect(() => {
    if (!orgId) return undefined;
    return live(
      () => supabase.rpc('org_members', { p_org: orgId }),
      ['memberships'],
      (rows) => setState({ id: orgId, rows: rows || [] }),
      () => setState({ id: orgId, rows: [] }),
    );
  }, [orgId]);
  return state.id === orgId ? state.rows : null;
}

const Shortcut = ({ to, icon: Icon, label, hint }) => (
  <Link to={to} className={`${card} p-4 flex items-center gap-3 hover:border-yellow-500/40 transition-colors`}>
    <span className="w-9 h-9 rounded-lg bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 flex items-center justify-center shrink-0">
      <Icon size={18} />
    </span>
    <span className="min-w-0">
      <span className="block text-sm font-bold text-slate-900 dark:text-white">{label}</span>
      {hint && <span className="block text-xs text-slate-500 truncate">{hint}</span>}
    </span>
  </Link>
);

export default function ClubHome() {
  const { activeOrg, loading } = useActiveOrg();
  const club = activeOrg && !isJrotc(activeOrg) ? activeOrg : null;
  const row = useOrgRow(club?.id);
  const members = useMembers(club?.id);
  const roles = useOrgRoles();
  const isSchoolAdmin = useIsSchoolAdmin();

  if (loading) return <PageLoader />;
  if (activeOrg && isJrotc(activeOrg)) return <Navigate to="/admin/my" replace />;
  if (!club) return <Navigate to="/admin/organizations" replace />;

  const leads = managesOrg(club) || isSchoolAdmin;
  const rules = hoursRules(club);
  const active = (members || []).filter(m => m.status === 'active');
  const words = club.terminology || {};
  const memberWord = words.members || 'Members';

  return (
    <div className="p-4 md:p-6 space-y-6">
      <AdminPageHeader
        title={club.name}
        icon={Users2}
        meta={[club.roleLabel, club.title].filter(Boolean).join(' · ') || 'Member'}
      />

      {row?.description && <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">{row.description}</p>}

      <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {club.modules.includes('events') && (
          <Shortcut to="/admin/club/events" icon={CalendarDays} label="Calendar" hint="Meetings and events" />
        )}
        {club.modules.includes('service_hours') && (
          <Shortcut
            to="/admin/service-hours"
            icon={Clock}
            label="Service hours"
            hint={hasPermission(club.perms, 'manage_service_hours') ? 'Review and log hours'
              : rules.required != null ? `${rules.required} hours required this year` : 'Log your hours'}
          />
        )}
        <Shortcut to="/admin/organizations" icon={Users2} label="All clubs" hint="Join or leave clubs" />
      </section>

      {leads ? (
        <section className="space-y-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">Manage</h2>
          {row
            ? <ManageOrg key={row.id} org={row} me={club} roles={roles} isSchoolAdmin={isSchoolAdmin} defaultOpen />
            : <Loader2 className="animate-spin text-yellow-500" size={20} />}
        </section>
      ) : (
        <section className="space-y-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
            {memberWord} {members && `(${active.length})`}
          </h2>
          {members === null ? <Loader2 className="animate-spin text-yellow-500" size={20} /> : (
            <div className={`${card} divide-y divide-slate-100 dark:divide-white/5`}>
              {active.map(m => (
                <div key={m.membership_id} className="flex items-center gap-2 px-4 py-2 text-sm">
                  <span className="flex-1 text-slate-700 dark:text-slate-300">{m.full_name}</span>
                  <span className="text-xs text-slate-500">{[m.role_label, m.title].filter(Boolean).join(' · ')}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
