import { supabase } from './supabase.ts';
export { supabase };

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export class FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  constructor(error: string, operationType: OperationType, path: string | null = null) {
    this.error = error;
    this.operationType = operationType;
    this.path = path;
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null = null
): never {
  let msg: string;
  if (error instanceof Error) {
    msg = error.message;
  } else if (error && typeof error === 'object' && 'message' in error) {
    const errObj = error as { message?: unknown; details?: unknown; code?: unknown };
    const parts = [errObj.message, errObj.details, errObj.code ? `(${errObj.code})` : null]
      .filter((v) => typeof v === 'string' && v.trim().length > 0)
      .map(String);
    msg = parts.length > 0 ? parts.join(' — ') : JSON.stringify(error);
  } else {
    msg = String(error);
  }
  console.error(`Supabase DB Error [${operationType}] at ${path}:`, msg);
  throw new Error(msg);
}

export class Timestamp {
  seconds: number;
  nanoseconds: number;
  constructor(seconds: number, nanoseconds: number) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }
  static now(): Timestamp {
    return new Timestamp(Math.floor(Date.now() / 1000), 0);
  }
  static fromDate(date: Date): Timestamp {
    return new Timestamp(Math.floor(date.getTime() / 1000), 0);
  }
  toDate(): Date {
    return new Date(this.seconds * 1000);
  }
  toISOString(): string {
    return this.toDate().toISOString();
  }
}

export function serverTimestamp(): string {
  return new Date().toISOString();
}

function camelToSnake(str: string): string {
  return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

function snakeToCamel(str: string): string {
  return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}

export function toSnakeCase(obj: any): any {
  if (obj === null || typeof obj !== 'object' || obj instanceof Date) return obj;
  if (Array.isArray(obj)) return obj.map(toSnakeCase);
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    out[camelToSnake(k)] = toSnakeCase(v);
  }
  return out;
}

export function toCamelCase(obj: any): any {
  if (obj === null || typeof obj !== 'object' || obj instanceof Date) return obj;
  if (Array.isArray(obj)) return obj.map(toCamelCase);
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    out[snakeToCamel(k)] = toCamelCase(v);
  }
  return out;
}

function getPrimaryKeyCol(table: string): string {
  if (
    table === 'admins' ||
    table === 'management' ||
    table === 'trainers_acl' ||
    table === 'notification_preferences'
  ) {
    return 'uid';
  }
  if (table === 'certificate_verifications') return 'verification_code';
  if (table === 'portal_indexes' || table === 'public_site') return 'key';
  return 'id';
}

export interface DocRef {
  _isDoc: true;
  collectionName: string;
  id: string;
  path: string;
}

export interface CollectionRef {
  _isCollection: true;
  collectionName: string;
}

export interface QueryFilter {
  field: string;
  op: string;
  value: any;
}

export interface QueryRef {
  _isQuery: true;
  collectionName: string;
  filters: QueryFilter[];
}

export interface DocumentSnapshot<T = any> {
  id: string;
  ref: DocRef;
  exists: () => boolean;
  data: () => T | undefined;
}

export interface QuerySnapshot<T = any> {
  docs: Array<DocumentSnapshot<T>>;
  empty: boolean;
  size: number;
}

export const db = {};

export function doc(_db: any, collectionName: string, id: string): DocRef {
  return {
    _isDoc: true,
    collectionName,
    id: String(id),
    path: `${collectionName}/${id}`,
  };
}

export function collection(_db: any, collectionName: string): CollectionRef {
  return {
    _isCollection: true,
    collectionName,
  };
}

export function where(field: string, op: string, value: any): QueryFilter {
  return { field, op, value };
}

export function query(
  target: CollectionRef | QueryRef,
  ...filters: QueryFilter[]
): QueryRef {
  const existing = '_isQuery' in target ? target.filters : [];
  return {
    _isQuery: true,
    collectionName: target.collectionName,
    filters: [...existing, ...filters],
  };
}

export async function getDoc(ref: DocRef): Promise<DocumentSnapshot> {
  const { collectionName, id } = ref;

  if (collectionName === 'portal_indexes' || collectionName === 'public_site') {
    const { data, error } = await supabase
      .from(collectionName)
      .select('data')
      .eq('key', id)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return { id, ref, exists: () => false, data: () => undefined };
    }
    return {
      id,
      ref,
      exists: () => true,
      data: () => data.data,
    };
  }

  const pkCol = getPrimaryKeyCol(collectionName);
  const { data, error } = await supabase
    .from(collectionName)
    .select('*')
    .eq(pkCol, id)
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    return { id, ref, exists: () => false, data: () => undefined };
  }
  return {
    id,
    ref,
    exists: () => true,
    data: () => toCamelCase(data),
  };
}

export async function getDocFromServer(ref: DocRef): Promise<DocumentSnapshot> {
  return getDoc(ref);
}

