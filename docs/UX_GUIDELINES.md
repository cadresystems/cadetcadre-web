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

Steps slide in the direction of travel: wrap the step's content in
`<StepSlide step={n}>` (`src/components/StepSlide.jsx`). Next comes in from the
right, Back from the left. Keep the action bar outside it.

## Motion

The shared styles are in the "Interactions" section of `src/index.css`.

- **Press:** every button scales to 0.97 while held. This is automatic; opt out
  with `data-no-press`. Things that appear scale up from 0.97, never from 0.
- **Wrong answer:** a refused password or code turns red and shakes sideways
  (`useShake()`, `src/hooks/useShake.js`). Clear the red when they type again.
- **Opening and closing:** use `<Collapse open={...}>`
  (`src/components/Collapse.jsx`) or a plain `<details>`. Don't measure heights
  in JavaScript.
- **Move with `transform`**, not `top`, `left`, `width` or `height`. A progress
  bar uses `barFill(percent)` (`src/lib/barFill.js`). The sidebar's width is the
  exception, because the page beside it has to reflow.
- **Theme switch:** `ThemeContext` turns transitions off for that one frame
  (`src/lib/themeSwitch.js`), so the whole page changes at once.
- **Tooltips:** just set `title`. `src/components/Tooltips.jsx` shows it after
  300ms the first time, then instantly for the rest of the visit.
- **Reduce Motion:** what the user causes (press, shake, step slide, collapse)
  stays, smaller and shorter. Only motion that plays by itself stops.

## Messages that close themselves

A page's own toast uses `useToastTimer()` (`src/hooks/useToastTimer.js`), and
spreads `{...toastTimer.hold}` on the toast, so resting the mouse on it stops
the countdown. Undo toasts already do this.

## When something doesn't load

Never leave a skeleton up, or an empty list that looks like real data. Loads
made with `live()` report failures by themselves, and `<LoadRetry />` in each
layout shows "Some of this page didn't load" with **Try again**. For data that
doesn't change live, use `live(load, [], onData, onError)`; for a page with its
own load function, `useLoadRetry()` (`src/hooks/useLoadRetry.js`). A load the
person isn't allowed to make is not a failure.

## Forms

- Check a field when the person leaves it, not on every keystroke. A good
  answer may show at once; a complaint waits.
- Turn the submit button off before the first `await`, so a double click can't
  send twice.

## Type and numbers

- Numbers: the portal (`.portal-main`) uses same-width digits everywhere, so
  counts, dollars and timers don't shift as they change. Outside it, add
  `tabular-nums`. Rajdhani has no such digits, so `font-display` numbers take
  theirs from the small `CadetCadre Digits` font (`scripts/tabular-digits.py`).
- Headings (`h1`-`h4`) balance their lines; no single word on the last line.
- Reading text on cadetcadre.com stops at about 65 characters (`--measure` in
  `src/platform/platform.css`). Portal tables and lists are exempt.

## Avatars

Use `src/components/Avatar.jsx`, never a gray silhouette for someone whose name
we show.

- No photo (or it fails to load): first + last initial on a brand color picked
  from the name (`src/lib/avatarColor.js`), the same on every page.
- People are circles, units and schools rounded squares (`shape="unit"`).
- Sizes: 24, 32, 40, 64. Initials are 40% of the diameter.
- Groups: `<AvatarStack>` overlaps by 30% with a 2px ring, then `+n` after 4.
  Set `--avatar-ring` to the surface the avatars sit on.
- Status dot: 25% of the width, bottom right, same ring; always pass
  `statusLabel`.
- A name withheld by a photo release stays a plain figure: pass no name.

## Images and anchors

- Every image has its space before it loads: a fixed height, `width`/`height`,
  or an `aspect-ratio`. `max-h-*` alone doesn't reserve anything.
- Section links stop below the sticky header (`--sticky-header`, `index.css`),
  so anchors need no margin of their own.
