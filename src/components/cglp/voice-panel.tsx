import { useCallback, useEffect, useRef, useState } from 'react';
import { Headphones, MessageCircle, Mic } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { createVoiceToken, finishVoiceCall, getVoiceAllowance } from '@/lib/cglp.functions';

type VoiceStatus = 'Ready' | 'Connecting…' | 'Listening…' | 'Speaking…' | 'Call ended';
type Caption = { role: 'user' | 'agent'; text: string };
type VoiceAgent = {
  connect: () => Promise<void>;
  disconnect: () => void;
  on(event: 'session_started' | 'agent_start_talking' | 'agent_stop_talking', listener: () => void): void;
  on(event: 'session_ended', listener: () => void): void;
  on(event: 'transcript', listener: (event: Caption) => void): void;
  on(event: 'error', listener: () => void): void;
};
type AgentConstructor = new (config: { apiKey: string; agentId: string }) => VoiceAgent;
type ActiveCall = { id: string; agent: VoiceAgent; startedAt: number; ending: boolean; timer: number };

export function VoicePanel({ userId, ready }: { userId: string; ready: boolean }) {
  const queryClient = useQueryClient();
  const allowanceFn = useServerFn(getVoiceAllowance);
  const tokenFn = useServerFn(createVoiceToken);
  const finishFn = useServerFn(finishVoiceCall);
  const tokenMutation = useMutation({ mutationFn: tokenFn });
  const finishMutation = useMutation({ mutationFn: finishFn });
  const [status, setStatus] = useState<VoiceStatus>('Ready');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const agentConstructor = useRef<AgentConstructor | null>(null);
  const call = useRef<ActiveCall | null>(null);
  const generation = useRef(0);
  const startGuard = useRef(false);
  const mounted = useRef(false);
  const hiddenTimer = useRef<number | null>(null);
  const finishRef = useRef<(nextStatus?: VoiceStatus) => void>(() => {});

  const allowance = useQuery({
    queryKey: ['voice-allowance', userId],
    queryFn: () => allowanceFn({ data: { userId } }),
    enabled: ready && Boolean(userId),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (allowance.data && 'remainingSeconds' in allowance.data) {
      setRemainingSeconds(allowance.data.remainingSeconds);
    }
  }, [allowance.data]);

  useEffect(() => {
    let cancelled = false;
    void import('@smallest-ai/agent-sdk').then(module => {
      if (!cancelled) agentConstructor.current = module.AtomsAgent as unknown as AgentConstructor;
    }).catch(() => {
      if (!cancelled) setError('Voice could not load. Please check your connection and try again.');
    });
    return () => { cancelled = true; };
  }, []);

  const reportUsage = useCallback((callId: string, seconds: number) => {
    finishMutation.mutate({ data: { userId, callId, seconds } }, {
      onSuccess: result => {
        if ('remainingSeconds' in result) {
          if (mounted.current) setRemainingSeconds(result.remainingSeconds);
          void queryClient.invalidateQueries({ queryKey: ['voice-allowance', userId] });
        }
      },
    });
  }, [finishMutation, queryClient, userId]);

  const endCall = useCallback((nextStatus: VoiceStatus = 'Call ended') => {
    const current = call.current;
    if (!current || current.ending) return;
    current.ending = true;
    generation.current += 1;
    window.clearTimeout(current.timer);
    call.current = null;
    current.agent.disconnect();
    if (mounted.current) setStatus(nextStatus);
    const seconds = Math.min(900, Math.max(0, Math.round((Date.now() - current.startedAt) / 1000)));
    reportUsage(current.id, seconds);
  }, [reportUsage]);

  useEffect(() => { finishRef.current = endCall; }, [endCall]);

  useEffect(() => {
    mounted.current = true;
    const clearHiddenTimer = () => {
      if (hiddenTimer.current !== null) window.clearTimeout(hiddenTimer.current);
      hiddenTimer.current = null;
    };
    const onVisibility = () => {
      clearHiddenTimer();
      if (document.hidden) hiddenTimer.current = window.setTimeout(() => {
        generation.current += 1;
        finishRef.current();
      }, 60_000);
    };
    const onPageHide = () => {
      generation.current += 1;
      finishRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      mounted.current = false;
      generation.current += 1;
      clearHiddenTimer();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      finishRef.current();
    };
  }, []);

  const startCall = useCallback(async () => {
    if (!ready || !userId || startGuard.current || call.current || remainingSeconds === 0) return;
    startGuard.current = true;
    setStarting(true);
    setError(null);
    setCaptions([]);
    const ownGeneration = ++generation.current;
    let microphoneCheck: MediaStream | null = null;

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('This browser does not support voice calls. Please try Chrome.');
        return;
      }
      microphoneCheck = await navigator.mediaDevices.getUserMedia({ audio: true });
      microphoneCheck.getTracks().forEach(track => track.stop());
      microphoneCheck = null;
      if (!mounted.current || generation.current !== ownGeneration) return;
      setStatus('Connecting…');

      let Constructor = agentConstructor.current;
      if (!Constructor) {
        const module = await import('@smallest-ai/agent-sdk');
        Constructor = module.AtomsAgent as unknown as AgentConstructor;
        agentConstructor.current = Constructor;
      }
      const result = await tokenMutation.mutateAsync({ data: { userId } });
      if (!mounted.current || generation.current !== ownGeneration) {
        if ('callId' in result) reportUsage(result.callId, 0);
        if (mounted.current) setStatus('Ready');
        return;
      }
      if ('error' in result) {
        if (result.error === 'limit') {
          setRemainingSeconds(0);
          setError('You’ve used today’s 10 voice minutes. Come back tomorrow.');
        } else if (result.error === 'active') {
          setError('Another voice call is still active. Please try again shortly.');
        } else {
          setError(result.error);
        }
        setStatus('Ready');
        return;
      }

      setRemainingSeconds(result.allowedSeconds);
      const agent = new Constructor({ apiKey: result.token, agentId: result.agentId });
      const timer = window.setTimeout(() => finishRef.current(), Math.min(600, result.allowedSeconds) * 1000);
      call.current = { id: result.callId, agent, startedAt: Date.now(), ending: false, timer };
      agent.on('session_started', () => {
        if (generation.current === ownGeneration) setStatus('Listening…');
      });
      agent.on('agent_start_talking', () => {
        if (generation.current === ownGeneration) setStatus('Speaking…');
      });
      agent.on('agent_stop_talking', () => {
        if (generation.current === ownGeneration) setStatus('Listening…');
      });
      agent.on('transcript', caption => {
        if (generation.current === ownGeneration && caption.text.trim()) {
          setCaptions(previous => [...previous.slice(-19), caption]);
        }
      });
      agent.on('session_ended', () => {
        if (generation.current === ownGeneration) finishRef.current();
      });
      agent.on('error', () => {
        if (generation.current === ownGeneration) {
          setError('The voice connection was interrupted. Please try again.');
          finishRef.current();
        }
      });
      await agent.connect();
    } catch (caught) {
      if (mounted.current && generation.current === ownGeneration) {
        const name = caught instanceof DOMException ? caught.name : '';
        setError(name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Please allow microphone access in your browser, then try again.'
          : name === 'NotFoundError'
            ? 'No microphone was found. Connect one and try again.'
            : 'The voice call could not start. Please check your connection and try again.');
        finishRef.current();
        if (!call.current) setStatus('Ready');
      }
    } finally {
      microphoneCheck?.getTracks().forEach(track => track.stop());
      startGuard.current = false;
      if (mounted.current) setStarting(false);
    }
  }, [ready, userId, remainingSeconds, tokenMutation, reportUsage]);

  const active = status === 'Listening…' || status === 'Speaking…';
  const connecting = starting || status === 'Connecting…';
  const minutes = remainingSeconds === null ? '—' : Math.floor(remainingSeconds / 60);

  return <section id="voice-panel" role="tabpanel" aria-labelledby="voice-tab" className="study-panel voice-panel">
    <div className="panel-top"><div className="panel-title"><span className="tiny-dot" /> A conversation, at your pace</div></div>
    <div className="voice-content">
      <h2>Let’s talk it through.</h2>
      <p>Sometimes, saying it out loud makes it click.</p>
      <div className={`voice-orbit ${active || connecting ? 'active' : ''}`}>
        <button
          aria-label={active ? 'End call' : connecting ? 'Connecting' : 'Tap to talk'}
          className="talk-button"
          disabled={!ready || connecting || (!active && remainingSeconds === 0)}
          onClick={() => { if (active) endCall(); else void startCall(); }}
        >
          <Mic size={34} strokeWidth={1.5} />
          <span>{active ? 'End call' : connecting ? 'Connecting…' : 'Tap to talk'}</span>
        </button>
      </div>
      <div className="voice-status" role="status"><span className="tiny-dot" /> {status}</div>
      <div className="voice-minutes">Minutes left today: {minutes}</div>
      {error && <div className="voice-error" role="alert">{error}</div>}
      {captions.length > 0 && <div className="transcript" aria-live="polite">
        <div className="transcript-label"><MessageCircle size={14} /> Live captions</div>
        <div className="caption-list">{captions.map((caption, index) => <p key={`${index}-${caption.role}`}><strong>{caption.role === 'user' ? 'You' : 'Tutor'}</strong>{caption.text}</p>)}</div>
      </div>}
      <div className="voice-tip"><Headphones size={17} /><span>Use headphones in a noisy room. Speak naturally —<br /> English or Hinglish is fine.</span></div>
    </div>
  </section>;
}
