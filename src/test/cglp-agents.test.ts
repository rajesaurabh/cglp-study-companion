import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractLyzrReply, kolkataDate, requestLyzrReply, requestVoiceToken } from '@/lib/cglp-agents.server';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('existing agent server adapters', () => {
  it('prefers the Lyzr response field and supports documented fallbacks', () => {
    expect(extractLyzrReply({ response: '  Primary answer  ', answer: 'Other' })).toBe('Primary answer');
    expect(extractLyzrReply({ data: { text: 'Fallback answer' } })).toBe('Fallback answer');
    expect(extractLyzrReply({ response: { text: 'Nested answer' } })).toBe('Nested answer');
    expect(extractLyzrReply({ response: '', data: {} })).toBeNull();
  });

  it('calls the existing Lyzr agent with the required body and server-only key', async () => {
    vi.stubEnv('LYZR_API_KEY', 'test-server-key');
    vi.stubEnv('LYZR_AGENT_ID', 'existing-agent');
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ response: 'Real answer' }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await requestLyzrReply({ message: 'Explain LTV', sessionId: 'cglp-1234abcd-123', userId: 'student-123e4567-e89b-42d3-a456-426614174000' });
    expect(result).toEqual({ reply: 'Real answer' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://agent-prod.studio.lyzr.ai/v3/inference/chat/');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json', 'x-api-key': 'test-server-key' });
    expect(JSON.parse(String(init.body))).toEqual({
      user_id: 'student-123e4567-e89b-42d3-a456-426614174000',
      agent_id: 'existing-agent', session_id: 'cglp-1234abcd-123', message: 'Explain LTV',
    });
  });

  it('returns a friendly error instead of an upstream Lyzr failure', async () => {
    vi.stubEnv('LYZR_API_KEY', 'test-server-key');
    vi.stubEnv('LYZR_AGENT_ID', 'existing-agent');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('private upstream detail', { status: 500 })));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await requestLyzrReply({ message: 'Question', sessionId: 'cglp-1234abcd-123', userId: 'student-123e4567-e89b-42d3-a456-426614174000' });
    expect(result).toEqual({ error: 'The tutor is taking a little break. Please try again.' });
    expect(JSON.stringify(result)).not.toContain('private upstream detail');
  });

  it('registers a call with the existing Smallest agent and returns only the short-lived token', async () => {
    vi.stubEnv('SMALLEST_API_KEY', 'test-server-key');
    vi.stubEnv('SMALLEST_AGENT_ID', 'existing-voice-agent');
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ status: true, data: { access_token: 'wct_test', expires_in: 30 } }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await requestVoiceToken();
    expect(result).toEqual({ token: 'wct_test', agentId: 'existing-voice-agent' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.smallest.ai/atoms/v1/conversation/register-call');
    expect(init.headers).toEqual({ Authorization: 'Bearer test-server-key', 'Content-Type': 'application/json' });
    expect(JSON.parse(String(init.body))).toEqual({ agent_id: 'existing-voice-agent' });
  });

  it('uses the Asia/Kolkata calendar date for daily voice limits', () => {
    expect(kolkataDate(new Date('2026-01-01T18:29:59Z'))).toBe('2026-01-01');
    expect(kolkataDate(new Date('2026-01-01T18:30:00Z'))).toBe('2026-01-02');
  });
});
