import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpen, Check, ChevronRight, Headphones, Leaf, MessageCircle, Mic, Plus, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import * as Accordion from '@radix-ui/react-accordion';

export type Mode = 'chat' | 'voice';
export type Message = { id: string; role: 'student' | 'assistant'; text: string };
export const DEMO_REPLY = "(Demo reply) I'll be connected to the CGLP tutor soon!";
export const CHAT_KEY = 'cglp-conversation';
export const MODE_KEY = 'cglp-mode';
export function readMessages(raw: string | null): Message[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((m): m is Message => typeof m === 'object' && m !== null && typeof m.id === 'string' && (m.role === 'student' || m.role === 'assistant') && typeof m.text === 'string');
  } catch { return []; }
}

export function GrainOverlay() { return <div className="grain" aria-hidden="true" />; }
export function BackgroundBlobs() { return <div className="background-blobs" aria-hidden="true"><div className="blob blob-coral" /><div className="blob blob-lavender" /></div>; }
export function Nav() {
  return <nav className="floating-nav" aria-label="Main navigation"><a href="#" className="brand"><span className="brand-mark"><span /></span><span>CGLP Assistant</span><span className="cglp-badge">CGLP</span></a><a className="help-button" href="#help">Help <span aria-hidden="true">↗</span></a></nav>;
}
export function Hero({ onMode }: { onMode: (mode: Mode) => void }) {
  return <header className="hero reveal"><div className="eyebrow"><span className="tiny-dot" /> A little clarity. A lot of confidence.</div><h1>Learn gold loans,<br className="mobile-break" /> <span className="handwritten gently">gently<span className="gentle-underline" aria-hidden="true" /></span></h1><p>Your friendly CGLP tutor. Ask questions, get Indian examples,<br className="desktop-break" /> revise fast, and practise MCQs — by chat or by voice.</p><div className="hero-actions"><button className="button button-primary" onClick={() => onMode('chat')}><MessageCircle size={17} /> Start chatting <ArrowDown size={15} /></button><button className="button button-secondary" onClick={() => onMode('voice')}><Mic size={17} /> Talk to me</button></div><div className="hero-note"><ShieldCheck size={14} /> No pressure. Just progress.</div></header>;
}
export function ModeSwitcher({ mode, onMode }: { mode: Mode; onMode: (mode: Mode) => void }) {
  return <div className="mode-switcher" role="tablist" aria-label="Tutor mode"><span className={`mode-slider ${mode === 'voice' ? 'is-voice' : ''}`} /><button id="chat-tab" role="tab" aria-selected={mode === 'chat'} aria-controls="chat-panel" tabIndex={mode === 'chat' ? 0 : -1} onKeyDown={e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { onMode('voice'); document.getElementById('voice-tab')?.focus(); } }} onClick={() => onMode('chat')}><MessageCircle size={17} /> Chat</button><button id="voice-tab" role="tab" aria-selected={mode === 'voice'} aria-controls="voice-panel" tabIndex={mode === 'voice' ? 0 : -1} onKeyDown={e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { onMode('chat'); document.getElementById('chat-tab')?.focus(); } }} onClick={() => onMode('voice')}><Mic size={17} /> Voice</button></div>;
}
const prompts = [
  { label: 'Concept', text: 'Explain LTV in simple terms', tone: 'sage', icon: BookOpen },
  { label: 'Example', text: 'Give me a 22K gold loan example', tone: 'lavender', icon: Sparkles },
  { label: 'Practice', text: 'Quiz me with 3 MCQs', tone: 'coral', icon: Check },
  { label: 'Revision', text: 'Summarise gold purity and karat for revision', tone: 'sage', icon: RotateCcw },
  { label: 'Concept', text: 'What does a gold loan officer check during appraisal?', tone: 'lavender', icon: BookOpen },
  { label: 'Example', text: 'How is interest calculated on a gold loan?', tone: 'coral', icon: Sparkles },
];
export function StarterPrompts({ onSend }: { onSend: (text: string) => void }) {
  return <div className="prompt-row" aria-label="Starter prompts">{prompts.map(({ label, text, tone, icon: Icon }) => <button className="prompt-card" key={text} onClick={() => onSend(text)}><span className="prompt-label"><span className={`prompt-icon ${tone}`}><Icon size={15} /></span>{label}<ChevronRight size={14} /></span><span className="prompt-text">{text}</span></button>)}</div>;
}
export function ChatPanel({ messages, loading, onSend, onClear, ready }: { messages: Message[]; loading: boolean; onSend: (text: string) => void; onClear: () => void; ready: boolean }) {
  const [input, setInput] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (messages.length) end.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' }); }, [messages, loading]);
  const send = () => { if (input.trim() && !loading) { onSend(input.trim()); setInput(''); } };
  return <section id="chat-panel" role="tabpanel" aria-labelledby="chat-tab" className="study-panel chat-panel"><div className="panel-top"><div className="panel-title"><span className="tiny-dot" /> Your quiet study corner</div><button className="new-chat" onClick={onClear} disabled={!ready}><Plus size={15} /> New chat</button></div><div className="chat-scroll">{messages.length === 0 ? <div className="empty-state"><div className="tutor-mark"><Leaf size={28} strokeWidth={1.4} /><span className="tutor-spark">✦</span></div><h2>Hi there, let’s make it simple.</h2><p>A tricky concept, a quick revision, or a little practice.<br />What would you like to explore today?</p><div className="prompt-heading">A few ideas to get you started <span aria-hidden="true">↴</span></div><StarterPrompts onSend={onSend} /></div> : <div className="messages" role="log" aria-label="Conversation" aria-live="polite">{messages.map(message => <div className={`message-row ${message.role}`} key={message.id}>{message.role === 'assistant' && <span className="message-avatar"><span className="tiny-dot" /></span>}<div className="message-bubble">{message.role === 'assistant' ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.text}</ReactMarkdown> : message.text}</div></div>)}{loading && <div className="message-row assistant"><span className="message-avatar"><span className="tiny-dot" /></span><div className="thinking" role="status" aria-label="Thinking"><i /><i /><i /><span>thinking…</span></div></div>}<div ref={end} /></div>}</div><div className="composer-area"><form className="composer" onSubmit={e => { e.preventDefault(); send(); }}><textarea rows={1} value={input} onChange={e => setInput(e.target.value)} aria-label="Your gold loan question" placeholder="Ask anything about gold loans…" onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} /><button type="submit" className="send-button" aria-label="Send message" disabled={loading || !input.trim() || !ready}><ArrowUp size={21} /></button></form><div className="panel-disclaimer"><ShieldCheck size={12} /><span>A safe space to learn. One question at a time.</span></div></div></section>;
}
export function VoicePanel() {
  const [status, setStatus] = useState('Ready');
  const active = status === 'Connecting…' || status === 'Listening…' || status === 'Speaking…';
  useEffect(() => {
    if (status !== 'Connecting…' && status !== 'Listening…' && status !== 'Speaking…') return;
    const next = status === 'Connecting…' ? 'Listening…' : status === 'Listening…' ? 'Speaking…' : 'Listening…';
    const timer = window.setTimeout(() => setStatus(next), status === 'Connecting…' ? 1000 : 3500);
    return () => window.clearTimeout(timer);
  }, [status]);
  return <section id="voice-panel" role="tabpanel" aria-labelledby="voice-tab" className="study-panel voice-panel"><div className="panel-top"><div className="panel-title"><span className="tiny-dot" /> A conversation, at your pace</div><span className="demo-tag">Demo mode</span></div><div className="voice-content"><h2>Let’s talk it through.</h2><p>Sometimes, saying it out loud makes it click.</p><div className={`voice-orbit ${active ? 'active' : ''}`}><button aria-label={active ? 'End call' : 'Tap to talk'} className="talk-button" onClick={() => setStatus(active ? 'Call ended' : 'Connecting…')}><Mic size={34} strokeWidth={1.5} /><span>{active ? 'End call' : 'Tap to talk'}</span></button></div><div className="voice-status" role="status"><span className="tiny-dot" /> {status}</div><div className="transcript"><div className="transcript-label"><MessageCircle size={14} /> Live transcript <span>demo</span></div><p>{status === 'Speaking…' ? "(Demo) Let’s explore gold loans together. Your CGLP tutor will be connected soon!" : status === 'Listening…' ? '(Demo) Your words will appear here as you speak…' : status === 'Connecting…' ? 'Getting your quiet study space ready…' : status === 'Call ended' ? 'Your demo call has ended. Ready when you are.' : 'Your conversation will appear here. No rush.'}</p></div><div className="voice-tip"><Headphones size={17} /><span>Use headphones in a noisy room. Speak naturally —<br /> English or Hinglish is fine.</span></div><p className="voice-demo-note">A little preview — no microphone or real AI connected yet.</p></div></section>;
}
const faqs = [
  ['What can the CGLP Assistant help me with?', 'Explore gold loan concepts, understand Indian examples, revise course topics, and practise MCQs. This preview uses demo replies; the CGLP tutor will be connected later.'],
  ['How do I use Voice Mode?', 'Select Voice or tap “Talk to me”, then tap the microphone button. In this preview, it cycles through demo states without recording audio. Tap “End call” whenever you’re done.'],
  ["The mic isn't working — what do I do?", 'When real voice is available, allow microphone permission in your browser, try Chrome, and check that no other app is using your mic. This demo does not access your microphone.'],
  ['Are the answers always correct?', 'The connected tutor is intended to use CGLP course material, but always confirm with your trainer for exams. The replies in this preview are placeholders, not course advice.'],
  ['Is my chat saved?', 'Yes, only on this device and in this browser. Tap New chat to clear your conversation. Your chat is not sent to a server in this demo.'],
];
export function FAQ() {
  return <section id="help" className="faq-section scroll-reveal"><div className="section-eyebrow">A LITTLE GUIDANCE</div><h2>A few things you might wonder.</h2><p>Settle in. We’ve got you.</p><Accordion.Root type="single" collapsible className="faq-list">{faqs.map(([question, answer], index) => <Accordion.Item className="faq-item" value={`faq-${index}`} key={question}><Accordion.Header><Accordion.Trigger className="faq-trigger">{question}<Plus size={19} /></Accordion.Trigger></Accordion.Header><Accordion.Content className="faq-content"><div>{answer}</div></Accordion.Content></Accordion.Item>)}</Accordion.Root><div className="faq-note"><BookOpen size={15} /> Made for your CGLP learning journey.</div></section>;
}
export function Assistant() {
  const [mode, setMode] = useState<Mode>('chat');
  const [messages, setMessages] = useState<Message[]>([]);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    try { setMode(localStorage.getItem(MODE_KEY) === 'voice' ? 'voice' : 'chat'); setMessages(readMessages(localStorage.getItem(CHAT_KEY))); } catch { /* The demo still works when storage is unavailable. */ }
    setReady(true);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, []);
  useEffect(() => { if (ready) { try { localStorage.setItem(MODE_KEY, mode); localStorage.setItem(CHAT_KEY, JSON.stringify(messages)); } catch { /* Private browsing may disallow storage. */ } } }, [mode, messages, ready]);
  useEffect(() => {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add('revealed'); observer.unobserve(entry.target); } }), { threshold: 0.1 });
    document.querySelectorAll('.scroll-reveal').forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  const send = (text: string) => {
    if (loading || !ready || !text.trim()) return;
    setMessages(previous => [...previous, { id: crypto.randomUUID(), role: 'student', text: text.trim() }]);
    setLoading(true);
    timer.current = setTimeout(() => { setMessages(previous => [...previous, { id: crypto.randomUUID(), role: 'assistant', text: DEMO_REPLY }]); setLoading(false); timer.current = null; }, 1000);
  };
  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; setMessages([]); setLoading(false); };
  const jump = (next: Mode) => { setMode(next); document.getElementById('study')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' }); };
  return <><BackgroundBlobs /><GrainOverlay /><Nav /><main><Hero onMode={jump} /><section id="study" className="study-section" aria-label="Your CGLP tutor" data-ready={ready}><ModeSwitcher mode={mode} onMode={setMode} />{mode === 'chat' ? <ChatPanel messages={messages} loading={loading} onSend={send} onClear={clear} ready={ready} /> : <VoicePanel />}<div className="below-panel"><span><span className="tiny-dot sage-dot" /> Learn at your own pace</span><span><Leaf size={13} /> A calmer way to prepare</span></div></section><FAQ /></main><footer><span>CGLP Assistant · Certified Gold Loan Professional programme</span><span className="footer-signature"><i /><span className="handwritten">study gently</span></span></footer></>;
}
