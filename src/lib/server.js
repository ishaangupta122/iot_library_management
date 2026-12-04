import "server-only";
import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getDatabase } from "firebase-admin/database";
import { NextResponse } from "next/server";
import { CONFIG } from "../config.js";
import { ADMIN_EMAILS, isAdminEmail, normalizeRoll } from "./utils.js";

function credential() {
  const { FIREBASE_CLIENT_EMAIL: clientEmail, FIREBASE_PRIVATE_KEY: privateKey } = process.env;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!clientEmail || !privateKey || !projectId) throw new Error("Firebase Admin credentials are not set.");
  return cert({ projectId, clientEmail, privateKey: privateKey.replace(/\\n/g, "\n") });
}

const app = () => (getApps().length ? getApp() : initializeApp({ credential: credential(), databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL }));

export const adminDb = () => getFirestore(app());
export const adminRtdb = () => getDatabase(app());
const adminAuth = async () => {
  const { getAuth } = await import("firebase-admin/auth");
  return getAuth(app());
};

const SYNC_EVERY_MS = 5 * 60_000;
let lastSync = { at: 0, list: "" };

export async function syncAdmins({ force = false } = {}) {
  const emails = ADMIN_EMAILS;
  const list = emails.join(",");
  if (!force && list === lastSync.list && Date.now() - lastSync.at < SYNC_EVERY_MS) return;

  const db = adminDb();
  const existing = await db.collection("admins").get();
  const have = new Set(existing.docs.map((d) => d.id));
  const batch = db.batch();
  let writes = 0;
  for (const doc of existing.docs) {
    if (!emails.includes(doc.id)) (batch.delete(doc.ref), writes++);
  }
  for (const email of emails) {
    if (!have.has(email)) (batch.set(db.doc(`admins/${email}`), { addedAt: new Date().toISOString() }), writes++);
  }
  if (writes) await batch.commit();
  lastSync = { at: Date.now(), list };
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const json = (body, status = 200) => NextResponse.json(body, { status });

export function route(handler) {
  return async (request) => {
    try {
      return await handler(request);
    } catch (error) {
      if (error instanceof ApiError) return json({ ok: false, error: error.message }, error.status);
      if (error?.code === 8 || error?.code === "resource-exhausted") {
        console.warn("Firestore daily quota reached");
        return json({ ok: false, error: "Reservations are paused for today because the library system has reached its daily limit. Please ask the library desk." }, 503);
      }
      console.error(error);
      return json({ ok: false, error: "Something went wrong on the server. Please try again." }, 500);
    }
  };
}

export async function readBody(request) {
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, "Invalid request.");
  }
}

async function verifyToken(token) {
  try {
    return await (await adminAuth()).verifyIdToken(token);
  } catch (error) {
    console.error("verifyIdToken failed, checking with Google instead:", error?.code ?? error?.message);
  }
  try {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${process.env.NEXT_PUBLIC_FIREBASE_API_KEY}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idToken: token }),
    });
    if (!res.ok) {
      console.error("Token rejected by Google:", res.status, await res.text());
      return null;
    }
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
    return claims.aud === process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ? claims : null;
  } catch (error) {
    console.error("Token check failed:", error?.message);
    return null;
  }
}

export async function requireAdmin(request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new ApiError(401, "Please sign in again.");
  const decoded = await verifyToken(token);
  if (!decoded) throw new ApiError(401, "Please sign in again.");
  if (!isAdminEmail(decoded.email)) throw new ApiError(403, "This account does not have admin access.");
  if (Date.now() / 1000 - decoded.auth_time > CONFIG.admin.sessionDays * 86_400) throw new ApiError(401, "Your session has expired. Please sign in again.");
  await withTimeout(syncAdmins());
  return decoded;
}

export function withTimeout(promise, ms = 10_000) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new ApiError(503, "The library system is busy right now. Please try again in a few minutes or ask the library desk.")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const BATCH_SIZE = 500;

export function parseStudentsCsv(text) {
  const students = new Map();
  let skipped = 0;
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  lines.forEach((line, i) => {
    const [first, ...rest] = line.split(",").map((c) => c.trim().replace(/^"|"$/g, "").trim());
    if (i === 0 && /roll/i.test(first)) return;
    const id = normalizeRoll(first);
    const name = rest.join(", ").trim();
    if (!id || !name) skipped += 1;
    else students.set(id, { id, name });
  });
  return { students: [...students.values()], skipped };
}

export async function putStudents(students) {
  const db = adminDb();
  for (let i = 0; i < students.length; i += BATCH_SIZE) {
    const batch = db.batch();
    for (const { id, name } of students.slice(i, i + BATCH_SIZE)) batch.set(db.doc(`students/${id}`), { name }, { merge: true });
    await batch.commit();
  }
}
