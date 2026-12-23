import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VoicePanel } from '@/components/cglp/voice-panel';
import { createVoiceToken, finishVoiceCall, getVoiceAllowance } from '@/lib/cglp.functions';

const sdk = vi.hoisted(() => ({ listeners: new Map<string, (event?: unknown) => void>(), disconnect: vi.fn(), connect: vi.fn() }));
vi.mock('@smallest-ai/agent-sdk', () => ({ AtomsAgent: class {
  on(name: string, listener: (event?: unknown) => void) { sdk.listeners.set(name, listener); }
  connect = sdk.connect;
  disconnect = sdk.disconnect;
} }));
vi.mock('@/lib/cglp.functions', () => ({ createVoiceToken: vi.fn(), finishVoiceCall: vi.fn(), getVoiceAllowance: vi.fn() }));
vi.mock('@tanstack/react-start', async original => ({ ...await original(), useServerFn: (fn: unknown) => fn }));
const userId = 'student-123e4567-e89b-42d3-a456-426614174000';
const callId = '123e4567-e89b-42d3-a456-426614174000';
const stop = vi.fn();
const useChat = vi.fn();
async function settle() { await act(async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); }); }
function open(client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })) {
  return render(<QueryClientProvider client={client}><VoicePanel userId={userId} ready onUseChat={useChat} /></QueryClientProvider>);
}
async function start() {
  fireEvent.click(screen.getByRole('button', { name: 'Tap to talk' }));
  await settle();
  act(() => sdk.listeners.get('session_started')?.());
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  sdk.listeners.clear();
  sdk.connect.mockResolvedValue(undefined);
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] }) } });
  vi.mocked(getVoiceAllowance).mockResolvedValue({ remainingSeconds: 600 });
  vi.mocked(createVoiceToken).mockResolvedValue({ token: 'test-single-use-token', agentId: 'existing-agent', callId, allowedSeconds: 600 });
  vi.mocked(finishVoiceCall).mockResolvedValue({ remainingSeconds: 590 });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
