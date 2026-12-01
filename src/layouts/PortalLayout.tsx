import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Users,
  Shield,
  BookOpen,
  UserPlus,
  Calendar,
  Award,
  Wallet,
  Globe,
  MessageSquare,
  BarChart3,
  FileText,
  Settings,
  Bell,
  User,
  LogOut,
  Search,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  ClipboardCheck,
  FolderOpen,
  CreditCard,
  ExternalLink,
  Clock,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AvianceLogo } from '../components/AvianceLogo.tsx';
import { useAuth, UserRoleCode } from '../context/AuthContext.tsx';
import { usePublicData } from '../context/PublicDataContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { Button, ModalDialog, Tooltip, UserAvatar } from '../components/ui/Primitives.tsx';
import { NotificationCenterDrawer } from '../components/notifications/NotificationCenterDrawer.tsx';
import { PushOnboardingBanner } from '../components/notifications/PushOnboardingBanner.tsx';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  end?: boolean;
}

interface NavGroup {
  group: string;
  items: NavItem[];
}

function getNavigationGroupsForRole(role: UserRoleCode): NavGroup[] {
  switch (role) {
    case 'SUPER_ADMIN':
      return [
        {
          group: 'Command Centre',
          items: [
            { label: 'System Dashboard', to: '/portal', icon: <LayoutDashboard className="w-4 h-4" />, end: true },
            { label: 'Reports & Analytics', to: '/portal/reports', icon: <BarChart3 className="w-4 h-4" /> },
            { label: 'Training Calendar', to: '/portal/calendar', icon: <Calendar className="w-4 h-4" /> },
          ],
        },
        {
          group: 'Training Operations',
          items: [
            { label: 'Users & Roles', to: '/portal/users', icon: <Users className="w-4 h-4" /> },
            { label: 'Courses & Venues', to: '/portal/courses', icon: <BookOpen className="w-4 h-4" /> },
            { label: 'Enrolments', to: '/portal/enrolments', icon: <UserPlus className="w-4 h-4" /> },
            { label: 'Certificates', to: '/portal/certificates', icon: <Award className="w-4 h-4" /> },
            { label: 'Training Costs', to: '/portal/costs', icon: <Wallet className="w-4 h-4" /> },
          ],
        },
        {
          group: 'CMS & Governance',
          items: [
            { label: 'Public Website CMS', to: '/portal/cms', icon: <Globe className="w-4 h-4" /> },
            { label: 'Enquiries', to: '/portal/enquiries', icon: <MessageSquare className="w-4 h-4" /> },
            { label: 'Notification Control', to: '/portal/notification-admin', icon: <Bell className="w-4 h-4" /> },
            { label: 'Alert Preferences', to: '/portal/preferences', icon: <Settings className="w-4 h-4" /> },
            { label: 'Permissions', to: '/portal/permissions', icon: <Shield className="w-4 h-4" /> },
            { label: 'Audit Logs', to: '/portal/audit-logs', icon: <FileText className="w-4 h-4" /> },
            { label: 'Settings & Branding', to: '/portal/settings', icon: <Settings className="w-4 h-4" /> },
          ],
        },
      ];
    case 'TRAINING_ADMIN':
      return [
        {
          group: 'Administration',
          items: [
            { label: 'Dashboard', to: '/portal', icon: <LayoutDashboard className="w-4 h-4" />, end: true },
            { label: 'Training Calendar', to: '/portal/calendar', icon: <Calendar className="w-4 h-4" /> },
            { label: 'Reports', to: '/portal/reports', icon: <BarChart3 className="w-4 h-4" /> },
          ],
        },
        {
          group: 'Operations',
          items: [
            { label: 'Staff & Trainers', to: '/portal/users', icon: <Users className="w-4 h-4" /> },
            { label: 'Courses & Venues', to: '/portal/courses', icon: <BookOpen className="w-4 h-4" /> },
            { label: 'Course Enrolments', to: '/portal/enrolments', icon: <UserPlus className="w-4 h-4" /> },
            { label: 'Certificates', to: '/portal/certificates', icon: <Award className="w-4 h-4" /> },
            { label: 'Training Costs', to: '/portal/costs', icon: <Wallet className="w-4 h-4" /> },
            { label: 'Enquiries', to: '/portal/enquiries', icon: <MessageSquare className="w-4 h-4" /> },
            { label: 'Notification Control', to: '/portal/notification-admin', icon: <Bell className="w-4 h-4" /> },
            { label: 'Alert Preferences', to: '/portal/preferences', icon: <Settings className="w-4 h-4" /> },
          ],
        },
      ];
    case 'TRAINER':
      return [
        {
          group: 'Instructional Workspace',
          items: [
            { label: 'Trainer Dashboard', to: '/portal', icon: <LayoutDashboard className="w-4 h-4" />, end: true },
            { label: 'My Assigned Courses', to: '/portal/trainer-courses', icon: <BookOpen className="w-4 h-4" /> },
            { label: 'Training Calendar', to: '/portal/calendar', icon: <Calendar className="w-4 h-4" /> },
          ],
        },
        {
          group: 'Personal',
          items: [
            { label: 'Notifications', to: '/portal/notifications', icon: <Bell className="w-4 h-4" /> },
            { label: 'Alert Preferences', to: '/portal/preferences', icon: <Settings className="w-4 h-4" /> },
            { label: 'My Profile', to: '/portal/profile', icon: <User className="w-4 h-4" /> },
          ],
        },
      ];
    case 'MANAGEMENT':
      return [
        {
          group: 'Executive Intelligence',
          items: [
            { label: 'Executive Dashboard', to: '/portal', icon: <LayoutDashboard className="w-4 h-4" />, end: true },
            { label: 'Training Analytics', to: '/portal/reports', icon: <BarChart3 className="w-4 h-4" /> },
            { label: 'Training Costs', to: '/portal/costs', icon: <Wallet className="w-4 h-4" /> },
            { label: 'Training Calendar', to: '/portal/calendar', icon: <Calendar className="w-4 h-4" /> },
          ],
        },
        {
          group: 'Personal',
          items: [
            { label: 'Notifications', to: '/portal/notifications', icon: <Bell className="w-4 h-4" /> },
            { label: 'Alert Preferences', to: '/portal/preferences', icon: <Settings className="w-4 h-4" /> },
            { label: 'My Profile', to: '/portal/profile', icon: <User className="w-4 h-4" /> },
          ],
        },
      ];
    case 'STAFF':
    default:
      return [
        {
          group: 'Learning Hub',
          items: [
            { label: 'Dashboard', to: '/portal', icon: <LayoutDashboard className="w-4 h-4" />, end: true },
            { label: 'My Courses', to: '/portal/my-courses', icon: <BookOpen className="w-4 h-4" /> },
            { label: 'Training Calendar', to: '/portal/calendar', icon: <Calendar className="w-4 h-4" /> },
            { label: 'Learning Materials', to: '/portal/materials', icon: <FolderOpen className="w-4 h-4" /> },
          ],
        },
        {
          group: 'Credentials & Records',
          items: [
            { label: 'Results', to: '/portal/results', icon: <ClipboardCheck className="w-4 h-4" /> },
            { label: 'Certificates', to: '/portal/certificates', icon: <Award className="w-4 h-4" /> },
            { label: 'Training Passport', to: '/portal/passport', icon: <CreditCard className="w-4 h-4" /> },
          ],
        },
        {
          group: 'Account',
          items: [
            { label: 'Notifications', to: '/portal/notifications', icon: <Bell className="w-4 h-4" /> },
            { label: 'Alert Preferences', to: '/portal/preferences', icon: <Settings className="w-4 h-4" /> },
            { label: 'My Profile', to: '/portal/profile', icon: <User className="w-4 h-4" /> },
          ],
        },
      ];
  }
}

