// src/pages/AdminSchoolSite.jsx
//
// School Site: one place to manage a school's public page. The site editor
// (pages, blocks, theme, publish) sits beside the tabs that used to be the
// Publishing Hub: Leadership, Content, Documents, Newsletters, Photo Gallery,
// Teams and Customization. Each tab follows the role's permissions
// (src/lib/hubPerms.js); the editor follows "Edit website" plus the people
// picked on its Editors panel.
//
// Deep-link with ?tab=editor | leadership | content | documents |
// newsletters | photos | teams | companies. The old /admin/publishing links
// redirect here (App.jsx).

import React, { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  LayoutTemplate, Users, FileText, FolderOpen, Newspaper, Image, Building2, ShieldAlert, Globe,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePerms } from '../lib/usePerms';
import { PUBLISHING_TABS } from '../lib/hubPerms';
import { useSiteEditAccess } from '../lib/schoolSite';
import AdminPageHeader from '../components/AdminPageHeader';
import { AdminPageSkeleton } from '../components/Skeleton';

const SiteBuilder = lazy(() => import('./SiteBuilder'));
const AdminLeadership = lazy(() => import('./AdminLeadership'));
const AdminContent = lazy(() => import('./AdminContent'));
const AdminDocuments = lazy(() => import('./AdminDocuments'));
const AdminNewsletters = lazy(() => import('./AdminNewsletters'));
const AdminPhotos = lazy(() => import('./AdminPhotos'));
const AdminTeams = lazy(() => import('./AdminTeams'));
const AdminCompanies = lazy(() => import('./AdminCompanies'));

const TABS = [
  { key: 'editor', label: 'Site editor', icon: LayoutTemplate },
  { key: 'leadership', label: 'Leadership', icon: Users, Page: AdminLeadership },
  { key: 'content', label: 'Content', icon: FileText, Page: AdminContent },
  { key: 'documents', label: 'Documents', icon: FolderOpen, Page: AdminDocuments },
  { key: 'newsletters', label: 'Newsletters', icon: Newspaper, Page: AdminNewsletters },
  { key: 'photos', label: 'Photo Gallery', icon: Image, Page: AdminPhotos },
  { key: 'teams', label: 'Teams', icon: ShieldAlert, Page: AdminTeams },
  { key: 'companies', label: 'Customization', icon: Building2, Page: AdminCompanies },
];

export default function AdminSchoolSite() {
  const { user } = useAuth();
  const { can, canAny, loading: permsLoading } = usePerms();
  const { canEdit, loading: editLoading } = useSiteEditAccess(user, can('edit_website'));
  const [searchParams, setSearchParams] = useSearchParams();

  if (permsLoading || editLoading) return <AdminPageSkeleton variant="detail" label="Loading your site" />;

  const tabs = TABS.filter(t => (t.key === 'editor' ? canEdit : canAny(PUBLISHING_TABS[t.key])));
  if (!tabs.length) {
    return (
      <div className="p-6 md:p-8">
        <h1 className="text-3xl font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white mb-3">School Site</h1>
        <p className="text-sm text-slate-500">Only roles with the &ldquo;Edit website&rdquo; permission (or a publishing permission such as documents, newsletters or photos), and people they pick, can manage the school site.</p>
      </div>
    );
  }

  const asked = searchParams.get('tab');
  const active = tabs.find(t => t.key === asked) || tabs[0];
  const go = (key) => setSearchParams({ tab: key }, { replace: true });

  const strip = tabs.length > 1 && (
    <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-white/5">
      <div className="flex gap-1 overflow-x-auto px-2 sm:px-3 lg:px-4 [scrollbar-width:none]" role="tablist" aria-label="School Site sections">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button key={key} type="button" role="tab" aria-selected={active.key === key} onClick={() => go(key)}
            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider border-b-2 -mb-px whitespace-nowrap transition-colors ${
              active.key === key
                ? 'border-[#1B6CA8] text-[#1B6CA8] dark:text-blue-300'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}>
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>
    </div>
  );

  if (active.key === 'editor') {
    return (
      <div className="flex flex-col h-[calc(100dvh-57px)] lg:h-screen">
        {strip}
        <Suspense fallback={<AdminPageSkeleton variant="detail" label="Loading your site" />}>
          <SiteBuilder embedded />
        </Suspense>
      </div>
    );
  }

  const { Page } = active;
  return (
    <div className="flex-1 w-full">
      {strip}
      <div className="p-6 md:p-10">
        <AdminPageHeader icon={Globe} title="School Site" meta={active.label} />
        <Suspense fallback={<AdminPageSkeleton variant="cards" bare />}>
          <Page key={active.key} hideHeader />
        </Suspense>
      </div>
    </div>
  );
}
