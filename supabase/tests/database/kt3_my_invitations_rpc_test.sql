BEGIN;

SELECT no_plan();

INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES
  (
    '00000000-0000-0000-0000-00000000c001',
    'kt3-list-owner@example.invalid',
    '{"username":"radar_list_owner"}'::jsonb
  ),
  (
    '00000000-0000-0000-0000-00000000c002',
    'kt3-list-other@example.invalid',
    '{"username":"radar_list_other"}'::jsonb
  );

INSERT INTO public.invitations (
  id, author_id, title, description, category, event_at, location, max_participants, status
)
VALUES
  (
    '10000000-0000-0000-0000-00000000c001',
    '00000000-0000-0000-0000-00000000c001',
    'Тестовая публикация автора', NULL, 'Тестовая категория',
    '2099-12-01 18:00:00+00', 'Вымышленная тестовая точка', 2, 'published'
  ),
  (
    '10000000-0000-0000-0000-00000000c002',
    '00000000-0000-0000-0000-00000000c001',
    'Тестовый черновик автора', NULL, 'Тестовая категория',
    '2099-12-02 18:00:00+00', 'Вымышленная тестовая точка', 2, 'draft'
  ),
  (
    '10000000-0000-0000-0000-00000000c003',
    '00000000-0000-0000-0000-00000000c002',
    'Публикация другого тестового автора', NULL, 'Тестовая категория',
    '2099-12-03 18:00:00+00', 'Вымышленная тестовая точка', 2, 'published'
  ),
  (
    '10000000-0000-0000-0000-00000000c004',
    '00000000-0000-0000-0000-00000000c002',
    'Черновик другого тестового автора', NULL, 'Тестовая категория',
    '2099-12-04 18:00:00+00', 'Вымышленная тестовая точка', 2, 'draft'
  );

SELECT ok(
  has_function_privilege('authenticated', 'public.get_my_invitations()', 'EXECUTE'),
  'вошедший пользователь может получить только свой список'
);
SELECT ok(
  NOT has_function_privilege('anon', 'public.get_my_invitations()', 'EXECUTE'),
  'гость не может получить личный список'
);
SELECT ok(
  (
    SELECT 'search_path=""' = ANY (proconfig)
    FROM pg_proc
    WHERE oid = 'public.get_my_invitations()'::regprocedure
  ),
  'привилегированная функция фиксирует пустой search_path'
);
SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM pg_proc AS function
    CROSS JOIN LATERAL unnest(function.proargnames) AS result_column(name)
    WHERE function.oid = 'public.get_my_invitations()'::regprocedure
      AND result_column.name = ANY (ARRAY['author_id', 'user_id', 'participation_id', 'email', 'role'])
  ),
  'результат не содержит приватные идентификаторы, email или роли'
);

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT throws_ok(
  $$SELECT count(*) FROM public.get_my_invitations()$$,
  '42501',
  'permission denied for function get_my_invitations',
  'гость не может вызвать личный список'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c001', true);
SELECT is(
  (SELECT count(*)::integer FROM public.get_my_invitations()),
  2,
  'личная RPC возвращает опубликованную запись и черновик текущего пользователя'
);
SELECT is(
  (
    SELECT count(*)::integer
    FROM public.get_my_invitations()
    WHERE invitation_id IN (
      '10000000-0000-0000-0000-00000000c003',
      '10000000-0000-0000-0000-00000000c004'
    )
  ),
  0,
  'личная RPC не возвращает чужие опубликованные записи и черновики'
);
SELECT is(
  (
    SELECT count(*)::integer
    FROM public.get_my_invitations()
    WHERE status = 'draft'::public.invitation_status
  ),
  1,
  'личная RPC сохраняет статус собственного черновика'
);

SELECT * FROM finish();
ROLLBACK;