export const PortalLayout: React.FC = () => {
  const { user, logout, showTimeoutWarning, extendSession, unreadNotifications } = useAuth();
  const { data: pubData } = usePublicData();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const navGroups = user ? getNavigationGroupsForRole(user.role) : [];

  const { data: searchResults } = useQuery<{ courses: any[]; staff: any[] }>({
    queryKey: ['portal-search', searchQuery],
    queryFn: () => apiFetch(`/api/search?q=${encodeURIComponent(searchQuery)}`),
    enabled: Boolean(user && searchOpen && searchQuery.trim().length >= 2),
  });

  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setMobileOpen(false);
        setNotifOpen(false);
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!user) return null;

  const roleLabel: Record<UserRoleCode, string> = {
    SUPER_ADMIN: 'Super Administrator',
    TRAINING_ADMIN: 'Training Administrator',
    TRAINER: 'Trainer / Instructor',
    STAFF: 'Staff / Trainee',
    MANAGEMENT: 'Executive Management',
  };

  const breadcrumbs = location.pathname
    .split('/')
    .filter(Boolean)
    .map((seg) => seg.replace(/-/g, ' '));

  return (
    <div className="min-h-screen flex bg-[var(--aviance-bg)] text-[var(--aviance-navy)]">
      {/* Desktop Collapsible Sidebar (lg+) */}
      <motion.aside
        animate={{ width: collapsed ? 78 : 268 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="hidden lg:flex flex-col bg-[#172B4D] text-slate-200 shrink-0 border-r border-[#233b66] sticky top-0 h-screen no-print z-30"
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          <Link to="/portal" className="truncate flex items-center">
            <AvianceLogo
              logoUrl={pubData?.branding?.logoUrl}
              companyName="Aviance Aero"
              subtitle="Training Portal"
              variant="light"
              collapsed={collapsed}
            />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition-colors ml-auto"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Role Context Strip */}
        {!collapsed && (
          <div className="px-4 py-3 border-b border-white/10 bg-white/[0.03]">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#88D0E8]">Active Workspace</p>
            <p className="text-xs font-semibold text-white mt-0.5 truncate">{roleLabel[user.role]}</p>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5" aria-label="Portal Navigation">
          {navGroups.map((grp) => (
            <div key={grp.group} className="space-y-1">
              {!collapsed && (
                <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  {grp.group}
                </p>
              )}
              {grp.items.map((item) => {
                const link = (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        collapsed ? 'justify-center' : ''
                      } ${
                        isActive
                          ? 'bg-[var(--aviance-blue)] text-white shadow-[inset_3px_0_0_#00B0D8]'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`
                    }
                  >
                    <span className="shrink-0">{item.icon}</span>
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );

                return collapsed ? (
                  <Tooltip key={item.to} content={item.label}>
                    <div className="w-full">{link}</div>
                  </Tooltip>
                ) : (
                  link
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-1">
          <Link
            to="/"
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Public Website</span>}
          </Link>
        </div>
      </motion.aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Portal Header */}
        <header className="h-14 sm:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--aviance-navy)] hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500 capitalize truncate">
              {breadcrumbs.map((b, idx) => (
                <React.Fragment key={`${b}-${idx}`}>
                  {idx > 0 && <span aria-hidden="true" className="text-slate-300">/</span>}
                  <span className={idx === breadcrumbs.length - 1 ? 'text-[var(--aviance-navy)] font-semibold truncate' : 'truncate'}>
                    {b}
                  </span>
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Search button */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center gap-2 h-9 sm:h-9 px-2.5 sm:px-3 rounded-lg border border-slate-200 bg-[var(--aviance-bg)] text-xs text-slate-600 hover:border-[var(--aviance-cyan)] transition-colors cursor-pointer"
              aria-label="Quick Search"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Quick Search</span>
              <kbd className="hidden md:inline font-mono text-[10px] px-1.5 py-0.5 bg-white border border-slate-200 rounded">
                Ctrl K
              </kbd>
            </button>

            {/* Notifications Bell Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setNotifOpen((v) => !v);
                }}
                className="relative h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[var(--aviance-navy)] cursor-pointer"
                aria-label="Open Notification Centre"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--aviance-cyan)] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadNotifications > 99 ? '99+' : unreadNotifications}
                  </span>
                )}
              </button>
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setProfileMenuOpen((v) => !v);
                }}
                className="flex items-center gap-2.5 pl-1.5 pr-2.5 sm:pr-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-left cursor-pointer"
              >
                <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="xs" />
                <div className="hidden md:block leading-tight">
                  <p className="text-xs font-semibold text-[var(--aviance-navy)] truncate max-w-[140px]">{user.fullName}</p>
                  <p className="text-[11px] text-slate-500">{roleLabel[user.role]}</p>
                </div>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 py-1.5">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
                    <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--aviance-navy)] truncate">{user.fullName}</p>
                      <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                    </div>
                  </div>
                  <Link
                    to="/portal/profile"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>My Profile</span>
                  </Link>
                  <Link
                    to="/portal/notifications"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Notifications</span>
                  </Link>
                  <Link
                    to="/portal/preferences"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Alert Preferences</span>
                  </Link>
                  <Link
                    to="/"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Public Website</span>
                  </Link>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={async () => {
                      setProfileMenuOpen(false);
                      await logout();
                      navigate('/portal-access');
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 text-left cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Responsive Viewport Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1640px] w-full mx-auto">
          <PushOnboardingBanner />
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16 }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      {/* Real-time Notification Drawer */}
      <NotificationCenterDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />

      {/* Tablet & Mobile Slide-Out Sidebar Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#172B4D]/50 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="relative w-80 max-w-[85vw] bg-[#172B4D] text-white h-full flex flex-col z-10 shadow-2xl"
              role="dialog"
              aria-modal="true"
              aria-label="Portal Navigation"
            >
              <div className="h-14 px-4 flex items-center justify-between border-b border-white/10">
                <AvianceLogo
                  logoUrl={pubData?.branding?.logoUrl}
                  companyName="Aviance Aero"
                  subtitle="Training Portal"
                  variant="light"
                />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="p-2 rounded-lg text-slate-300 hover:bg-white/10"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-4 py-3 border-b border-white/10 bg-white/[0.04] flex items-center gap-3">
                <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="sm" className="border-white/20" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{user.fullName}</p>
                  <p className="text-[11px] text-[#88D0E8]">{roleLabel[user.role]}</p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-5">
                {navGroups.map((grp) => (
                  <div key={grp.group} className="space-y-1">
                    <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {grp.group}
                    </p>
                    {grp.items.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium min-h-[44px] ${
                            isActive ? 'bg-[var(--aviance-blue)] text-white shadow-[inset_3px_0_0_#00B0D8]' : 'text-slate-300 hover:bg-white/10'
                          }`
                        }
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </NavLink>
                    ))}
                  </div>
                ))}
              </div>

              <div className="p-3 border-t border-white/10 space-y-1">
                <Link
                  to="/"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/10"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Public Website</span>
                </Link>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Ctrl+K Quick Search Modal */}
      <ModalDialog open={searchOpen} onClose={() => setSearchOpen(false)} title="Quick Portal Search" subtitle="Search courses and staff records">
        <input
          autoFocus
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Type course title, code, or staff name..."
          className="w-full h-11 px-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[var(--aviance-cyan)]"
        />
        <div className="mt-4 space-y-4">
          {searchResults?.courses && searchResults.courses.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-500 mb-2">Courses</p>
              <div className="space-y-1">
                {searchResults.courses.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      setSearchOpen(false);
                      navigate(user.role === 'STAFF' ? '/portal/my-courses' : '/portal/courses');
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[var(--aviance-bg)] text-sm flex items-center justify-between"
                  >
                    <span className="font-medium text-[var(--aviance-navy)]">{c.title}</span>
                    <span className="font-mono text-xs text-slate-500">{c.code}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {searchResults?.staff && searchResults.staff.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-500 mb-2">Staff Directory</p>
              <div className="space-y-1">
                {searchResults.staff.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      setSearchOpen(false);
                      navigate('/portal/users');
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[var(--aviance-bg)] text-sm flex items-center justify-between"
                  >
                    <span className="font-medium text-[var(--aviance-navy)]">{s.fullName}</span>
                    <span className="text-xs text-slate-500">{s.employeeCode} · {s.station}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {searchQuery.trim().length >= 2 && !searchResults?.courses?.length && !searchResults?.staff?.length && (
            <p className="text-xs text-slate-500 text-center py-4">No matching records found.</p>
          )}
        </div>
      </ModalDialog>

      {/* Session Timeout Warning */}
      <ModalDialog open={showTimeoutWarning} onClose={extendSession} title="Session Timeout Warning" maxWidthClass="max-w-md">
        <div className="flex items-start gap-3">
          <Clock className="w-5 h-5 text-[var(--aviance-blue)] shrink-0 mt-0.5" />
          <p className="text-sm text-slate-600 leading-relaxed">
            Your Aviance Portal session is about to expire due to inactivity. Choose Continue Session to remain signed in.
          </p>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" onClick={logout}>Sign Out</Button>
          <Button onClick={extendSession}>Continue Session</Button>
        </div>
      </ModalDialog>
    </div>
  );
};
