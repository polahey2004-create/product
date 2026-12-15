BEGIN;

SELECT no_plan();

INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES
  ('00000000-0000-0000-0000-00000000f001', 'kt3-favorite-owner@example.invalid', '{"username":"kt3_fav_owner"}'::jsonb),
  ('00000000-0000-0000-0000-00000000f002', 'kt3-favorite-member@example.invalid', '{"username":"kt3_fav_member"}'::jsonb);

INSERT INTO public.invitations (
  id, author_id, title, category, event_at, location, max_participants, status
)
VALUES
  ('10000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-00000000f001', 'Тестовое событие для избранного', 'Тест', '2099-12-01 18:00:00+00', 'Вымышленная точка', 2, 'published'),
  ('10000000-0000-0000-0000-00000000f002', '00000000-0000-0000-0000-00000000f001', 'Тестовый черновик для избранного', 'Тест', '2099-12-02 18:00:00+00', 'Вымышленная точка', 2, 'draft');

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT throws_ok(
  $$SELECT invitation_id FROM public.favorites$$,
  '42501',
  'permission denied for table favorites',
  'гость не может читать избранное'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f002', true);

SELECT lives_ok(
  $$INSERT INTO public.favorites (invitation_id) VALUES ('10000000-0000-0000-0000-00000000f001')$$,
  'пользователь может добавить опубликованное мероприятие'
);
SELECT throws_ok(
  $$INSERT INTO public.favorites (invitation_id) VALUES ('10000000-0000-0000-0000-00000000f001')$$,
  '23505',
  'duplicate key value violates unique constraint "favorites_user_invitation_pkey"',
  'первичный ключ запрещает повторное сохранение'
);
SELECT throws_ok(
  $$INSERT INTO public.favorites (user_id, invitation_id) VALUES ('00000000-0000-0000-0000-00000000f001', '10000000-0000-0000-0000-00000000f001')$$,
  '42501',
  'permission denied for table favorites',
  'клиент не может указать идентификатор владельца избранного'
);
SELECT throws_ok(
  $$INSERT INTO public.favorites (invitation_id) VALUES ('10000000-0000-0000-0000-00000000f002')$$,
  '42501',
  'new row violates row-level security policy for table "favorites"',
  'черновик нельзя добавить в избранное'
);
SELECT is(
  (SELECT count(*)::integer FROM public.favorites WHERE invitation_id = '10000000-0000-0000-0000-00000000f001'),
  1,
  'пользователь видит только собственную сохранённую строку'
);
SELECT is(
  (SELECT count(*)::integer FROM public.participations WHERE invitation_id = '10000000-0000-0000-0000-00000000f001'),
  0,
  'избранное не создаёт запись об участии'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f001', true);
SELECT is(
  (SELECT count(*)::integer FROM public.favorites WHERE invitation_id = '10000000-0000-0000-0000-00000000f001'),
  0,
  'другой аккаунт не видит чужое избранное'
);
SELECT lives_ok(
  $$DELETE FROM public.favorites WHERE invitation_id = '10000000-0000-0000-0000-00000000f001'$$,
  'удаление чужого избранного не раскрывает строку и не падает'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f002', true);
SELECT is(
  (SELECT count(*)::integer FROM public.favorites WHERE invitation_id = '10000000-0000-0000-0000-00000000f001'),
  1,
  'чужая попытка удаления не удалила строку владельца'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f001', true);
SELECT lives_ok(
  $$DELETE FROM public.invitations WHERE id = '10000000-0000-0000-0000-00000000f001'$$,
  'владелец может удалить своё тестовое приглашение'
);
SELECT is(
  (SELECT count(*)::integer FROM public.favorites WHERE invitation_id = '10000000-0000-0000-0000-00000000f001'),
  0,
  'удаление мероприятия каскадно удаляет его избранное'
);

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
