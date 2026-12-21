import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpen, Check, ChevronRight, Copy, Leaf, MessageCircle, Mic, Plus, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import * as Accordion from '@radix-ui/react-accordion';
import { useMutation } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { sendChatMessage } from '@/lib/cglp.functions';
import { VoicePanel } from './voice-panel';

export type Mode = 'chat' | 'voice';
export type Message = { id: string; role: 'student' | 'assistant'; text: string };
export type Conversation = { sessionId: string | null; messages: Message[] };
export const CHAT_KEY = 'cglp-conversation';
export const MODE_KEY = 'cglp-mode';
export const USER_KEY = 'cglp-student-id';
const STUDENT_ID = /^student-[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SESSION_ID = /^cglp-[a-f0-9]{8}-\d{1,16}$/i;

export function createStudentId(): string {
  return `student-${crypto.randomUUID()}`;
}
export function createSessionId(): string {
  return `cglp-${crypto.randomUUID().replaceAll('-', '').slice(0, 8)}-${Date.now()}`;
}
export function readMessages(raw: string | null): Message[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? '[]');
    const candidate = Array.isArray(parsed) ? parsed : typeof parsed === 'object' && parsed !== null && 'messages' in parsed ? parsed.messages : [];
    if (!Array.isArray(candidate)) return [];
    return candidate.filter((m): m is Message => typeof m === 'object' && m !== null && typeof m.id === 'string' && (m.role === 'student' || m.role === 'assistant') && typeof m.text === 'string');
  } catch { return []; }
}
export function readConversation(raw: string | null): Conversation {
  try {
    const parsed: unknown = JSON.parse(raw ?? '[]');
    if (typeof parsed === 'object' && parsed !== null && 'sessionId' in parsed && typeof parsed.sessionId === 'string' && SESSION_ID.test(parsed.sessionId)) {
      return { sessionId: parsed.sessionId, messages: readMessages(raw) };
    }
    return { sessionId: null, messages: readMessages(raw) };
  } catch { return { sessionId: null, messages: [] }; }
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

function CopyReply({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1800);
    } catch { setCopied(false); }
  };
  return <button type="button" className="copy-reply" onClick={copy} aria-label={copied ? 'Copied' : 'Copy reply'}>{copied ? <Check size={14} /> : <Copy size={14} />}<span>{copied ? 'Copied' : 'Copy'}</span></button>;
}

