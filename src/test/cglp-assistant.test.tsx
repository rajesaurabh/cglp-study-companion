import { act, fireEvent, render, screen, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Assistant, CHAT_KEY, MODE_KEY, DEMO_REPLY, readMessages } from '@/components/cglp/assistant';

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
describe('CGLP demo rules', () => {
  it('sends the exact placeholder after one second, and blocks duplicate sends while waiting', () => {
    render(<Assistant />);
    const input = screen.getByLabelText('Your gold loan question');
    fireEvent.change(input, { target: { value: 'Explain LTV' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(screen.getByText('Explain LTV')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();
    act(() => { vi.advanceTimersByTime(999); });
    expect(screen.queryByText(DEMO_REPLY)).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByText(DEMO_REPLY)).toBeInTheDocument();
    expect(readMessages(localStorage.getItem(CHAT_KEY))).toHaveLength(2);
  });
  it('New chat clears stored messages and cancels a pending reply', () => {
    render(<Assistant />);
    fireEvent.click(screen.getByRole('button', { name: /Concept Explain LTV in simple terms/ }));
    fireEvent.click(screen.getByRole('button', { name: 'New chat' }));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.queryByText(DEMO_REPLY)).not.toBeInTheDocument();
    expect(localStorage.getItem(CHAT_KEY)).toBe('[]');
  });
  it('restores saved chat and remembers the selected mode', () => {
    localStorage.setItem(CHAT_KEY, JSON.stringify([{ id: '1', role: 'student', text: 'Saved question' }]));
    render(<Assistant />);
    expect(screen.getByText('Saved question')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Voice' }));
    expect(localStorage.getItem(MODE_KEY)).toBe('voice');
    expect(screen.getByRole('button', { name: 'Tap to talk' })).toBeInTheDocument();
  });
  it('voice simulates connecting, listening, speaking, and ending without recording', () => {
    render(<Assistant />);
    fireEvent.click(screen.getByRole('tab', { name: 'Voice' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tap to talk' }));
    expect(screen.getByRole('status')).toHaveTextContent('Connecting…');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByRole('status')).toHaveTextContent('Listening…');
    act(() => { vi.advanceTimersByTime(3500); });
    expect(screen.getByRole('status')).toHaveTextContent('Speaking…');
    fireEvent.click(screen.getByRole('button', { name: 'End call' }));
    act(() => { vi.advanceTimersByTime(10000); });
    expect(screen.getByRole('status')).toHaveTextContent('Call ended');
  });
  it('ignores damaged device storage', () => {
    expect(readMessages('invalid json')).toEqual([]);
    expect(readMessages('{"text":"not an array"}')).toEqual([]);
    expect(readMessages('[null, {"role":"bad"}]')).toEqual([]);
  });
});
