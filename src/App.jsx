import React, { useEffect, Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import { useIdleLogout } from './hooks/useIdleLogout';
import { ROLE_HIERARCHY, COMMAND_LEVEL, ADMIN_LEVEL } from './constants';
import { canAccessRoute } from './lib/authz';
import { usePerms } from './lib/usePerms';
import { PERSONNEL_PERMS } from './lib/hubPerms';
import { useActiveOrg } from './contexts/OrgContext';
import { isJrotc } from './lib/orgs';
import { ThemeProvider } from './contexts/ThemeContext';
import { ConfirmProvider } from './contexts/ConfirmContext';
import { UndoProvider } from './contexts/UndoContext';
import { setAnalyticsAdminMode } from './lib/analytics';
import { getSite, platformUrl } from './lib/site';
import { endVisit, getVisit, isVisitPath } from './lib/visit';
import { isClubPath } from './clubcadre/product';

// --- COMPONENTS ---
import CookieConsent from './components/CookieConsent';
import AdminLayout from './components/AdminLayout';
import TosGate from './components/TosGate';
import { needsTermsAcceptance } from './lib/terms';
import { FEATURE_OF_PATH, featureOn } from './lib/permissions';
import SchoolStatusGate, { PortalNotice } from './platform/PortalGate';
import PageLoader from './platform/Loading';
import Tooltips from './components/Tooltips';
import { useScrollToHash } from './hooks/useScrollToHash';

// --- PAGES ---
// Lazy-loaded so each route gets its own chunk instead of all ~30 pages
// (Firestore admin dashboards, uniform logistics, stats, etc.) shipping in
// one ~1MB bundle to every visitor regardless of which page they actually
// open. Home stays eager since it's the page nearly everyone lands on first
// and there's no benefit to a loading flash on the very first paint.
const NotFound = lazy(() => import('./pages/NotFound'));
const SignUp = lazy(() => import('./pages/SignUp'));
const SetPassword = lazy(() => import('./pages/SetPassword'));
const AdminLogin = lazy(() => import('./pages/AdminLogin'));
const MyAnnouncements = lazy(() => import('./pages/MyAnnouncements'));
const MyLeadership = lazy(() => import('./pages/MyLeadership'));
const AdminAnnouncements = lazy(() => import('./pages/AdminAnnouncements'));
const UniformRequests = lazy(() => import('./pages/UniformRequests'));
const AdminTeams = lazy(() => import('./pages/AdminTeams'));
const AdminUsers = lazy(() => import('./pages/AdminUsers'));
const AdminContent = lazy(() => import('./pages/AdminContent'));
const AdminDocuments = lazy(() => import('./pages/AdminDocuments'));
const AdminCamps = lazy(() => import('./pages/AdminCamps'));
const AdminStats = lazy(() => import('./pages/AdminStats'));
const AdminCompanies = lazy(() => import('./pages/AdminCompanies'));
const AdminPhotos = lazy(() => import('./pages/AdminPhotos'));
const MyProfile = lazy(() => import('./pages/MyProfile'));
const AdminWelcome = lazy(() => import('./pages/AdminWelcome'));
const TwoStepRequired = lazy(() => import('./pages/TwoStepRequired'));
const SchoolSetup = lazy(() => import('./pages/SchoolSetup'));
const AdminNewsletters = lazy(() => import('./pages/AdminNewsletters'));
const AdminCadetChallenge = lazy(() => import('./pages/AdminCadetChallenge'));
const AdminRoster         = lazy(() => import('./pages/AdminRoster'));
const AdminS2             = lazy(() => import('./pages/AdminS2'));
const AdminS6             = lazy(() => import('./pages/AdminS6'));
const AdminFundraiser     = lazy(() => import('./pages/AdminFundraiser'));
const AdminUniformSizes   = lazy(() => import('./pages/AdminUniformSizes'));
const AdminS1             = lazy(() => import('./pages/AdminS1'));
const AdminMeetingLogs    = lazy(() => import('./pages/AdminMeetingLogs'));
const AdminAARLogs        = lazy(() => import('./pages/AdminAARLogs'));
const AdminEvents         = lazy(() => import('./pages/AdminEvents'));
const AdminFeedback       = lazy(() => import('./pages/AdminFeedback'));
const AdminHonorCompany   = lazy(() => import('./pages/AdminHonorCompany'));
const AdminLog            = lazy(() => import('./pages/AdminLog'));
const AdminSupplyRequests = lazy(() => import('./pages/AdminSupplyRequests'));
const AdminCadetHistory   = lazy(() => import('./pages/AdminCadetHistory'));
const AdminChangelog           = lazy(() => import('./pages/AdminChangelog'));
const AdminLeadershipCalendar  = lazy(() => import('./pages/AdminLeadershipCalendar'));
const AdminParticipation  = lazy(() => import('./pages/AdminParticipation'));
const AdminS5             = lazy(() => import('./pages/AdminS5'));
const AdminSchoolSite     = lazy(() => import('./pages/AdminSchoolSite'));
const SitePreview         = lazy(() => import('./pages/SitePreview'));
const AdminStaff          = lazy(() => import('./pages/AdminStaff'));
const AdminProgramsHub    = lazy(() => import('./pages/AdminProgramsHub'));
const AdminLogsHub        = lazy(() => import('./pages/AdminLogsHub'));
const AdminRosterHub      = lazy(() => import('./pages/AdminRosterHub'));
const AdminPersonnelHub   = lazy(() => import('./pages/AdminPersonnelHub'));
const AdminCadetProfile   = lazy(() => import('./pages/AdminCadetProfile'));
const CadetPortal         = lazy(() => import('./pages/CadetPortal'));
const AdminServiceHours   = lazy(() => import('./pages/AdminServiceHours'));
const UnitSettings        = lazy(() => import('./pages/UnitSettings'));
const AdminAttendance     = lazy(() => import('./pages/AdminAttendance'));
const AdminScholarshipBoard = lazy(() => import('./pages/AdminScholarshipBoard'));
const MyPlc               = lazy(() => import('./pages/MyPlc'));
const MyDd3200            = lazy(() => import('./pages/MyDd3200'));
const DistrictDd3200      = lazy(() => import('./district/DistrictDd3200'));
const MyCertifications    = lazy(() => import('./pages/MyCertifications'));
const DistrictCertifications = lazy(() => import('./district/DistrictCertifications'));
const MyCompliance        = lazy(() => import('./pages/MyCompliance'));
const DistrictCompliance  = lazy(() => import('./district/DistrictCompliance'));
const DistrictPolicies    = lazy(() => import('./district/DistrictPolicies'));
const DistrictPolicyLetters = lazy(() => import('./pages/DistrictPolicyLetters'));
const DistrictComplianceUnit = lazy(() => import('./district/DistrictCompliance').then((m) => ({ default: m.DistrictComplianceUnit })));
// District staff portal (/admin/district): its own layout and pages.
const DistrictLayout      = lazy(() => import('./district/DistrictLayout'));
const DistrictSchools     = lazy(() => import('./district/DistrictSchools'));
const DistrictHome        = lazy(() => import('./district/DistrictHome'));
const DistrictPlcs        = lazy(() => import('./district/DistrictPlcs'));
const DistrictPlcGroup    = lazy(() => import('./district/DistrictPlcs').then(m => ({ default: m.DistrictPlcGroup })));
const AdminAFIPrep          = lazy(() => import('./pages/AdminAFIPrep'));
// ClubCadre portal (/club, and everything on app.clubcadre.com): src/clubcadre.
const ClubLayout        = lazy(() => import('./clubcadre/ClubLayout'));
const ClubsIndex        = lazy(() => import('./clubcadre/ClubPages').then(m => ({ default: m.ClubsIndex })));
const ClubOverview      = lazy(() => import('./clubcadre/ClubPages').then(m => ({ default: m.ClubOverview })));
const ClubAnnouncements = lazy(() => import('./clubcadre/ClubPages').then(m => ({ default: m.ClubAnnouncements })));
const ClubCalendar      = lazy(() => import('./clubcadre/ClubPages').then(m => ({ default: m.ClubCalendar })));
const ClubMembers       = lazy(() => import('./clubcadre/ClubPages').then(m => ({ default: m.ClubMembers })));
const ClubManage        = lazy(() => import('./clubcadre/ClubManage').then(m => ({ default: m.ClubManage })));
const SchoolClubs       = lazy(() => import('./clubcadre/ClubManage').then(m => ({ default: m.SchoolClubs })));
const AdminTeamsPrivate     = lazy(() => import('./pages/AdminTeamsPrivate'));

// --- CADET CADRE PLATFORM SITE (cadetcadre.com) ---
const PlatformLayout = lazy(() => import('./platform/PlatformLayout'));
const SchoolSiteRoutes = lazy(() => import('./site/SchoolSite'));
const Landing        = lazy(() => import('./platform/pages/Landing'));
const ComingSoon     = lazy(() => import('./platform/pages/ComingSoon'));
const Features       = lazy(() => import('./platform/pages/Features'));
const FeaturePage    = lazy(() => import('./platform/pages/FeaturePage'));
const ForSchools     = lazy(() => import('./platform/pages/ForSchools'));
const ForDistricts   = lazy(() => import('./platform/pages/ForDistricts'));
const FindSchool     = lazy(() => import('./platform/pages/FindSchool'));
const RequestSchool  = lazy(() => import('./platform/pages/RequestSchool'));
const RequestAccept  = lazy(() => import('./platform/pages/RequestAccept'));
const PlatformAdmin  = lazy(() => import('./platform/pages/PlatformAdmin'));
const NetworkDashboard = lazy(() => import('./platform/pages/NetworkDashboard'));
const Contact        = lazy(() => import('./platform/pages/Contact'));
const Terms          = lazy(() => import('./platform/pages/Terms'));
const Privacy        = lazy(() => import('./platform/pages/Privacy'));

const RouteFallback = () => (
  <PageLoader />
);

// Hubs open to anyone whose role has one of their tabs' permissions
// (src/lib/hubPerms.js; the sidebar uses the same lists).

const OWN_PAGES = new Set(['/admin/profile', '/admin/plc', '/admin/dd3200', '/admin/certifications', '/admin/policies']);

// beforeApproval: setup pages an instructor may need before their own account
// is approved (setup wizard, Unit Settings). They check access inside.
// perm: a JROTC role permission (or a list: any of them) the page needs, from
// the role's checkboxes at /admin/roles. Used instead of minLevel/allowedRoles.
const ProtectedRoute = ({ children, minLevel, allowedRoles, excludedRoles, perm, beforeApproval = false }) => {
  const { user, role, userData, loading } = useAuth();
  const location = useLocation();
  const { orgs } = useActiveOrg();
  const { canAny, loading: permsLoading } = usePerms();
  const visiting = !!getVisit();

  if (loading) return (
    <PageLoader />
  );

  if (!user) return <Navigate to="/admin" />;

  // Accounts with no school profile (brigade, national office or district
  // staff, platform admins) use the network dashboard.
  if (!userData) return <Navigate to="/admin/network" replace />;

  // A school still waiting for CadetCadre approval (or declined/suspended)
  // gets a notice before any other gate below.
  const gated = (() => {

  // Approval gate: account must be approved by staff before accessing any portal page.
  // approved is set to false on signup and flipped to true when an admin approves the account.
  // Absent field (undefined) = existing account = treated as approved.
  // Club-only accounts (NHS, Key Club… made before clubs left CadetCadre)
  // have no JROTC pages; clubs move to their own product, ClubCadre.
  if (userData?.jrotc === false) {
    return (
      <PortalNotice title="Your clubs are on ClubCadre">
        <p>This is a club member account. Clubs have their own home, ClubCadre, with the same sign-in.</p>
        <a href="/club" className="cc-btn cc-btn--primary cc-btn--block" style={{ marginTop: 20 }}>Open ClubCadre</a>
      </PortalNotice>
    );
  }

  if (userData && userData.approved === false && !beforeApproval) {
    return (
      <PortalNotice title="Waiting for approval">
        <p>Your account is waiting for approval from your unit's instructors or staff. You'll get an email once it's approved.</p>
      </PortalNotice>
    );
  }

  // An instructor's own pages (profile, PLC, DD 3200, certifications) aren't
  // part of a district visit: those are on the district's dashboard.
  if (visiting && OWN_PAGES.has(location.pathname)) return <Navigate to="/admin/my" replace />;

  const userLevel = ROLE_HIERARCHY[role] || 0;

  // Onboarding gate: newly approved accounts must complete email verification
  // and 2FA setup before accessing any other route. Only triggers on explicit
  // false (new accounts set this on approval) — absent field = existing account,
  // treated as complete so no disruption to anyone already using the portal.
  if (userData?.onboardingComplete === false && location.pathname !== '/admin/welcome') {
    return <Navigate to="/admin/welcome" replace />;
  }

  // TOS gate: every authenticated user must accept Terms of Service before
  // accessing any portal page. New users handle this during the onboarding
  // wizard (where finishOnboarding also writes tosAccepted:true), so the gate
  // only triggers once onboarding is complete (onboardingComplete !== false).
  // We also skip it on /admin/welcome itself to avoid a double-block.
  // A new terms version (CURRENT_TOS_VERSION) asks everyone to agree again.
  if (needsTermsAcceptance(userData) && location.pathname !== '/admin/welcome') {
    return <TosGate userData={userData} />;
  }

  // allowedRoles isolates specific roles (e.g. S5/S6) that a level threshold
  // can't express on its own, since they're tied with every other S-role at
  // STAFF_LEVEL. Top command can always override, same as everywhere else.
  // excludedRoles denies specific roles even if they meet the level threshold.
  if (perm) {
    if (permsLoading) return <PageLoader />;
    if (!canAny(perm)) return <Navigate to="/admin/my" />;
  } else if (!canAccessRoute({ userLevel, role, minLevel, allowedRoles, adminLevel: ADMIN_LEVEL, excludedRoles })) {
    return <Navigate to="/admin/my" />;
  }

  // Features the school turned off in setup (organizations.modules of the
  // JROTC program) close their pages.
  const jrotcModules = orgs.find(o => isJrotc(o))?.modules;
  if (!featureOn(jrotcModules, FEATURE_OF_PATH[location.pathname])) {
    return <Navigate to="/admin/my" replace />;
  }

  // Two-step verification: accounts that need it and haven't set it up
  // never get here (AppContent shows src/pages/TwoStepRequired.jsx).

  return children;
  })();

  return <SchoolStatusGate>{gated}</SchoolStatusGate>;
};

// Where sign-in lands: My Record.
const PortalHome = () => <Navigate to="/admin/my" replace />;

// Old Publishing Hub links (/admin/publishing?tab=…) open the same tab of
// School Site; with no tab, School Site picks the first one the user can use.
function PublishingRedirect() {
  const { search } = useLocation();
  const tab = new URLSearchParams(search).get('tab');
  return <Navigate to={tab ? `/admin/site?tab=${encodeURIComponent(tab)}` : '/admin/site'} replace />;
}

// Sends a school site's /privacy and /terms to the platform's single copy.
// On test hosts, ?school= (empty) switches the tab back to the platform site.
const ToPlatformPage = ({ path }) => {
  const { realDomain } = getSite();
  window.location.replace(platformUrl(realDomain ? path : `${path}?school=`));
  return null;
};

// Portal pages an account locked by two-step can still open: the log in page
// and the password page. Everything else shows the setup page instead.
const TWO_STEP_OPEN_PATHS = new Set(['/admin', '/admin/set-password', '/club/login', '/club/signup']);

const AppContent = () => {
  const { user, loading, twoStepLocked } = useAuth();
  const location = useLocation();
  // Pass uid so the hook can check the trusted-device token for this user.
  useIdleLogout(!!user, user?.uid);

  // React Router doesn't reset scroll position on navigation like a full
  // page load would - without this, clicking a link (e.g. in the footer,
  // far down the page) lands on the new page still scrolled to wherever
  // you were, instead of at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  useScrollToHash(location);

  // Disable GA collection on every /admin/* route, re-enable on public pages.
  // No-ops if analytics hasn't loaded yet (user hasn't accepted cookies).
  useEffect(() => {
    setAnalyticsAdminMode(location.pathname.startsWith('/admin'));
  }, [location.pathname]);

  // Following a link out of the school being visited (district staff,
  // src/lib/visit.js) ends the visit and loads that page as themselves.
  const leavingVisit = !!getVisit() && !isVisitPath(location.pathname);
  useEffect(() => {
    if (leavingVisit) endVisit(location.pathname + location.search + location.hash);
  }, [leavingVisit, location]);

  // The portal (and its login); everything else is a public site. The
  // ClubCadre portal (/club) counts as a portal page too.
  const isClubPage = isClubPath(location.pathname);
  const isAdminPage = location.pathname.startsWith('/admin') || location.pathname === '/uniform-requests' || isClubPage;

  // cadetcadre.com shows the platform site; <slug>.cadetcadre.com shows that
  // school's public site (src/lib/site.js). The portal (/admin/*) and its
  // login live only on the platform site.
  const site = getSite();

  // app.clubcadre.com is the ClubCadre portal only: its other addresses go to
  // /club, and the legal pages to cadetcadre.com's single copy.
  if (site.mode === 'club' && !isClubPage) {
    if (location.pathname === '/privacy' || location.pathname === '/terms') {
      window.location.replace(platformUrl(location.pathname));
      return null;
    }
    return <Navigate to={location.pathname === '/login' || location.pathname === '/admin' ? '/club/login' : '/club'} replace />;
  }

  if (site.mode === 'school' && site.realDomain && isAdminPage) {
    // Sign-up keeps the school it started from (?unit=<slug>).
    const search = location.pathname === '/admin/signup' && !new URLSearchParams(location.search).has('unit')
      ? `${location.search ? `${location.search}&` : '?'}unit=${encodeURIComponent(site.slug)}`
      : location.search;
    window.location.replace(platformUrl(location.pathname + search));
    return null;
  }

  if (site.mode === 'platform' && !isAdminPage) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route element={<PlatformLayout />}>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Navigate to="/admin" replace />} />
            <Route path="/features" element={<Features />} />
            <Route path="/features/:slug" element={<FeaturePage />} />
            <Route path="/for-schools" element={<ForSchools />} />
            <Route path="/for-districts" element={<ForDistricts />} />
            <Route path="/find" element={<FindSchool />} />
            <Route path="/request" element={<RequestSchool />} />
            <Route path="/request/accept" element={<RequestAccept />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
        <CookieConsent />
      </Suspense>
    );
  }


  // A school's public site: built by its staff in the site builder
  // (src/site). /privacy and /terms are the platform's single copy.
  if (site.mode === 'school' && !isAdminPage) {
    if (location.pathname === '/privacy' || location.pathname === '/terms') {
      return <ToPlatformPage path={location.pathname} />;
    }
    return (
      <Suspense fallback={<PageLoader />}>
        <SchoolSiteRoutes />
        <CookieConsent />
      </Suspense>
    );
  }

  if (loading || leavingVisit) return (
    <PageLoader />
  );

  // Anyone who can see other people's information must set up two-step
  // verification first, with no skip: until then the database refuses all
  // of their data, so every portal page (school, club, network, platform
  // admin) shows only the setup page.
  if (twoStepLocked && !TWO_STEP_OPEN_PATHS.has(location.pathname)) {
    return (
      <Suspense fallback={<PageLoader />}>
        <TwoStepRequired />
      </Suspense>
    );
  }

  return (
    <div className="flex flex-col min-h-screen">
      
      {/* MAIN CONTENT AREA - flex-grow ensures footer stays at bottom */}
      <main className="flex-grow">
        <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/admin" element={<AdminLogin />} />
          <Route path="/admin/signup" element={<SignUp />} />
          {/* CadetCadre owner console (platform admins only; checks inside) */}
          <Route path="/admin/platform" element={<PlatformAdmin />} />
          {/* Brigades, national organizations and districts (checks inside; no school profile needed) */}
          <Route path="/admin/network" element={<NetworkDashboard />} />
          {/* District staff portal: Commander, MPC and Staff of a JROTC district or regiment (checks inside) */}
          <Route path="/admin/district" element={<DistrictLayout />}>
            <Route index element={<DistrictHome />} />
            <Route path="schools" element={<DistrictSchools />} />
            <Route path="plcs" element={<DistrictPlcs />} />
            <Route path="plcs/:groupId" element={<DistrictPlcGroup />} />
            <Route path="dd3200" element={<DistrictDd3200 />} />
            <Route path="certifications" element={<DistrictCertifications />} />
            <Route path="compliance" element={<DistrictCompliance />} />
            <Route path="compliance/:schoolId" element={<DistrictComplianceUnit />} />
            <Route path="policies" element={<DistrictPolicies />} />
          </Route>
          <Route path="/admin/set-password" element={<SetPassword />} />

          {/* ClubCadre portal (src/clubcadre): its own log in, sign-up and layout. */}
          <Route path="/club/login" element={<AdminLogin />} />
          <Route path="/club/signup" element={<SignUp />} />
          <Route path="/club" element={<ClubLayout />}>
            <Route index element={<ClubsIndex />} />
            <Route path="school" element={<SchoolClubs />} />
            <Route path=":orgId" element={<ClubOverview />} />
            <Route path=":orgId/announcements" element={<ClubAnnouncements />} />
            <Route path=":orgId/calendar" element={<ClubCalendar />} />
            <Route path=":orgId/members" element={<ClubMembers />} />
            <Route path=":orgId/manage" element={<ClubManage />} />
          </Route>
          {/* Welcome/onboarding wizard — no sidebar, accessible to any signed-in user */}
          <Route path="/admin/welcome" element={<ProtectedRoute><AdminWelcome /></ProtectedRoute>} />
          {/* New school setup wizard (full page; SetupGate sends new schools here) */}
          <Route path="/admin/setup" element={<ProtectedRoute beforeApproval><SchoolSetup /></ProtectedRoute>} />
          {/* The same wizard, run by a CadetCadre admin for a school (?school=<id>; the database checks) */}
          <Route path="/admin/platform/setup" element={<SchoolSetup />} />

          {/* --- PROTECTED ADMIN ROUTES (wrapped in AdminLayout for persistent sidebar) --- */}
          {/* AdminLayout is a pathless layout route that renders <AdminSidebar /> +
              <Outlet /> so the sidebar appears on every admin page automatically.
              /admin (login) and /admin/signup are outside this wrapper on purpose —
              those pages don't need the authenticated sidebar. */}
          {/* Draft preview of the school site: full page, no sidebar. */}
          <Route path="/admin/site/preview/*" element={<ProtectedRoute><SitePreview /></ProtectedRoute>} />

          <Route element={<AdminLayout />}>
            <Route path="/admin/dashboard" element={<PortalHome />} />
            {/* School Site: site editor + Content, Documents, Newsletters, Photo
                Gallery, Teams, Customization (was the Publishing Hub). */}
            <Route path="/admin/site" element={<ProtectedRoute><AdminSchoolSite /></ProtectedRoute>} />
            {/* Gated: S4 assistants, company command (CC/XO/1SG), S4 logistics,
                and battalion command (adminLevel override). All lower tiers are
                redirected — cadets, squad/platoon leadership don't have access. */}
            {/* Uniform Items: any signed-in user can open this page;
                full request/approve flow gated inside the component by role. */}
            <Route path="/uniform-requests" element={
              <ProtectedRoute>
                <UniformRequests />
              </ProtectedRoute>
            } />

            {/* --- ANNOUNCEMENTS (ADMIN) --- */}
            {/* Company command (45+) see company section; S5/S6/admin also see global broadcast */}
            <Route
              path="/admin/announcements"
              element={
                <ProtectedRoute perm="post_announcements">
                  <AdminAnnouncements />
                </ProtectedRoute>
              }
            />

            {/* Individual Cadet Profile (company staff 35+) */}
            <Route
              path="/admin/personnel/:rosterDocId"
              element={
                <ProtectedRoute perm={PERSONNEL_PERMS}>
                  <AdminCadetProfile />
                </ProtectedRoute>
              }
            />

            {/* Personnel Hub: Roster · Cadet History · Accounts · Cadet Challenge */}
            <Route
              path="/admin/personnel"
              element={
                <ProtectedRoute perm={PERSONNEL_PERMS}>
                  <AdminPersonnelHub />
                </ProtectedRoute>
              }
            />
            {/* Legacy personnel routes → Personnel Hub */}
            <Route path="/admin/users" element={<Navigate to="/admin/personnel?tab=accounts" replace />} />

            {/* The Publishing Hub became part of School Site: old links land on
                the same tab there (?tab= is kept). */}
            <Route path="/admin/publishing"  element={<PublishingRedirect />} />
            <Route path="/admin/teams"       element={<Navigate to="/admin/site?tab=teams"       replace />} />
            <Route path="/admin/leadership"  element={<Navigate to="/admin/site"                 replace />} />
            <Route path="/admin/content"     element={<Navigate to="/admin/site?tab=content"     replace />} />
            <Route path="/admin/documents"   element={<Navigate to="/admin/site?tab=documents"   replace />} />
            <Route path="/admin/newsletters" element={<Navigate to="/admin/site?tab=newsletters" replace />} />
            <Route path="/admin/photos"      element={<Navigate to="/admin/site?tab=photos"      replace />} />

            {/* Programs Hub → Staff Hub S1 */}
            <Route path="/admin/programs"      element={<Navigate to="/admin/staff?tab=s1" replace />} />
            <Route path="/admin/camps"         element={<Navigate to="/admin/staff?tab=s1" replace />} />
            <Route path="/admin/participation" element={<Navigate to="/admin/staff?tab=s1" replace />} />

            <Route path="/admin/stats" element={<Navigate to="/admin/staff?tab=s6" replace />} />

            {/* Legacy routes → Personnel Hub */}
            <Route path="/admin/cadet-challenge" element={<Navigate to="/admin/personnel?tab=challenge" replace />} />
            <Route path="/admin/roster-hub"      element={<Navigate to="/admin/personnel?tab=roster"    replace />} />
            <Route path="/admin/roster"          element={<Navigate to="/admin/personnel?tab=roster"    replace />} />
            <Route path="/admin/cadet-history"   element={<Navigate to="/admin/personnel?tab=history"   replace />} />

            {/* Legacy staff routes — redirect to unified Staff Hub */}
            <Route path="/admin/s2"      element={<Navigate to="/admin/staff?tab=s2" replace />} />
            <Route path="/admin/s5-shop" element={<Navigate to="/admin/staff?tab=s5" replace />} />
            <Route path="/admin/s6"      element={<Navigate to="/admin/staff?tab=s6" replace />} />

            {/* Fundraiser Tracking — Fallen Heroes: every authenticated portal user can
                reach this route; the component itself handles the split between full
                access (transactions + roster) and personal view (own entries only). */}
            <Route
              path="/admin/fundraiser"
              element={
                <ProtectedRoute>
                  <AdminFundraiser />
                </ProtectedRoute>
              }
            />

            {/* Uniform Sizes: any signed-in user can open this page;
                full input/finalize flow gated inside the component by role. */}
            <Route
              path="/admin/uniform-sizes"
              element={
                <ProtectedRoute>
                  <AdminUniformSizes />
                </ProtectedRoute>
              }
            />

            {/* No minLevel here: every signed-in user manages their own profile */}
            <Route path="/admin/profile" element={<ProtectedRoute><MyProfile /></ProtectedRoute>} />
            {/* District PLC groups an instructor leads or is in */}
            <Route path="/admin/plc" element={<ProtectedRoute minLevel={95}><MyPlc /></ProtectedRoute>} />
            {/* An instructor's own DD 3200 (district staff see it at /admin/district/dd3200) */}
            <Route path="/admin/dd3200" element={<ProtectedRoute minLevel={95}><MyDd3200 /></ProtectedRoute>} />
            {/* An instructor's own certifications (district staff see them at /admin/district/certifications) */}
            <Route path="/admin/certifications" element={<ProtectedRoute minLevel={95}><MyCertifications /></ProtectedRoute>} />
            {/* The Army annual compliance checklist (the district works on it at /admin/district/compliance) */}
            <Route path="/admin/compliance" element={<ProtectedRoute perm="work_compliance"><MyCompliance /></ProtectedRoute>} />
            {/* District policy letters and MOIs, by visibility (the district uploads them at /admin/district/policies) */}
            <Route path="/admin/policies" element={<ProtectedRoute><DistrictPolicyLetters /></ProtectedRoute>} />

            {/* Legacy companies route → School Site Customization tab */}
            <Route path="/admin/companies" element={<Navigate to="/admin/site?tab=companies" replace />} />

            {/* Legacy S1 route → Staff Hub */}
            <Route path="/admin/s1" element={<Navigate to="/admin/staff?tab=s1" replace />} />

            {/* Unified Staff Hub: S1 · S2 · S4 · S5 · S6 tabs; component gates per-tab access. */}
            <Route
              path="/admin/staff"
              element={
                <ProtectedRoute minLevel={5} allowedRoles={['s5_public_affairs', 'company_s5_assistant']}>
                  <AdminStaff />
                </ProtectedRoute>
              }
            />

            {/* Legacy log routes → Staff Hub */}
            <Route path="/admin/logs"         element={<Navigate to="/admin/staff?tab=s1" replace />} />
            <Route path="/admin/meeting-logs" element={<Navigate to="/admin/staff?tab=s1" replace />} />
            <Route path="/admin/aar-logs"     element={<Navigate to="/admin/staff?tab=s3" replace />} />

            {/* Calendar Events → Staff Hub S3 */}
            <Route path="/admin/events" element={<Navigate to="/admin/staff?tab=s3" replace />} />

            {/* Legacy feedback route → Staff Hub S6 */}
            <Route path="/admin/feedback" element={<Navigate to="/admin/staff?tab=s6" replace />} />

            {/* Honor Company → Staff Hub S3 */}
            <Route path="/admin/honor-company" element={<Navigate to="/admin/staff?tab=s3" replace />} />

            {/* Leadership Calendar — dedicated route for L45+ command leadership */}
            <Route
              path="/admin/leadership-calendar"
              element={
                <ProtectedRoute minLevel={COMMAND_LEVEL}>
                  <AdminLeadershipCalendar />
                </ProtectedRoute>
              }
            />


            {/* Legacy activity log route → Staff Hub S6 */}
            <Route path="/admin/log" element={<Navigate to="/admin/staff?tab=s6" replace />} />
            {/* Company Leadership+ can submit; admin can approve/deny/fulfill */}
            <Route
              path="/admin/supply-requests"
              element={
                <ProtectedRoute minLevel={COMMAND_LEVEL}>
                  <AdminSupplyRequests />
                </ProtectedRoute>
              }
            />

            {/* Version History — read-only, open to every authenticated portal user */}
            <Route
              path="/admin/changelog"
              element={<ProtectedRoute><AdminChangelog /></ProtectedRoute>}
            />

            {/* Cadet Record Portal — personal dashboard for all approved users */}
            <Route
              path="/admin/my"
              element={<ProtectedRoute><CadetPortal /></ProtectedRoute>}
            />

            {/* Unit settings: everything from setup, each part on its own, plus the yearly
                service-hour goal and brigade link (checks inside).
                Clubs are a separate product (ClubCadre); the old Clubs page address lands here. */}
            <Route path="/admin/unit" element={<ProtectedRoute beforeApproval><UnitSettings /></ProtectedRoute>} />
            <Route path="/admin/organizations" element={<Navigate to="/admin/unit" replace />} />

            {/* Roles and permissions are a section of Unit Settings; old links land there */}
            <Route path="/admin/roles" element={<Navigate to="/admin/unit?section=roles" replace />} />

            {/* Service Hours — the unit's, with its own logging and review rules */}
            <Route
              path="/admin/service-hours"
              element={<ProtectedRoute><AdminServiceHours /></ProtectedRoute>}
            />

            {/* Attendance — events/practices/meetings (NOT class attendance) */}
            <Route
              path="/admin/attendance"
              element={<ProtectedRoute perm={['take_attendance', 'view_attendance']}><AdminAttendance /></ProtectedRoute>}
            />

            {/* Scholarship & Opportunity Board — all cadets view; staff 70+ post */}
            <Route
              path="/admin/scholarships"
              element={<ProtectedRoute><AdminScholarshipBoard /></ProtectedRoute>}
            />

            {/* My Announcements — authenticated view of relevant announcements */}
            <Route
              path="/admin/my/announcements"
              element={<ProtectedRoute><MyAnnouncements /></ProtectedRoute>}
            />
            <Route
              path="/admin/my/leadership"
              element={<ProtectedRoute><MyLeadership /></ProtectedRoute>}
            />

            {/* AFI Prep Tool — command 45+ edit; staff 70+ create sessions */}
            <Route
              path="/admin/afi-prep"
              element={<ProtectedRoute minLevel={COMMAND_LEVEL}><AdminAFIPrep /></ProtectedRoute>}
            />

            {/* Teams Private — internal roster, competition results, notes */}
            <Route
              path="/admin/teams-private"
              element={<ProtectedRoute perm="manage_teams"><AdminTeamsPrivate /></ProtectedRoute>}
            />
          </Route>

          {/* CATCH ALL - was a silent redirect to Home; now a real 404 page.
              Note: since this is a client-side SPA with a Vercel rewrite
              serving index.html for every unmatched path, the HTTP response
              itself is still a 200, not a true 404 status code - that's an
              inherent limitation of this hosting architecture without a
              server-side/edge function, not something this route can fix. */}
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </main>

      {/* SHOW FOOTER ONLY ON PUBLIC PAGES */}

      <CookieConsent />
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <ConfirmProvider>
        <UndoProvider>
          <Tooltips />
        <Router>
          <div className="bg-slate-50 dark:bg-slate-950 min-h-screen font-sans text-slate-900 dark:text-white">
            <AppContent />
          </div>
        </Router>
        </UndoProvider>
      </ConfirmProvider>
    </ThemeProvider>
  );
}