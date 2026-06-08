/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

let app;
let db: any = null;
let auth: any = null;
let isFirebaseConfigured = false;

// Check if credentials are valid and not placeholders
if (
  firebaseConfig &&
  firebaseConfig.apiKey &&
  firebaseConfig.apiKey !== 'PLACEHOLDER_API_KEY' &&
  !firebaseConfig.apiKey.startsWith('MY_')
) {
  try {
    if (getApps().length === 0) {
      app = initializeApp(firebaseConfig);
    } else {
      app = getApp();
    }
    db = getFirestore(app);
    auth = getAuth(app);
    isFirebaseConfigured = true;
    console.log('Firebase successfully initialized.');
  } catch (err) {
    console.warn('Firebase failed to initialize, running in local-only mode:', err);
  }
} else {
  console.log('Running in secure local-only mode (Firebase not yet configured by user symbols).');
}

export { db, auth, isFirebaseConfigured };
export const googleProvider = auth ? new GoogleAuthProvider() : null;

export async function loginWithGoogle() {
  if (!auth) throw new Error('Firebase Authentication is not activated yet.');
  return signInWithPopup(auth, googleProvider!);
}

export async function logoutUser() {
  if (!auth) throw new Error('Firebase Authentication is not active.');
  return signOut(auth);
}

// Custom Error logging wrapper matching instructions
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  if (!auth) {
    console.error('Local mode error:', error);
    return;
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || null,
      isAnonymous: auth.currentUser?.isAnonymous || null,
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
