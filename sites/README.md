# cadresystems.org and clubcadre.com

A small Worker (`cadre-sites`, separate from the `cadetcadre-web` app Worker)
serves both domains:

| Domain | Holding page (live now) | Full site (hidden) |
| --- | --- | --- |
| cadresystems.org | "The company behind CadetCadre", link to cadetcadre.com | Company page: products, about, contact form |
| clubcadre.com | "Run your club. Coming 2027", link to cadetcadre.com | Product page: features, how it works, pricing teaser (no prices), early-access form |

`www.` on either domain redirects to the bare domain. Pages are plain HTML built
in `pages/*.js`, with the brand kit's colours and fonts (`lib/brand.js`).

Both full sites share a light, editorial layout in `lib/editorial.js`; each page
in `pages/` brings its own copy and colours. The product pictures are drawn in
HTML in `lib/mockups.js` with made-up names; never put real students or schools
there. ClubCadre copy uses no military words. The card fan and program strip
stop under Reduce Motion; motion the visitor drives (dragging, pointing,
scrolling) stays.

Each card in the hero fan opens its own page, `/features/<slug>`, that explains
the feature. The cards and their pages come from one list per site in
`features/*.js` (add an entry there and both appear); `lib/feature.js` draws the
page. Keep the copy to what the products really do.

Each site serves `/llms.txt`, a plain-text guide for AI assistants, from
`lib/llms.js` (cadetcadre.com's is `public/llms.txt`). When a product's status
or claims change on a page, change them there too.

Text needs WCAG AA contrast: 4.5:1, or 3:1 from 24px up, mockups included.
Headings go down one level at a time; footer column titles are `h2`.

## Preview the full sites

The Worker's workers.dev address always shows the full sites, marked noindex:

- `https://cadre-sites.arthuro-cadresystems.workers.dev/` (Cadre Systems)
- `…/?site=clubcadre` (ClubCadre)
- add `&mode=holding` to see a holding page

## Switch a domain from holding page to full site

Change its flag in `sites/wrangler.jsonc` and merge:

```jsonc
"vars": {
  "CADRESYSTEMS_SITE": "full",   // was "holding"
  "CLUBCADRE_SITE": "full"       // was "holding"
}
```

The deploy workflow redeploys the Worker on merge. Each domain flips on its own.
To switch back, set it to `"holding"` again. (Changing the variable in the
Cloudflare dashboard also works, but the next deploy puts the file's value back.)

Before flipping, if the forms should work:

1. Run the migration `20261207153000_contact_topic_clubcadre.sql` (it ships
   with the merge, through the Supabase GitHub integration).
2. Turnstile: add `cadresystems.org` and `clubcadre.com` to the hostnames of the
   Turnstile widget whose site key is the `VITE_TURNSTILE_SITE_KEY` GitHub
   variable. The deploy passes that key to this Worker.

Form messages go through the `APP` service binding to CadetCadre's
`/api/contact` (same rate limit, bot check and honeypot) and show up in
`/admin/platform` → Messages: ClubCadre sign-ups with topic `clubcadre`,
company messages as `general` starting with `[cadresystems.org]`.

## One-time setup

- Both zones must be on the Cloudflare account in `wrangler.jsonc`.
- The `CLOUDFLARE_API_TOKEN` GitHub secret needs Zone > Workers Routes > Edit
  and Zone > DNS > Edit on cadresystems.org and clubcadre.com (Custom Domains
  create their DNS records and certificates on deploy). Delete any existing
  A/AAAA/CNAME records for the bare domain and `www` first, or the Custom
  Domain can't be added.
- If that deploy step fails, it only warns: the CadetCadre app deploy is not
  affected.

## Tests

`npx vitest run sites/`
