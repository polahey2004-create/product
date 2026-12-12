BEGIN;

CREATE FUNCTION public.get_my_invitations()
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
  WHERE invitation.author_id = (SELECT auth.uid())
  ORDER BY invitation.event_at, invitation.created_at;
$$;

REVOKE ALL ON FUNCTION public.get_my_invitations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_invitations() TO authenticated;

COMMIT;
