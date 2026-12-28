import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore';
import { db } from './firebase';
import { clampThresholdDays, DEFAULT_THRESHOLD_DAYS } from './radar';
import type {
  LogKind,
  RadarLog,
  RepoActivity,
  StallReason,
  WeeklySummaryRecord,
} from '../types/radar';

export interface UserProfileRecord {
  uid: string;
  githubUsername: string;
  displayName: string;
  avatarUrl: string;
  stallThresholdDays: number;
  includeForks: boolean;
  lastSyncedAtMs: number | null;
}

export interface LoadedFirestoreWorkspace {
  profile: UserProfileRecord | null;
  repos: RepoActivity[];
  logs: RadarLog[];
}

export const MAX_NOTE_LENGTH = 280;
export const MAX_DESCRIPTION_LENGTH = 500;
export const MAX_COMMIT_MSG_LENGTH = 200;
export const MAX_LOGS_FETCH = 200;

export function truncateText(value: string, maxLen: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return trimmed.slice(0, maxLen);
}

function timestampToMs(value: unknown): number | null {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return null;
}

export function mapUserDoc(
  uid: string,
  data: DocumentData
): UserProfileRecord {
  return {
    uid,
    githubUsername:
      typeof data.githubUsername === 'string' ? data.githubUsername : '',
    displayName: typeof data.displayName === 'string' ? data.displayName : '',
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : '',
    stallThresholdDays:
      typeof data.stallThresholdDays === 'number'
        ? clampThresholdDays(data.stallThresholdDays)
        : DEFAULT_THRESHOLD_DAYS,
    includeForks: Boolean(data.includeForks),
    lastSyncedAtMs: timestampToMs(data.lastSyncedAt),
  };
}

export function mapRepoDoc(
  repoId: string,
  data: DocumentData
): RepoActivity | null {
  if (typeof data.name !== 'string' || typeof data.fullName !== 'string') {
    return null;
  }

  const commitEpochsMs = Array.isArray(data.commitEpochsMs)
    ? data.commitEpochsMs.filter(
        (n): n is number => typeof n === 'number' && Number.isFinite(n)
      )
    : [];

  return {
    repoId: typeof data.repoId === 'string' ? data.repoId : repoId,
    name: data.name,
    fullName: data.fullName,
    htmlUrl: typeof data.htmlUrl === 'string' ? data.htmlUrl : '',
    description: typeof data.description === 'string' ? data.description : '',
    language: typeof data.language === 'string' ? data.language : null,
    isFork: Boolean(data.isFork),
    pushedAtMs: timestampToMs(data.pushedAt) ?? Date.now(),
    lastCommitAtMs: timestampToMs(data.lastCommitAt),
    lastCommitMessage:
      typeof data.lastCommitMessage === 'string'
        ? data.lastCommitMessage
        : null,
    commitEpochsMs,
  };
}

export function mapLogDoc(id: string, data: DocumentData): RadarLog | null {
  const kind = data.kind;
  if (kind !== 'stall' && kind !== 'blocker' && kind !== 'win') {
    return null;
  }

  return {
    id,
    kind: kind as LogKind,
    repoId: typeof data.repoId === 'string' ? data.repoId : null,
    repoName: typeof data.repoName === 'string' ? data.repoName : null,
    reason: typeof data.reason === 'string' ? (data.reason as StallReason) : null,
    note: typeof data.note === 'string' ? data.note : '',
    gapStartDay: typeof data.gapStartDay === 'string' ? data.gapStartDay : null,
    gapEndDay: typeof data.gapEndDay === 'string' ? data.gapEndDay : null,
    gapDays: typeof data.gapDays === 'number' ? data.gapDays : null,
    createdAtMs: timestampToMs(data.createdAt) ?? Date.now(),
  };
}

export function formatFirestoreError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  switch (code) {
    case 'permission-denied':
      return 'Firestore permission denied. Deploy firestore.rules to your Firebase project and verify you are signed in.';
    case 'unavailable':
      return 'Firestore is temporarily unavailable or offline. Your changes may not have synced yet.';
    case 'failed-precondition':
      return 'Firestore database is not initialized in this Firebase project yet.';
    default:
      return error instanceof Error
        ? error.message
        : 'Firestore operation failed.';
  }
}

function requireDb(instance: Firestore | null = db): Firestore {
  if (!instance) {
    throw new Error('Firestore is not configured.');
  }
  return instance;
}

