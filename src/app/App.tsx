"use client";

import { Suspense, lazy, useMemo } from 'react';
import {
  createBrowserRouter,
  createMemoryRouter,
  createRoutesFromElements,
  Navigate,
  Outlet,
  Route,
  RouterProvider,
  useLocation,
} from 'react-router';
import { AuthProvider, useAuth } from './context/AuthContext';
import { hasCompletedRequiredOnboarding } from 'src/lib/onboarding';
import { clearHeroLead, readHeroLead } from 'src/lib/heroLead';
import { DashboardAuthGate } from './components/DashboardAuthGate';

// The public site shell stays eager. Everything a home-page visitor does not see (dashboard,
// admin, auth screens) loads on demand, so it is not downloaded and run on mobile first load.
import Root from './Root';
import { Toaster } from './components/ui/sonner';
import { AppLoader } from './components/AppLoader';
const DashboardLayout = lazy(() => import('./layouts/DashboardLayout'));
const AdminLayout = lazy(() => import('./layouts/AdminLayout'));
const TeamLayout = lazy(() => import('./layouts/TeamLayout'));

// Auth pages (lazy; prerendered like the other public pages)
const Login = lazy(() => import('./pages/Login'));
const Signup = lazy(() => import('./pages/Signup'));
const AgencySignup = lazy(() => import('./pages/AgencySignup'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const AdminLogin = lazy(() => import('./pages/AdminLogin'));

// Marketing Pages (lazy load)
const Home = lazy(() => import('./pages/Home'));
const Product = lazy(() => import('./pages/Product'));
const Features = lazy(() => import('./pages/Features'));
const HowItWorks = lazy(() => import('./pages/HowItWorks'));
const Pricing = lazy(() => import('./pages/Pricing'));
const AutoApply = lazy(() => import('./pages/AutoApply'));
const AutoApplyLinkedIn = lazy(() => import('./pages/AutoApplyLinkedIn'));
const AutoApplyChromeExtension = lazy(() => import('./pages/AutoApplyChromeExtension'));
const NaukriAutoApply = lazy(() => import('./pages/NaukriAutoApply'));
const IndeedAutoApply = lazy(() => import('./pages/IndeedAutoApply'));
const InterviewCallAi = lazy(() => import('./pages/InterviewCallAi'));
const HrWhatsappContacts = lazy(() => import('./pages/HrWhatsappContacts'));
const About = lazy(() => import('./pages/About'));
const FAQ = lazy(() => import('./pages/FAQ'));
const Roadmap = lazy(() => import('./pages/Roadmap'));
const Careers = lazy(() => import('./pages/Careers'));
const Contact = lazy(() => import('./pages/Contact'));
const PressKit = lazy(() => import('./pages/PressKit'));
const HelpCenter = lazy(() => import('./pages/HelpCenter'));
const Community = lazy(() => import('./pages/Community'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const RemoveMyContact = lazy(() => import('./pages/RemoveMyContact'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));
const CookiePolicy = lazy(() => import('./pages/CookiePolicy'));
const RefundPolicy = lazy(() => import('./pages/RefundPolicy'));
const ShippingPolicy = lazy(() => import('./pages/ShippingPolicy'));
const Disclaimer = lazy(() => import('./pages/Disclaimer'));
const Blog = lazy(() => import('./pages/Blog'));
const BlogPost = lazy(() => import('./pages/BlogPost'));
const ExtensionDesign = lazy(() => import('./pages/ExtensionDesign'));
const ThankYou = lazy(() => import('./pages/ThankYou'));
const RecruitmentAgency = lazy(() => import('./pages/RecruitmentAgency'));

// Dashboard Pages (lazy load)
const DashboardOverview = lazy(() => import('./pages/dashboard/Overview'));
const Jobs = lazy(() => import('./pages/dashboard/Jobs'));
const Applications = lazy(() => import('./pages/dashboard/Applications'));
const Resume = lazy(() => import('./pages/dashboard/Resume'));
const Interview = lazy(() => import('./pages/dashboard/Interview'));
const DashboardAnalytics = lazy(() => import('./pages/dashboard/Analytics'));
const Settings = lazy(() => import('./pages/dashboard/Settings'));
const Tickets = lazy(() => import('./pages/dashboard/Tickets'));
const Profile = lazy(() => import('./pages/dashboard/Profile'));
const Billing = lazy(() => import('./pages/dashboard/Billing'));
const Onboarding = lazy(() => import('./pages/dashboard/Onboarding'));
const Marketing = lazy(() => import('./pages/dashboard/Marketing'));
const HROutreach = lazy(() => import('./pages/dashboard/HROutreach'));
const HrContacts = lazy(() => import('./pages/dashboard/HrContacts'));
const Referrals = lazy(() => import('./pages/dashboard/Referrals'));
const Assistant = lazy(() => import('./pages/dashboard/Assistant'));

// Admin Pages (lazy load)
const AdminOverview = lazy(() => import('./pages/admin/Overview'));
const Users = lazy(() => import('./pages/admin/Users'));
const AdminAnalytics = lazy(() => import('./pages/admin/Analytics'));
const AdminJobs = lazy(() => import('./pages/admin/Jobs'));
const AdminApplications = lazy(() => import('./pages/admin/AdminApplications'));
const AdminPayments = lazy(() => import('./pages/admin/Payments'));
const Revenue = lazy(() => import('./pages/admin/Revenue'));
const Support = lazy(() => import('./pages/admin/Support'));
const Health = lazy(() => import('./pages/admin/Health'));
const DbSpace = lazy(() => import('./pages/admin/DbSpace'));
const TestReports = lazy(() => import('./pages/admin/TestReports'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));
const AdminGrowth = lazy(() => import('./pages/admin/Growth'));
const AdminScreeningQuestions = lazy(() => import('./pages/admin/ScreeningQuestions'));
const AdminBlogs = lazy(() => import('./pages/admin/Blogs'));
const AdminBlogEditor = lazy(() => import('./pages/admin/BlogEditor'));
const AdminAgency = lazy(() => import('./pages/admin/Agency'));
const AdminRatings = lazy(() => import('./pages/admin/Ratings'));
const AdminFollowUps = lazy(() => import('./pages/admin/FollowUps'));
const AdminSuggestions = lazy(() => import('./pages/admin/Suggestions'));
const AdminHrContacts = lazy(() => import('./pages/admin/HrContacts'));
const AdminCheckouts = lazy(() => import('./pages/admin/Checkouts'));
const AdminTeams = lazy(() => import('./pages/admin/Teams'));
const AdminTeamDetail = lazy(() => import('./pages/admin/TeamDetail'));

// Team dashboard (agencies)
const TeamOverview = lazy(() => import('./pages/team/TeamOverview'));
const TeamCandidates = lazy(() => import('./pages/team/TeamCandidates'));
const TeamCandidate = lazy(() => import('./pages/team/TeamCandidate'));
const TeamAdd = lazy(() => import('./pages/team/TeamAdd'));
const TeamCvs = lazy(() => import('./pages/team/TeamCvs'));
const TeamPlanner = lazy(() => import('./pages/team/TeamPlanner'));
const TeamSettings = lazy(() => import('./pages/team/TeamSettings'));
const TeamMembers = lazy(() => import('./pages/team/TeamMembers'));
const TeamCampaigns = lazy(() => import('./pages/team/TeamCampaigns'));
const TeamCampaignNew = lazy(() => import('./pages/team/TeamCampaignNew'));
const TeamCampaign = lazy(() => import('./pages/team/TeamCampaign'));
const TeamJoin = lazy(() => import('./pages/TeamJoin'));
const CampaignSignIn = lazy(() => import('./pages/CampaignSignIn'));
const TeamCandidateJoin = lazy(() => import('./pages/TeamCandidateJoin'));
const TeamLeave = lazy(() => import('./pages/TeamLeave'));

// SEO (lightweight - keep eager)
const SeoManager = lazy(() => import('./components/SeoManager').then(m => ({ default: m.SeoManager })));

function PageLoader() {
  return <AppLoader fullScreen />;
}

// Protected Route Components
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isBootstrapping, user } = useAuth();
  const location = useLocation();
  if (isBootstrapping) return <AppLoader fullScreen />;
  if (isAuthenticated && user?.role === 'admin' && location.pathname.startsWith('/dashboard')) {
    return <Navigate to="/login" replace />;
  }
  const onboardingComplete = hasCompletedRequiredOnboarding(user) && Boolean(user?.onboardingCompleted);
  // Agency owners work in their team dashboard; they are not sent through the candidate onboarding.
  if (isAuthenticated && user?.role === 'user' && user.ownsTeam && !onboardingComplete && location.pathname !== '/dashboard/onboarding') {
    return <Navigate to="/team" replace />;
  }
  if (isAuthenticated && user?.role === 'user' && !onboardingComplete && location.pathname !== '/dashboard/onboarding') {
    return <Navigate to="/dashboard/onboarding" replace />;
  }
  if (isAuthenticated && onboardingComplete) clearHeroLead();
  if (isAuthenticated && user?.role === 'user' && onboardingComplete && location.pathname === '/dashboard/onboarding') {
    return <Navigate to="/dashboard" replace />;
  }
  if (!isAuthenticated && location.pathname.startsWith('/dashboard') && readHeroLead()) {
    return <DashboardAuthGate />;
  }
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isAdmin, isBootstrapping } = useAuth();
  if (isBootstrapping) return <AppLoader fullScreen />;
  if (!isAuthenticated) return <Navigate to="/admin/login" replace />;
  if (!isAdmin) return <Navigate to="/admin/login" replace />;
  return <>{children}</>;
}

// Team dashboard: any signed-in user account; TeamLayout shows a message when the account has no team.
// No onboarding check: the agency owner doesn't need to finish the candidate onboarding.
function TeamRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isBootstrapping, user } = useAuth();
  if (isBootstrapping) return <AppLoader fullScreen />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.role === 'admin') return <Navigate to="/admin/teams" replace />;
  return <>{children}</>;
}

