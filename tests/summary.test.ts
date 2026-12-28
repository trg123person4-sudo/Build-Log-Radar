import { describe, expect, it } from 'vitest';
import {
  buildSummaryPrompt,
  buildWeeklySummaryPayload,
  getLocalWeekKey,
  parseThreeSentenceResponse,
  validateWeeklySummaryInput,
} from '../src/lib/summaryShared';
import { requestWeeklySummary, SummaryApiError } from '../src/lib/summaryApi';
import { POST as weeklySummaryPost } from '../api/weekly-summary';
import { computeDashboardStats } from '../src/lib/radar';
import { createDemoDataset } from '../src/data/demoData';

describe('Weekly AI summary helpers & API client', () => {
  const fixedNow = new Date(2026, 11, 28, 21, 0, 0).getTime();

  it('computes ISO week key and builds bounded snapshot payload', () => {
    const demo = createDemoDataset(fixedNow);
    const stats = computeDashboardStats(demo.repos, demo.logs, 4, fixedNow);
    const weekKey = getLocalWeekKey(fixedNow);

    expect(weekKey).toMatch(/^\d{4}-W\d{2}$/);

    const payload = buildWeeklySummaryPayload({
      weekKey,
      thresholdDays: 4,
      stats,
      logs: demo.logs,
      repos: demo.repos,
    });

    expect(payload.totalProblemLogs).toBe(4);
    expect(payload.repos.length).toBe(5);

    const validated = validateWeeklySummaryInput(payload);
    expect(validated).not.toBeNull();
    expect(validateWeeklySummaryInput({ bad: true })).toBeNull();

    const prompt = buildSummaryPrompt(validated!);
    expect(prompt).toContain('DO NOT claim a main blocker pattern');
  });

  it('parses valid 3-sentence JSON responses and rejects malformed ones', () => {
    const valid = parseThreeSentenceResponse(
      JSON.stringify({
        whatHappened: 'You pushed 12 commits across 2 repos.',
        mainBlocker: 'Unclear next step appeared in 3 of 6 logs.',
        oneNextAction: 'Open pulse-cli and write the next test.',
      })
    );
    expect(valid).toEqual([
      'You pushed 12 commits across 2 repos.',
      'Unclear next step appeared in 3 of 6 logs.',
      'Open pulse-cli and write the next test.',
    ]);

    expect(parseThreeSentenceResponse('not json')).toBeNull();
    expect(
      parseThreeSentenceResponse(
        JSON.stringify({ whatHappened: 'One', mainBlocker: '', oneNextAction: 'Three' })
      )
    ).toBeNull();
  });

  it('sends Firebase Bearer token and surfaces 429 rate-limit errors cleanly', async () => {
    const demo = createDemoDataset(fixedNow);
    const stats = computeDashboardStats(demo.repos, demo.logs, 4, fixedNow);
    const payload = buildWeeklySummaryPayload({
      weekKey: '2026-W53',
      thresholdDays: 4,
      stats,
      logs: demo.logs,
      repos: demo.repos,
    });

    let capturedAuth = '';
    const okFetch: typeof fetch = async (_url, init) => {
      capturedAuth = (init?.headers as Record<string, string>)?.Authorization ?? '';
      return new Response(
        JSON.stringify({
          sentences: ['Sentence 1.', 'Sentence 2.', 'Sentence 3.'],
          model: 'gemini-helium',
        }),
        { status: 200 }
      );
    };

    const res = await requestWeeklySummary({
      idToken: 'fake-jwt',
      payload,
      fetcher: okFetch,
    });
    expect(capturedAuth).toBe('Bearer fake-jwt');
    expect(res.sentences).toHaveLength(3);
    expect(res.model).toBe('gemini-helium');

    const rateLimitFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: 'Gemini free-tier rate limit reached.',
          retryAfterSeconds: 60,
        }),
        { status: 429 }
      );

    await expect(
      requestWeeklySummary({
        idToken: 'fake-jwt',
        payload,
        fetcher: rateLimitFetch,
      })
    ).rejects.toBeInstanceOf(SummaryApiError);
  });

  it('rejects unconfigured or unauthenticated requests to /api/weekly-summary handler', async () => {
    const prevProject = process.env.FIREBASE_PROJECT_ID;
    const prevViteProject = process.env.VITE_FIREBASE_PROJECT_ID;
    const prevKey = process.env.GEMINI_API_KEY;

    delete process.env.FIREBASE_PROJECT_ID;
    delete process.env.VITE_FIREBASE_PROJECT_ID;
    delete process.env.GEMINI_API_KEY;

    const missingConfigRes = await weeklySummaryPost(
      new Request('http://localhost/api/weekly-summary', { method: 'POST' })
    );
    expect(missingConfigRes.status).toBe(503);

    process.env.FIREBASE_PROJECT_ID = 'demo-project';
    process.env.GEMINI_API_KEY = 'fake-server-key';

    const unauthRes = await weeklySummaryPost(
      new Request('http://localhost/api/weekly-summary', { method: 'POST' })
    );
    expect(unauthRes.status).toBe(401);

    if (prevProject !== undefined) process.env.FIREBASE_PROJECT_ID = prevProject;
    else delete process.env.FIREBASE_PROJECT_ID;
    if (prevViteProject !== undefined) process.env.VITE_FIREBASE_PROJECT_ID = prevViteProject;
    else delete process.env.VITE_FIREBASE_PROJECT_ID;
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    else delete process.env.GEMINI_API_KEY;
  });
});
