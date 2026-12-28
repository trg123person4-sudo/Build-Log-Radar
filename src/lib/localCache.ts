import type { RadarLog, RepoActivity } from '../types/radar';

export interface CachedUserWorkspace {
  githubUsername: string | null;
  repos: RepoActivity[];
  logs: RadarLog[];
  thresholdDays: number;
  includeForks: boolean;
  lastSyncedAtMs: number | null;
}

const STORAGE_PREFIX = 'build_log_radar_v1_';

export function loadLocalWorkspace(uid: string): CachedUserWorkspace | null {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedUserWorkspace>;
    return {
      githubUsername:
        typeof parsed.githubUsername === 'string' ? parsed.githubUsername : null,
      repos: Array.isArray(parsed.repos) ? parsed.repos : [],
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      thresholdDays:
        typeof parsed.thresholdDays === 'number' ? parsed.thresholdDays : 4,
      includeForks: Boolean(parsed.includeForks),
      lastSyncedAtMs:
        typeof parsed.lastSyncedAtMs === 'number' ? parsed.lastSyncedAtMs : null,
    };
  } catch {
    return null;
  }
}

export function saveLocalWorkspace(
  uid: string,
  workspace: CachedUserWorkspace
): void {
  try {
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${uid}`,
      JSON.stringify(workspace)
    );
  } catch {
    // Ignore storage quota errors
  }
}
