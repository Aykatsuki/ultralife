import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import { db, firebaseEnabled } from './firebase';
import { emit, subscribe } from './events';
import type { Profile } from './types';

/**
 * One small storage API used by every screen.
 * - Cloud mode: Firestore at users/{uid}/{collection}/{id}
 * - Local mode: AsyncStorage on this phone only (for testing without Firebase)
 * Reads are cached in memory so screens and widgets render instantly.
 */

let uid: string | null = null;
const cache = new Map<string, any>();
const listCache = new Map<string, any[]>();

export function setDataUser(id: string | null) {
  uid = id;
  cache.clear();
  listCache.clear();
}

const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v)); // Firestore rejects undefined
const key = (col: string, id: string) => `${col}/${id}`;
const localKey = (col: string, id: string) => `ul:${uid}:${col}:${id}`;
const localIndex = (col: string) => `ul:${uid}:${col}:__index`;

function requireUser() {
  if (!uid) throw new Error('Not signed in');
  return uid;
}

export async function getDocData<T>(col: string, id: string): Promise<T | null> {
  const u = requireUser();
  const k = key(col, id);
  if (cache.has(k)) return cache.get(k);
  let value: T | null = null;
  if (firebaseEnabled && db) {
    const snap = await getDoc(doc(db, 'users', u, col, id));
    value = snap.exists() ? (snap.data() as T) : null;
  } else {
    const raw = await AsyncStorage.getItem(localKey(col, id));
    value = raw ? JSON.parse(raw) : null;
  }
  cache.set(k, value);
  return value;
}

export async function setDocData<T extends object>(col: string, id: string, data: T): Promise<void> {
  const u = requireUser();
  const value = clean(data);
  cache.set(key(col, id), value);
  const list = listCache.get(col);
  if (list) {
    const row = { ...value, id };
    const i = list.findIndex((r) => r.id === id);
    listCache.set(col, i >= 0 ? list.map((r, j) => (j === i ? row : r)) : [...list, row]);
  }
  emit(col);
  if (firebaseEnabled && db) {
    await setDoc(doc(db, 'users', u, col, id), value);
  } else {
    await AsyncStorage.setItem(localKey(col, id), JSON.stringify(value));
    const idx: string[] = JSON.parse((await AsyncStorage.getItem(localIndex(col))) || '[]');
    if (!idx.includes(id)) {
      idx.push(id);
      await AsyncStorage.setItem(localIndex(col), JSON.stringify(idx));
    }
  }
}

export async function deleteDocData(col: string, id: string): Promise<void> {
  const u = requireUser();
  cache.set(key(col, id), null);
  const list = listCache.get(col);
  if (list) listCache.set(col, list.filter((r) => r.id !== id));
  emit(col);
  if (firebaseEnabled && db) {
    await deleteDoc(doc(db, 'users', u, col, id));
  } else {
    await AsyncStorage.removeItem(localKey(col, id));
    const idx: string[] = JSON.parse((await AsyncStorage.getItem(localIndex(col))) || '[]');
    await AsyncStorage.setItem(localIndex(col), JSON.stringify(idx.filter((x) => x !== id)));
  }
}

export async function listDocs<T>(col: string): Promise<(T & { id: string })[]> {
  const u = requireUser();
  if (listCache.has(col)) return listCache.get(col)!;
  let rows: (T & { id: string })[] = [];
  if (firebaseEnabled && db) {
    const snap = await getDocs(collection(db, 'users', u, col));
    rows = snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
  } else {
    const idx: string[] = JSON.parse((await AsyncStorage.getItem(localIndex(col))) || '[]');
    const pairs = await AsyncStorage.multiGet(idx.map((id) => localKey(col, id)));
    rows = pairs
      .map(([k, v], i) => (v ? { ...(JSON.parse(v) as T), id: idx[i] } : null))
      .filter(Boolean) as (T & { id: string })[];
  }
  rows.forEach((r) => cache.set(key(col, r.id), r));
  listCache.set(col, rows);
  return rows;
}

/* ---------- profile ---------- */

export async function loadProfile(userId: string): Promise<Profile | null> {
  if (firebaseEnabled && db) {
    const snap = await getDoc(doc(db, 'users', userId));
    return snap.exists() ? (snap.data() as Profile) : null;
  }
  const raw = await AsyncStorage.getItem(`ul:${userId}:profile`);
  return raw ? JSON.parse(raw) : null;
}

export async function saveProfile(p: Profile): Promise<void> {
  const value = clean(p);
  emit('profile');
  if (firebaseEnabled && db) {
    await setDoc(doc(db, 'users', p.uid), value);
  } else {
    await AsyncStorage.setItem(`ul:${p.uid}:profile`, JSON.stringify(value));
  }
}

/** Admin only — Firestore rules reject this call for everyone else. */
export async function listAllUsers(): Promise<Profile[]> {
  if (firebaseEnabled && db) {
    const snap = await getDocs(collection(db, 'users'));
    return snap.docs.map((d) => d.data() as Profile);
  }
  const keys = await AsyncStorage.getAllKeys();
  const profileKeys = keys.filter((k) => k.endsWith(':profile'));
  const pairs = await AsyncStorage.multiGet(profileKeys);
  return pairs.map(([, v]) => (v ? JSON.parse(v) : null)).filter(Boolean);
}

/* ---------- hooks ---------- */

/**
 * Load a document and keep it in sync with the rest of the app.
 * `update` is optimistic: the UI changes immediately, saving happens in the background.
 */
export function useDoc<T extends object>(col: string, id: string, fallback: () => T) {
  const [data, setData] = useState<T | null>(() => (cache.has(key(col, id)) ? cache.get(key(col, id)) ?? fallback() : null));
  const [loading, setLoading] = useState(!cache.has(key(col, id)));
  const fallbackRef = useRef(fallback);
  fallbackRef.current = fallback;

  const load = useCallback(async () => {
    try {
      const v = await getDocData<T>(col, id);
      setData(v ?? fallbackRef.current());
    } catch (e) {
      console.warn('load failed', col, id, e);
      setData(fallbackRef.current());
    } finally {
      setLoading(false);
    }
  }, [col, id]);

  useEffect(() => {
    setLoading(!cache.has(key(col, id)));
    load();
    return subscribe((topic) => {
      if (topic === col) {
        const v = cache.get(key(col, id));
        if (v !== undefined) setData(v ?? fallbackRef.current());
      }
    });
  }, [col, id, load]);

  const update = useCallback(
    (fn: (prev: T) => T) => {
      const prev = (cache.get(key(col, id)) as T | null) ?? data ?? fallbackRef.current();
      const next = fn(prev);
      setData(next);
      setDocData(col, id, next).catch((e) => console.warn('save failed', e));
      return next;
    },
    [col, id, data],
  );

  return { data, loading, update, reload: load };
}

/** Load every document in a collection and refresh when it changes. */
export function useCollection<T>(col: string) {
  const [rows, setRows] = useState<(T & { id: string })[]>(() => listCache.get(col) ?? []);
  const [loading, setLoading] = useState(!listCache.has(col));

  const load = useCallback(async () => {
    try {
      setRows(await listDocs<T>(col));
    } catch (e) {
      console.warn('list failed', col, e);
    } finally {
      setLoading(false);
    }
  }, [col]);

  useEffect(() => {
    load();
    return subscribe((topic) => {
      if (topic === col) load();
    });
  }, [col, load]);

  return { rows, loading, reload: load };
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
