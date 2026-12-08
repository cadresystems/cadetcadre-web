# Portal UX guidelines

Patterns every portal page follows. Added in the UX polish pass (Dec 2026).

## Loading: skeletons, not spinners

Pages and sections that fetch on mount show a skeleton shaped like what is
about to load (`src/components/Skeleton.jsx`), with a soft shimmer
(`.cc-skeleton` in `src/index.css`, still for reduced-motion users).

- Whole admin page: `<AdminPageSkeleton variant="list|table|cards|shop|detail|stats|tabs|dashboard" bare={!!hideHeader} />`
- Inside a page: `ListSkeleton`, `RowsSkeleton` (rows inside an existing card),
  `TableSkeleton`, `CardGridSkeleton`, `StatCardsSkeleton`, `CalendarSkeleton`,
  `AnnouncementListSkeleton`, or compose `SkeletonBlock`s.
- Lazy pages load inside the portal frame (AdminLayout's Suspense), so the
  sidebar never disappears.
- Don't show an empty state ("No posts yet") before the first load finishes:
  track a `loaded` flag and show the skeleton until then.
- Spinners are only for a button that is working (see below). The full-screen
  CadetCadre mark (`platform/Loading.jsx`) stays for sign-in/boot only.

## Deleting: undo toast, not a confirm dialog

Everyday deletes (one announcement, event, cadet, club member, shop item,
document, log...) use `useUndoableDelete(table)` from
`src/contexts/UndoContext.jsx`: the item disappears at once, a navy toast at
the bottom offers **Undo** with a brass line that runs out in 5 seconds, and
the delete reaches the server only then. Hovering the toast pauses it,
Ctrl/Cmd+Z undoes the newest one, × deletes now, and closing the tab sends
pending deletes straight away. A failed delete brings the item back with an
error toast.

Keep the confirm dialog (`useConfirm`) for permanent or wide actions: deleting
an account, denying a registration, bulk deletes, clearing a year of scores,
closing a promotion board, deleting a form event with all its submissions,
publishing the site.

## Server actions: instant feedback

- A button that calls the server disables itself and shows a spinner in its
  icon slot right away (`src/components/AsyncButton.jsx`), never a page
  spinner. Keep the button's width fixed while busy.
- Low-risk toggles (ticking a task done, marking attendance) are optimistic:
  `useOptimistic()` (`src/hooks/useOptimistic.js`) shows the new value on tap,
  saves in the background, and reverts with an error toast if the save fails.

## Corners: concentric radii

A rounded element inside a padded, rounded box uses a smaller radius:

    inner radius = outer radius - border - padding   (never below 6px)

With the theme's radii (`rounded-xl` 8px, `2xl` 12px, `3xl` 16px), a card with
`p-4` or more gives its buttons, inputs and inner tiles `rounded-md` (6px).
Pills and avatars (`rounded-full`) are exempt. `npm run lint:radius` checks
the portal (`scripts/concentric-radius.mjs`, `--write` fixes it); shared class
constants (`const btn = '...'`) are read but must be fixed by hand.

## Wizards: actions stay put

The setup wizard's action bar is pinned to the bottom of the screen. Back
keeps its slot on step 1 (hidden), Continue has a fixed width with one icon
slot, and errors show above the bar, so the buttons never move between steps.
