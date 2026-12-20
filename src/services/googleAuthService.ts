import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
] as const;

let authInstance: ReturnType<typeof getAuth> | null = null;
try {
  const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  authInstance = getAuth(firebaseApp);
} catch {
  authInstance = null;
}

const googleProvider = new GoogleAuthProvider();
for (const scope of GMAIL_SCOPES) {
  googleProvider.addScope(scope);
}
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// Strict in-memory token cache (never stored in localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

export interface GoogleAuthSnapshot {
  user: User | null;
  accessToken: string | null;
  needsAuth: boolean;
}

export function initGoogleAuth(
  onAuthChange: (snapshot: GoogleAuthSnapshot) => void
): () => void {
  if (!authInstance) {
    onAuthChange({ user: null, accessToken: null, needsAuth: true });
    return () => {};
  }
  return onAuthStateChanged(authInstance, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthChange({ user, accessToken: cachedAccessToken, needsAuth: false });
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthChange({ user, accessToken: null, needsAuth: true });
      }
    } else {
      cachedAccessToken = null;
      onAuthChange({ user: null, accessToken: null, needsAuth: true });
    }
  });
}

export async function signInWithGoogleGmail(): Promise<{
  user: User;
  accessToken: string;
}> {
  if (!authInstance) {
    throw new Error('Google Sign-In is unavailable in this environment.');
  }
  try {
    isSigningIn = true;
    const result = await signInWithPopup(authInstance, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google sign-in completed, but Gmail access permission was not granted.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getCachedGmailAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearCachedGmailAccessToken(): void {
  cachedAccessToken = null;
}

export async function signOutGoogleGmail(): Promise<void> {
  cachedAccessToken = null;
  if (authInstance) {
    await authInstance.signOut();
  }
}
