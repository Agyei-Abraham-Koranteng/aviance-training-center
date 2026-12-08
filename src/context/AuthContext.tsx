import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase.ts';
import { syncAuthUserFromSession } from '../lib/supabaseAdapter.ts';
import { apiFetch, setMemoryAuthToken } from '../lib/api.ts';

export type UserRoleCode = 'SUPER_ADMIN' | 'TRAINING_ADMIN' | 'TRAINER' | 'STAFF' | 'MANAGEMENT';

export interface RealtimeNotificationItem {
  id: string;
  recipientUid: string;
  eventType: string;
  category: string;
  priority: 'normal' | 'high' | 'urgent';
  title: string;
  message: string;
  linkUrl: string;
  isRead: boolean;
  isArchived: boolean;
  createdAt: string;
  readAt?: string | null;
}

export interface AuthUser {
  id: string | number;
  uid?: string;
  username: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRoleCode;
  status: string;
  avatarUrl: string | null;
  departmentId: string | number | null;
  departmentName: string | null;
  employeeId: string | number | null;
  employeeCode: string | null;
  station: string | null;
  jobTitle: string | null;
  emergencyContact: string | null;
  trainerId: string | number | null;
  trainerCode: string | null;
  bio: string | null;
  authProvider: 'session' | 'supabase';
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  authReady: boolean;
  unreadNotifications: number;
  realtimeNotifications: RealtimeNotificationItem[];
  sessionTimeoutMinutes: number;
  showTimeoutWarning: boolean;
  gmailAccessToken: string | null;
  gmailSenderEmail: string | null;
  connectGmailSender: () => Promise<{ accessToken: string; email: string | null }>;
  disconnectGmailSender: () => void;
  loginWithCredentials: (identifier: string, password: string) => Promise<AuthUser>;
  loginWithGoogle: (redirectTo?: string) => Promise<AuthUser | null>;
  activateInvitedAccountWithGoogle: (
    code: string,
    options?: { useCurrentSession?: boolean; forceAccountSelect?: boolean; redirectTo?: string }
  ) => Promise<AuthUser | null>;
  claimInitialSuperAdmin: (email: string, password: string) => Promise<AuthUser>;
  refreshProfile: () => Promise<void>;
  extendSession: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [realtimeNotifications, setRealtimeNotifications] = useState<RealtimeNotificationItem[]>([]);
  const [sessionTimeoutMinutes, setSessionTimeoutMinutes] = useState(45);
  const [showTimeoutWarning, setShowTimeoutWarning] = useState(false);
  const [gmailAccessToken, setGmailAccessToken] = useState<string | null>(null);
  const [gmailSenderEmail, setGmailSenderEmail] = useState<string | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  const fetchUserProfile = useCallback(async (token: string): Promise<AuthUser | null> => {
    try {
      const data = await apiFetch<{ user: AuthUser; unreadNotifications?: number; sessionTimeoutMinutes?: number }>(
        '/api/auth/me',
        {},
        token
      );
      if (data.user) {
        setUser(data.user);
        if (typeof data.unreadNotifications === 'number') setUnreadNotifications(data.unreadNotifications);
        if (typeof data.sessionTimeoutMinutes === 'number') setSessionTimeoutMinutes(data.sessionTimeoutMinutes);
        return data.user;
      }
    } catch (err) {
      setUser(null);
      setRealtimeNotifications([]);
      setUnreadNotifications(0);
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/activate')) {
        const message = err instanceof Error ? err.message : 'Unable to load portal profile.';
        if (message.toLowerCase().includes('activated') || message.toLowerCase().includes('suspended')) {
          toast.error(message);
        }
      }
      return null;
    }

    setUser(null);
    return null;
  }, []);

  useEffect(() => {
    let active = true;

    // Initial session load — synchronize adapter auth before fetching profile
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!active) return;
      syncAuthUserFromSession(session);
      if (session?.access_token && session.user?.email) {
        setMemoryAuthToken(session.access_token);
        await fetchUserProfile(session.access_token);
      } else {
        setMemoryAuthToken(null);
        setUser(null);
      }
      if (active) setAuthReady(true);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!active) return;
      syncAuthUserFromSession(session);
      if (session?.access_token && session.user?.email) {
        setMemoryAuthToken(session.access_token);
        await fetchUserProfile(session.access_token);
      } else if (event === 'SIGNED_OUT' || !session) {
        setMemoryAuthToken(null);
        setUser(null);
        setRealtimeNotifications([]);
        setUnreadNotifications(0);
      }
      if (active) setAuthReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [fetchUserProfile]);

  // Real-time Supabase listener for notifications
  useEffect(() => {
    const uid = user?.uid || (typeof user?.id === 'string' ? user.id : null);
    if (!uid) {
      setRealtimeNotifications([]);
      setUnreadNotifications(0);
      return;
    }

    // Fetch initial notifications
    supabase
      .from('notifications')
      .select('*')
      .eq('recipient_uid', uid)
      .eq('is_archived', false)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => {
        if (data) {
          const mapped: RealtimeNotificationItem[] = data.map((n: any) => ({
            id: n.id,
            recipientUid: n.recipient_uid,
            eventType: n.event_type,
            category: n.category,
            priority: n.priority,
            title: n.title,
            message: n.message,
            linkUrl: n.link_url,
            isRead: n.is_read,
            isArchived: n.is_archived,
            createdAt: n.created_at,
            readAt: n.read_at,
          }));
          setRealtimeNotifications(mapped);
          setUnreadNotifications(mapped.filter((m) => !m.isRead).length);
        }
      });

    // Subscribe to new notifications
    const channel = supabase
      .channel(`notifications:${uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `recipient_uid=eq.${uid}` },
        () => {
          supabase
            .from('notifications')
            .select('*')
            .eq('recipient_uid', uid)
            .eq('is_archived', false)
            .order('created_at', { ascending: false })
            .limit(50)
            .then(({ data }) => {
              if (data) {
                const mapped: RealtimeNotificationItem[] = data.map((n: any) => ({
                  id: n.id,
                  recipientUid: n.recipient_uid,
                  eventType: n.event_type,
                  category: n.category,
                  priority: n.priority,
                  title: n.title,
                  message: n.message,
                  linkUrl: n.link_url,
                  isRead: n.is_read,
                  isArchived: n.is_archived,
                  createdAt: n.created_at,
                  readAt: n.read_at,
                }));
                setRealtimeNotifications(mapped);
                setUnreadNotifications(mapped.filter((m) => !m.isRead).length);
              }
            });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.uid, user?.id]);

  const refreshProfile = useCallback(async () => {
    try {
      const data = await apiFetch<{
        user: AuthUser;
        unreadNotifications: number;
        sessionTimeoutMinutes: number;
      }>('/api/auth/me');
      setUser(data.user);
      setUnreadNotifications(data.unreadNotifications);
      setSessionTimeoutMinutes(data.sessionTimeoutMinutes || 45);
    } catch {
      setUser(null);
    }
  }, []);

  const disconnectGmailSender = useCallback(() => {
    setGmailAccessToken(null);
    setGmailSenderEmail(null);
  }, []);

  const connectGmailSender = useCallback(async () => {
    const [{ GoogleAuthProvider, signInWithPopup }, { auth: firebaseAuth, gmailAuthProvider }] =
      await Promise.all([import('firebase/auth'), import('../lib/firebase.ts')]);
    const result = await signInWithPopup(firebaseAuth, gmailAuthProvider);
    const accessToken = GoogleAuthProvider.credentialFromResult(result)?.accessToken;
    if (!accessToken || !result.user.email) {
      throw new Error('Google did not provide a Gmail sender token and email address.');
    }

    setGmailAccessToken(accessToken);
    setGmailSenderEmail(result.user.email);
    return { accessToken, email: result.user.email };
  }, []);

  const logout = useCallback(async () => {
    syncAuthUserFromSession(null);
    setMemoryAuthToken(null);
    setUser(null);
    setRealtimeNotifications([]);
    setUnreadNotifications(0);
    setShowTimeoutWarning(false);
    setGmailAccessToken(null);
    setGmailSenderEmail(null);
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
  }, []);

  const loginWithCredentials = useCallback(async (identifier: string, password: string) => {
    setLoading(true);
    try {
      const email = identifier.trim().toLowerCase();
      if (!email.includes('@')) {
        throw new Error('Please enter your email address or sign in with Google SSO.');
      }
      const { data: sbData, error: sbError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (sbError) throw sbError;
      if (!sbData.session) {
        throw new Error('Authentication did not return an active session.');
      }
      syncAuthUserFromSession(sbData.session);
      setMemoryAuthToken(sbData.session.access_token);
      const profile = await fetchUserProfile(sbData.session.access_token);
      if (!profile) {
        throw new Error('Your account is not yet activated in the Aviance Ghana portal.');
      }
      return profile;
    } finally {
      setLoading(false);
    }
  }, [fetchUserProfile]);

  const claimInitialSuperAdmin = useCallback(async (email: string, password: string) => {
    setLoading(true);
    try {
      const { data: sbData, error: sbError } = await supabase.auth.signUp({ email, password });
      if (sbError) throw sbError;
      if (sbData.session) {
        syncAuthUserFromSession(sbData.session);
        setMemoryAuthToken(sbData.session.access_token);
        const profile = await fetchUserProfile(sbData.session.access_token);
        if (profile) return profile;
      }
      throw new Error('Check your email to confirm your Super Administrator account before signing in.');
    } finally {
      setLoading(false);
    }
  }, [fetchUserProfile]);

  const loginWithGoogle = useCallback(async (redirectTo = '/portal') => {
    setLoading(true);
    try {
      const safePath = redirectTo.startsWith('/') && !redirectTo.startsWith('//') ? redirectTo : '/portal';
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}${safePath}`,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) throw error;
      return user;
    } finally {
      setLoading(false);
    }
  }, [user]);

  const activateInvitedAccountWithGoogle = useCallback(
    async (code: string, options?: { useCurrentSession?: boolean; forceAccountSelect?: boolean; redirectTo?: string }) => {
      setLoading(true);
      try {
        const normalizedInput = String(code || '').trim().toUpperCase();
        const { data: sessionData } = await supabase.auth.getSession();
        const activeSession = sessionData.session;

        const needsOAuth =
          !activeSession ||
          !activeSession.user?.email_confirmed_at ||
          Boolean(options?.forceAccountSelect && !options?.useCurrentSession);

        if (needsOAuth) {
          const callbackParams = new URLSearchParams({
            code: normalizedInput,
            activationAccountSelected: '1',
          });
          if (options?.redirectTo && options.redirectTo.startsWith('/portal')) {
            callbackParams.set('redirect', options.redirectTo);
          }
          const { error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
              redirectTo: `${window.location.origin}/activate?${callbackParams.toString()}`,
              queryParams: { prompt: 'select_account' },
            },
          });
          if (error) throw error;
          return null;
        }

        syncAuthUserFromSession(activeSession);
        setMemoryAuthToken(activeSession.access_token);
        const data = await apiFetch<{ ok: boolean; user: AuthUser }>(
          '/api/auth/activate',
          {
            method: 'POST',
            body: JSON.stringify({ code: normalizedInput }),
          },
          activeSession.access_token
        );
        setUser(data.user);
        return data.user;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const extendSession = useCallback(() => {
    lastActivityRef.current = Date.now();
    setShowTimeoutWarning(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authReady,
        unreadNotifications,
        realtimeNotifications,
        sessionTimeoutMinutes,
        showTimeoutWarning,
        gmailAccessToken,
        gmailSenderEmail,
        connectGmailSender,
        disconnectGmailSender,
        loginWithCredentials,
        loginWithGoogle,
        activateInvitedAccountWithGoogle,
        claimInitialSuperAdmin,
        refreshProfile,
        extendSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
