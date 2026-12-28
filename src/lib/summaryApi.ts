import type {
  WeeklySummaryInputPayload,
  WeeklySummaryResult,
} from './summaryShared';

export class SummaryApiError extends Error {
  readonly status: number;
  readonly retryAfterSeconds: number | null;

  constructor(
    message: string,
    status: number,
    retryAfterSeconds: number | null = null
  ) {
    super(message);
    this.name = 'SummaryApiError';
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export async function requestWeeklySummary(options: {
  idToken: string;
  payload: WeeklySummaryInputPayload;
  fetcher?: typeof fetch;
}): Promise<WeeklySummaryResult> {
  const fetcher = options.fetcher ?? fetch;
  const res = await fetcher('/api/weekly-summary', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${options.idToken}`,
    },
    body: JSON.stringify(options.payload),
  });

  let body: {
    sentences?: [string, string, string];
    model?: string;
    error?: string;
    retryAfterSeconds?: number;
  } = {};

  try {
    body = (await res.json()) as typeof body;
  } catch {
    // Non-JSON response (e.g. plain Vite dev server without vercel dev)
  }

  if (!res.ok) {
    if (res.status === 404 || (!body.error && res.status >= 500)) {
      throw new SummaryApiError(
        'The /api/weekly-summary serverless endpoint is unavailable here. Deploy to Vercel or run `vercel dev` with GEMINI_API_KEY configured.',
        res.status
      );
    }
    throw new SummaryApiError(
      body.error ?? `Weekly summary failed (${res.status}).`,
      res.status,
      typeof body.retryAfterSeconds === 'number' ? body.retryAfterSeconds : null
    );
  }

  if (
    !Array.isArray(body.sentences) ||
    body.sentences.length !== 3 ||
    typeof body.model !== 'string'
  ) {
    throw new SummaryApiError('Invalid response format from /api/weekly-summary.', 502);
  }

  return {
    sentences: body.sentences,
    model: body.model,
  };
}