type ChatFailure = { text: string; message: string };
export function ChatPanel({ messages, loading, failure, onSend, onRetry, onClear, ready, online }: {
  messages: Message[];
  loading: boolean;
  failure: ChatFailure | null;
  onSend: (text: string) => void;
  onRetry: () => void;
  onClear: () => void;
  ready: boolean;
  online: boolean;
}) {
  const [input, setInput] = useState('');
  const [inputHint, setInputHint] = useState<string | null>(null);
  const [hasNewMessage, setHasNewMessage] = useState(false);
  const scrollArea = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const previousCount = useRef(messages.length);
  const scrollToBottom = useCallback(() => {
    const area = scrollArea.current;
    if (!area) return;
    nearBottom.current = true;
    setHasNewMessage(false);
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (typeof area.scrollTo === 'function') area.scrollTo({ top: area.scrollHeight, behavior });
    else area.scrollTop = area.scrollHeight;
  }, []);
  useEffect(() => {
    const count = messages.length;
    const added = count > previousCount.current;
    const ownMessage = added && messages[count - 1]?.role === 'student';
    if (count === 0) {
      nearBottom.current = true;
      setHasNewMessage(false);
    } else if (nearBottom.current || ownMessage || loading) scrollToBottom();
    else if (added) setHasNewMessage(true);
    previousCount.current = count;
  }, [messages, loading, scrollToBottom]);
  const send = () => {
    if (loading || !ready || !online) return;
    const clean = input.trim();
    if (!clean) {
      setInputHint('Write a question first — even a small one is a good place to start.');
      return;
    }
    if (clean.length > 2000) {
      setInputHint('Keep your question under 2,000 characters. A little shorter will do.');
      return;
    }
    setInputHint(null);
    onSend(clean);
    setInput('');
  };
  return <section id="chat-panel" role="tabpanel" aria-labelledby="chat-tab" className="study-panel chat-panel">
    <div className="panel-top"><div className="panel-title"><span className="tiny-dot" /> Your quiet study corner</div><button className="new-chat" onClick={onClear} disabled={!ready}><Plus size={15} /> New chat</button></div>
    {!online && <div className="offline-banner" role="status">You’re offline. Your saved chat is still here; sending will resume when you reconnect.</div>}
    <div className="chat-scroll" ref={scrollArea} onScroll={event => {
      const area = event.currentTarget;
      const close = area.scrollHeight - area.scrollTop - area.clientHeight < 96;
      nearBottom.current = close;
      if (close) setHasNewMessage(false);
    }}>{messages.length === 0 ? <div className="empty-state"><div className="tutor-mark"><Leaf size={28} strokeWidth={1.4} /><span className="tutor-spark">✦</span></div><h2>Hi there, let’s make it simple.</h2><p>A tricky concept, a quick revision, or a little practice.<br />What would you like to explore today?</p><div className="prompt-heading">A few ideas to get you started <span aria-hidden="true">↴</span></div><StarterPrompts onSend={onSend} /></div> : <div className="messages" role="log" aria-label="Conversation" aria-live="polite" aria-busy={loading}>
      {messages.map(message => <div className={`message-row ${message.role}`} key={message.id}>{message.role === 'assistant' && <span className="message-avatar"><span className="tiny-dot" /></span>}<div className="message-bubble">{message.role === 'assistant' ? <><ReactMarkdown remarkPlugins={[remarkGfm]} components={{ table: ({ children }) => <div className="markdown-table-scroll"><table>{children}</table></div> }}>{message.text}</ReactMarkdown><CopyReply text={message.text} /></> : message.text}</div></div>)}
      {loading && <div className="message-row assistant"><span className="message-avatar"><span className="tiny-dot" /></span><div className="thinking" role="status" aria-label="Thinking"><i /><i /><i /><span>thinking…</span></div></div>}
      {failure && !loading && <div className="chat-error" role="alert"><span>{failure.message} Your question is still here.</span><button type="button" onClick={onRetry} disabled={!online}>Try again</button></div>}
    </div>}</div>
    {hasNewMessage && <button type="button" className="new-message-pill" onClick={scrollToBottom}>↓ New message</button>}
    <div className="composer-area"><form className="composer" onSubmit={e => { e.preventDefault(); send(); }}><textarea rows={1} value={input} onChange={e => { setInput(e.target.value); if (inputHint) setInputHint(null); }} aria-label="Your gold loan question" aria-invalid={Boolean(inputHint)} aria-describedby={inputHint ? 'chat-input-hint' : undefined} placeholder="Ask anything about gold loans…" onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} /><button type="submit" className="send-button" aria-label="Send message" disabled={loading || !ready || !online}><ArrowUp size={21} /></button></form>{inputHint && <div id="chat-input-hint" className="composer-hint" role="alert">{inputHint}</div>}<div className="panel-disclaimer"><ShieldCheck size={12} /><span>A safe space to learn. One question at a time.</span></div></div>
  </section>;
}

const faqs = [
  ['What can the CGLP Assistant help me with?', 'Explore gold loan concepts, understand Indian examples, revise course topics, and practise MCQs with your connected CGLP tutor by chat or voice.'],
  ['How do I use Voice Mode?', 'Select Voice or tap “Talk to me”, allow microphone access, then tap “Tap to talk”. Speak naturally and tap “End call” whenever you’re done. Live captions appear when the voice agent provides them.'],
  ["The mic isn't working — what do I do?", 'Tap the lock icon in the browser address bar and allow Microphone. Check that no other app is using your mic. On Instagram, Facebook or WhatsApp, open this page in Chrome instead; voice also needs a secure HTTPS connection.'],
  ['Are the answers always correct?', 'The connected tutor uses your existing CGLP course agent, but always confirm important details with your trainer for exams.'],
  ['Is my chat saved?', 'Your conversation history is saved only on this device and in this browser. Questions are sent to the tutor when you ask them. Tap New chat to clear the saved conversation and start a fresh tutor session.'],
];
export function FAQ() {
  return <section id="help" className="faq-section scroll-reveal"><div className="section-eyebrow">A LITTLE GUIDANCE</div><h2>A few things you might wonder.</h2><p>Settle in. We’ve got you.</p><Accordion.Root type="single" collapsible className="faq-list">{faqs.map(([question, answer], index) => <Accordion.Item className="faq-item" value={`faq-${index}`} key={question}><Accordion.Header><Accordion.Trigger className="faq-trigger">{question}<Plus size={19} /></Accordion.Trigger></Accordion.Header><Accordion.Content className="faq-content"><div>{answer}</div></Accordion.Content></Accordion.Item>)}</Accordion.Root><div className="faq-note"><BookOpen size={15} /> Made for your CGLP learning journey.</div></section>;
}

