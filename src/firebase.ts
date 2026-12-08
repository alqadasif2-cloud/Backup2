import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { BackupRecord, SectionKey, buildTxtContent, recordToLine } from './types/backup';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const FIREBASE_PROJECT_INFO = {
  projectId: firebaseConfig.projectId,
  databaseId: firebaseConfig.firestoreDatabaseId,
  authDomain: firebaseConfig.authDomain,
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function subscribeAuth(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

export function emailOfUsername(username: string): string {
  return `${username.trim().toLowerCase()}@backup.app`;
}

export function displayUsernameOf(user: User | null): string {
  if (!user) return '';
  if (user.email?.endsWith('@backup.app')) {
    return user.email.slice(0, -'@backup.app'.length);
  }
  return user.displayName || user.email?.split('@')[0] || user.uid;
}

function mapAuthError(err: unknown): Error {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return new Error(
        'ميزة Email/Password غير مفعّلة في Firebase Console. فعّلها من Authentication > Sign-in method.'
      );
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new Error('اسم المستخدم أو كلمة المرور غير صحيحة');
    case 'auth/email-already-in-use':
      return new Error('اسم المستخدم مستخدم مسبقاً');
    case 'auth/weak-password':
      return new Error('كلمة المرور يجب أن تكون 6 أحرف على الأقل');
    case 'auth/too-many-requests':
      return new Error('محاولات كثيرة، يرجى الانتظار قليلاً');
    default:
      return new Error(err instanceof Error ? err.message : 'فشلت عملية تسجيل الدخول');
  }
}

export async function signInWithUsername(username: string, password: string): Promise<User> {
  try {
    const res = await signInWithEmailAndPassword(auth, emailOfUsername(username), password);
    return res.user;
  } catch (err) {
    throw mapAuthError(err);
  }
}

export async function registerWithUsername(username: string, password: string): Promise<User> {
  const cleanUser = username.trim().toLowerCase();
  try {
    const res = await createUserWithEmailAndPassword(auth, emailOfUsername(cleanUser), password);
    try {
      await updateProfile(res.user, { displayName: cleanUser });
    } catch {
      // Optional display name update
    }
    return res.user;
  } catch (err) {
    throw mapAuthError(err);
  }
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export interface MetaStateDoc {
  uid: string;
  epoch: number;
  parts: {
    calls: number;
    sms: number;
    contacts: number;
  };
}

export function parseLineToRecord(section: SectionKey, line: string, id: string): BackupRecord | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  if (section === 'sms') {
    const p = trimmed.split(' | ');
    if (p.length < 4) return null;
    return {
      id,
      section: 'sms',
      date: p[0],
      kind: p[1],
      a: p[2],
      b: p.slice(3).join(' | '),
      c: '',
    };
  }
  if (section === 'calls') {
    const p = trimmed.split(' | ');
    if (p.length < 5) return null;
    return {
      id,
      section: 'calls',
      date: p[0],
      kind: p[1],
      a: p[2],
      b: p[3],
      c: p[4],
      d: p.length >= 6 ? p.slice(5).join(' | ') : '',
    };
  }
  const p = trimmed.split(' | ');
  if (p.length < 2) return null;
  return {
    id,
    section: 'contacts',
    date: '',
    kind: '',
    a: p[0],
    b: p.slice(1).join(' | '),
    c: '',
  };
}

export async function uploadInitialEpoch(
  uid: string,
  epoch: number,
  records: BackupRecord[]
): Promise<MetaStateDoc> {
  const sections: SectionKey[] = ['calls', 'sms', 'contacts'];
  const parts = { calls: 0, sms: 0, contacts: 0 };
  const batch = writeBatch(db);

  for (const s of sections) {
    const text = buildTxtContent(records, s);
    const boundedText = text.slice(0, 899000);
    if (boundedText.length > 0) {
      parts[s] = 1;
      const chunkId = `${epoch}_${s}_0`;
      const chunkRef = doc(db, 'users', uid, 'files', chunkId);
      batch.set(chunkRef, {
        uid,
        epoch,
        section: s,
        partIndex: 0,
        text: boundedText,
        createdAt: serverTimestamp(),
      });
    } else {
      parts[s] = 0;
    }
  }

  const metaRef = doc(db, 'users', uid, 'meta', 'state');
  batch.set(metaRef, {
    uid,
    epoch,
    parts,
    updatedAt: serverTimestamp(),
  });

  const path = `users/${uid}/meta/state`;
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return { uid, epoch, parts };
}

export async function pushIncrementalUpdate(
  uid: string,
  epoch: number,
  record: BackupRecord
): Promise<string> {
  const safeId = `upd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/updates/${safeId}`;
  const line = recordToLine(record).slice(0, 4096);
  try {
    await setDoc(doc(db, 'users', uid, 'updates', safeId), {
      uid,
      epoch,
      section: record.section,
      line,
      ts: Date.now(),
      createdAt: serverTimestamp(),
    });
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadInitialFilesForEpoch(
  uid: string,
  epoch: number,
  parts: { calls: number; sms: number; contacts: number }
): Promise<BackupRecord[]> {
  const sections: SectionKey[] = ['calls', 'sms', 'contacts'];
  const out: BackupRecord[] = [];

  for (const s of sections) {
    const count = Math.min(parts[s] || 0, 50);
    let combined = '';
    for (let i = 0; i < count; i++) {
      const chunkId = `${epoch}_${s}_${i}`;
      const path = `users/${uid}/files/${chunkId}`;
      try {
        const snap = await getDoc(doc(db, 'users', uid, 'files', chunkId));
        if (snap.exists()) {
          const t = snap.data().text;
          if (typeof t === 'string') {
            combined += t;
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }

    const lines = combined.split('\n');
    lines.forEach((line, idx) => {
      const rec = parseLineToRecord(s, line, `file-${epoch}-${s}-${idx}`);
      if (rec) out.push(rec);
    });
  }

  return out;
}

export function subscribeBackupMeta(
  uid: string,
  onState: (meta: MetaStateDoc | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/meta/state`;
  const ref = doc(db, 'users', uid, 'meta', 'state');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onState(null);
        return;
      }
      const d = snap.data();
      const rawParts = (d.parts || {}) as Record<string, unknown>;
      onState({
        uid: String(d.uid || uid),
        epoch: Number(d.epoch || 1),
        parts: {
          calls: Number(rawParts.calls || 0),
          sms: Number(rawParts.sms || 0),
          contacts: Number(rawParts.contacts || 0),
        },
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeBackupUpdates(
  uid: string,
  epoch: number,
  onUpdates: (records: BackupRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/updates`;
  const q = query(
    collection(db, 'users', uid, 'updates'),
    where('uid', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: Array<{ ts: number; rec: BackupRecord }> = [];
      snap.docs.forEach((d) => {
        const data = d.data();
        if (Number(data.epoch) !== epoch) return;
        const section = data.section as SectionKey;
        const line = data.line;
        if (
          (section === 'calls' || section === 'sms' || section === 'contacts') &&
          typeof line === 'string'
        ) {
          const rec = parseLineToRecord(section, line, d.id);
          if (rec) {
            items.push({ ts: Number(data.ts || 0), rec });
          }
        }
      });
      items.sort((x, y) => x.ts - y.ts);
      onUpdates(items.map((x) => x.rec));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function clearUserBackup(uid: string): Promise<void> {
  const filesPath = `users/${uid}/files`;
  const updatesPath = `users/${uid}/updates`;
  const metaPath = `users/${uid}/meta/state`;

  try {
    const filesSnap = await getDocs(
      query(collection(db, 'users', uid, 'files'), where('uid', '==', uid), limit(100))
    );
    const updatesSnap = await getDocs(
      query(collection(db, 'users', uid, 'updates'), where('uid', '==', uid), limit(100))
    );

    const batch = writeBatch(db);
    filesSnap.docs.forEach((d) => batch.delete(d.ref));
    updatesSnap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${filesPath} / ${updatesPath}`);
  }

  try {
    await deleteDoc(doc(db, 'users', uid, 'meta', 'state'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, metaPath);
  }
}
