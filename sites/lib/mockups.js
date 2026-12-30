// Small product mockups drawn in HTML/CSS for cadresystems.org,
// clubcadre.com (the club* ones, which use no military words) and cadetcadre.com
// (src/platform; its styles are in editorial.css there): sharp at any size, no
// image files, and no real people or schools. Every name, school and
// number in here is made up. They are decoration (aria-hidden); the caption
// beside each one says what it shows.

import { mark } from './brand.js';

export const MOCKUP_CSS = `
.ui{background:#fff;color:var(--ink);border-radius:14px;padding:14px;font-size:12px;line-height:1.35;box-shadow:0 1px 2px rgba(13,27,42,.06),0 18px 40px -18px rgba(13,27,42,.35);text-align:left}
.ui--dark{background:var(--navy);color:#fff}
.ui-top{display:flex;align-items:center;gap:8px;margin-bottom:12px;font:700 13px/1 Rajdhani,Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase}
.ui-top .end{margin-left:auto;font:500 11px/1 Inter,sans-serif;letter-spacing:0;text-transform:none;color:var(--ink-muted)}
.ui--dark .ui-top .end{color:#AFBCCB}
.ui-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.ui-stats span{border-radius:8px;background:var(--white);padding:9px 10px;font-size:10.5px;color:var(--ink-muted)}
.ui-stats b{display:block;font:700 21px/1.1 Rajdhani,Inter,sans-serif;color:var(--ink)}
.ui--dark .ui-stats span{background:rgba(255,255,255,.07);color:#AFBCCB}
.ui--dark .ui-stats b{color:#fff}
.ui-row{display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px solid #E6EBF1}
.ui--dark .ui-row{border-color:var(--line)}
.ui-row:first-of-type{border-top:0}
.ui-row>span:nth-child(2){min-width:0}
.ui-row b{display:block;font-weight:600;font-size:12.5px}
.ui-row small{display:block;font-size:11px;color:var(--ink-muted)}
.ui--dark .ui-row small{color:#AFBCCB}
.ui-row .end{margin-left:auto;white-space:nowrap}
.av{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font:600 10.5px/1 Inter,sans-serif;color:#fff;background:var(--blue)}
.day{flex:none;width:36px;border-radius:8px;text-align:center;padding:5px 0;background:#E8F0F7;color:var(--blue);font:600 9.5px/1.1 Rajdhani,Inter,sans-serif;letter-spacing:.1em;text-transform:uppercase}
.day b{font:700 16px/1 Rajdhani,Inter,sans-serif;letter-spacing:0;color:var(--ink)}
.chip{display:inline-block;border-radius:999px;padding:4px 9px;font:600 10.5px/1.1 Inter,sans-serif;background:#E8F0F7;color:#15568A}
.chip--go{background:var(--blue);color:#fff}
.chip--green{background:#E1F4EC;color:#1E7A57}
.chip--brass{background:#F6EFDC;color:#75591A}
.bar{flex:1;height:6px;border-radius:3px;background:rgba(13,27,42,.1);overflow:hidden}
.ui--dark .bar{background:rgba(255,255,255,.14)}
.bar i{display:block;height:100%;border-radius:3px;background:var(--steel)}
.prog{display:grid;grid-template-columns:92px 1fr 34px;align-items:center;gap:10px;padding:8px 0}
.prog em{font-style:normal;text-align:right;color:var(--ink-muted)}
.ui--dark .prog em{color:#AFBCCB}
.rack{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.rack i{height:22px;border-radius:2px}
.site{overflow:hidden;padding:0}
.site-bar{display:flex;align-items:center;gap:5px;padding:9px 12px;background:#fff;border-bottom:1px solid #E6EBF1}
.site-bar i{width:7px;height:7px;border-radius:50%;background:#D3DBE4}
.site-bar span{margin:0 auto;font-size:10.5px;color:var(--ink-muted)}
.site-hero{position:relative;background:var(--navy);color:#fff;padding:26px 18px 30px;overflow:hidden}
.site-hero .mark{position:absolute;right:-14px;top:6px;opacity:.28}
.site-hero small{font:600 9.5px/1 Rajdhani,Inter,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:var(--brass)}
.site-hero b{display:block;font:700 27px/1 Rajdhani,Inter,sans-serif;margin:8px 0 12px}
.site-hero em{display:inline-block;font:700 10px/1 Rajdhani,Inter,sans-serif;letter-spacing:.1em;text-transform:uppercase;background:var(--brass);color:var(--navy);border-radius:6px;padding:8px 10px}
.site-events{padding:4px 14px 8px}
.chip--ok{background:var(--green);color:var(--navy)}
.day--green{background:#E1F4EC;color:#1E7A57}
.av--sq{border-radius:8px}
.site--club .site-hero small{color:var(--green)}
.site--club .site-hero em{background:var(--green)}
.ui-note{padding:11px 0;border-top:1px solid #E6EBF1}
.ui-note:first-of-type{border-top:0;padding-top:0}
.ui-note .chip{margin-bottom:7px}
.ui-note b{display:block;font-weight:600;font-size:13.5px}
.ui-note p{margin:3px 0 6px;color:var(--ink-muted)}
.ui-note small{font-size:11px;color:var(--ink-muted)}
.ui-code{border-radius:10px;background:var(--white);text-align:center;padding:16px 10px;margin-bottom:6px}
.ui-code b{display:block;font:700 34px/1 Rajdhani,Inter,sans-serif;letter-spacing:.24em;text-indent:.24em}
.ui-code small{color:var(--ink-muted);font-size:11px}
`;

