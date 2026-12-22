import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

const studentId = z.string().regex(/^student-[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
const sessionId = z.string().regex(/^cglp-[a-f0-9]{8}-\d{1,16}$/i);
const chatInput = z.object({
  message: z.string().trim().min(1).max(2000),
  sessionId,
  userId: studentId,
});
const voiceInput = z.object({ userId: studentId });
const finishInput = voiceInput.extend({
  callId: z.string().uuid(),
  seconds: z.number().int().min(0).max(900),
});
const reservationResult = z.union([
  z.object({ callId: z.string().uuid(), allowedSeconds: z.number().int().positive().max(600) }),
  z.object({ error: z.enum(['active', 'limit']) }),
]);
const allowanceResult = z.object({ remainingSeconds: z.number().int().min(0).max(600) });

export const sendChatMessage = createServerFn({ method: 'POST' })
  .inputValidator(data => chatInput.parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: allowed, error } = await supabaseAdmin.rpc('consume_chat_message', { p_user_id: data.userId });
    if (error) {
      console.error('[CGLP] Chat throttle is unavailable:', error.message);
      return { error: 'The tutor is taking a little break. Please try again.' };
    }
    if (allowed !== true) return { error: 'Please slow down a little. Try again in a few minutes.' };
    const { requestLyzrReply } = await import('./cglp-agents.server');
    return requestLyzrReply(data);
  });

export const getVoiceAllowance = createServerFn({ method: 'GET' })
  .inputValidator(data => voiceInput.parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { kolkataDate } = await import('./cglp-agents.server');
    const { data: usage, error } = await supabaseAdmin
      .from('voice_usage')
      .select('seconds_used')
      .eq('user_id', data.userId)
      .eq('date', kolkataDate())
      .maybeSingle();
    if (error) {
      console.error('[CGLP] Voice allowance is unavailable:', error.message);
      return { error: 'Voice allowance is unavailable right now.' };
    }
    return { remainingSeconds: Math.max(0, 600 - (usage?.seconds_used ?? 0)) };
  });

export const createVoiceToken = createServerFn({ method: 'POST' })
  .inputValidator(data => voiceInput.parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: reservation, error: reservationError } = await supabaseAdmin.rpc('reserve_voice_call', { p_user_id: data.userId });
    if (reservationError) {
      console.error('[CGLP] Voice reservation failed:', reservationError.message);
      return { error: 'Voice is unavailable right now. Please try again.' };
    }
    const parsedReservation = reservationResult.safeParse(reservation);
    if (!parsedReservation.success) {
      console.error('[CGLP] Voice reservation returned an unexpected shape.');
      return { error: 'Voice is unavailable right now. Please try again.' };
    }
    if ('error' in parsedReservation.data) return { error: parsedReservation.data.error };

    const { callId, allowedSeconds } = parsedReservation.data;
    const { requestVoiceToken } = await import('./cglp-agents.server');
    const tokenResult = await requestVoiceToken();
    if ('error' in tokenResult) {
      const { error: releaseError } = await supabaseAdmin.rpc('finish_voice_call', {
        p_user_id: data.userId, p_call_id: callId, p_seconds: 0, p_cancel: true,
      });
      if (releaseError) console.error('[CGLP] Voice reservation release failed:', releaseError.message);
      return { error: tokenResult.error };
    }
    return { ...tokenResult, callId, allowedSeconds };
  });

export const finishVoiceCall = createServerFn({ method: 'POST' })
  .inputValidator(data => finishInput.parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: result, error } = await supabaseAdmin.rpc('finish_voice_call', {
      p_user_id: data.userId,
      p_call_id: data.callId,
      p_seconds: data.seconds,
    });
    if (error) {
      console.error('[CGLP] Voice usage update failed:', error.message);
      return { error: 'Your call ended, but its usage could not be updated.' };
    }
    const parsed = allowanceResult.safeParse(result);
    if (!parsed.success) return { error: 'Your call ended, but its usage could not be updated.' };
    return parsed.data;
  });
