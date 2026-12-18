CREATE TABLE public.voice_usage (
 user_id text NOT NULL,
 date date NOT NULL,
 seconds_used integer NOT NULL DEFAULT 0,
 PRIMARY KEY (user_id, date),
 CONSTRAINT voice_usage_seconds CHECK (seconds_used >= 0 AND seconds_used <= 600)
);
GRANT ALL ON public.voice_usage TO service_role;
ALTER TABLE public.voice_usage ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.voice_calls (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id text NOT NULL,
 date date NOT NULL,
 started_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 reserved_seconds integer NOT NULL,
 finished boolean NOT NULL DEFAULT false
);
GRANT ALL ON public.voice_calls TO service_role;
ALTER TABLE public.voice_calls ENABLE ROW LEVEL SECURITY;
CREATE INDEX voice_calls_user_date ON public.voice_calls (user_id, date);
CREATE FUNCTION public.reserve_voice_call(p_user_id text) RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE d date := (now() AT TIME ZONE 'Asia/Kolkata')::date; used integer; remaining integer; call_id uuid;
BEGIN
 INSERT INTO public.voice_usage(user_id,date) VALUES(p_user_id,d) ON CONFLICT DO NOTHING;
 SELECT seconds_used INTO used FROM public.voice_usage WHERE user_id=p_user_id AND date=d FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.voice_calls WHERE user_id=p_user_id AND NOT finished AND expires_at>now()) THEN RETURN jsonb_build_object('error','active'); END IF;
 remaining := 600-used;
 IF remaining<=0 THEN RETURN jsonb_build_object('error','limit'); END IF;
 INSERT INTO public.voice_calls(user_id,date,expires_at,reserved_seconds) VALUES(p_user_id,d,now()+make_interval(secs=>remaining+60),remaining) RETURNING id INTO call_id;
 UPDATE public.voice_usage SET seconds_used=600 WHERE user_id=p_user_id AND date=d;
 RETURN jsonb_build_object('callId',call_id,'allowedSeconds',remaining);
END; $$;
CREATE FUNCTION public.finish_voice_call(p_user_id text,p_call_id uuid,p_seconds integer,p_cancel boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE c public.voice_calls%ROWTYPE; used integer; charged integer; elapsed integer;
BEGIN
 SELECT * INTO c FROM public.voice_calls WHERE id=p_call_id AND user_id=p_user_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','call'); END IF;
 PERFORM 1 FROM public.voice_usage WHERE user_id=p_user_id AND date=c.date FOR UPDATE;
 SELECT * INTO c FROM public.voice_calls WHERE id=p_call_id FOR UPDATE;
 IF NOT c.finished THEN
 elapsed := greatest(0,ceil(extract(epoch FROM now()-c.started_at))::integer);
 charged := least(c.reserved_seconds,greatest(least(900,greatest(0,p_seconds)),greatest(0,elapsed-30)));
 IF p_cancel AND elapsed<=30 THEN charged:=0; END IF;
 UPDATE public.voice_usage SET seconds_used=greatest(0,seconds_used-c.reserved_seconds+charged) WHERE user_id=p_user_id AND date=c.date;
 UPDATE public.voice_calls SET finished=true WHERE id=p_call_id;
 END IF;
 SELECT seconds_used INTO used FROM public.voice_usage WHERE user_id=p_user_id AND date=(now() AT TIME ZONE 'Asia/Kolkata')::date;
 RETURN jsonb_build_object('remainingSeconds',600-coalesce(used,0));
END; $$;
REVOKE ALL ON FUNCTION public.reserve_voice_call(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finish_voice_call(text,uuid,integer,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_voice_call(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_voice_call(text,uuid,integer,boolean) TO service_role;