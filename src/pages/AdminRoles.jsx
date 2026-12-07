// src/pages/AdminRoles.jsx
//
// Roles and permissions after setup: the same Discord-style editor as the
// setup wizard, for every organization this person may manage roles in
// (instructors: the JROTC program; school admins: every club; anyone whose
// role has "Manage roles": that organization). See docs/SCHOOL_SETUP.md.

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Loader2, Wrench } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { hasPermission } from '../lib/permissions';
import { useSetupStatus } from '../lib/setup';
import { useMyOrganizations } from '../lib/orgs';
import RoleEditor from '../components/RoleEditor';
import AdminPageHeader from '../components/AdminPageHeader';

export default function AdminRoles() {
  const { status, loading: statusLoading } = useSetupStatus();
  const { orgs: mine, loading: orgsLoading } = useMyOrganizations();
  const [list, setList] = useState(null);
  const [orgId, setOrgId] = useState(null);

  useEffect(() => {
    if (statusLoading || orgsLoading) return undefined;
    let alive = true;
    (async () => {
      const { data: all } = await supabase.from('organizations').select('*').eq('status', 'active')
        .order('template', { ascending: false }).order('name');
      const out = [];
      for (const o of all || []) {
        if (o.template === 'jrotc' ? status?.jrotc_lead : status?.school_admin) { out.push(o); continue; }
        if (!mine.some(m => m.id === o.id && m.membershipStatus === 'active')) continue;
        const { data: perms } = await supabase.rpc('my_permissions', { p_org: o.id });
        if (hasPermission(perms, 'manage_roles')) out.push(o);
      }
      if (alive) setList(out);
    })();
    return () => { alive = false; };
  }, [status, statusLoading, mine, orgsLoading]);

  const org = (list || []).find(o => o.id === orgId) || (list || [])[0];

  return (
    <div className="p-4 md:p-6 space-y-5">
      <AdminPageHeader title="Roles and permissions" icon={ShieldCheck} />
      <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl -mt-2">
        Pick a role to rename it, turn it off, or choose what it can do. Built-in roles can be turned off and back on;
        roles you create can be deleted.
        {status?.can_setup && <> Need the rest of setup? <Link to="/admin/setup" className="text-[#1B6CA8] font-semibold inline-flex items-center gap-1"><Wrench size={13} /> School setup</Link></>}
      </p>

      {list === null ? (
        <div className="flex justify-center py-12"><Loader2 className="animate-spin text-slate-400" /></div>
      ) : list.length === 0 ? (
        <p className="text-sm text-slate-500">You don't manage roles in any of your organizations.</p>
      ) : (
        <>
          {list.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="tablist">
              {list.map(o => (
                <button key={o.id} type="button" role="tab" aria-selected={org?.id === o.id} onClick={() => setOrgId(o.id)}
                  className={`px-3 py-1.5 rounded-full text-sm font-semibold transition-colors ${org?.id === o.id
                    ? 'bg-[#0D1B2A] text-white dark:bg-white dark:text-[#0D1B2A]'
                    : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'}`}>
                  {o.template === 'jrotc' ? 'JROTC program' : o.name}
                </button>
              ))}
            </div>
          )}
          {org && <RoleEditor key={org.id} org={org} />}
        </>
      )}
    </div>
  );
}