function AppChrome() {
  return (
    <>
      <Suspense fallback={null}>
        <SeoManager />
      </Suspense>
      <Outlet />
    </>
  );
}

const routes = createRoutesFromElements(
  <>
    <Route element={<AppChrome />}>
    {/* Marketing Pages */}
    <Route path="/" element={<Root />}>
      <Route index element={<Suspense fallback={<PageLoader />}><Home /></Suspense>} />
      <Route path="product" element={<Suspense fallback={<PageLoader />}><Product /></Suspense>} />
      <Route path="features" element={<Suspense fallback={<PageLoader />}><Features /></Suspense>} />
      <Route path="how-it-works" element={<Suspense fallback={<PageLoader />}><HowItWorks /></Suspense>} />
      <Route path="pricing" element={<Suspense fallback={<PageLoader />}><Pricing /></Suspense>} />
      <Route path="auto-apply" element={<Suspense fallback={<PageLoader />}><AutoApply /></Suspense>} />
      <Route path="auto-apply-linkedin" element={<Suspense fallback={<PageLoader />}><AutoApplyLinkedIn /></Suspense>} />
      <Route path="auto-apply-jobs" element={<Navigate to="/auto-apply" replace />} />
      <Route path="auto-apply-chrome-extension" element={<Suspense fallback={<PageLoader />}><AutoApplyChromeExtension /></Suspense>} />
      <Route path="naukri-auto-apply" element={<Suspense fallback={<PageLoader />}><NaukriAutoApply /></Suspense>} />
      <Route path="indeed-auto-apply" element={<Suspense fallback={<PageLoader />}><IndeedAutoApply /></Suspense>} />
      <Route path="interview-call-ai" element={<Suspense fallback={<PageLoader />}><InterviewCallAi /></Suspense>} />
      <Route path="hr-whatsapp-contacts" element={<Suspense fallback={<PageLoader />}><HrWhatsappContacts /></Suspense>} />
      <Route path="about" element={<Suspense fallback={<PageLoader />}><About /></Suspense>} />
      <Route path="faq" element={<Suspense fallback={<PageLoader />}><FAQ /></Suspense>} />
      <Route path="roadmap" element={<Suspense fallback={<PageLoader />}><Roadmap /></Suspense>} />
      <Route path="careers" element={<Suspense fallback={<PageLoader />}><Careers /></Suspense>} />
      <Route path="contact" element={<Suspense fallback={<PageLoader />}><Contact /></Suspense>} />
      <Route path="press-kit" element={<Suspense fallback={<PageLoader />}><PressKit /></Suspense>} />
      <Route path="help-center" element={<Suspense fallback={<PageLoader />}><HelpCenter /></Suspense>} />
      <Route path="community" element={<Suspense fallback={<PageLoader />}><Community /></Suspense>} />
      <Route path="privacy-policy" element={<Suspense fallback={<PageLoader />}><PrivacyPolicy /></Suspense>} />
      <Route path="remove-my-contact" element={<Suspense fallback={<PageLoader />}><RemoveMyContact /></Suspense>} />
      <Route path="terms-of-service" element={<Suspense fallback={<PageLoader />}><TermsOfService /></Suspense>} />
      <Route path="cookie-policy" element={<Suspense fallback={<PageLoader />}><CookiePolicy /></Suspense>} />
      <Route path="refund-policy" element={<Suspense fallback={<PageLoader />}><RefundPolicy /></Suspense>} />
      <Route path="shipping-policy" element={<Suspense fallback={<PageLoader />}><ShippingPolicy /></Suspense>} />
      <Route path="disclaimer" element={<Suspense fallback={<PageLoader />}><Disclaimer /></Suspense>} />
      <Route path="extension-design" element={<Suspense fallback={<PageLoader />}><ExtensionDesign /></Suspense>} />
      <Route path="blog" element={<Suspense fallback={<PageLoader />}><Blog /></Suspense>} />
      <Route path="blog/:slug" element={<Suspense fallback={<PageLoader />}><BlogPost /></Suspense>} />
      <Route path="thank-you" element={<Suspense fallback={<PageLoader />}><ThankYou /></Suspense>} />
      <Route path="recruitment-agency" element={<Suspense fallback={<PageLoader />}><RecruitmentAgency /></Suspense>} />
      <Route path="recruitment" element={<Navigate to="/recruitment-agency" replace />} />
    </Route>

    {/* Auth Pages */}
    <Route path="/login" element={<Suspense fallback={<PageLoader />}><Login /></Suspense>} />
    <Route path="/forgot-password" element={<Suspense fallback={<PageLoader />}><ForgotPassword /></Suspense>} />
    <Route path="/admin/login" element={<Suspense fallback={<PageLoader />}><AdminLogin /></Suspense>} />
    <Route path="/signup" element={<Suspense fallback={<PageLoader />}><Signup /></Suspense>} />
    <Route path="/agency-signup" element={<Suspense fallback={<PageLoader />}><AgencySignup /></Suspense>} />
    <Route path="/team/campaign-signin" element={<Suspense fallback={null}><CampaignSignIn /></Suspense>} />
    <Route path="/team/join" element={<Suspense fallback={<PageLoader />}><TeamJoin /></Suspense>} />
    <Route path="/team/candidate-join" element={<Suspense fallback={<PageLoader />}><TeamCandidateJoin /></Suspense>} />
    <Route path="/team/leave" element={<Suspense fallback={<PageLoader />}><TeamLeave /></Suspense>} />

    {/* Dashboard */}
    <Route
      path="/dashboard"
      element={
        <ProtectedRoute>
          <Suspense fallback={<PageLoader />}>
            <DashboardLayout />
          </Suspense>
        </ProtectedRoute>
      }
    >
      <Route index element={<Suspense fallback={<PageLoader />}><DashboardOverview /></Suspense>} />
      <Route path="jobs" element={<Navigate to="linkedin" replace />} />
      <Route path="jobs/:provider" element={<Suspense fallback={<PageLoader />}><Jobs /></Suspense>} />
      <Route path="jobs/:provider/queue" element={<Navigate to="/dashboard/applications" replace />} />
      <Route path="jobs/:provider/:section" element={<Suspense fallback={<PageLoader />}><Jobs /></Suspense>} />
      <Route path="applications" element={<Suspense fallback={<PageLoader />}><Applications /></Suspense>} />
      <Route path="resume" element={<Suspense fallback={<PageLoader />}><Resume /></Suspense>} />
      <Route path="interview" element={<Suspense fallback={<PageLoader />}><Interview /></Suspense>} />
      <Route path="analytics" element={<Suspense fallback={<PageLoader />}><DashboardAnalytics /></Suspense>} />
      <Route path="settings" element={<Suspense fallback={<PageLoader />}><Settings /></Suspense>} />
      <Route path="tickets" element={<Suspense fallback={<PageLoader />}><Tickets /></Suspense>} />
      <Route path="profile" element={<Suspense fallback={<PageLoader />}><Profile /></Suspense>} />
      <Route path="billing" element={<Suspense fallback={<PageLoader />}><Billing /></Suspense>} />
      <Route path="marketing" element={<Navigate to="/dashboard/marketing/email" replace />} />
      <Route path="marketing/email" element={<Suspense fallback={<PageLoader />}><Marketing /></Suspense>} />
      <Route path="marketing/whatsapp" element={<Suspense fallback={<PageLoader />}><Marketing /></Suspense>} />
      <Route path="hr-outreach" element={<Suspense fallback={<PageLoader />}><HROutreach /></Suspense>} />
      <Route path="hr-contacts" element={<Suspense fallback={<PageLoader />}><HrContacts /></Suspense>} />
      <Route path="referrals" element={<Suspense fallback={<PageLoader />}><Referrals /></Suspense>} />
      {/* Apply Email was replaced by HR Contacts */}
      <Route path="cold-emails" element={<Navigate to="/dashboard/hr-contacts" replace />} />
      <Route path="onboarding" element={<Suspense fallback={<PageLoader />}><Onboarding /></Suspense>} />
      <Route path="assistant" element={<Suspense fallback={<PageLoader />}><Assistant /></Suspense>} />
    </Route>

    {/* Admin */}
    <Route
      path="/admin"
      element={
        <AdminRoute>
          <Suspense fallback={<PageLoader />}>
            <AdminLayout />
          </Suspense>
        </AdminRoute>
      }
    >
      <Route index element={<Suspense fallback={<PageLoader />}><AdminOverview /></Suspense>} />
      <Route path="users" element={<Suspense fallback={<PageLoader />}><Users /></Suspense>} />
      <Route path="analytics" element={<Suspense fallback={<PageLoader />}><AdminAnalytics /></Suspense>} />
      <Route path="jobs" element={<Suspense fallback={<PageLoader />}><AdminJobs /></Suspense>} />
      <Route path="applications" element={<Suspense fallback={<PageLoader />}><AdminApplications /></Suspense>} />
      <Route path="revenue" element={<Suspense fallback={<PageLoader />}><Revenue /></Suspense>} />
      <Route path="support" element={<Suspense fallback={<PageLoader />}><Support /></Suspense>} />
      <Route path="health" element={<Suspense fallback={<PageLoader />}><Health /></Suspense>} />
      <Route path="db-space" element={<Suspense fallback={<PageLoader />}><DbSpace /></Suspense>} />
      <Route path="test-reports" element={<Suspense fallback={<PageLoader />}><TestReports /></Suspense>} />
      <Route path="blogs" element={<Suspense fallback={<PageLoader />}><AdminBlogs /></Suspense>} />
      <Route path="blogs/new" element={<Suspense fallback={<PageLoader />}><AdminBlogEditor /></Suspense>} />
      <Route path="blogs/:id/edit" element={<Suspense fallback={<PageLoader />}><AdminBlogEditor /></Suspense>} />
      <Route path="payments" element={<Suspense fallback={<PageLoader />}><AdminPayments /></Suspense>} />
      <Route path="settings" element={<Suspense fallback={<PageLoader />}><AdminSettings /></Suspense>} />
      <Route path="growth" element={<Suspense fallback={<PageLoader />}><AdminGrowth /></Suspense>} />
      <Route path="agency" element={<Suspense fallback={<PageLoader />}><AdminAgency /></Suspense>} />
      <Route path="ratings" element={<Suspense fallback={<PageLoader />}><AdminRatings /></Suspense>} />
      <Route path="follow-ups" element={<Suspense fallback={<PageLoader />}><AdminFollowUps /></Suspense>} />
      <Route path="suggestions" element={<Suspense fallback={<PageLoader />}><AdminSuggestions /></Suspense>} />
      <Route path="hr-contacts" element={<Suspense fallback={<PageLoader />}><AdminHrContacts /></Suspense>} />
      <Route path="checkouts" element={<Suspense fallback={<PageLoader />}><AdminCheckouts /></Suspense>} />
      <Route path="teams" element={<Suspense fallback={<PageLoader />}><AdminTeams /></Suspense>} />
      <Route path="teams/:id" element={<Suspense fallback={<PageLoader />}><AdminTeamDetail /></Suspense>} />
      <Route path="screening-questions" element={<Suspense fallback={<PageLoader />}><AdminScreeningQuestions /></Suspense>} />
    </Route>

    {/* Team dashboard (agencies) */}
    <Route
      path="/team"
      element={
        <TeamRoute>
          <Suspense fallback={<PageLoader />}>
            <TeamLayout />
          </Suspense>
        </TeamRoute>
      }
    >
      <Route index element={<Suspense fallback={<PageLoader />}><TeamOverview /></Suspense>} />
      <Route path="candidates" element={<Suspense fallback={<PageLoader />}><TeamCandidates /></Suspense>} />
      <Route path="candidates/:id" element={<Suspense fallback={<PageLoader />}><TeamCandidate /></Suspense>} />
      <Route path="add" element={<TeamAdd />} />
      <Route path="cvs" element={<Suspense fallback={<PageLoader />}><TeamCvs /></Suspense>} />
      <Route path="planner" element={<Navigate to="/team/settings#planner" replace />} />
      <Route path="members" element={<Suspense fallback={<PageLoader />}><TeamMembers /></Suspense>} />
      <Route path="campaigns" element={<Suspense fallback={<PageLoader />}><TeamCampaigns /></Suspense>} />
      <Route path="campaigns/new" element={<Suspense fallback={<PageLoader />}><TeamCampaignNew /></Suspense>} />
      <Route path="campaigns/:id" element={<Suspense fallback={<PageLoader />}><TeamCampaign /></Suspense>} />
      <Route path="settings" element={<Suspense fallback={<PageLoader />}><TeamSettings /></Suspense>} />
      <Route path="tickets" element={<Suspense fallback={<PageLoader />}><Tickets /></Suspense>} />
    </Route>

    {/* Catch-all */}
    <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </>,
);

type AppProps = {
  initialPathname?: string;
};

export default function App({ initialPathname }: AppProps) {
  const router = useMemo(() => {
    if (typeof window === 'undefined') {
      return createMemoryRouter(routes, { initialEntries: [initialPathname || '/'] });
    }
    return createBrowserRouter(routes);
  }, [initialPathname]);

  return (
    <AuthProvider>
      <RouterProvider router={router} />
      {/* toast() messages (sonner) across the site: ticket replies, saves, errors */}
      <Toaster theme="light" position="top-right" closeButton richColors />
    </AuthProvider>
  );
}