const row = (lead, title, sub, end = '') => `<div class="ui-row">${lead}<span><b>${title}</b><small>${sub}</small></span>${end ? `<span class="end">${end}</span>` : ''}</div>`;
const av = (t, c = '#1B6CA8') => `<span class="av" style="background:${c}">${t}</span>`;
const day = (m, d) => `<span class="day">${m}<b>${d}</b></span>`;
const top = (icon, title, end = '') => `<div class="ui-top">${icon}${title}${end ? `<span class="end">${end}</span>` : ''}</div>`;
const cday = (m, d) => `<span class="day day--green">${m}<b>${d}</b></span>`;
const sq = (t, c) => `<span class="av av--sq" style="background:${c}">${t}</span>`;
const prog = (name, pct) => `<div class="prog"><span>${name}</span><span class="bar"><i style="width:${pct}%"></i></span><em>${pct}%</em></div>`;

const cadet = mark('#C9A84C', 18);
const club = mark('#3FB68B', 18);
const RIBBONS = ['#1B6CA8,#F4F6F9,#1B6CA8', '#C9A84C,#0D1B2A,#C9A84C', '#8A2F3B,#F4F6F9,#8A2F3B', '#4A90D9,#C9A84C,#4A90D9', '#5B6B7E,#F4F6F9,#5B6B7E', '#0D1B2A,#4A90D9,#0D1B2A'];
const ribbon = (c) => {
  const [a, b, d] = c.split(',');
  return `<i style="background:linear-gradient(90deg,${a} 0 34%,${b} 34% 42%,${d} 42% 58%,${b} 58% 66%,${a} 66%)"></i>`;
};

