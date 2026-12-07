import { NextFunction, Request, Response } from 'express';

import { supabase } from './supabaseClient.ts';



export type UserRoleCode = 'SUPER_ADMIN' | 'TRAINING_ADMIN' | 'TRAINER' | 'STAFF' | 'MANAGEMENT';


export interface AuthenticatedUser {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  role: UserRoleCode;
  status: string;
  authProvider: 'supabase';
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

const BOOTSTRAP_SUPER_ADMIN_EMAIL = String(
  process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL || 'korantengabrahamagyei@gmail.com'
).trim().toLowerCase();

export async function resolveBearerToken(token: string): Promise<AuthenticatedUser | null> {
  try {
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user || !user.email) {
      return null;
    }

    const email = user.email.toLowerCase().trim();
    const uid = user.id;

    if (email === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
      return {
        id: uid,
        uid,
        email,
        fullName: user.user_metadata?.full_name || 'Aviance Super Administrator',
        role: 'SUPER_ADMIN',
        status: 'active',
        authProvider: 'supabase',
      };
    }

    const { data: userRec } = await supabase
      .from('users')
      .select('*')
      .eq('id', uid)
      .maybeSingle();

    if (userRec && userRec.status !== 'suspended') {
      return {
        id: uid,
        uid,
        email,
        fullName: userRec.full_name || user.user_metadata?.full_name || email,
        role: (userRec.role as UserRoleCode) || 'STAFF',
        status: userRec.status || 'active',
        authProvider: 'supabase',
      };
    }

    return {
      id: uid,
      uid,
      email,
      fullName: user.user_metadata?.full_name || email,
      role: 'STAFF',
      status: 'active',
      authProvider: 'supabase',
    };
  } catch (err) {
    console.error('resolveBearerToken error:', err);
    return null;
  }
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer authorization token.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  const authUser = await resolveBearerToken(token);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required or session expired. Please sign in again.' });
    return;
  }

  req.authUser = authUser;
  next();
}

export function requireRole(...allowedRoles: UserRoleCode[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error: `Access denied. Requires one of the following roles: ${allowedRoles.join(', ')}.`,
      });
      return;
    }

    next();
  };
}
