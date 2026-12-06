// Reads and writes a school's public site (table school_sites).
//
//   published  what visitors see; readable by anyone for an active school
//   draft      what editors are working on; school members only
//
// Visitors can read only the published columns, so public reads must name
// their columns (select('*') is refused for anon).

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getCurrentSchool, must } from './db';
import { normalizeSite } from '../site/schema';

export async function loadPublishedSite() {
  const school = await getCurrentSchool();
  if (!school) return { school: null, site: null, publishedAt: null };
  const { data } = await supabase.from('school_sites')
    .select('school_id, published, published_at').eq('school_id', school.id).maybeSingle();
  return {
    school,
    site: normalizeSite(data?.published, school),
    publishedAt: data?.published_at || null,
  };
}

// The editor's copy: the saved draft, else what's live, else the ready-made site.
export async function loadDraftSite() {
  const school = await getCurrentSchool();
  if (!school) throw new Error('No school found for this account.');
  const row = must(await supabase.from('school_sites').select('*').eq('school_id', school.id).maybeSingle());
  const draft = row?.draft && Object.keys(row.draft).length ? row.draft : row?.published;
  return {
    school,
    site: normalizeSite(draft, school),
    publishedAt: row?.published_at || null,
    updatedAt: row?.updated_at || null,
    editors: row?.editors || [],
    exists: !!row,
  };
}

export async function saveDraftSite(site) {
  const school = await getCurrentSchool();
  const { data: { user } } = await supabase.auth.getUser();
  const at = new Date().toISOString();
  const updated = must(await supabase.from('school_sites')
    .update({ draft: site, updated_at: at, updated_by: user?.id })
    .eq('school_id', school.id).select('school_id'));
  if (!updated?.length) {
    must(await supabase.from('school_sites').insert({ school_id: school.id, draft: site, updated_by: user?.id }));
  }
  return at;
}

export async function publishSite() {
  return must(await supabase.rpc('publish_school_site'));
}

export async function setSiteEditors(userIds) {
  must(await supabase.rpc('set_site_editors', { user_ids: userIds }));
}

// Public site hook: { school, site, loading }.
export function usePublishedSite() {
  const [state, setState] = useState({ school: null, site: null, loading: true });
  useEffect(() => {
    let alive = true;
    loadPublishedSite()
      .then(r => { if (alive) setState({ ...r, loading: false }); })
      .catch(() => { if (alive) setState({ school: null, site: normalizeSite(null, null), loading: false }); });
    return () => { alive = false; };
  }, []);
  return state;
}

// Who edits the site by default (see app.can_edit_site in the migration).
export const SITE_EDITOR_ROLES = ['s5_public_affairs', 's6_technology'];
export const canEditSite = (level, role, uid, editors = []) =>
  level >= 95 || SITE_EDITOR_ROLES.includes(role) || (uid && editors.includes(uid));

// True when the signed-in user may edit the school site (for the nav link).
export function useCanEditSite(user, role, level) {
  const byRole = level >= 95 || SITE_EDITOR_ROLES.includes(role);
  const [picked, setPicked] = useState(false);
  const uid = user?.uid;
  useEffect(() => {
    if (!uid || byRole) return undefined;
    let alive = true;
    getCurrentSchool().then(school => school && supabase.from('school_sites')
      .select('editors').eq('school_id', school.id).maybeSingle())
      .then(res => { if (alive) setPicked(!!res?.data?.editors?.includes(uid)); })
      .catch(() => {});
    return () => { alive = false; };
  }, [uid, byRole]);
  return byRole || picked;
}
