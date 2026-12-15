BEGIN;

CREATE TABLE public.favorites (
  user_id uuid NOT NULL DEFAULT auth.uid()
    REFERENCES public.profiles(id) ON DELETE CASCADE,
  invitation_id uuid NOT NULL
    REFERENCES public.invitations(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT favorites_user_invitation_pkey PRIMARY KEY (user_id, invitation_id)
);

CREATE INDEX favorites_invitation_id_idx
  ON public.favorites (invitation_id);

ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;

CREATE POLICY favorites_select_own
  ON public.favorites
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY favorites_insert_own_published
  ON public.favorites
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.invitations AS invitation
      WHERE invitation.id = invitation_id
        AND invitation.status = 'published'::public.invitation_status
    )
  );

CREATE POLICY favorites_delete_own
  ON public.favorites
  FOR DELETE
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON TABLE public.favorites FROM PUBLIC, anon, authenticated;
GRANT SELECT (invitation_id, created_at)
  ON public.favorites TO authenticated;
GRANT INSERT (invitation_id)
  ON public.favorites TO authenticated;
GRANT DELETE ON public.favorites TO authenticated;

COMMIT;
