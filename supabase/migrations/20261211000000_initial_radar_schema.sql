BEGIN;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;
GRANT USAGE ON SCHEMA public TO anon, authenticated;

CREATE TYPE public.app_role AS ENUM ('user', 'moderator');
CREATE TYPE public.invitation_status AS ENUM ('draft', 'published');

REVOKE ALL ON TYPE public.app_role FROM PUBLIC, anon, authenticated;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  username text NOT NULL,
  avatar_url text,
  role public.app_role NOT NULL DEFAULT 'user',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_username_trimmed_check
    CHECK (username = btrim(username)),
  CONSTRAINT profiles_username_length_check
    CHECK (char_length(username) BETWEEN 3 AND 24),
  CONSTRAINT profiles_username_format_check
    CHECK (username ~ '^[A-Za-zА-Яа-яЁё][A-Za-zА-Яа-яЁё0-9_]{2,23}$')
);

CREATE UNIQUE INDEX profiles_username_lower_uidx
  ON public.profiles (lower(username));

CREATE TABLE public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL DEFAULT auth.uid()
    REFERENCES public.profiles (id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  category text NOT NULL,
  event_at timestamptz NOT NULL,
  location text NOT NULL,
  max_participants integer NOT NULL,
  status public.invitation_status NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT invitations_title_not_empty_check
    CHECK (char_length(btrim(title)) > 0),
  CONSTRAINT invitations_category_not_empty_check
    CHECK (char_length(btrim(category)) > 0),
  CONSTRAINT invitations_location_not_empty_check
    CHECK (char_length(btrim(location)) > 0),
  CONSTRAINT invitations_max_participants_positive_check
    CHECK (max_participants > 0)
);

CREATE INDEX invitations_published_event_at_idx
  ON public.invitations (event_at)
  WHERE status = 'published';

CREATE INDEX invitations_author_created_at_idx
  ON public.invitations (author_id, created_at DESC);

CREATE TABLE public.participations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  invitation_id uuid NOT NULL REFERENCES public.invitations (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT participations_user_invitation_key
    UNIQUE (user_id, invitation_id)
);

CREATE INDEX participations_invitation_id_idx
  ON public.participations (invitation_id);

CREATE INDEX participations_user_created_at_idx
  ON public.participations (user_id, created_at DESC);

CREATE FUNCTION private.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  new_username text;
BEGIN
  new_username := btrim(NEW.raw_user_meta_data ->> 'username');

  IF new_username IS NULL OR new_username = '' THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'Имя пользователя обязательно.',
      CONSTRAINT = 'profiles_username_format_check';
  END IF;

  IF char_length(new_username) NOT BETWEEN 3 AND 24
     OR new_username !~ '^[A-Za-zА-Яа-яЁё][A-Za-zА-Яа-яЁё0-9_]{2,23}$' THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'Имя пользователя должно содержать от 3 до 24 букв, цифр или знаков подчёркивания и начинаться с буквы.',
      CONSTRAINT = 'profiles_username_format_check';
  END IF;

  INSERT INTO public.profiles (id, username, avatar_url, role)
  VALUES (
    NEW.id,
    new_username,
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'avatar_url'), ''),
    'user'::public.app_role
  );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created_create_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_auth_user();

CREATE FUNCTION private.is_moderator()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.id = (SELECT auth.uid())
      AND profile.role = 'moderator'::public.app_role
  );
$$;

REVOKE ALL ON FUNCTION private.is_moderator() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.is_moderator() TO authenticated;

CREATE FUNCTION private.touch_invitation_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.touch_invitation_updated_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER invitations_touch_updated_at
  BEFORE UPDATE ON public.invitations
  FOR EACH ROW
  EXECUTE FUNCTION private.touch_invitation_updated_at();

CREATE FUNCTION private.prevent_invitation_author_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.author_id IS DISTINCT FROM OLD.author_id THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'Автор приглашения не может быть изменён.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.prevent_invitation_author_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER invitations_author_is_immutable
  BEFORE UPDATE OF author_id ON public.invitations
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_invitation_author_change();

CREATE FUNCTION private.enforce_participation_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  invitation_row public.invitations%ROWTYPE;
  current_count bigint;
BEGIN
  SELECT invitation.*
  INTO invitation_row
  FROM public.invitations AS invitation
  WHERE invitation.id = NEW.invitation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = '23503',
      MESSAGE = 'Приглашение не найдено.',
      CONSTRAINT = 'participations_invitation_id_fkey';
  END IF;

  IF invitation_row.status <> 'published'::public.invitation_status THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'Записаться можно только на опубликованное приглашение.',
      CONSTRAINT = 'participations_published_invitation_check';
  END IF;

  IF invitation_row.author_id = NEW.user_id THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'Автор приглашения не может записаться на своё мероприятие.',
      CONSTRAINT = 'participations_not_author_check';
  END IF;

  SELECT count(*)
  INTO current_count
  FROM public.participations AS participation
  WHERE participation.invitation_id = NEW.invitation_id;

  IF current_count >= invitation_row.max_participants THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'Свободных мест больше нет.',
      CONSTRAINT = 'participations_capacity_check';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_participation_rules() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER participations_enforce_rules
  BEFORE INSERT ON public.participations
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_participation_rules();

