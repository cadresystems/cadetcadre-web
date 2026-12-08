import React from 'react';

/**
 * Loading placeholders. A skeleton should roughly match the geometry of what
 * is about to load, so the page doesn't jump when the data lands. Compose
 * SkeletonBlock into page-specific shapes, or use one of the ready-made
 * layouts below (list, table, card grid, stats, detail, page).
 *
 * The shimmer (.cc-skeleton in src/index.css) is a single gradient swept with
 * background-position, and stops for people who ask for reduced motion.
 *
 * Corners follow the portal's concentric rule: inside a card the blocks use
 * smaller radii than the card itself (see docs/UX_GUIDELINES.md).
 */
export const SkeletonBlock = ({ className = '', style }) => (
  <div aria-hidden="true" className={`cc-skeleton ${/(^|\s)rounded/.test(className) ? '' : 'rounded-md '}${className}`} style={style} />
);

// Screen readers hear "Loading" once instead of a pile of empty divs.
export const SkeletonRegion = ({ label = 'Loading', className = '', children }) => (
  <div role="status" aria-live="polite" aria-busy="true" className={className}>
    <span className="sr-only">{label}</span>
    {children}
  </div>
);

const CARD = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/5';

// Lines of text, last one shorter like a real paragraph.
export const SkeletonText = ({ lines = 3, className = '' }) => (
  <div className={`space-y-2 ${className}`}>
    {Array.from({ length: lines }, (_, i) => (
      <SkeletonBlock key={i} className={`h-3 ${i === lines - 1 && lines > 1 ? 'w-2/3' : 'w-full'}`} />
    ))}
  </div>
);

// Matches AdminPageHeader: big display title, one line of meta.
export const PageHeaderSkeleton = ({ action = false }) => (
  <div className="mb-8 flex items-end justify-between gap-4">
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <SkeletonBlock className="h-8 w-8 rounded-lg" />
        <SkeletonBlock className="h-8 w-56 sm:w-72" />
      </div>
      <SkeletonBlock className="h-3 w-40 sm:w-64" />
    </div>
    {action && <SkeletonBlock className="h-10 w-32 rounded-lg hidden sm:block" />}
  </div>
);

// A row of stat tiles (dashboards, S1/S6 overviews).
export const StatCardsSkeleton = ({ count = 4 }) => (
  <div className={`grid grid-cols-2 ${count >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-4`}>
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className={`${CARD} rounded-2xl p-5`}>
        <SkeletonBlock className="h-3 w-20 mb-4" />
        <SkeletonBlock className="h-8 w-16 mb-2" />
        <SkeletonBlock className="h-3 w-24" />
      </div>
    ))}
  </div>
);

// Search box + filter chips above a list.
export const ToolbarSkeleton = ({ chips = 3 }) => (
  <div className="flex flex-wrap items-center gap-3 mb-6">
    <SkeletonBlock className="h-10 flex-1 min-w-[12rem] max-w-md rounded-lg" />
    {Array.from({ length: chips }, (_, i) => (
      <SkeletonBlock key={i} className="h-8 w-20 rounded-full" />
    ))}
  </div>
);

// One list row: avatar/icon, two lines, a status pill, an action.
export const ListRowSkeleton = ({ avatar = true }) => (
  <div className={`${CARD} rounded-2xl p-4 flex items-center gap-4`}>
    {avatar && <SkeletonBlock className="h-11 w-11 rounded-md flex-shrink-0" />}
    <div className="flex-1 min-w-0 space-y-2">
      <SkeletonBlock className="h-4 w-1/3" />
      <SkeletonBlock className="h-3 w-1/4" />
    </div>
    <SkeletonBlock className="h-6 w-16 rounded-full flex-shrink-0 hidden sm:block" />
    <SkeletonBlock className="h-8 w-8 rounded-md flex-shrink-0" />
  </div>
);

export const ListSkeleton = ({ rows = 6, avatar = true, className = '' }) => (
  <div className={`space-y-3 ${className}`}>
    {Array.from({ length: rows }, (_, i) => <ListRowSkeleton key={i} avatar={avatar} />)}
  </div>
);