export async function loadFirestoreWorkspace(
  uid: string,
  instance: Firestore | null = db
): Promise<LoadedFirestoreWorkspace> {
  const firestore = requireDb(instance);

  const userRef = doc(firestore, 'users', uid);
  const reposRef = collection(firestore, 'users', uid, 'repos');
  const logsRef = query(
    collection(firestore, 'users', uid, 'logs'),
    orderBy('createdAt', 'desc'),
    limit(MAX_LOGS_FETCH)
  );

  const [userSnap, reposSnap, logsSnap] = await Promise.all([
    getDoc(userRef),
    getDocs(reposRef),
    getDocs(logsRef),
  ]);

  const profile = userSnap.exists() ? mapUserDoc(uid, userSnap.data()) : null;

  const repos: RepoActivity[] = [];
  reposSnap.forEach((docSnap) => {
    const mapped = mapRepoDoc(docSnap.id, docSnap.data());
    if (mapped) repos.push(mapped);
  });

  const logs: RadarLog[] = [];
  logsSnap.forEach((docSnap) => {
    const mapped = mapLogDoc(docSnap.id, docSnap.data());
    if (mapped) logs.push(mapped);
  });

  return { profile, repos, logs };
}

export async function upsertUserProfile(
  uid: string,
  payload: {
    githubUsername: string;
    displayName: string;
    avatarUrl: string;
    stallThresholdDays: number;
    includeForks: boolean;
    lastSyncedAtMs: number | null;
  },
  instance: Firestore | null = db
): Promise<void> {
  const firestore = requireDb(instance);
  const userRef = doc(firestore, 'users', uid);
  const existing = await getDoc(userRef);

  const fields = {
    uid,
    githubUsername: truncateText(payload.githubUsername, 64),
    displayName: truncateText(payload.displayName, 120),
    avatarUrl: truncateText(payload.avatarUrl, 500),
    stallThresholdDays: clampThresholdDays(payload.stallThresholdDays),
    includeForks: Boolean(payload.includeForks),
    lastSyncedAt:
      payload.lastSyncedAtMs !== null
        ? Timestamp.fromMillis(payload.lastSyncedAtMs)
        : null,
    updatedAt: serverTimestamp(),
  };

  if (existing.exists()) {
    await updateDoc(userRef, fields);
  } else {
    await setDoc(userRef, {
      ...fields,
      createdAt: serverTimestamp(),
    });
  }
}

