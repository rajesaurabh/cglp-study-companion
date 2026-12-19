export type LyzrReplyResult = { reply: string } | { error: string };
export type VoiceTokenResult = { token: string; agentId: string } | { error: string };

const CHAT_ERROR = 'The tutor is taking a little break. Please try again.';
const VOICE_ERROR = 'Voice is unavailable right now. Please try again.';

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : null;
}

function textFromCandidate(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  const record = asRecord(value);
  if (!record) return null;
  for (const key of ['text', 'response', 'content', 'answer']) {
    const nested = record[key];
    if (typeof nested === 'string' && nested.trim()) return nested.trim();
  }
  return null;
}

export function extractLyzrReply(payload: unknown): string | null {
  const body = asRecord(payload);
  if (!body) return null;
  const data = asRecord(body['data']);
  const candidates = [
    body['response'], body['answer'], body['text'], body['message'], body['output'],
    data?.['response'], data?.['answer'], data?.['text'], data?.['message'], data?.['output'],
  ];
  for (const candidate of candidates) {
    const text = textFromCandidate(candidate);
    if (text) return text;
  }
  return null;
}

function responseShape(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return 'string';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  if (value === null) return 'null';
  if (Array.isArray(value)) return depth >= 2 ? 'array' : [responseShape(value[0], depth + 1)];
  const record = asRecord(value);
  if (!record) return typeof value;
  if (depth >= 2) return 'object';
  return Object.fromEntries(Object.entries(record).slice(0, 30).map(([key, nested]) => [key, responseShape(nested, depth + 1)]));
}

export async function requestLyzrReply(input: {
  message: string;
  sessionId: string;
  userId: string;
}): Promise<LyzrReplyResult> {
  const apiKey = process.env['LYZR_API_KEY'];
  const agentId = process.env['LYZR_AGENT_ID'];
  if (!apiKey || !agentId) {
    console.error('[CGLP] Lyzr credentials are not configured.');
    return { error: CHAT_ERROR };
  }

  try {
    const response = await fetch('https://agent-prod.studio.lyzr.ai/v3/inference/chat/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
      body: JSON.stringify({
        user_id: input.userId,
        agent_id: agentId,
        session_id: input.sessionId,
        message: input.message,
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) {
      console.error(`[CGLP] Lyzr returned HTTP ${response.status}.`);
      return { error: CHAT_ERROR };
    }
    const payload: unknown = await response.json();
    console.info('[CGLP] Lyzr response shape:', JSON.stringify(responseShape(payload)));
    const reply = extractLyzrReply(payload);
    return reply ? { reply } : { error: CHAT_ERROR };
  } catch (error) {
    console.error('[CGLP] Lyzr request failed:', error instanceof Error ? error.name : 'Unknown error');
    return { error: CHAT_ERROR };
  }
}

export async function requestVoiceToken(): Promise<VoiceTokenResult> {
  const apiKey = process.env['SMALLEST_API_KEY'];
  const agentId = process.env['SMALLEST_AGENT_ID'];
  if (!apiKey || !agentId) {
    console.error('[CGLP] Smallest AI credentials are not configured.');
    return { error: VOICE_ERROR };
  }

  try {
    const response = await fetch('https://api.smallest.ai/atoms/v1/conversation/register-call', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ agent_id: agentId }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      console.error(`[CGLP] Smallest AI returned HTTP ${response.status}.`);
      return { error: VOICE_ERROR };
    }
    const payload: unknown = await response.json();
    const data = asRecord(asRecord(payload)?.['data']);
    const token = data?.['access_token'];
    if (typeof token !== 'string' || !token) {
      console.error('[CGLP] Smallest AI response did not contain an access token.');
      return { error: VOICE_ERROR };
    }
    return { token, agentId };
  } catch (error) {
    console.error('[CGLP] Smallest AI token request failed:', error instanceof Error ? error.name : 'Unknown error');
    return { error: VOICE_ERROR };
  }
}

export function kolkataDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values['year']}-${values['month']}-${values['day']}`;
}