// A table in a card: header row then body rows.
export const TableSkeleton = ({ rows = 8, cols = 5 }) => (
  <div className={`${CARD} rounded-2xl overflow-hidden`}>
    <div className="flex gap-4 px-5 py-4 border-b border-slate-200 dark:border-white/5">
      {Array.from({ length: cols }, (_, c) => (
        <SkeletonBlock key={c} className={`h-3 ${c === 0 ? 'w-40' : 'flex-1'}`} />
      ))}
    </div>
    {Array.from({ length: rows }, (_, r) => (
      <div key={r} className="flex items-center gap-4 px-5 py-4 border-b last:border-b-0 border-slate-100 dark:border-white/5">
        {Array.from({ length: cols }, (_, c) => (
          <SkeletonBlock key={c} className={`h-3.5 ${c === 0 ? 'w-40' : 'flex-1'}`} style={{ opacity: 1 - r * 0.06 }} />
        ))}
      </div>
    ))}
  </div>
);

// Cards in a grid (shop items, teams, photos, catalog entries).
export const CardSkeleton = ({ media = false }) => (
  <div className={`${CARD} rounded-2xl overflow-hidden`}>
    {media && <SkeletonBlock className="aspect-[4/3] w-full rounded-none" />}
    <div className="p-5">
      {!media && <SkeletonBlock className="h-10 w-10 rounded-lg mb-4" />}
      <SkeletonBlock className="h-4 w-2/3 mb-3" />
      <SkeletonBlock className="h-3 w-full mb-2" />
      <SkeletonBlock className="h-3 w-5/6 mb-5" />
      <div className="flex items-center justify-between">
        <SkeletonBlock className="h-5 w-16" />
        <SkeletonBlock className="h-8 w-24 rounded-md" />
      </div>
    </div>
  </div>
);

export const CardGridSkeleton = ({ count = 6, media = false, cols = 3 }) => (
  <div className={`grid sm:grid-cols-2 ${cols >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-4`}>
    {Array.from({ length: count }, (_, i) => <CardSkeleton key={i} media={media} />)}
  </div>
);

// Profile-style detail: identity card beside a stack of section cards.
export const DetailSkeleton = () => (
  <div className="grid lg:grid-cols-3 gap-6">
    <div className={`${CARD} rounded-2xl p-6 flex flex-col items-center text-center`}>
      <SkeletonBlock className="h-24 w-24 rounded-full mb-4" />
      <SkeletonBlock className="h-5 w-40 mb-2" />
      <SkeletonBlock className="h-3 w-24 mb-6" />
      <div className="w-full space-y-3">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="flex justify-between gap-4">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-3 w-24" />
          </div>
        ))}
      </div>
    </div>
    <div className="lg:col-span-2 space-y-6">
      {[0, 1].map(i => (
        <div key={i} className={`${CARD} rounded-2xl p-6`}>
          <SkeletonBlock className="h-4 w-40 mb-5" />
          <SkeletonText lines={4} />
        </div>
      ))}
    </div>
  </div>
);

// Tabs row (hub pages).
export const TabsSkeleton = ({ count = 4 }) => (
  <div className="flex gap-2 mb-6">
    {Array.from({ length: count }, (_, i) => <SkeletonBlock key={i} className="h-9 w-24 rounded-lg" />)}
  </div>
);

/**
 * Whole-page placeholder for admin pages that fetch on mount. Pick the body
 * that matches the page: list, table, cards, detail, stats (stat tiles above
 * a list), or dashboard.
 */
export const PageSkeleton = ({ variant = 'list', header = true, action = false, label }) => (
  <SkeletonRegion label={label} className="w-full">
    {header && <PageHeaderSkeleton action={action} />}
    {variant === 'list' && (<><ToolbarSkeleton /><ListSkeleton /></>)}
    {variant === 'table' && (<><ToolbarSkeleton /><TableSkeleton /></>)}
    {variant === 'cards' && (<><ToolbarSkeleton chips={2} /><CardGridSkeleton /></>)}
    {variant === 'shop' && (<><TabsSkeleton count={3} /><CardGridSkeleton media count={6} /></>)}
    {variant === 'detail' && <DetailSkeleton />}
    {variant === 'tabs' && (<><TabsSkeleton /><ListSkeleton rows={5} /></>)}
    {variant === 'stats' && (
      <div className="space-y-6"><StatCardsSkeleton /><ListSkeleton rows={4} /></div>
    )}
    {variant === 'dashboard' && <DashboardSkeleton />}
  </SkeletonRegion>
);

