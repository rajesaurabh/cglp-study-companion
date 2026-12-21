import { act, fireEvent, render, screen, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Assistant, CHAT_KEY, MODE_KEY, USER_KEY, ChatPanel, createSessionId, readConversation, readMessages } from '@/components/cglp/assistant';
import { getVoiceAllowance, sendChatMessage } from '@/lib/cglp.functions';

vi.mock('@/lib/cglp.functions', () => ({
  sendChatMessage: vi.fn(),
  getVoiceAllowance: vi.fn(),
  createVoiceToken: vi.fn(),
  finishVoiceCall: vi.fn(),
}));
vi.mock('@tanstack/react-start', async importOriginal => ({
  ...await importOriginal(),
  useServerFn: (fn: unknown) => fn,
}));

const chatMock = vi.mocked(sendChatMessage);
function renderAssistant() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}><Assistant /></QueryClientProvider>);
}
async function settle() {
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  chatMock.mockReset();
  vi.mocked(getVoiceAllowance).mockResolvedValue({ remainingSeconds: 600 });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('CGLP live chat rules', () => {
  it('sends through Lyzr with anonymous and session IDs, renders Markdown, and copies the reply', async () => {
    let resolveReply!: (value: { reply: string }) => void;
    chatMock.mockReturnValue(new Promise(resolve => { resolveReply = resolve; }) as ReturnType<typeof sendChatMessage>);
    renderAssistant();
    const input = screen.getByLabelText('Your gold loan question');
    fireEvent.change(input, { target: { value: 'Explain LTV in simple terms' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(screen.getByText('Explain LTV in simple terms')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();
    await settle();
    const request = chatMock.mock.calls[0]?.[0] as { data: { message: string; userId: string; sessionId: string } } | undefined;
    expect(request?.data.message).toBe('Explain LTV in simple terms');
    expect(request?.data.userId).toMatch(/^student-[0-9a-f-]{36}$/);
    expect(request?.data.sessionId).toMatch(/^cglp-[a-f0-9]{8}-\d+$/);
    await act(async () => { resolveReply({ reply: '**LTV** means loan-to-value.' }); await Promise.resolve(); });
    expect(screen.getByText('LTV')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy reply' }));
    await settle();
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('**LTV** means loan-to-value.');
    const stored = readConversation(localStorage.getItem(CHAT_KEY));
    expect(stored.messages).toHaveLength(2);
    expect(stored.sessionId).toBe(request?.data.sessionId);
  });

  it('New chat clears messages, creates a fresh session, and ignores the old reply', async () => {
    let resolveReply!: (value: { reply: string }) => void;
    chatMock.mockReturnValue(new Promise(resolve => { resolveReply = resolve; }) as ReturnType<typeof sendChatMessage>);
    renderAssistant();
    fireEvent.click(screen.getByRole('button', { name: /Concept Explain LTV in simple terms/ }));
    const oldSession = readConversation(localStorage.getItem(CHAT_KEY)).sessionId;
    fireEvent.click(screen.getByRole('button', { name: 'New chat' }));
    const newSession = readConversation(localStorage.getItem(CHAT_KEY)).sessionId;
    expect(newSession).not.toBe(oldSession);
    await act(async () => { resolveReply({ reply: 'Old answer' }); await Promise.resolve(); });
    expect(screen.queryByText('Old answer')).not.toBeInTheDocument();
    expect(readConversation(localStorage.getItem(CHAT_KEY)).messages).toEqual([]);
  });

  it('keeps the student question and retries the same text without duplicating it', async () => {
    chatMock.mockResolvedValueOnce({ error: 'Please slow down a little. Try again in a few minutes.' } as Awaited<ReturnType<typeof sendChatMessage>>);
    renderAssistant();
    fireEvent.click(screen.getByRole('button', { name: /Concept Explain LTV in simple terms/ }));
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent('Please slow down a little');
    expect(screen.getAllByText('Explain LTV in simple terms')).toHaveLength(1);
    chatMock.mockResolvedValueOnce({ reply: 'A clear answer.' } as Awaited<ReturnType<typeof sendChatMessage>>);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await settle();
    expect(chatMock).toHaveBeenCalledTimes(2);
    const retryRequest = chatMock.mock.calls[1]?.[0] as { data: { message: string } } | undefined;
    expect(retryRequest?.data.message).toBe('Explain LTV in simple terms');
    expect(screen.getAllByText('Explain LTV in simple terms')).toHaveLength(1);
    expect(screen.getByText('A clear answer.')).toBeInTheDocument();
  });

  it('restores a saved conversation and remembers the selected mode', () => {
    const sessionId = createSessionId();
    localStorage.setItem(CHAT_KEY, JSON.stringify({ sessionId, messages: [{ id: '1', role: 'student', text: 'Saved question' }] }));
    renderAssistant();
    expect(screen.getByText('Saved question')).toBeInTheDocument();
    expect(readConversation(localStorage.getItem(CHAT_KEY)).sessionId).toBe(sessionId);
    expect(localStorage.getItem(USER_KEY)).toMatch(/^student-/);
    fireEvent.click(screen.getByRole('tab', { name: 'Voice' }));
    expect(localStorage.getItem(MODE_KEY)).toBe('voice');
    expect(screen.getByRole('button', { name: 'Tap to talk' })).toBeInTheDocument();
    expect(screen.queryByText(/demo/i)).not.toBeInTheDocument();
  });

  it('ignores damaged device storage and legacy conversations get a fresh session', () => {
    expect(readMessages('invalid json')).toEqual([]);
    expect(readMessages('{"text":"not an array"}')).toEqual([]);
    expect(readMessages('[null, {"role":"bad"}]')).toEqual([]);
    localStorage.setItem(CHAT_KEY, JSON.stringify([{ id: '1', role: 'student', text: 'Legacy question' }]));
    renderAssistant();
    expect(screen.getByText('Legacy question')).toBeInTheDocument();
    expect(readConversation(localStorage.getItem(CHAT_KEY)).sessionId).toMatch(/^cglp-/);
  });
});
