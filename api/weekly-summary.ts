import { GoogleGenAI } from '@google/genai';
import { importX509, jwtVerify } from 'jose';
import {
  buildSummaryPrompt,
  parseThreeSentenceResponse,
  validateWeeklySummaryInput,
} from '../src/lib/summaryShared';

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/service_accounts/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const SUMMARY_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    whatHappened: {
      type: 'string',
      description: 'Sentence 1: factual summary of commits, active vs quiet projects, and wins.',
    },
    mainBlocker: {
      type: 'string',
      description: 'Sentence 2: main blocker with exact count and example, or honest note if < 5 logs.',
    },
    oneNextAction: {
      type: 'string',
      description: 'Sentence 3: one practical, respectful next step for one project.',
    },
  },
  required: ['whatHappened', 'mainBlocker', 'oneNextAction'],
};

const SYSTEM_INSTRUCTION = [
  'You are an honest, grounded engineering coach writing a weekly developer check-in.',
  'Always output exactly 3 short, direct sentences (one per schema field).',
  'Be honest and practical, never insulting, preachy, or generic.',
  'Cite exact numbers and real repo names/notes from the JSON snapshot.',
  'If totalProblemLogs < 5, NEVER claim a main blocker pattern — state the count honestly.',
].join(' ');

let cachedCerts: Record<string, string> | null = null;
let cachedCertsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }

  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to load Firebase public certificates (${res.status}).`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') ?? '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = certs;
  cachedCertsExpiresAt = now + maxAgeSec * 1000;
  return certs;
}

async function verifyFirebaseBearerToken(
  authHeader: string | null,
  projectId: string
): Promise<string> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Missing Bearer token');
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new Error('Empty Bearer token');
  }

  const certs = await getFirebasePublicCerts();

  const { payload } = await jwtVerify(
    token,
    async (header) => {
      const kid = header.kid;
      if (!kid || !certs[kid]) {
        throw new Error('Unknown Firebase signing key');
      }
      return importX509(certs[kid], header.alg ?? 'RS256');
    },
    {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ['RS256'],
    }
  );

  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    throw new Error('Invalid Firebase UID subject');
  }

  return payload.sub;
}

export async function POST(request: Request): Promise<Response> {
  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    '';
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim() ?? '';

  if (!projectId) {
    console.error('Missing FIREBASE_PROJECT_ID environment variable.');
    return Response.json(
      { error: 'Server is missing FIREBASE_PROJECT_ID configuration.' },
      { status: 503 }
    );
  }

  if (!geminiApiKey) {
    console.error('Missing GEMINI_API_KEY environment variable.');
    return Response.json(
      { error: 'GEMINI_API_KEY is not configured on the server yet.' },
      { status: 503 }
    );
  }

  try {
    await verifyFirebaseBearerToken(
      request.headers.get('authorization'),
      projectId
    );
  } catch (authError) {
    console.error('Firebase token verification failed:', authError);
    return Response.json(
      { error: 'Unauthorized: please sign in again before generating an AI summary.' },
      { status: 401 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const payload = validateWeeklySummaryInput(rawBody);
  if (!payload) {
    return Response.json(
      { error: 'Invalid weekly summary snapshot payload.' },
      { status: 400 }
    );
  }

  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-helium';

  try {
    const ai = new GoogleGenAI({ apiKey: geminiApiKey });
    const interaction = await ai.interactions.create({
      model,
      store: false,
      system_instruction: SYSTEM_INSTRUCTION,
      input: buildSummaryPrompt(payload),
      generation_config: {
        thinking_level: 'minimal',
        max_output_tokens: 512,
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: SUMMARY_RESPONSE_SCHEMA,
      },
    });

    const outputText = interaction.output_text ?? '';
    const sentences = parseThreeSentenceResponse(outputText);

    if (!sentences) {
      console.error('Unexpected Gemini summary output:', outputText);
      return Response.json(
        { error: 'Gemini returned an unexpected summary format. Please retry.' },
        { status: 502 }
      );
    }

    return Response.json({ sentences, model }, { status: 200 });
  } catch (err) {
    console.error('Gemini weekly summary generation error:', err);
    const status =
      typeof err === 'object' &&
      err !== null &&
      'status' in err &&
      typeof (err as { status: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;

    if (status === 429) {
      return Response.json(
        {
          error: 'Gemini free-tier rate limit reached. Wait a minute and try again.',
          retryAfterSeconds: 60,
        },
        { status: 429 }
      );
    }

    return Response.json(
      { error: 'Could not generate weekly AI summary right now. Please retry.' },
      { status: 502 }
    );
  }
}
