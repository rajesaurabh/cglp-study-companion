CREATE TABLE public.chat_rate_limits (
  user_id text PRIMARY KEY,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  message_count integer NOT NULL DEFAULT 0,
  CONSTRAINT chat_rate_limits_count CHECK (message_count >= 0 AND message_count <= 31)
);
GRANT ALL ON public.chat_rate_limits TO service_role;
ALTER TABLE public.chat_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.consume_chat_message(p_user_id text)
RETURNS boolean
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  current_count integer;
BEGIN
  INSERT INTO public.chat_rate_limits (user_id, window_started_at, message_count)
  VALUES (p_user_id, now(), 1)
  ON CONFLICT (user_id) DO UPDATE SET
    window_started_at = CASE
      WHEN public.chat_rate_limits.window_started_at <= now() - interval '10 minutes' THEN now()
      ELSE public.chat_rate_limits.window_started_at
    END,
    message_count = CASE
      WHEN public.chat_rate_limits.window_started_at <= now() - interval '10 minutes' THEN 1
      ELSE least(31, public.chat_rate_limits.message_count + 1)
    END
  RETURNING message_count INTO current_count;

  RETURN current_count <= 30;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_chat_message(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_chat_message(text) TO service_role;