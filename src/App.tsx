/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';

import { AuthProvider, useAuth, UserRoleCode } from './context/AuthContext.tsx';
import { PublicDataProvider } from './context/PublicDataContext.tsx';
import { PublicLayout } from './layouts/PublicLayout.tsx';
import { PortalLayout } from './layouts/PortalLayout.tsx';
import { SkeletonBlock } from './components/ui/Primitives.tsx';

// Route-level code splitting for faster initial load
const HomePage = lazy(() => import('./pages/public/HomePage.tsx').then((m) => ({ default: m.HomePage })));
const ProgrammesPage = lazy(() => import('./pages/public/ProgrammesPage.tsx').then((m) => ({ default: m.ProgrammesPage })));
const ProgrammeDetailPage = lazy(() => import('./pages/public/ProgrammesPage.tsx').then((m) => ({ default: m.ProgrammeDetailPage })));
const FacilitiesPage = lazy(() => import('./pages/public/PublicInfoPages.tsx').then((m) => ({ default: m.FacilitiesPage })));
const FaqsPage = lazy(() => import('./pages/public/PublicInfoPages.tsx').then((m) => ({ default: m.FaqsPage })));
const GalleryPage = lazy(() => import('./pages/public/PublicInfoPages.tsx').then((m) => ({ default: m.GalleryPage })));
const NewsDetailPage = lazy(() => import('./pages/public/PublicInfoPages.tsx').then((m) => ({ default: m.NewsDetailPage })));
const NewsPage = lazy(() => import('./pages/public/PublicInfoPages.tsx').then((m) => ({ default: m.NewsPage })));
const PublicCmsPage = lazy(() => import('./pages/public/PublicInfoPages.tsx').then((m) => ({ default: m.PublicCmsPage })));
const TrainingAreasPage = lazy(() => import('./pages/public/PublicInfoPages.tsx').then((m) => ({ default: m.TrainingAreasPage })));
const ContactPage = lazy(() => import('./pages/public/ContactPage.tsx').then((m) => ({ default: m.ContactPage })));
const VerifyCertificatePage = lazy(() => import('./pages/public/VerifyCertificatePage.tsx').then((m) => ({ default: m.VerifyCertificatePage })));

