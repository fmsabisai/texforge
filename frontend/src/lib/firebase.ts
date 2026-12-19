import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as fbSignOut,
  browserLocalPersistence,
  setPersistence,
} from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const env = import.meta.env;

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch(() => {});
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
export const storage = getStorage(app);

/** Running inside the Tauri desktop shell (WebView2)? */
export const isDesktopApp =
  typeof window !== 'undefined' && ('__TEXFORGE_DESKTOP__' in window || '__TAURI_INTERNALS__' in window);

/** Compile API base: direct Cloud Run URL (300 s timeout), else Hosting's /api rewrite. */
export const COMPILER_URL: string = (env.VITE_COMPILER_URL || '').replace(/\/$/, '');
export const GITHUB_REPO: string = env.VITE_GITHUB_REPO || 'fmsabisai/texforge';

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGoogle() {
  // Popups are unreliable in desktop webviews and installed PWAs on some
  // systems; fall back to the full-page redirect flow there.
  const standalone = matchMedia('(display-mode: standalone)').matches;
  if (isDesktopApp) return signInWithRedirect(auth, provider);
  try {
    return await signInWithPopup(auth, provider);
  } catch (e: unknown) {
    const code = (e as { code?: string }).code || '';
    if (standalone || code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      return signInWithRedirect(auth, provider);
    }
    throw e;
  }
}

getRedirectResult(auth).catch(() => {});

export const signOut = () => fbSignOut(auth);
