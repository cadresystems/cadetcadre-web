// Cadre Systems Vulnerability Disclosure Policy (covers CadetCadre and
// ClubCadre). Linked from /.well-known/security.txt on every domain
// (worker/lib/securityTxt.js). DRAFT: have a lawyer review the safe harbor
// section before launch. Written in simple Markdown (see LegalPage.jsx).

export const SECURITY_POLICY = {
  title: 'Security Policy',
  effective: 'January 1, 2027',
  updated: 'January 1, 2027',
  body: `
Cadre Systems runs CadetCadre (cadetcadre.com) and ClubCadre (clubcadre.com). Schools trust us with student records, so we take security reports seriously and welcome help from researchers, students, staff, and anyone else who finds a problem.

## How to report a problem

Email [security@cadetcadre.com](mailto:security@cadetcadre.com). Please include:

- What you found and where (the page, link, or feature).
- Steps we can follow to see it ourselves.
- What someone could do with it, if you know.
- How to reach you, if you would like to hear back or be thanked.

Please write in English. You don't need a polished report: a short email is fine.

## What is in scope

- cadetcadre.com and every school site under it (for example, school.cadetcadre.com)
- clubcadre.com and cadresystems.org
- The CadetCadre portal, its API (/api/), and file downloads (/files/)
- The CadetCadre iPhone app, once released

Services we use but don't run, such as Cloudflare, Supabase, and Resend, are out of scope. Report problems in them to those companies.

## Please do

- Use only your own account, or test accounts you made. If you have none, tell us and we can set one up.
- Stop as soon as you can see that a problem is real, and report it.
- Give us a reasonable time to fix a problem before you tell anyone else. We aim for 90 days and will keep you updated.

## Please don't

- Look at, change, copy, or delete other people's information, especially students'. If you come across someone else's data by accident, stop, don't keep a copy, and tell us.
- Slow down or take the service offline (no denial of service or load testing).
- Trick or pressure our staff, schools, or users (no phishing or social engineering), or try to get into our offices or devices.
- Send spam or use automated scanners that flood the service.
- Ask for money in exchange for a report.

## What we promise

- We will confirm we got your report within **3 business days**.
- We will tell you what we plan to do within **10 business days**, and keep you updated until it is fixed.
- We will thank you publicly when it is fixed, if you would like, and use the name you choose.
- If a problem affected a school's data, we will tell that school, as our agreements and the law require.

## Safe harbor

If you make a good-faith effort to follow this policy, we will consider your research authorized, we will not take legal action against you or report you to law enforcement for it, and we will say so if anyone else asks. If you're a student at a school that uses CadetCadre or ClubCadre, we will not report your research to your school. If you are unsure whether something is allowed, email us first and ask.

We don't run a paid bug bounty at this time.

## Changes to this policy

We may update this policy. The date at the top shows when it last changed. Our [security.txt](https://cadetcadre.com/.well-known/security.txt) file always links here.
`,
};
