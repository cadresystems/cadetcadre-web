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

// Who edits the site (see app.can_edit_site in the migration): roles with the
// "Edit website" permission ticked, plus anyone picked on the Editors tab.
// byPerm is usePerms().can('edit_website').
export const canEditSite = (byPerm, uid, editors = []) =>
  !!byPerm || !!(uid && editors.includes(uid));

// Whether the signed-in user may edit the school site, and whether that is
// still being checked (people picked on the Editors tab need a lookup).
export function useSiteEditAccess(user, byPerm) {
  const byRole = !!byPerm;
  const uid = user?.uid;
  const [picked, setPicked] = useState({ uid: null, ok: false });
  useEffect(() => {
    if (!uid || byRole) return undefined;
    let alive = true;
    const done = ok => { if (alive) setPicked({ uid, ok }); };
    getCurrentSchool().then(school => school && supabase.from('school_sites')
      .select('editors').eq('school_id', school.id).maybeSingle())
      .then(res => done(!!res?.data?.editors?.includes(uid)))
      .catch(() => done(false));
    return () => { alive = false; };
  }, [uid, byRole]);
  if (byRole) return { canEdit: true, loading: false };
  if (!uid) return { canEdit: false, loading: false };
  return { canEdit: picked.uid === uid && picked.ok, loading: picked.uid !== uid };
}

// True when the signed-in user may edit the school site (for the nav link).
export function useCanEditSite(user, byPerm) {
  return useSiteEditAccess(user, byPerm).canEdit;
}