export async function updateUserPreferences(
  uid: string,
  prefs: {
    githubUsername?: string;
    displayName?: string;
    avatarUrl?: string;
    stallThresholdDays?: number;
    includeForks?: boolean;
  },
  instance: Firestore | null = db
): Promise<void> {
  const firestore = requireDb(instance);
  const userRef = doc(firestore, 'users', uid);
  const existing = await getDoc(userRef);

  if (!existing.exists()) {
    await setDoc(userRef, {
      uid,
      githubUsername: truncateText(prefs.githubUsername ?? '', 64),
      displayName: truncateText(prefs.displayName ?? '', 120),
      avatarUrl: truncateText(prefs.avatarUrl ?? '', 500),
      stallThresholdDays: clampThresholdDays(
        prefs.stallThresholdDays ?? DEFAULT_THRESHOLD_DAYS
      ),
      includeForks: Boolean(prefs.includeForks),
      lastSyncedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return;
  }

  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof prefs.stallThresholdDays === 'number') {
    patch.stallThresholdDays = clampThresholdDays(prefs.stallThresholdDays);
  }
  if (typeof prefs.includeForks === 'boolean') {
    patch.includeForks = prefs.includeForks;
  }
  await updateDoc(userRef, patch);
}

export async function saveSyncedReposToFirestore(
  uid: string,
  repos: RepoActivity[],
  instance: Firestore | null = db
): Promise<void> {
  const firestore = requireDb(instance);
  const reposCol = collection(firestore, 'users', uid, 'repos');
  const existingSnap = await getDocs(reposCol);

  const nextIds = new Set(repos.map((r) => r.repoId));
  const batch = writeBatch(firestore);

  existingSnap.forEach((docSnap) => {
    if (!nextIds.has(docSnap.id)) {
      batch.delete(docSnap.ref);
    }
  });

  for (const repo of repos) {
    const repoRef = doc(firestore, 'users', uid, 'repos', repo.repoId);
    batch.set(repoRef, {
      uid,
      repoId: repo.repoId,
      name: truncateText(repo.name, 120),
      fullName: truncateText(repo.fullName, 200),
      htmlUrl: truncateText(repo.htmlUrl, 500),
      description: truncateText(repo.description, MAX_DESCRIPTION_LENGTH),
      language: repo.language ? truncateText(repo.language, 60) : null,
      isFork: Boolean(repo.isFork),
      pushedAt: Timestamp.fromMillis(repo.pushedAtMs),
      lastCommitAt:
        repo.lastCommitAtMs !== null
          ? Timestamp.fromMillis(repo.lastCommitAtMs)
          : null,
      lastCommitMessage: repo.lastCommitMessage
        ? truncateText(repo.lastCommitMessage, MAX_COMMIT_MSG_LENGTH)
        : null,
      commitEpochsMs: repo.commitEpochsMs.slice(0, 200),
      syncedAt: serverTimestamp(),
    });
  }

  await batch.commit();
}

export async function saveRadarLogToFirestore(
  uid: string,
  log: RadarLog,
  instance: Firestore | null = db
): Promise<void> {
  const firestore = requireDb(instance);
  const logRef = doc(firestore, 'users', uid, 'logs', log.id);
  const existing = await getDoc(logRef);

  const shared = {
    uid,
    kind: log.kind,
    repoId: log.repoId,
    repoName: log.repoName ? truncateText(log.repoName, 120) : null,
    reason: log.reason,
    note: truncateText(log.note, MAX_NOTE_LENGTH),
    gapStartDay: log.gapStartDay,
    gapEndDay: log.gapEndDay,
    gapDays: log.gapDays,
    updatedAt: serverTimestamp(),
  };

  if (existing.exists()) {
    await updateDoc(logRef, shared);
  } else {
    await setDoc(logRef, {
      ...shared,
      createdAt: Timestamp.fromMillis(log.createdAtMs),
    });
  }
}

export function mapSummaryDoc(
  weekKey: string,
  data: DocumentData
): WeeklySummaryRecord | null {
  if (
    !Array.isArray(data.sentences) ||
    data.sentences.length !== 3 ||
    data.sentences.some((s) => typeof s !== 'string')
  ) {
    return null;
  }

  return {
    weekKey: typeof data.weekKey === 'string' ? data.weekKey : weekKey,
    sentences: [
      String(data.sentences[0]),
      String(data.sentences[1]),
      String(data.sentences[2]),
    ],
    logCountUsed:
      typeof data.logCountUsed === 'number' ? data.logCountUsed : 0,
    repoCountUsed:
      typeof data.repoCountUsed === 'number' ? data.repoCountUsed : 0,
    model: typeof data.model === 'string' ? data.model : 'gemini-helium',
    generatedAtMs: timestampToMs(data.generatedAt) ?? Date.now(),
  };
}

export async function loadWeeklySummaryFromFirestore(
  uid: string,
  weekKey: string,
  instance: Firestore | null = db
): Promise<WeeklySummaryRecord | null> {
  const firestore = requireDb(instance);
  const summaryRef = doc(firestore, 'users', uid, 'summaries', weekKey);
  const snap = await getDoc(summaryRef);
  if (!snap.exists()) return null;
  return mapSummaryDoc(weekKey, snap.data());
}

export async function saveWeeklySummaryToFirestore(
  uid: string,
  summary: WeeklySummaryRecord,
  instance: Firestore | null = db
): Promise<void> {
  const firestore = requireDb(instance);
  const summaryRef = doc(
    firestore,
    'users',
    uid,
    'summaries',
    summary.weekKey
  );
  await setDoc(summaryRef, {
    uid,
    weekKey: summary.weekKey,
    sentences: summary.sentences.map((s) => truncateText(s, 400)),
    logCountUsed: Math.max(0, Math.round(summary.logCountUsed)),
    repoCountUsed: Math.max(0, Math.round(summary.repoCountUsed)),
    model: truncateText(summary.model, 80),
    generatedAt: serverTimestamp(),
  });
}

export async function deleteRadarLogFromFirestore(
  uid: string,
  logId: string,
  instance: Firestore | null = db
): Promise<void> {
  const firestore = requireDb(instance);
  await deleteDoc(doc(firestore, 'users', uid, 'logs', logId));
}