describe('live voice lifecycle', () => {
  it('checks and releases the mic, uses fresh tokens, captions and ignores late events after ending', async () => {
    open(); await settle(); await start();
    expect(stop).toHaveBeenCalledOnce();
    expect(vi.mocked(createVoiceToken).mock.calls[0]?.[0]).toEqual({ data: { userId } });
    expect(screen.getByRole('button', { name: 'End call' })).toBeEnabled();
    act(() => sdk.listeners.get('transcript')?.({ role: 'agent', text: 'Gold loan explanation' }));
    expect(screen.getByText('Gold loan explanation')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(10000));
    fireEvent.click(screen.getByRole('button', { name: 'End call' })); await settle();
    expect(sdk.disconnect).toHaveBeenCalledOnce();
    expect(vi.mocked(finishVoiceCall).mock.calls[0]?.[0]).toEqual({ data: { userId, callId, seconds: 10 } });
    act(() => sdk.listeners.get('agent_start_talking')?.());
    expect(screen.getByRole('button', { name: 'Tap to talk' })).toBeEnabled();
    await start(); expect(createVoiceToken).toHaveBeenCalledTimes(2);
  });
  it.each([60, 600])('auto-ends at the %i-second allowance, up to ten minutes', async allowedSeconds => {
    vi.mocked(createVoiceToken).mockResolvedValue({ token: 'test-token', agentId: 'existing-agent', callId, allowedSeconds });
    open(); await settle(); await start();
    act(() => vi.advanceTimersByTime(allowedSeconds * 1000)); await settle();
    expect(sdk.disconnect).toHaveBeenCalledOnce();
    expect(vi.mocked(finishVoiceCall).mock.calls[0]?.[0]).toEqual({ data: { userId, callId, seconds: allowedSeconds } });
  });
  it('disconnects when leaving voice mode', async () => {
    const view = open(); await settle(); await start(); view.unmount(); await settle();
    expect(sdk.disconnect).toHaveBeenCalledOnce();
    expect(finishVoiceCall).toHaveBeenCalledOnce();
  });
  it('disconnects on tab close', async () => {
    open(); await settle(); await start();
    fireEvent(window, new Event('pagehide')); await settle();
    expect(sdk.disconnect).toHaveBeenCalledOnce();
    expect(finishVoiceCall).toHaveBeenCalledOnce();
  });
  it('automatically retries a failed token request once with a fresh token', async () => {
    vi.mocked(createVoiceToken).mockRejectedValueOnce(new Error('temporary network failure'));
    open(); await settle(); await start();
    expect(createVoiceToken).toHaveBeenCalledTimes(2);
    expect(sdk.connect).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'End call' })).toBeEnabled();
  });

  it('offers a fresh-token reconnect after a call drops', async () => {
    open(); await settle(); await start();
    act(() => sdk.listeners.get('error')?.()); await settle();
    expect(screen.getByRole('alert')).toHaveTextContent('The call dropped mid-way');
    expect(finishVoiceCall).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Reconnect' })); await settle();
    act(() => sdk.listeners.get('session_started')?.());
    expect(createVoiceToken).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'End call' })).toBeEnabled();
  });

  it('explains a missing microphone and offers chat instead', async () => {
    vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValue(new DOMException('Missing', 'NotFoundError'));
    open(); await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Tap to talk' })); await settle();
    expect(screen.getByRole('alert')).toHaveTextContent('No microphone was found');
    fireEvent.click(screen.getByRole('button', { name: 'Use chat instead' }));
    expect(useChat).toHaveBeenCalledOnce();
  });

  it('restores available minutes after switching modes during a second call', async () => {
    let refreshAllowance!: (value: { remainingSeconds: number }) => void;
    vi.mocked(getVoiceAllowance)
      .mockResolvedValueOnce({ remainingSeconds: 600 })
      .mockImplementationOnce(() => new Promise(resolve => { refreshAllowance = resolve; }));
    vi.mocked(finishVoiceCall)
      .mockResolvedValueOnce({ remainingSeconds: 590 })
      .mockResolvedValueOnce({ remainingSeconds: 580 });
    vi.mocked(createVoiceToken)
      .mockResolvedValueOnce({ token: 'first-test-token', agentId: 'existing-agent', callId, allowedSeconds: 600 })
      .mockResolvedValueOnce({ token: 'second-test-token', agentId: 'existing-agent', callId: '123e4567-e89b-42d3-a456-426614174001', allowedSeconds: 590 });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const first = open(client); await settle(); await start();
    fireEvent.click(screen.getByRole('button', { name: 'End call' })); await settle();
    await start();
    await act(async () => refreshAllowance({ remainingSeconds: 0 }));
    expect(screen.getByRole('button', { name: 'End call' })).toBeEnabled();

    first.unmount(); await settle();
    open(client); await settle();
    expect(finishVoiceCall).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Tap to talk' })).toBeEnabled();
    expect(screen.getByText('Minutes left today: 9')).toBeInTheDocument();
  });

  it('cancels a pending connection when hidden for sixty seconds', async () => {
    let resolve!: (value: Awaited<ReturnType<typeof createVoiceToken>>) => void;
    vi.mocked(createVoiceToken).mockReturnValue(new Promise(done => { resolve = done; }));
    open(); await settle(); fireEvent.click(screen.getByRole('button', { name: 'Tap to talk' })); await settle();
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    fireEvent(document, new Event('visibilitychange'));
    act(() => vi.advanceTimersByTime(60000));
    await act(async () => resolve({ token: 'unused-test-token', agentId: 'existing-agent', callId, allowedSeconds: 600 }));
    await settle();
    expect(sdk.connect).not.toHaveBeenCalled();
    expect(vi.mocked(finishVoiceCall).mock.calls[0]?.[0]).toEqual({ data: { userId, callId, seconds: 0 } });
    expect(screen.getByRole('button', { name: 'Tap to talk' })).toBeEnabled();
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  });
});
