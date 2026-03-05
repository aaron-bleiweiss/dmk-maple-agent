import { initializeApp, getApps, cert, App } from "firebase-admin/app";
import { getFirestore, Firestore } from "firebase-admin/firestore";
import { getAuth as getAdminAuthFn, Auth } from "firebase-admin/auth";

let app: App;
let db: Firestore;
let adminAuth: Auth;

function getApp(): App {
  if (!app) {
    const existing = getApps();
    if (existing.length > 0) {
      app = existing[0];
    } else {
      const serviceAccount = JSON.parse(
        process.env.FIREBASE_SERVICE_ACCOUNT_KEY || "{}"
      );
      app = initializeApp({
        credential: cert(serviceAccount),
      });
    }
  }
  return app;
}

export function getDb(): Firestore {
  if (!db) {
    db = getFirestore(getApp());
  }
  return db;
}

export function getAdminAuth(): Auth {
  if (!adminAuth) {
    adminAuth = getAdminAuthFn(getApp());
  }
  return adminAuth;
}