CREATE FUNCTION private.prevent_capacity_below_participations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_count bigint;
BEGIN
  SELECT count(*)
  INTO current_count
  FROM public.participations AS participation
  WHERE participation.invitation_id = NEW.id;

  IF NEW.max_participants < current_count THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'Лимит не может быть меньше количества уже записавшихся участников.',
      CONSTRAINT = 'invitations_capacity_not_below_participations_check';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.prevent_capacity_below_participations() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER invitations_capacity_not_below_participations
  BEFORE UPDATE OF max_participants ON public.invitations
  FOR EACH ROW
  WHEN (NEW.max_participants IS DISTINCT FROM OLD.max_participants)
  EXECUTE FUNCTION private.prevent_capacity_below_participations();

CREATE FUNCTION public.get_invitation_feed()
RETURNS TABLE (
  invitation_id uuid,
  title text,
  description text,
  category text,
  event_at timestamptz,
  location text,
  max_participants integer,
  status public.invitation_status,
  created_at timestamptz,
  updated_at timestamptz,
  author_username text,
  author_avatar_url text,
  participant_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    invitation.id,
    invitation.title,
    invitation.description,
    invitation.category,
    invitation.event_at,
    invitation.location,
    invitation.max_participants,
    invitation.status,
    invitation.created_at,
    invitation.updated_at,
    profile.username,
    profile.avatar_url,
    (
      SELECT count(*)
      FROM public.participations AS participation
      WHERE participation.invitation_id = invitation.id
    ) AS participant_count
  FROM public.invitations AS invitation
  JOIN public.profiles AS profile ON profile.id = invitation.author_id
  WHERE invitation.status = 'published'::public.invitation_status
  ORDER BY invitation.event_at, invitation.created_at;
$$;

REVOKE ALL ON FUNCTION public.get_invitation_feed() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_invitation_feed() TO anon, authenticated;

CREATE FUNCTION public.join_invitation(p_invitation_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_user_id uuid := auth.uid();
  invitation_row public.invitations%ROWTYPE;
  current_count bigint;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'Для записи нужно войти в аккаунт.';
  END IF;

  SELECT invitation.*
  INTO invitation_row
  FROM public.invitations AS invitation
  WHERE invitation.id = p_invitation_id
  FOR UPDATE;

  IF NOT FOUND OR invitation_row.status <> 'published'::public.invitation_status THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0002',
      MESSAGE = 'Опубликованное приглашение не найдено.';
  END IF;

  IF invitation_row.author_id = current_user_id THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'Автор приглашения не может записаться на своё мероприятие.',
      CONSTRAINT = 'participations_not_author_check';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.participations AS participation
    WHERE participation.user_id = current_user_id
      AND participation.invitation_id = p_invitation_id
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23505',
      MESSAGE = 'Вы уже записаны на это мероприятие.',
      CONSTRAINT = 'participations_user_invitation_key';
  END IF;

  SELECT count(*)
  INTO current_count
  FROM public.participations AS participation
  WHERE participation.invitation_id = p_invitation_id;

  IF current_count >= invitation_row.max_participants THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'Свободных мест больше нет.',
      CONSTRAINT = 'participations_capacity_check';
  END IF;

  INSERT INTO public.participations (user_id, invitation_id)
  VALUES (current_user_id, p_invitation_id);
END;
$$;

REVOKE ALL ON FUNCTION public.join_invitation(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_invitation(uuid) TO authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participations ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_select_own
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = (SELECT auth.uid()));

CREATE POLICY profiles_update_own
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY invitations_select_published_or_own
  ON public.invitations
  FOR SELECT
  TO anon, authenticated
  USING (
    status = 'published'::public.invitation_status
    OR author_id = (SELECT auth.uid())
  );

CREATE POLICY invitations_insert_own
  ON public.invitations
  FOR INSERT
  TO authenticated
  WITH CHECK (author_id = (SELECT auth.uid()));

CREATE POLICY invitations_update_own
  ON public.invitations
  FOR UPDATE
  TO authenticated
  USING (author_id = (SELECT auth.uid()))
  WITH CHECK (author_id = (SELECT auth.uid()));

CREATE POLICY invitations_delete_own
  ON public.invitations
  FOR DELETE
  TO authenticated
  USING (author_id = (SELECT auth.uid()));

CREATE POLICY invitations_delete_foreign_published_moderator
  ON public.invitations
  FOR DELETE
  TO authenticated
  USING (
    status = 'published'::public.invitation_status
    AND author_id <> (SELECT auth.uid())
    AND (SELECT private.is_moderator())
  );

CREATE POLICY participations_select_own
  ON public.participations
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY participations_delete_own
  ON public.participations
  FOR DELETE
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON TABLE public.profiles, public.invitations, public.participations
  FROM PUBLIC, anon, authenticated;

GRANT SELECT (id, username, avatar_url, created_at)
  ON public.profiles TO authenticated;
GRANT UPDATE (username, avatar_url)
  ON public.profiles TO authenticated;

GRANT SELECT (
  id,
  title,
  description,
  category,
  event_at,
  location,
  max_participants,
  status,
  created_at,
  updated_at
)
  ON public.invitations TO anon, authenticated;
GRANT INSERT (
  title,
  description,
  category,
  event_at,
  location,
  max_participants,
  status
)
  ON public.invitations TO authenticated;
GRANT UPDATE (
  title,
  description,
  category,
  event_at,
  location,
  max_participants,
  status
)
  ON public.invitations TO authenticated;
GRANT DELETE ON public.invitations TO authenticated;

GRANT SELECT (invitation_id, created_at)
  ON public.participations TO authenticated;
GRANT DELETE ON public.participations TO authenticated;

GRANT USAGE ON TYPE public.invitation_status TO anon, authenticated;

COMMIT;
