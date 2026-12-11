CREATE FUNCTION public.current_app_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT profile.role::text
  FROM public.profiles AS profile
  WHERE profile.id = (SELECT auth.uid());
$$;

REVOKE ALL ON FUNCTION public.current_app_role() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_app_role() TO authenticated;