export function Assistant() {
  const chatFn = useServerFn(sendChatMessage);
  const chatMutation = useMutation({ mutationFn: chatFn });
  const [mode, setMode] = useState<Mode>('chat');
  const [messages, setMessages] = useState<Message[]>([]);
  const [sessionId, setSessionId] = useState('');
  const [userId, setUserId] = useState('');
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState<ChatFailure | null>(null);
  const [online, setOnline] = useState(true);
  const activeSession = useRef('');

  useEffect(() => {
    try {
      setMode(localStorage.getItem(MODE_KEY) === 'voice' ? 'voice' : 'chat');
      const conversation = readConversation(localStorage.getItem(CHAT_KEY));
      const initialSession = conversation.sessionId ?? createSessionId();
      const storedUser = localStorage.getItem(USER_KEY) ?? '';
      const initialUser = STUDENT_ID.test(storedUser) ? storedUser : createStudentId();
      localStorage.setItem(USER_KEY, initialUser);
      setUserId(initialUser);
      setMessages(conversation.messages);
      setSessionId(initialSession);
      activeSession.current = initialSession;
    } catch {
      const initialSession = createSessionId();
      setSessionId(initialSession);
      activeSession.current = initialSession;
      setUserId(createStudentId());
    }
    setReady(true);
  }, []);

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    updateOnline();
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);

  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem(MODE_KEY, mode);
        localStorage.setItem(CHAT_KEY, JSON.stringify({ sessionId, messages }));
      } catch { /* The tutor still works when device storage is unavailable. */ }
    }
  }, [mode, messages, sessionId, ready]);

  useEffect(() => {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add('revealed'); observer.unobserve(entry.target); } }), { threshold: 0.1 });
    document.querySelectorAll('.scroll-reveal').forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const send = (text: string, retry = false) => {
    const clean = text.trim();
    if (chatMutation.isPending || !ready || !online || !clean || clean.length > 2000 || !sessionId || !userId) return;
    if (!retry) setMessages(previous => [...previous, { id: crypto.randomUUID(), role: 'student', text: clean }]);
    setFailure(null);
    const requestSession = sessionId;
    chatMutation.mutate({ data: { message: clean, sessionId: requestSession, userId } }, {
      onSuccess: result => {
        if (activeSession.current !== requestSession) return;
        if ('reply' in result) {
          setMessages(previous => [...previous, { id: crypto.randomUUID(), role: 'assistant', text: result.reply }]);
        } else {
          setFailure({ text: clean, message: result.error });
        }
      },
      onError: () => {
        if (activeSession.current === requestSession) {
          setFailure({ text: clean, message: 'The tutor could not answer just now. Please try again.' });
        }
      },
    });
  };

  const clear = () => {
    const freshSession = createSessionId();
    activeSession.current = freshSession;
    setSessionId(freshSession);
    setMessages([]);
    setFailure(null);
    chatMutation.reset();
  };
  const jump = (next: Mode) => { setMode(next); document.getElementById('study')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' }); };

  return <><BackgroundBlobs /><GrainOverlay /><Nav /><main><Hero onMode={jump} /><section id="study" className="study-section" aria-label="Your CGLP tutor" data-ready={ready}><ModeSwitcher mode={mode} onMode={setMode} />{mode === 'chat' ? <ChatPanel messages={messages} loading={chatMutation.isPending} failure={failure} onSend={send} onRetry={() => { if (failure) send(failure.text, true); }} onClear={clear} ready={ready} online={online} /> : <VoicePanel userId={userId} ready={ready} onUseChat={() => setMode('chat')} />}<div className="below-panel"><span><span className="tiny-dot sage-dot" /> Learn at your own pace</span><span><Leaf size={13} /> A calmer way to prepare</span></div></section><FAQ /></main><footer><span>CGLP Assistant · Certified Gold Loan Professional programme</span><span className="footer-signature"><i /><span className="handwritten">study gently</span></span></footer></>;
}
