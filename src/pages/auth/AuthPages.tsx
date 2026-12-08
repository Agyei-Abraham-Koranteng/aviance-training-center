import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, KeyRound, MapPin, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'motion/react';
import { AvianceLogo } from '../../components/AvianceLogo.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { usePublicData } from '../../context/PublicDataContext.tsx';
import { auth, supabase } from '../../lib/supabaseAdapter.ts';
import { apiFetch } from '../../lib/api.ts';
import { Button, Card, Input } from '../../components/ui/Primitives.tsx';

const AuthSplitBrandPanel: React.FC<{ logoUrl?: string | null; companyName?: string }> = ({
  logoUrl,
  companyName = 'Aviance Ghana',
}) => (
  <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative bg-[#172B4D] text-white overflow-hidden flex-col justify-between p-12 xl:p-16">
    <div className="absolute inset-0">
      <img
        src="/src/assets/images/hero_aviation_ground_handling_1795820250481.jpg"
        alt="Aviance Ghana ground handling operations"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover opacity-35"
      />
      <div className="absolute inset-0 bg-gradient-to-br from-[#172B4D]/95 via-[#172B4D]/85 to-[#284898]/75" />
    </div>

    <div className="relative z-10">
      <Link to="/" className="inline-block">
        <AvianceLogo logoUrl={logoUrl} companyName={companyName} subtitle="Training & Development" variant="light" />
      </Link>
    </div>

    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="relative z-10 max-w-xl space-y-6"
    >
      <p className="text-xs font-semibold uppercase tracking-widest text-[#88D0E8]">
        Aviance Aero · Enterprise Learning Portal
      </p>
      <h2 className="text-3xl xl:text-4xl font-bold font-display leading-[1.15] tracking-tight [text-wrap:balance]">
        Developing People. Strengthening Aviation.
      </h2>
      <p className="text-sm xl:text-base text-slate-200 leading-relaxed">
        Centralized aviation training governance, session scheduling, competency verification, and official employee training records across Ghana’s primary airports.
      </p>

      <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/15 text-xs">
        <div className="flex items-start gap-2.5">
          <MapPin className="w-4 h-4 text-[#00B0D8] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-white">Operational Stations</p>
            <p className="text-slate-300 mt-0.5">Accra · Kumasi · Tamale</p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-[#80C040] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-white">Controlled Access</p>
            <p className="text-slate-300 mt-0.5">Role-governed staff &amp; instructor workspace</p>
          </div>
        </div>
      </div>
    </motion.div>

    <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
      <span>Aviance Ghana Limited · Established 1994</span>
      <span>Africa/Accra (GMT)</span>
    </div>
  </div>
);

function getSafeRedirectTarget(rawRedirect: string | null): string {
  const candidate = String(rawRedirect || '').trim();
  if (!candidate || candidate.startsWith('//') || candidate.includes('\\')) return '/portal';
  if (candidate === '/portal' || candidate.startsWith('/portal/')) return candidate;
  if (candidate.startsWith('/portal?')) return candidate;
  return '/portal';
}

function formatActivationCodeDisplay(raw: string): string {
  const cleaned = raw.trim().replace(/^["']|["']$/g, '').toUpperCase();
  if (!cleaned) return '';
  const alnum = cleaned.replace(/[^A-Z0-9]/g, '');
  if (alnum.length === 8) {
    return `${alnum.slice(0, 4)}-${alnum.slice(4, 8)}`;
  }
  return cleaned;
}

function extractActivationCodeFromLocation(
  params: URLSearchParams,
  codeParam?: string,
  hash?: string
): string {
  const fromParams = params.get('code') || params.get('activate') || params.get('token');
  if (fromParams && fromParams.trim()) {
    return formatActivationCodeDisplay(fromParams);
  }

  if (typeof window !== 'undefined' && window.location.search) {
    const winParams = new URLSearchParams(window.location.search);
    const fromWindow = winParams.get('code') || winParams.get('activate') || winParams.get('token');
    if (fromWindow && fromWindow.trim()) {
      return formatActivationCodeDisplay(fromWindow);
    }
  }

  if (codeParam && codeParam.trim() && !['activate', 'index.html'].includes(codeParam.trim().toLowerCase())) {
    return formatActivationCodeDisplay(decodeURIComponent(codeParam));
  }

  if (hash && hash.includes('?')) {
    const hashQuery = hash.slice(hash.indexOf('?'));
    const hashParams = new URLSearchParams(hashQuery);
    const fromHash = hashParams.get('code') || hashParams.get('activate') || hashParams.get('token');
    if (fromHash && fromHash.trim()) {
      return formatActivationCodeDisplay(fromHash);
    }
  }

  return '';
}

function formatAuthError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw) return fallback;
  if (raw.includes('auth/unauthorized-domain')) {
    const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    if (currentHost === '127.0.0.1') {
      return 'Unauthorized Domain (127.0.0.1): Firebase requires access via http://localhost:3000. Please change the URL in your browser address bar from 127.0.0.1 to localhost.';
    }
    return `Unauthorized Domain: "${currentHost}" is not listed in your Firebase project's Authorized Domains. Add "${currentHost}" under Firebase Console -> Authentication -> Settings -> Authorized domains.`;
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.error === 'string') {
      if (parsed.error.toLowerCase().includes('permission') && String(parsed.path || '').startsWith('invites')) {
        return 'Permission check failed while verifying your invitation. Ensure you signed in with the exact Google email address that received the invite.';
      }
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return raw;
}

export const PortalAccessPage: React.FC = () => {
  const { data: pubData } = usePublicData();
  const { user, authReady, loginWithGoogle, loading } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const redirectTarget = getSafeRedirectTarget(params.get('redirect'));

  useEffect(() => {
    if (authReady && user) {
      navigate(redirectTarget, { replace: true });
    }
  }, [authReady, user, navigate, redirectTarget]);

  const handleGoogleSignIn = async () => {
    setError(null);
    try {
      const signedInUser = await loginWithGoogle(redirectTarget);
      if (signedInUser) {
        toast.success('Signed in to Aviance Ghana Training Portal.');
        navigate(redirectTarget, { replace: true });
      }
    } catch (err: unknown) {
      const msg = formatAuthError(err, 'Google sign-in was unsuccessful.');
      setError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[var(--aviance-bg)]">
      <AuthSplitBrandPanel logoUrl={pubData?.branding?.logoUrl} companyName={pubData?.branding?.companyName || 'Aviance Ghana'} />

      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center py-10 px-4 sm:px-8 lg:px-12 xl:px-16">
        <div className="max-w-md w-full mx-auto space-y-6">
          <div className="lg:hidden text-center space-y-2">
            <Link to="/" className="inline-block">
              <AvianceLogo logoUrl={pubData?.branding?.logoUrl} companyName={pubData?.branding?.companyName || 'Aviance Ghana'} />
            </Link>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)]">Authorized Personnel</p>
            <h1 className="text-2xl sm:text-3xl font-bold font-display text-[var(--aviance-navy)] mt-1">
              Portal Sign In
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1.5">
              Sign in securely with your provisioned Google account. Public self-registration is disabled.
            </p>
          </div>

          <Card className="p-6 sm:p-8 space-y-5">
            {error && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium" role="alert">
                {error}
              </div>
            )}

            <div className="p-4 rounded-xl bg-[var(--aviance-bg)] border border-slate-200/80 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--aviance-navy)]">
                <ShieldCheck className="w-4 h-4 text-[var(--aviance-blue)]" />
                <span>Enterprise Google SSO Verification</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Select your provisioned Aviance Ghana or authorized work Google email to enter your role workspace.
              </p>
            </div>

            <Button type="button" onClick={handleGoogleSignIn} loading={loading} className="w-full" size="lg">
              <span>Sign in with Google SSO</span>
            </Button>

            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <Link
                to={redirectTarget !== '/portal' ? `/activate?redirect=${encodeURIComponent(redirectTarget)}` : '/activate'}
                className="text-[var(--aviance-blue)] font-semibold hover:underline"
              >
                Activate Invited Account
              </Link>
              <Link to="/" className="text-slate-500 hover:text-[var(--aviance-navy)] inline-flex items-center gap-1">
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Public Website</span>
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export const ActivateAccountPage: React.FC = () => {
  const { data: pubData } = usePublicData();
  const { user, authReady, activateInvitedAccountWithGoogle, loading } = useAuth();
  const [params] = useSearchParams();
  const { codeParam } = useParams<{ codeParam?: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  const urlCode = extractActivationCodeFromLocation(params, codeParam, location.hash);
  const accountSelectionCompleted = params.get('activationAccountSelected') === '1';
  const [code, setCode] = useState(urlCode);
  const [error, setError] = useState<string | null>(null);
  const [activatedSuccess, setActivatedSuccess] = useState(false);
  const [accountMismatch, setAccountMismatch] = useState(false);
  const redirectTarget = getSafeRedirectTarget(params.get('redirect'));

  useEffect(() => {
    if (urlCode) {
      setCode(urlCode);
      setError(null);
      setAccountMismatch(false);
    }
  }, [urlCode]);

  const currentSignedInEmail =
    authReady && auth.currentUser?.emailVerified && auth.currentUser.email ? auth.currentUser.email : null;

  const runActivation = async (useCurrentSession = false) => {
    setError(null);
    const cleanedCode = code.trim();
    const alnumCount = cleanedCode.replace(/[^A-Za-z0-9]/g, '').length;
    if (!cleanedCode || alnumCount < 6) {
      setError('Please enter your 8-character activation code from your invitation email.');
      return;
    }

    try {
      const activatedUser = await activateInvitedAccountWithGoogle(cleanedCode, {
        useCurrentSession,
        forceAccountSelect:
          !useCurrentSession && (!accountSelectionCompleted || accountMismatch),
        redirectTo: redirectTarget,
      });
      if (activatedUser) {
        setActivatedSuccess(true);
        toast.success('Account activated! Welcome to the Aviance Ghana Training Portal.');
        navigate(redirectTarget, { replace: true });
      }
    } catch (err: unknown) {
      const msg = formatAuthError(err, 'Account activation failed.');
      setAccountMismatch(msg.toLowerCase().includes('no matching pending invitation'));
      setError(msg);
      toast.error(msg);
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    await runActivation(false);
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[var(--aviance-bg)]">
      <AuthSplitBrandPanel logoUrl={pubData?.branding?.logoUrl} companyName={pubData?.branding?.companyName || 'Aviance Ghana'} />
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center py-10 px-4 sm:px-8 lg:px-12">
        <div className="max-w-md w-full mx-auto space-y-6">
          <div className="lg:hidden text-center">
            <Link to="/" className="inline-block">
              <AvianceLogo logoUrl={pubData?.branding?.logoUrl} companyName={pubData?.branding?.companyName || 'Aviance Ghana'} />
            </Link>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)]">Employee Onboarding</p>
            <h1 className="text-2xl font-bold font-display text-[var(--aviance-navy)] mt-1">Activate Portal Account</h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              {urlCode
                ? 'Your activation code has been loaded from your invitation link. Verify with your invited Google account below to complete setup.'
                : 'Enter the one-time activation code sent to your email and verify with your invited Google account to activate portal access.'}
            </p>
          </div>

          <Card className="p-6 sm:p-8 space-y-4">
            {urlCode && !activatedSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Activation code <strong className="font-mono">{urlCode}</strong> detected from your link and ready to verify.
                </span>
              </div>
            )}

            {currentSignedInEmail && !activatedSuccess && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-2">
                <p>
                  This browser is signed in as <strong className="text-[var(--aviance-navy)]">{currentSignedInEmail}</strong>.
                </p>
                <p>Activation codes only work with the Google account the invitation was sent to. Use the main button to choose that account if it is different.</p>
                {user && (
                  <Link to={redirectTarget} className="font-semibold text-[var(--aviance-blue)] hover:underline">
                    Continue to Portal Workspace
                  </Link>
                )}
              </div>
            )}

            <form onSubmit={handleActivate} className="space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium" role="alert">
                  {error}
                </div>
              )}
              <div>
                <label htmlFor="activation-code-input" className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1.5">
                  One-Time Activation Code
                </label>
                <Input
                  id="activation-code-input"
                  required
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.toUpperCase());
                    setAccountMismatch(false);
                  }}
                  placeholder="Enter 8-character code (e.g. 9VQT-UENP)"
                  autoComplete="one-time-code"
                  className="font-mono text-sm tracking-wider uppercase"
                />
              </div>

              <Button type="submit" loading={loading} className="w-full" size="lg">
                <KeyRound className="w-4 h-4" />
                <span>
                  {accountMismatch
                    ? 'Choose Invited Google Account & Retry'
                    : accountSelectionCompleted
                    ? 'Verify Code & Activate with Selected Account'
                    : 'Choose Invited Google Account & Activate'}
                </span>
              </Button>

              {currentSignedInEmail && !user && (
                <Button
                  type="button"
                  variant="outline"
                  loading={loading}
                  onClick={() => void runActivation(true)}
                  className="w-full"
                >
                  <span>Activate Using Signed-In Account ({currentSignedInEmail})</span>
                </Button>
              )}

              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <Link
                  to={redirectTarget !== '/portal' ? `/portal-access?redirect=${encodeURIComponent(redirectTarget)}` : '/portal-access'}
                  className="font-semibold text-[var(--aviance-blue)] hover:underline"
                >
                  Already activated? Portal Sign In
                </Link>
                <Link to="/" className="text-slate-500 hover:text-[var(--aviance-navy)] inline-flex items-center gap-1">
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Public Website</span>
                </Link>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const { data: pubData } = usePublicData();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/password-reset/request', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setSubmitted(true);
    } catch (error: any) {
      toast.error(error?.message || 'Unable to request a password reset.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[var(--aviance-bg)]">
      <AuthSplitBrandPanel logoUrl={pubData?.branding?.logoUrl} companyName={pubData?.branding?.companyName || 'Aviance Ghana'} />
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center py-10 px-4 sm:px-8 lg:px-12">
        <div className="max-w-md w-full mx-auto space-y-6">
          <div className="lg:hidden text-center">
            <AvianceLogo logoUrl={pubData?.branding?.logoUrl} companyName={pubData?.branding?.companyName || 'Aviance Ghana'} />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)]">Account Recovery</p>
            <h1 className="text-2xl font-bold font-display text-[var(--aviance-navy)] mt-1">Password Recovery</h1>
          </div>
          <Card className="p-6 sm:p-8 space-y-4">
            {submitted ? (
              <p className="text-sm text-slate-600 leading-relaxed">
                If an eligible account exists, a password reset link has been sent. Check your inbox and follow the secure link.
              </p>
            ) : (
              <form onSubmit={submit} className="space-y-4">
                <p className="text-sm text-slate-600 leading-relaxed">
                  Enter your Aviance staff email address. Eligible accounts will receive a time-limited reset link.
                </p>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="staff@avianceghana.com"
                  autoComplete="email"
                />
                <Button type="submit" loading={submitting}>Send Reset Link</Button>
              </form>
            )}
            <div className="text-center pt-2 border-t border-slate-100">
              <Link to="/portal-access" className="text-xs font-semibold text-[var(--aviance-blue)] hover:underline">
                Return to Portal Sign In
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const { data: pubData } = usePublicData();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }
    if (password.length < 8) {
      toast.error('Use a password with at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success('Password updated. Please sign in.');
      navigate('/portal-access');
    } catch (error: any) {
      toast.error(error?.message || 'This recovery link is invalid or has expired.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[var(--aviance-bg)]">
      <AuthSplitBrandPanel logoUrl={pubData?.branding?.logoUrl} companyName={pubData?.branding?.companyName || 'Aviance Ghana'} />
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center py-10 px-4 sm:px-8 lg:px-12">
        <div className="max-w-md w-full mx-auto space-y-6">
          <AvianceLogo logoUrl={pubData?.branding?.logoUrl} companyName={pubData?.branding?.companyName || 'Aviance Ghana'} />
          <Card className="p-6 sm:p-8">
            <h1 className="text-2xl font-bold text-[var(--aviance-navy)] mb-2">Set a New Password</h1>
            <form onSubmit={submit} className="space-y-4">
              <Input type="password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="New password" autoComplete="new-password" />
              <Input type="password" required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Confirm password" autoComplete="new-password" />
              <Button type="submit" loading={submitting}>Update Password</Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
};
