import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";
import { getDatabase } from "firebase/database";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Object.values(config).every(Boolean);

const firebaseApp = () => (getApps().length ? getApp() : initializeApp(config));

export function getFirebaseAuth() {
  if (!isFirebaseConfigured) return null;
  return getAuth(firebaseApp());
}

export const useLiveData = isFirebaseConfigured && process.env.NEXT_PUBLIC_DATA_SOURCE === "firestore";

const databaseURL = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL;
export function getRtdb() {
  if (!isFirebaseConfigured || !databaseURL) return null;
  return getDatabase(firebaseApp(), databaseURL);
}

let db = null;
export function getDb() {
  if (!isFirebaseConfigured) return null;
  if (db) return db;
  const app = firebaseApp();
  try {
    db = typeof window === "undefined" ? getFirestore(app) : initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    db = getFirestore(app);
  }
  return db;
}

export async function adminFetch(url, body, contentType = "application/json") {
  const token = await getFirebaseAuth()?.currentUser?.getIdToken();
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": contentType, ...(token && { authorization: `Bearer ${token}` }) },
      body: contentType === "application/json" ? JSON.stringify(body ?? {}) : body,
    });
  } catch {
    throw new Error("Can't reach the server. Please try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
  return data;
}
