import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updateProfile as fbUpdateProfile,
  User,
} from 'firebase/auth';
import { auth, firebaseEnabled, ADMIN_EMAIL } from './firebase';
import { loadProfile, saveProfile, setDataUser, newId } from './data';
import { defaultProfile, Profile } from './types';

type SessionUser = { uid: string; email: string; emailVerified: boolean };

type AuthCtx = {
  user: SessionUser | null;
  profile: Profile | null;
  isAdmin: boolean;
  initializing: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (fn: (p: Profile) => Profile) => Promise<void>;
};

const Ctx = createContext<AuthCtx>(null as any);
export const useAuth = () => useContext(Ctx);

const isAdminEmail = (email?: string | null) => (email || '').trim().toLowerCase() === ADMIN_EMAIL;

/** Human-friendly messages for Firebase auth errors. */
export function authMessage(e: any): string {
  const code: string = e?.code || '';
  const map: Record<string, string> = {
    'auth/invalid-email': 'That email address doesn’t look right.',
    'auth/user-not-found': 'No account uses that email.',
    'auth/wrong-password': 'Incorrect email or password.',
    'auth/invalid-credential': 'Incorrect email or password.',
    'auth/email-already-in-use': 'An account already exists with that email.',
    'auth/weak-password': 'Use a password of at least 6 characters.',
    'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
    'auth/network-request-failed': 'No internet connection.',
  };
  return map[code] || e?.message || 'Something went wrong.';
}

/* ---------- local (device-only) accounts, used when Firebase isn't configured ---------- */
type LocalAccount = { uid: string; name: string; email: string; pw: string };
const ACCOUNTS = 'ul:accounts';
const SESSION = 'ul:session';
const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return String(h);
};
async function localAccounts(): Promise<Record<string, LocalAccount>> {
  return JSON.parse((await AsyncStorage.getItem(ACCOUNTS)) || '{}');
}
const err = (code: string) => Object.assign(new Error(code), { code });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [initializing, setInitializing] = useState(true);

  const attach = useCallback(async (u: SessionUser | null, name?: string) => {
    if (!u) {
      setDataUser(null);
      setUser(null);
      setProfile(null);
      return;
    }
    setDataUser(u.uid);
    let p = await loadProfile(u.uid).catch(() => null);
    if (!p) {
      p = defaultProfile(u.uid, u.email, name || u.email.split('@')[0], 'user');
      await saveProfile(p).catch(() => {});
    } else if (name && p.name !== name) {
      p = { ...p, name };
      await saveProfile(p).catch(() => {});
    }
    // The admin account is promoted once its email address is verified.
    const shouldBeAdmin = isAdminEmail(u.email) && (u.emailVerified || !firebaseEnabled);
    if (shouldBeAdmin && p.role !== 'admin') {
      p = { ...p, role: 'admin' };
      await saveProfile(p).catch(() => {});
    }
    setUser(u);
    setProfile(p);
  }, []);

  useEffect(() => {
    if (firebaseEnabled && auth) {
      return onAuthStateChanged(auth, async (fu: User | null) => {
        await attach(fu ? { uid: fu.uid, email: fu.email || '', emailVerified: fu.emailVerified } : null);
        setInitializing(false);
      });
    }
    (async () => {
      const uid = await AsyncStorage.getItem(SESSION);
      const accounts = await localAccounts();
      const acc = Object.values(accounts).find((a) => a.uid === uid);
      await attach(acc ? { uid: acc.uid, email: acc.email, emailVerified: true } : null);
      setInitializing(false);
    })();
  }, [attach]);

  const signIn = async (email: string, password: string) => {
    email = email.trim().toLowerCase();
    if (firebaseEnabled && auth) {
      await signInWithEmailAndPassword(auth, email, password);
      return;
    }
    const acc = (await localAccounts())[email];
    if (!acc || acc.pw !== hash(password)) throw err('auth/invalid-credential');
    await AsyncStorage.setItem(SESSION, acc.uid);
    await attach({ uid: acc.uid, email, emailVerified: true });
  };

  const signUp = async (name: string, email: string, password: string) => {
    email = email.trim().toLowerCase();
    if (password.length < 6) throw err('auth/weak-password');
    if (firebaseEnabled && auth) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await fbUpdateProfile(cred.user, { displayName: name }).catch(() => {});
      await sendEmailVerification(cred.user).catch(() => {});
      await attach({ uid: cred.user.uid, email, emailVerified: cred.user.emailVerified }, name);
      return;
    }
    const accounts = await localAccounts();
    if (accounts[email]) throw err('auth/email-already-in-use');
    const acc = { uid: 'local-' + newId(), name, email, pw: hash(password) };
    accounts[email] = acc;
    await AsyncStorage.setItem(ACCOUNTS, JSON.stringify(accounts));
    await AsyncStorage.setItem(SESSION, acc.uid);
    await attach({ uid: acc.uid, email, emailVerified: true }, name);
  };

  const resetPassword = async (email: string) => {
    email = email.trim().toLowerCase();
    if (firebaseEnabled && auth) {
      await sendPasswordResetEmail(auth, email);
      return;
    }
    throw new Error('Password reset emails need the cloud account set up (see README). In local test mode, just create a new account.');
  };

  const resendVerification = async () => {
    if (firebaseEnabled && auth?.currentUser) {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        const u = auth.currentUser;
        await attach({ uid: u.uid, email: u.email || '', emailVerified: true });
        return;
      }
      await sendEmailVerification(auth.currentUser);
    }
  };

  const signOut = async () => {
    if (firebaseEnabled && auth) await fbSignOut(auth);
    else {
      await AsyncStorage.removeItem(SESSION);
      await attach(null);
    }
  };

  const updateProfile = async (fn: (p: Profile) => Profile) => {
    if (!profile) return;
    const next = fn(profile);
    setProfile(next);
    await saveProfile(next);
  };

  const isAdmin = !!profile && (profile.role === 'admin' || (isAdminEmail(user?.email) && !!user?.emailVerified));

  return (
    <Ctx.Provider
      value={{ user, profile, isAdmin, initializing, signIn, signUp, resetPassword, resendVerification, signOut, updateProfile }}
    >
      {children}
    </Ctx.Provider>
  );
}
