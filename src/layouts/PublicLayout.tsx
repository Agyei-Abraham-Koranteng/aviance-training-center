import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X, ShieldCheck, Mail, MapPin, Clock, ArrowRight, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AvianceLogo } from '../components/AvianceLogo.tsx';
import { usePublicData } from '../context/PublicDataContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';

export const PublicLayout: React.FC = () => {
  const { data, isError, errorMessage, refetch } = usePublicData();
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const branding = data?.branding;

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const navItems = data?.navigation?.length
    ? data.navigation.filter((n) => n.isVisible).slice(0, 5)
    : [
        { id: 1, label: 'Home', path: '/', sortOrder: 1, isVisible: true, openInNewTab: false },
        { id: 2, label: 'About', path: '/about', sortOrder: 2, isVisible: true, openInNewTab: false },
        { id: 3, label: 'Programmes', path: '/programmes', sortOrder: 3, isVisible: true, openInNewTab: false },
        { id: 4, label: 'Facilities', path: '/facilities', sortOrder: 4, isVisible: true, openInNewTab: false },
        { id: 5, label: 'Contact', path: '/contact', sortOrder: 5, isVisible: true, openInNewTab: false },
      ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--aviance-bg)] text-[var(--aviance-navy)]">
      {data?.isPreviewMode && (
        <div className="bg-[var(--aviance-blue)] text-white text-xs py-2 px-4 text-center font-medium">
          CMS Preview Mode Active — Viewing draft and unpublished updates before public release.
        </div>
      )}
      {isError && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 text-xs py-2.5 px-4">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span>{errorMessage || 'Live training portal data is temporarily unavailable.'}</span>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-3 py-1 rounded-md bg-amber-900 text-white font-semibold hover:bg-amber-800 transition-colors"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Three-Zone Single-Row Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Mark */}
          <Link to="/" className="focus-visible:outline-2 focus-visible:outline-[var(--aviance-cyan)] rounded-md shrink-0">
            <AvianceLogo
              logoUrl={branding?.logoUrl}
              companyName={branding?.companyName || 'Aviance Ghana'}
              subtitle="Training Centre"
            />
          </Link>

          {/* Zone 2: Clean Single-Line Navigation */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600" aria-label="Primary Navigation">
            {navItems.map((item) => (
              <NavLink
                key={item.id}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                    isActive
                      ? 'text-[var(--aviance-blue)] border-[var(--aviance-cyan)] font-semibold'
                      : 'border-transparent hover:text-[var(--aviance-blue)] hover:border-[var(--aviance-sky)]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: Single Primary CTA + Mobile Toggle */}
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to={user ? '/portal' : '/portal-access'}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-[var(--aviance-blue)] hover:bg-[#1e3778] transition-colors whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(23,43,77,0.12)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aviance-cyan)]"
            >
              <span>{user ? 'Open Portal' : 'Portal Access'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--aviance-navy)] hover:bg-slate-100 transition-colors"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Out Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#172B4D]/50 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="relative w-80 max-w-[85vw] bg-white h-full z-10 flex flex-col shadow-2xl"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation Menu"
            >
              <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
                <AvianceLogo logoUrl={branding?.logoUrl} companyName={branding?.companyName || 'Aviance Ghana'} />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                  aria-label="Close navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-6">
                <div>
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Primary Navigation
                  </p>
                  <div className="space-y-1">
                    {navItems.map((item) => (
                      <Link
                        key={item.id}
                        to={item.path}
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center justify-between px-3 py-3 rounded-xl text-sm font-medium transition-colors ${
                          location.pathname === item.path
                            ? 'bg-[var(--aviance-bg)] text-[var(--aviance-blue)] font-semibold'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span>{item.label}</span>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </Link>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Training Resources
                  </p>
                  <div className="space-y-1">
                    {[
                      { label: 'About the Training Centre', to: '/training-centre' },
                      { label: 'Training Areas', to: '/training-areas' },
                      { label: 'News & Updates', to: '/news' },
                      { label: 'Training Gallery', to: '/gallery' },
                      { label: 'FAQs', to: '/faqs' },
                      { label: 'Verify Certificate', to: '/verify-certificate' },
                    ].map((sub) => (
                      <Link
                        key={sub.to}
                        to={sub.to}
                        onClick={() => setMobileOpen(false)}
                        className="block px-3 py-2.5 rounded-xl text-sm text-slate-600 hover:bg-slate-50 hover:text-[var(--aviance-blue)]"
                      >
                        {sub.label}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-slate-200 bg-[var(--aviance-bg)]">
                <Link
                  to={user ? '/portal' : '/portal-access'}
                  onClick={() => setMobileOpen(false)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-[var(--aviance-blue)] hover:bg-[#1e3778] transition-colors"
                >
                  <span>{user ? 'Open Staff Portal' : 'Staff Portal Access'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Corporate Footer */}
      <footer className="bg-[var(--aviance-navy)] text-slate-200 mt-16 sm:mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="space-y-4">
            <AvianceLogo
              logoUrl={branding?.logoUrl}
              companyName={branding?.companyName || 'Aviance Ghana'}
              subtitle="Training Centre"
              variant="light"
            />
            <p className="text-sm text-slate-300 leading-relaxed">
              {branding?.footerText ||
                'Aviance Ghana Limited — Providing safe, secure and competitive aircraft ground-handling and cargo services across Accra, Kumasi and Tamale since 1994.'}
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Training Centre</h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li><Link to="/about" className="hover:text-[#88D0E8] transition-colors">About Aviance Ghana</Link></li>
              <li><Link to="/training-centre" className="hover:text-[#88D0E8] transition-colors">About the Training Centre</Link></li>
              <li><Link to="/programmes" className="hover:text-[#88D0E8] transition-colors">Training Programmes</Link></li>
              <li><Link to="/training-areas" className="hover:text-[#88D0E8] transition-colors">Training Areas</Link></li>
              <li><Link to="/facilities" className="hover:text-[#88D0E8] transition-colors">Training Facilities</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Resources &amp; Verification</h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li><Link to="/news" className="hover:text-[#88D0E8] transition-colors">News &amp; Updates</Link></li>
              <li><Link to="/gallery" className="hover:text-[#88D0E8] transition-colors">Training Gallery</Link></li>
              <li><Link to="/faqs" className="hover:text-[#88D0E8] transition-colors">Frequently Asked Questions</Link></li>
              <li>
                <Link to="/verify-certificate" className="inline-flex items-center gap-1.5 hover:text-[#88D0E8] transition-colors">
                  <ShieldCheck className="w-4 h-4 text-[#80C040]" />
                  <span>Verify Certificate</span>
                </Link>
              </li>
              <li><Link to="/portal-access" className="hover:text-[#88D0E8] transition-colors">Staff Portal Access</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Contact Information</h3>
            <ul className="space-y-3 text-sm text-slate-300">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#00B0D8] shrink-0 mt-0.5" />
                <span>{branding?.contactInfo?.headOffice || 'Kotoka International Airport, Accra, Ghana'}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[#00B0D8] shrink-0 mt-0.5" />
                <span>{branding?.contactInfo?.trainingEmail || 'training@avianceghana.com'}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#00B0D8] shrink-0 mt-0.5" />
                <span>{branding?.contactInfo?.officeHours || 'Mon – Fri, 08:00 – 17:00 GMT'}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <p>© {new Date().getFullYear()} {branding?.companyName || 'Aviance Ghana Limited'}. All rights reserved.</p>
            <div className="flex items-center gap-6">
              <Link to="/privacy-policy" className="hover:text-white transition-colors">Privacy Policy</Link>
              <Link to="/terms-of-use" className="hover:text-white transition-colors">Terms of Use</Link>
              <Link to="/contact" className="hover:text-white transition-colors">Contact Us</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