export const MOCKUPS = {
  unit: `<div class="ui ui--dark">${top(cadet, 'Riverside Battalion')}
    <div class="ui-stats"><span><b>142</b>cadets</span><span><b>94%</b>attendance</span><span><b>6</b>waiting</span></div>
    <div style="margin-top:8px">${row(av('MR'), 'C/CPT Maya Ruiz', 'Alpha Company commander')}${row(av('DO', '#5B6B7E'), 'C/SFC Dev Osei', 'S4, Logistics')}${row(av('EL', '#2E7CC4'), 'C/PVT Emma Lind', 'Alpha, 2nd Platoon')}</div></div>`,
  calendar: `<div class="ui">${top(cadet, 'Unit calendar', 'January')}
    ${row(day('Jan', 9), 'Color guard practice', 'Main gym · 3:00 PM')}${row(day('Jan', 16), 'Drill meet', 'Away · bus at 6:30 AM')}${row(day('Jan', 21), 'Promotion board', 'Room 118 · 2:45 PM')}${row(day('Jan', 27), 'Uniform inspection', 'All companies')}</div>`,
  site: `<div class="ui site"><div class="site-bar"><i></i><i></i><i></i><span>riverside.cadetcadre.com</span></div>
    <div class="site-hero">${mark('#C9A84C', 130)}<small>Riverside High School</small><b>Riverside<br>JROTC</b><em>How to join</em></div>
    <div class="site-events">${row(day('Jan', 14), 'Open house', 'JROTC classroom · 6:00 PM')}${row(day('Feb', 20), 'Military ball', 'Tickets from your S1')}</div></div>`,
  club: `<div class="ui">${top(club, 'Honor Society', '84 members')}
    <div class="ui-stats"><span><b>91%</b>attendance</span><span><b>1,240</b>hours</span><span><b>38</b>pending</span></div>
    <div style="margin-top:8px">${row(av('AR', '#1E7A57'), 'Ava Reyes', 'President')}${row(av('LP', '#5B6B7E'), 'Lena Park', 'Tutoring night', '<span class="chip chip--green">4 hrs</span>')}${row(av('TN', '#2E7CC4'), 'Theo Nash', 'Food pantry', '<span class="chip chip--green">3 hrs</span>')}</div></div>`,
  awards: `<div class="ui">${top(cadet, 'Ribbon rack', '6 ribbons')}
    <div class="rack">${RIBBONS.map(ribbon).join('')}</div>
    <div style="margin-top:12px">${row(av('NB', '#75591A'), 'C/SGT Noah Bell', 'Recommended by S1', '<span class="chip chip--go">Approve</span>')}${row(av('IK', '#5B6B7E'), 'C/CPL Ines Kaur', 'Service ribbon', '<span class="chip chip--brass">Awarded</span>')}</div></div>`,
  district: `<div class="ui ui--dark">${top(cadet, 'District checklist', '2026-27')}
    ${prog('Riverside', 100)}${prog('Lincoln', 80)}${prog('Eastlake', 60)}${prog('Northgate', 40)}</div>`,
  uniforms: `<div class="ui">${top(cadet, 'Uniform requests', 'S4')}
    ${row(av('JW'), 'Service coat, 38R', 'C/PFC Jae Woods', '<span class="chip chip--go">Issue</span>')}${row(av('SP', '#5B6B7E'), 'Trousers, 32 x 30', 'C/PVT Sam Pena', '<span class="chip chip--go">Issue</span>')}${row(av('RT', '#2E7CC4'), 'Black beret, 7 1/8', 'C/CPL Rosa Tran', '<span class="chip chip--brass">Issued</span>')}</div>`,
  checkin: `<div class="ui">${top(club, 'Spring food drive', 'Library')}
    <div class="ui-code"><b>K7Q2</b><small>Members enter this code to check in</small></div>
    ${row(av('AR', '#1E7A57'), 'Ava Reyes', '3:12 PM', '<span class="chip chip--green">Here</span>')}${row(av('MJ', '#5B6B7E'), 'Marcus Johnson', '3:14 PM', '<span class="chip chip--green">Here</span>')}</div>`,
  approve: `<div class="ui">${top(cadet, 'New sign-ups', '3 waiting')}
    ${row(av('KD'), 'Kai Dunn', 'Bravo Company · LET 1', '<span class="chip chip--go">Approve</span>')}${row(av('ZA', '#5B6B7E'), 'Zoe Adler', 'Alpha Company · LET 1', '<span class="chip chip--go">Approve</span>')}${row(av('LM', '#2E7CC4'), 'Leo Marsh', 'Bravo Company · LET 2', '<span class="chip chip--go">Approve</span>')}</div>`,
  board: `<div class="ui">${top(cadet, 'Promotion board', 'January')}
    ${prog('Alpha', 100)}${prog('Bravo', 75)}
    <div style="margin-top:4px">${row(av('TB'), 'Tara Brooks', 'For C/SGT · Alpha', '<span class="chip chip--green">92%</span>')}${row(av('SK', '#5B6B7E'), 'Sam Kim', 'For C/CPL · Alpha', '<span class="chip chip--green">88%</span>')}${row(av('RD', '#2E7CC4'), 'Rico Diaz', 'For C/SSG · Bravo', '<span class="chip">To score</span>')}</div></div>`,
  inspection: `<div class="ui">${top(cadet, 'Inspections', 'S2')}
    ${row(av('01'), 'Drill rifle rack', 'C/CPL Rosa Tran', '<span class="chip chip--green">Approved</span>')}${row(av('02', '#5B6B7E'), 'Supply cabinet', 'C/PFC Jae Woods', '<span class="chip chip--go">Review</span>')}${row(av('03', '#2E7CC4'), 'Color guard flags', 'C/PVT Sam Pena', '<span class="chip chip--brass">Sent back</span>')}</div>`,
  activity: `<div class="ui">${top(cadet, 'Activity log', 'S6')}
    ${row(av('MR'), 'Position changed', 'C/CPT Maya Ruiz', '9:14 AM')}${row(av('DO', '#5B6B7E'), 'Supply request closed', 'C/SFC Dev Osei', '9:02 AM')}${row(av('NB', '#75591A'), 'Event added', 'C/SGT Noah Bell', '8:47 AM')}</div>`,
  clubRoles: `<div class="ui">${top(club, 'Officers', 'Robotics')}
    ${row(av('EC', '#1E7A57'), 'Ethan Chen', 'Runs events', '<span class="chip chip--green">Team lead</span>')}${row(av('MR', '#2E7CC4'), 'Maya Rossi', 'Posts announcements', '<span class="chip chip--green">Secretary</span>')}${row(av('IH', '#5B6B7E'), 'Isaac Hall', 'Takes attendance', '<span class="chip chip--green">Treasurer</span>')}${row(av('GW', '#7C5CC4'), 'Grace Webb', 'Approves new members', '<span class="chip">Advisor</span>')}</div>`,
  clubHours: `<div class="ui">${top(club, 'Service hours', '3 to review')}
    ${row(av('LP', '#1E7A57'), 'Lena Park', 'Tutoring night · 4 hrs', '<span class="chip chip--ok">Approve</span>')}${row(av('TN', '#2E7CC4'), 'Theo Nash', 'Food pantry · 3 hrs', '<span class="chip chip--ok">Approve</span>')}${row(av('SG', '#5B6B7E'), 'Sofia Garcia', 'Park cleanup · 6 hrs', '<span class="chip chip--ok">Approve</span>')}</div>`,
  clubCalendar: `<div class="ui">${top(club, 'Club calendar', 'March')}
    ${row(cday('Mar', 3), 'Officer meeting', 'Room 204 · 2:45 PM')}${row(cday('Mar', 9), 'Club meeting', 'Media center · 3:00 PM')}${row(cday('Mar', 14), 'Spring food drive', 'Library · 3:15 PM')}${row(cday('Mar', 25), 'Tutoring night', 'Room 118 · 6:00 PM')}</div>`,
  clubNews: `<div class="ui">${top(club, 'Announcements', 'Drama Club')}
    <div class="ui-note"><span class="chip chip--green">Pinned</span><b>Auditions start Monday</b><p>Sign up for a time by Friday. Bring one short scene you know by heart.</p><small>Chloe Webb, President</small></div>
    <div class="ui-note"><b>Set build needs hands</b><p>We need six people Thursday after school in the auditorium.</p><small>Liam Moore, Stage manager</small></div></div>`,
  clubOffice: `<div class="ui ui--dark">${top(club, 'All clubs', 'Activities office')}
    <div class="ui-stats"><span><b>24</b>clubs</span><span><b>612</b>members</span><span><b>4,380</b>hours</span></div>
    <div style="margin-top:8px">${row(sq('HS', '#1B6CA8'), 'Honor Society', '84 members', '91%')}${row(sq('RB', '#7C5CC4'), 'Robotics', '27 members', '94%')}${row(sq('DR', '#D8664F'), 'Drama Club', '45 members', '89%')}</div></div>`,
  clubPage: `<div class="ui site site--club">
    <div class="site-hero">${mark('#3FB68B', 130)}<small>Lincoln High School</small><b>Robotics<br>Club</b><em>Ask to join</em></div>
    <div class="site-events">${row(cday('Mar', 11), 'New member night', 'Room 310 · 3:00 PM')}${row(cday('Mar', 27), 'Regional qualifier', 'Main gym · 9:00 AM')}</div></div>`,
};
