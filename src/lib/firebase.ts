import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  getAdditionalUserInfo,
  GithubAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
  type UserCredential,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() ?? '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ?? '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() ?? '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() ?? '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() ?? '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

export { auth, db };

export function createGithubProvider(): GithubAuthProvider {
  const provider = new GithubAuthProvider();
  // Public repos only: NEVER request `repo` or `public_repo` (write) scope.
  provider.addScope('read:user');
  provider.setCustomParameters({ allow_signup: 'true' });
  return provider;
}

export interface GitHubSignInSession {
  user: User;
  githubAccessToken: string | null;
  githubUsername: string | null;
}

function extractGitHubSession(result: UserCredential): GitHubSignInSession {
  const credential = GithubAuthProvider.credentialFromResult(result);
  const additional = getAdditionalUserInfo(result);
  const profileLogin =
    typeof additional?.profile?.login === 'string'
      ? additional.profile.login
      : null;

  return {
    user: result.user,
    githubAccessToken: credential?.accessToken ?? null,
    githubUsername: additional?.username ?? profileLogin,
  };
}

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'GitHub sign-in popup was closed before finishing.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in provider.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Console -> Authentication -> Settings -> Authorized domains.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Firebase Auth. Check your connection and retry.';
    default:
      return error instanceof Error
        ? error.message
        : 'Could not complete GitHub sign-in.';
  }
}

export async function signInWithGitHub(): Promise<GitHubSignInSession> {
  if (!auth) {
    throw new Error(
      'Firebase is not configured yet. Add VITE_FIREBASE_* variables in .env.local or use Try demo.'
    );
  }
  const provider = createGithubProvider();
  const result = await signInWithPopup(auth, provider);
  return extractGitHubSession(result);
}

export async function reconnectGitHub(): Promise<GitHubSignInSession> {
  if (!auth) {
    throw new Error('Firebase is not configured yet.');
  }
  const provider = createGithubProvider();
  if (auth.currentUser) {
    try {
      const result = await reauthenticateWithPopup(auth.currentUser, provider);
      return extractGitHubSession(result);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code !== 'auth/user-mismatch') {
        throw err;
      }
    }
  }
  const result = await signInWithPopup(auth, provider);
  return extractGitHubSession(result);
}

export async function signOutFirebase(): Promise<void> {
  if (auth) {
    await signOut(auth);
  }
}

export function subscribeAuthState(
  callback: (user: User | null) => void
): () => void {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}