const PortalAccessPage = lazy(() => import('./pages/auth/AuthPages.tsx').then((m) => ({ default: m.PortalAccessPage })));
const ActivateAccountPage = lazy(() => import('./pages/auth/AuthPages.tsx').then((m) => ({ default: m.ActivateAccountPage })));
const ForgotPasswordPage = lazy(() => import('./pages/auth/AuthPages.tsx').then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./pages/auth/AuthPages.tsx').then((m) => ({ default: m.ResetPasswordPage })));

const AccessDeniedPage = lazy(() => import('./pages/portal/SharedPortalPages.tsx').then((m) => ({ default: m.AccessDeniedPage })));
const NotFoundPage = lazy(() => import('./pages/portal/SharedPortalPages.tsx').then((m) => ({ default: m.NotFoundPage })));
const NotificationsAndPreferencesPage = lazy(() =>
  import('./pages/portal/NotificationsAndPreferencesPage.tsx').then((m) => ({
    default: m.NotificationsAndPreferencesPage,
  }))
);
const NotificationAdminPage = lazy(() =>
  import('./pages/portal/NotificationAdminPage.tsx').then((m) => ({
    default: m.NotificationAdminPage,
  }))
);
const ProfilePage = lazy(() => import('./pages/portal/SharedPortalPages.tsx').then((m) => ({ default: m.ProfilePage })));
const TrainingCalendarPage = lazy(() => import('./pages/portal/SharedPortalPages.tsx').then((m) => ({ default: m.TrainingCalendarPage })));

const StaffCertificatesPage = lazy(() => import('./pages/portal/StaffPortalPages.tsx').then((m) => ({ default: m.StaffCertificatesPage })));
const StaffCourseDetailPage = lazy(() => import('./pages/portal/StaffPortalPages.tsx').then((m) => ({ default: m.StaffCourseDetailPage })));
const StaffDashboard = lazy(() => import('./pages/portal/StaffPortalPages.tsx').then((m) => ({ default: m.StaffDashboard })));
const StaffMaterialsPage = lazy(() => import('./pages/portal/StaffPortalPages.tsx').then((m) => ({ default: m.StaffMaterialsPage })));
const StaffMyCoursesPage = lazy(() => import('./pages/portal/StaffPortalPages.tsx').then((m) => ({ default: m.StaffMyCoursesPage })));
const StaffPassportPage = lazy(() => import('./pages/portal/StaffPortalPages.tsx').then((m) => ({ default: m.StaffPassportPage })));
const StaffResultsPage = lazy(() => import('./pages/portal/StaffPortalPages.tsx').then((m) => ({ default: m.StaffResultsPage })));

const TrainerDashboard = lazy(() => import('./pages/portal/TrainerPortalPages.tsx').then((m) => ({ default: m.TrainerDashboard })));
const TrainerCourseWorkspacePage = lazy(() => import('./pages/portal/TrainerPortalPages.tsx').then((m) => ({ default: m.TrainerCourseWorkspacePage })));

const AdminDashboard = lazy(() => import('./pages/portal/AdminOperationsPages.tsx').then((m) => ({ default: m.AdminDashboard })));
const CertificatesAdminPage = lazy(() => import('./pages/portal/AdminOperationsPages.tsx').then((m) => ({ default: m.CertificatesAdminPage })));
const CoursesAndVenuesPage = lazy(() => import('./pages/portal/AdminOperationsPages.tsx').then((m) => ({ default: m.CoursesAndVenuesPage })));
const EnrolmentsPage = lazy(() => import('./pages/portal/AdminOperationsPages.tsx').then((m) => ({ default: m.EnrolmentsPage })));
const PermissionsPage = lazy(() => import('./pages/portal/AdminOperationsPages.tsx').then((m) => ({ default: m.PermissionsPage })));
const TrainingCostsPage = lazy(() => import('./pages/portal/AdminOperationsPages.tsx').then((m) => ({ default: m.TrainingCostsPage })));
const UsersAndStaffPage = lazy(() => import('./pages/portal/AdminOperationsPages.tsx').then((m) => ({ default: m.UsersAndStaffPage })));

const AuditLogsPage = lazy(() => import('./pages/portal/SuperAdminCmsAndGovernance.tsx').then((m) => ({ default: m.AuditLogsPage })));
const EnquiriesPage = lazy(() => import('./pages/portal/SuperAdminCmsAndGovernance.tsx').then((m) => ({ default: m.EnquiriesPage })));
const AdminCmsConsolePage = lazy(() => import('./pages/portal/SuperAdminCmsAndGovernance.tsx').then((m) => ({ default: m.PublicCmsPage })));
const ReportsAndAnalyticsPage = lazy(() => import('./pages/portal/SuperAdminCmsAndGovernance.tsx').then((m) => ({ default: m.ReportsAndAnalyticsPage })));
const SettingsAndBrandingPage = lazy(() => import('./pages/portal/SuperAdminCmsAndGovernance.tsx').then((m) => ({ default: m.SettingsAndBrandingPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const RouteFallback: React.FC = () => (
  <div className="max-w-7xl mx-auto p-6 space-y-4">
    <SkeletonBlock className="h-10 w-64" />
    <SkeletonBlock className="h-64 w-full" />
  </div>
);

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    let message = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(message);
      if (parsed?.error) {
        message = `Database access issue (${parsed.operationType || 'read'}): ${parsed.error}`;
      }
    } catch {
      // plain error message
    }
    return { hasError: true, message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F5F8FC] p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h1 className="text-lg font-bold text-[#172B4D]">Unable to complete request</h1>
            <p className="text-xs text-slate-600 leading-relaxed break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-[#284898] text-white text-xs font-semibold hover:opacity-90"
            >
              Reload Portal
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const RequireAuthGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, authReady } = useAuth();
  const location = useLocation();
  if (!authReady) return <RouteFallback />;
  if (!user) {
    const target = `${location.pathname}${location.search}`;
    return <Navigate to={`/portal-access?redirect=${encodeURIComponent(target)}`} replace />;
  }
  return <>{children}</>;
};

const RequireRoleGuard: React.FC<{ roles: UserRoleCode[]; children: React.ReactNode }> = ({ roles, children }) => {
  const { user, authReady } = useAuth();
  const location = useLocation();
  if (!authReady) return <RouteFallback />;
  if (!user) {
    const target = `${location.pathname}${location.search}`;
    return <Navigate to={`/portal-access?redirect=${encodeURIComponent(target)}`} replace />;
  }
  if (!roles.includes(user.role)) return <AccessDeniedPage />;
  return <>{children}</>;
};

const RoleDashboardRouter: React.FC = () => {
  const { user } = useAuth();
  if (!user) return null;
  if (user.role === 'SUPER_ADMIN' || user.role === 'TRAINING_ADMIN') return <AdminDashboard />;
  if (user.role === 'TRAINER') return <TrainerDashboard />;
  if (user.role === 'MANAGEMENT') return <ReportsAndAnalyticsPage />;
  return <StaffDashboard />;
};

function extractActivateParamsFromHash(hash: string): { code: string | null; redirect: string | null } {
  if (!hash) return { code: null, redirect: null };
  const normalized = hash.startsWith('#') ? hash.slice(1) : hash;
  const queryIdx = normalized.indexOf('?');
  if (queryIdx !== -1) {
    const hashParams = new URLSearchParams(normalized.slice(queryIdx));
    const code = hashParams.get('activate') || hashParams.get('code') || hashParams.get('token');
    const redirect = hashParams.get('redirect');
    if (code) return { code, redirect };
  }
  const pathMatch = normalized.match(/^\/?activate\/([A-Za-z0-9-]{6,32})\/?$/i);
  if (pathMatch?.[1]) {
    return { code: pathMatch[1], redirect: null };
  }
  return { code: null, redirect: null };
}

const RootEntryHandler: React.FC = () => {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const hashExtract = extractActivateParamsFromHash(location.hash);
  const activateCode = params.get('activate') || params.get('code') || params.get('token') || hashExtract.code;
  if (activateCode) {
    const redirect = params.get('redirect') || hashExtract.redirect;
    const qs = new URLSearchParams({ code: activateCode });
    if (redirect) qs.set('redirect', redirect);
    return <Navigate to={`/activate?${qs.toString()}`} replace />;
  }
  const portalTarget = params.get('portal');
  if (portalTarget && portalTarget.startsWith('/portal')) {
    return <Navigate to={portalTarget} replace />;
  }
  return <HomePage />;
};

const PreserveSearchNavigate: React.FC<{ to: string }> = ({ to }) => {
  const location = useLocation();
  return <Navigate to={`${to}${location.search}${location.hash}`} replace />;
};

const NotFoundOrActivateHandler: React.FC = () => {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const activateCode = params.get('activate') || params.get('code') || params.get('token');
  if (activateCode) {
    const qs = new URLSearchParams({ code: activateCode });
    const redirect = params.get('redirect');
    if (redirect) qs.set('redirect', redirect);
    return <Navigate to={`/activate?${qs.toString()}`} replace />;
  }
  return <NotFoundPage />;
};

export default function App() {
  return (
    <AppErrorBoundary>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <BrowserRouter>
              <PublicDataProvider>
                <Toaster position="top-right" richColors />
                <Suspense fallback={<RouteFallback />}>
                <Routes>
                  {/* Public Website (Default Entry Point) */}
                  <Route element={<PublicLayout />}>
                    <Route path="/" element={<RootEntryHandler />} />
                    <Route path="/about" element={<PublicCmsPage slugOverride="about" />} />
                    <Route path="/training-centre" element={<PublicCmsPage slugOverride="training-centre" />} />
                    <Route path="/training-areas" element={<TrainingAreasPage />} />
                    <Route path="/programmes" element={<ProgrammesPage />} />
                    <Route path="/programmes/:slug" element={<ProgrammeDetailPage />} />
                    <Route path="/facilities" element={<FacilitiesPage />} />
                    <Route path="/news" element={<NewsPage />} />
                    <Route path="/news/:slug" element={<NewsDetailPage />} />
                    <Route path="/gallery" element={<GalleryPage />} />
                    <Route path="/faqs" element={<FaqsPage />} />
                    <Route path="/contact" element={<ContactPage />} />
                    <Route path="/verify-certificate" element={<VerifyCertificatePage />} />
                    <Route path="/privacy-policy" element={<PublicCmsPage slugOverride="privacy-policy" />} />
                    <Route path="/terms-of-use" element={<PublicCmsPage slugOverride="terms-of-use" />} />
                    <Route path="/page/:slug" element={<PublicCmsPage />} />
                  </Route>

                  {/* Authentication Routes (No public self-registration) */}
                  <Route path="/portal-access" element={<PortalAccessPage />} />
                  <Route path="/activate" element={<ActivateAccountPage />} />
                  <Route path="/activate/:codeParam" element={<ActivateAccountPage />} />
                  <Route path="/activate/*" element={<ActivateAccountPage />} />
                  <Route path="/portal/activate" element={<PreserveSearchNavigate to="/activate" />} />
                  <Route path="/portal/activate/*" element={<PreserveSearchNavigate to="/activate" />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />

                  {/* Private Authenticated Training Management Portal */}
                  <Route
                    path="/portal"
                    element={
                      <RequireAuthGuard>
                        <PortalLayout />
                      </RequireAuthGuard>
                    }
                  >
                    <Route index element={<RoleDashboardRouter />} />
                    <Route path="calendar" element={<TrainingCalendarPage />} />
                    <Route path="notifications" element={<NotificationsAndPreferencesPage defaultTab="inbox" />} />
                    <Route path="preferences" element={<NotificationsAndPreferencesPage defaultTab="preferences" />} />
                    <Route path="profile" element={<ProfilePage />} />

                    {/* Staff / Trainee Workspace */}
                    <Route path="my-courses" element={<StaffMyCoursesPage />} />
                    <Route path="courses/:assignmentId" element={<StaffCourseDetailPage />} />
                    <Route path="materials" element={<StaffMaterialsPage />} />
                    <Route path="results" element={<StaffResultsPage />} />
                    <Route path="passport" element={<StaffPassportPage />} />
                    <Route
                      path="certificates"
                      element={
                        <RequireRoleGuard roles={['STAFF', 'SUPER_ADMIN', 'TRAINING_ADMIN']}>
                          <CertificatesSwitch />
                        </RequireRoleGuard>
                      }
                    />

                    {/* Trainer Workspace */}
                    <Route
                      path="trainer-courses"
                      element={
                        <RequireRoleGuard roles={['TRAINER', 'SUPER_ADMIN', 'TRAINING_ADMIN']}>
                          <TrainerDashboard />
                        </RequireRoleGuard>
                      }
                    />
                    <Route
                      path="trainer-courses/:courseId"
                      element={
                        <RequireRoleGuard roles={['TRAINER', 'SUPER_ADMIN', 'TRAINING_ADMIN']}>
                          <TrainerCourseWorkspacePage />
                        </RequireRoleGuard>
                      }
                    />

                    {/* Training Admin & Super Admin Operations */}
                    <Route
                      path="users"
                      element={
                        <RequireRoleGuard roles={['SUPER_ADMIN', 'TRAINING_ADMIN']}>
                          <UsersAndStaffPage />
                        </RequireRoleGuard>
                      }
                    />
                    <Route
                      path="courses"
                      element={
                        <RequireRoleGuard roles={['SUPER_ADMIN', 'TRAINING_ADMIN']}>
                          <CoursesAndVenuesPage />
                        </RequireRoleGuard>
                      }
                    />
                    <Route
                      path="enrolments"
                      element={
                        <RequireRoleGuard roles={['SUPER_ADMIN', 'TRAINING_ADMIN']}>
                          <EnrolmentsPage />
                        </RequireRoleGuard>
                      }
                    />
                    <Route
                      path="enquiries"
                      element={
                        <RequireRoleGuard roles={['SUPER_ADMIN', 'TRAINING_ADMIN']}>
                          <EnquiriesPage />
                        </RequireRoleGuard>
                      }
                    />
                    <Route
                      path="notification-admin"
                      element={
                        <RequireRoleGuard roles={['SUPER_ADMIN', 'TRAINING_ADMIN']}>
                          <NotificationAdminPage />
                        </RequireRoleGuard>
                      }
                    />
                    <Route
                      path="costs"
                      element={
                        <RequireRoleGuard roles={['SUPER_ADMIN', 'TRAINING_ADMIN', 'MANAGEMENT']}>
                          <TrainingCostsPage />
                        </RequireRoleGuard>
                      }
                    />
                    <Route
                      path="reports"
                      element={
                        <RequireRoleGuard roles={['SUPER_ADMIN', 'TRAINING_ADMIN', 'MANAGEMENT']}>
                          <ReportsAndAnalyticsPage />
                        </RequireRoleGuard>
                      }
                    />

                    {/* Super Admin Governance & CMS */}
                    <Route
                      path="permissions"
                      element={
                        <RequireRoleGuard roles={['SUPER_ADMIN']}>
                          <PermissionsPage />
                        </RequireRoleGuard>
                      }
                    />
                    <Route
                      path="cms"
                      element={
                        <RequireRoleGuard roles={['SUPER_ADMIN']}>
                          <AdminCmsConsolePage />
                        </RequireRoleGuard>
                      }
                    />
                    <Route
                      path="audit-logs"
                      element={
                        <RequireRoleGuard roles={['SUPER_ADMIN']}>
                          <AuditLogsPage />
                        </RequireRoleGuard>
                      }
                    />
                    <Route
                      path="settings"
                      element={
                        <RequireRoleGuard roles={['SUPER_ADMIN']}>
                          <SettingsAndBrandingPage />
                        </RequireRoleGuard>
                      }
                    />
                  </Route>

                  <Route path="*" element={<NotFoundOrActivateHandler />} />
                </Routes>
              </Suspense>
            </PublicDataProvider>
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </MotionConfig>
    </AppErrorBoundary>
  );
}

const CertificatesSwitch: React.FC = () => {
  const { user } = useAuth();
  if (user?.role === 'STAFF') return <StaffCertificatesPage />;
  return <CertificatesAdminPage />;
};