// My Record (/admin/my): greeting card, stat tiles, then two columns.
export const DashboardSkeleton = () => (
  <div className="space-y-6">
    <div className={`${CARD} rounded-2xl p-6 flex items-center gap-5`}>
      <SkeletonBlock className="h-20 w-20 rounded-full flex-shrink-0" />
      <div className="flex-1 space-y-3">
        <SkeletonBlock className="h-3 w-24" />
        <SkeletonBlock className="h-7 w-64 max-w-full" />
        <SkeletonBlock className="h-3 w-48" />
      </div>
    </div>
    <StatCardsSkeleton />
    <div className="grid lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-3">
        <SkeletonBlock className="h-4 w-40 mb-2" />
        <ListSkeleton rows={3} />
      </div>
      <div className={`${CARD} rounded-2xl p-5 space-y-4`}>
        <SkeletonBlock className="h-4 w-32" />
        {[0, 1, 2].map(i => (
          <div key={i} className="flex gap-3">
            <SkeletonBlock className="h-10 w-10 rounded-full flex-shrink-0" />
            <div className="flex-1 space-y-2"><SkeletonBlock className="h-3 w-3/4" /><SkeletonBlock className="h-3 w-1/2" /></div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

// Announcements.jsx feed card
export const AnnouncementCardSkeleton = () => (
  <div className="bg-slate-900/60 border border-white/5 rounded-3xl overflow-hidden shadow-2xl p-8">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4">
      <SkeletonBlock className="h-6 w-24" />
      <SkeletonBlock className="h-6 w-28" />
      <SkeletonBlock className="h-6 w-32" />
    </div>
    <SkeletonBlock className="h-4 w-full mb-2" />
    <SkeletonBlock className="h-4 w-11/12 mb-2" />
    <SkeletonBlock className="h-4 w-2/3" />
  </div>
);

// Portal announcement list (admin + My announcements): badge row, title, body.
export const AnnouncementListSkeleton = ({ count = 4 }) => (
  <SkeletonRegion label="Loading announcements" className="space-y-4">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className={`${CARD} rounded-2xl p-6`}>
        <div className="flex items-center gap-2 mb-4">
          <SkeletonBlock className="h-5 w-20 rounded-full" />
          <SkeletonBlock className="h-5 w-24 rounded-full" />
          <SkeletonBlock className="h-3 w-20 ml-auto" />
        </div>
        <SkeletonBlock className="h-5 w-1/2 mb-3" />
        <SkeletonText lines={3} />
      </div>
    ))}
  </SkeletonRegion>
);

// Teams.jsx / roster-style card grid
export const TeamCardSkeleton = () => (
  <div className="bg-slate-900 border border-white/5 rounded-3xl p-8">
    <SkeletonBlock className="h-12 w-12 rounded-md mb-6" />
    <SkeletonBlock className="h-5 w-2/3 mb-3" />
    <SkeletonBlock className="h-3 w-1/2 mb-6" />
    <SkeletonBlock className="h-3 w-full mb-2" />
    <SkeletonBlock className="h-3 w-5/6" />
  </div>
);

// Documents.jsx list row
export const DocumentRowSkeleton = () => (
  <div className="flex items-center gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/5 rounded-3xl p-6">
    <SkeletonBlock className="h-11 w-11 rounded-md flex-shrink-0" />
    <div className="flex-1 min-w-0 space-y-2">
      <SkeletonBlock className="h-4 w-1/3" />
      <SkeletonBlock className="h-3 w-1/2" />
    </div>
    <SkeletonBlock className="h-5 w-5 rounded flex-shrink-0" />
  </div>
);

// Teams.jsx sidebar nav item + main detail panel
export const TeamsPageSkeleton = () => (
  <div className="grid lg:grid-cols-4 gap-8">
    <div className="space-y-2">
      {[0, 1, 2, 3].map(i => (
        <SkeletonBlock key={i} className="h-14 w-full rounded-xl" />
      ))}
    </div>
    <div className="lg:col-span-3">
      <div className="bg-slate-900 border border-white/5 p-8 rounded-3xl">
        <div className="flex flex-col md:flex-row md:items-center gap-6 mb-8">
          <SkeletonBlock className="h-16 w-16 rounded-md flex-shrink-0" />
          <div className="flex-1 space-y-3">
            <SkeletonBlock className="h-6 w-1/3" />
            <SkeletonBlock className="h-3 w-1/4" />
            <SkeletonBlock className="h-3 w-2/3" />
          </div>
        </div>
        <div className="grid md:grid-cols-2 gap-8">
          <div className="space-y-4">
            <SkeletonBlock className="h-3 w-1/3" />
            <SkeletonBlock className="h-3 w-2/3" />
            <SkeletonBlock className="h-3 w-1/2" />
          </div>
          <SkeletonBlock className="h-40 w-full rounded-md" />
        </div>
      </div>
    </div>
  </div>
);

// Home.jsx "Live Bulletins" card - matches the real card's
// bg-slate-950 border p-6 rounded-2xl shape
export const BulletinCardSkeleton = () => (
  <div className="bg-slate-950 border border-white/5 p-6 rounded-2xl">
    <SkeletonBlock className="h-3 w-24 mb-3" />
    <SkeletonBlock className="h-4 w-full mb-2" />
    <SkeletonBlock className="h-4 w-5/6 mb-4" />
    <SkeletonBlock className="h-3 w-20" />
  </div>
);

// Home.jsx "Meet the Top 3" portrait card - matches the real card's
// aspect-[3/4] image + name/rank/quote layout
export const TopThreeCardSkeleton = () => (
  <div>
    <SkeletonBlock className="aspect-[3/4] w-full rounded-2xl mb-6" />
    <SkeletonBlock className="h-5 w-2/3 mb-2" />
    <SkeletonBlock className="h-3 w-1/2 mb-4" />
    <SkeletonBlock className="h-3 w-full" />
  </div>
);

// AdminUsers.jsx roster card row
export const RosterRowSkeleton = () => (
  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/5 rounded-2xl p-5 flex items-center gap-4">
    <SkeletonBlock className="h-12 w-12 rounded-md flex-shrink-0" />
    <div className="flex-1 min-w-0 space-y-2">
      <SkeletonBlock className="h-4 w-1/3" />
      <SkeletonBlock className="h-3 w-1/4" />
    </div>
    <SkeletonBlock className="h-6 w-16 rounded-md flex-shrink-0" />
    <SkeletonBlock className="h-8 w-8 rounded-md flex-shrink-0" />
  </div>
);

// Drop-in for an admin page's loading guard: same padding as the page itself,
// or bare inside a hub tab (pages rendered with hideHeader).
export const AdminPageSkeleton = ({ variant = 'list', bare = false, action, label }) => (
  <div className={bare ? 'w-full' : 'flex-1 p-6 md:p-10 w-full'}>
    <PageSkeleton variant={variant} header={!bare} action={action} label={label} />
  </div>
);

// Rows for a list that already sits inside a card (no card of their own).
export const RowsSkeleton = ({ rows = 6, avatar = true }) => (
  <SkeletonRegion className="divide-y divide-slate-100 dark:divide-white/5">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex items-center gap-4 px-5 py-4">
        {avatar && <SkeletonBlock className="h-9 w-9 rounded-full flex-shrink-0" />}
        <div className="flex-1 min-w-0 space-y-2">
          <SkeletonBlock className="h-3.5 w-1/3" />
          <SkeletonBlock className="h-3 w-1/5" />
        </div>
        <SkeletonBlock className="h-6 w-20 rounded-full flex-shrink-0" />
      </div>
    ))}
  </SkeletonRegion>
);

// Month grid (leadership calendar, events calendar).
export const CalendarSkeleton = () => (
  <SkeletonRegion label="Loading calendar" className={`${CARD} rounded-2xl p-4`}>
    <div className="flex items-center justify-between mb-4">
      <SkeletonBlock className="h-5 w-36" />
      <div className="flex gap-2"><SkeletonBlock className="h-8 w-8 rounded-md" /><SkeletonBlock className="h-8 w-8 rounded-md" /></div>
    </div>
    <div className="grid grid-cols-7 gap-1.5">
      {Array.from({ length: 7 }, (_, i) => <SkeletonBlock key={`d${i}`} className="h-3 mx-auto w-8 mb-1" />)}
      {Array.from({ length: 35 }, (_, i) => <SkeletonBlock key={i} className="h-16 sm:h-20 rounded-sm" />)}
    </div>
  </SkeletonRegion>
);