export async function setDoc(
  ref: DocRef,
  payload: any,
  options?: { merge?: boolean }
): Promise<void> {
  const { collectionName, id } = ref;

  if (collectionName === 'portal_indexes' || collectionName === 'public_site') {
    let nextData = payload;
    if (options?.merge) {
      const current = await getDoc(ref);
      const existingData = current.exists() ? current.data() : {};
      nextData = { ...existingData, ...payload };
    }
    const { error } = await supabase.from(collectionName).upsert({
      key: id,
      data: nextData,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    return;
  }

  const pkCol = getPrimaryKeyCol(collectionName);
  const snakeData = toSnakeCase(payload);
  snakeData[pkCol] = id;

  const { error } = await supabase.from(collectionName).upsert(snakeData);
  if (error) throw error;
}

export async function updateDoc(ref: DocRef, updates: any): Promise<void> {
  const { collectionName, id } = ref;

  if (collectionName === 'portal_indexes' || collectionName === 'public_site') {
    const current = await getDoc(ref);
    const existingData = current.exists() ? current.data() : {};
    const merged = { ...existingData, ...updates };
    const { error } = await supabase.from(collectionName).upsert({
      key: id,
      data: merged,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    return;
  }

  const pkCol = getPrimaryKeyCol(collectionName);
  const snakeUpdates = toSnakeCase(updates);
  delete snakeUpdates[pkCol];

  const { error } = await supabase
    .from(collectionName)
    .update(snakeUpdates)
    .eq(pkCol, id);

  if (error) throw error;
}

export async function deleteDoc(ref: DocRef): Promise<void> {
  const { collectionName, id } = ref;
  const pkCol = getPrimaryKeyCol(collectionName);
  const { error } = await supabase
    .from(collectionName)
    .delete()
    .eq(pkCol, id);
  if (error) throw error;
}

export async function getDocs(target: CollectionRef | QueryRef): Promise<QuerySnapshot> {
  const collectionName = target.collectionName;

  if (collectionName === 'portal_indexes' || collectionName === 'public_site') {
    const { data, error } = await supabase.from(collectionName).select('key, data');
    if (error) throw error;
    const docs = (data || []).map((row: any) => ({
      id: row.key,
      ref: doc(db, collectionName, row.key),
      exists: () => true,
      data: () => row.data,
    }));
    return { docs, empty: docs.length === 0, size: docs.length };
  }

  const pkCol = getPrimaryKeyCol(collectionName);
  let q = supabase.from(collectionName).select('*');

  if ('_isQuery' in target && Array.isArray(target.filters)) {
    for (const f of target.filters) {
      const col = camelToSnake(f.field);
      if (f.op === '==' || f.op === '===') {
        q = q.eq(col, f.value);
      } else if (f.op === '!=') {
        q = q.neq(col, f.value);
      } else if (f.op === '>') {
        q = q.gt(col, f.value);
      } else if (f.op === '>=') {
        q = q.gte(col, f.value);
      } else if (f.op === '<') {
        q = q.lt(col, f.value);
      } else if (f.op === '<=') {
        q = q.lte(col, f.value);
      }
    }
  }

  const { data, error } = await q;
  if (error) throw error;

  const docs = (data || []).map((row: any) => {
    const id = String(row[pkCol] ?? row.id ?? '');
    return {
      id,
      ref: doc(db, collectionName, id),
      exists: () => true,
      data: () => toCamelCase(row),
    };
  });

  return { docs, empty: docs.length === 0, size: docs.length };
}

export interface BatchOp {
  type: 'set' | 'update' | 'delete';
  ref: DocRef;
  payload?: any;
}

export class SupabaseBatch {
  private ops: BatchOp[] = [];

  set(ref: DocRef, payload: any): SupabaseBatch {
    this.ops.push({ type: 'set', ref, payload });
    return this;
  }

  update(ref: DocRef, payload: any): SupabaseBatch {
    this.ops.push({ type: 'update', ref, payload });
    return this;
  }

  delete(ref: DocRef): SupabaseBatch {
    this.ops.push({ type: 'delete', ref });
    return this;
  }

  async commit(): Promise<void> {
    for (const op of this.ops) {
      if (op.type === 'set') {
        await setDoc(op.ref, op.payload);
      } else if (op.type === 'update') {
        await updateDoc(op.ref, op.payload);
      } else if (op.type === 'delete') {
        await deleteDoc(op.ref);
      }
    }
  }
}

export function writeBatch(_db?: any): SupabaseBatch {
  return new SupabaseBatch();
}

// Emulated Auth Object for seamless compatibility with AuthContext and firestoreApi
export interface EmulatedAuthUser {
  uid: string;
  email: string | null;
  displayName?: string | null;
  photoURL?: string | null;
  emailVerified: boolean;
  tenantId?: string | null;
  providerData?: Array<{ providerId: string; email: string | null }>;
  getIdToken: (force?: boolean) => Promise<string>;
}

let currentAuthUser: EmulatedAuthUser | null = null;

export function syncAuthUserFromSession(
  session: {
    access_token: string;
    user: {
      id: string;
      email?: string | null;
      email_confirmed_at?: string | null;
      user_metadata?: Record<string, any>;
    };
  } | null
): EmulatedAuthUser | null {
  if (!session?.user) {
    currentAuthUser = null;
    return null;
  }
  const fallbackToken = session.access_token;
  currentAuthUser = {
    uid: session.user.id,
    email: session.user.email || null,
    displayName: session.user.user_metadata?.full_name || session.user.email || null,
    photoURL: session.user.user_metadata?.avatar_url || null,
    emailVerified: Boolean(session.user.email_confirmed_at),
    getIdToken: async () => {
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token || fallbackToken;
    },
  };
  return currentAuthUser;
}

// Listen to Supabase Auth state changes to keep currentAuthUser synchronized
export const authSyncReady = supabase.auth.getSession().then(({ data: { session } }) => {
  syncAuthUserFromSession(session);
});

supabase.auth.onAuthStateChange((_event, session) => {
  syncAuthUserFromSession(session);
});

export const auth = {
  get currentUser() {
    return currentAuthUser;
  },
  setCurrentUser(user: any) {
    currentAuthUser = user;
  },
};

export class GoogleAuthProvider {
  setCustomParameters(_params: any) {}
  addScope(_scope: string) {}
}

export const googleAuthProvider = new GoogleAuthProvider();
export const gmailAuthProvider = new GoogleAuthProvider();
