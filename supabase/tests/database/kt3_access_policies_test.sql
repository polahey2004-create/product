BEGIN;

SELECT no_plan();

INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES
  (
    '00000000-0000-0000-0000-00000000a001',
    'kt3-author@example.invalid',
    '{"username":"kt3_author","role":"moderator"}'::jsonb
  ),
  (
    '00000000-0000-0000-0000-00000000a002',
    'kt3-member@example.invalid',
    '{"username":"kt3_member"}'::jsonb
  ),
  (
    '00000000-0000-0000-0000-00000000a003',
    'kt3-moderator@example.invalid',
    '{"username":"kt3_mod"}'::jsonb
  );

UPDATE public.profiles
SET role = 'moderator'::public.app_role
WHERE id = '00000000-0000-0000-0000-00000000a003';

INSERT INTO public.invitations (
  id,
  author_id,
  title,
  description,
  category,
  event_at,
  location,
  max_participants,
  status
)
VALUES
  (
    '10000000-0000-0000-0000-00000000a001',
    '00000000-0000-0000-0000-00000000a001',
    'Тестовая опубликованная прогулка',
    NULL,
    'Прогулка',
    '2099-12-01 18:00:00+00',
    'Тестовая точка встречи',
    1,
    'published'
  ),
  (
    '10000000-0000-0000-0000-00000000a002',
    '00000000-0000-0000-0000-00000000a001',
    'Тестовый черновик автора',
    NULL,
    'Прогулка',
    '2099-12-02 18:00:00+00',
    'Тестовая точка встречи',
    2,
    'draft'
  ),
  (
    '10000000-0000-0000-0000-00000000a003',
    '00000000-0000-0000-0000-00000000a003',
    'Тестовый черновик модератора',
    NULL,
    'Кино',
    '2099-12-03 18:00:00+00',
    'Тестовый кинозал',
    2,
    'draft'
  );

SELECT throws_ok(
  $$
    INSERT INTO public.invitations (
      author_id, title, category, event_at, location, max_participants
    )
    VALUES (
      '00000000-0000-0000-0000-00000000a001',
      '   ', 'Прогулка', '2099-12-05 18:00:00+00', 'Тестовое место', 1
    )
  $$,
  '23514'
);
SELECT throws_ok(
  $$
    INSERT INTO public.invitations (
      author_id, title, category, event_at, location, max_participants
    )
    VALUES (
      '00000000-0000-0000-0000-00000000a001',
      'Тестовый заголовок', ' ', '2099-12-05 18:00:00+00', 'Тестовое место', 1
    )
  $$,
  '23514'
);
SELECT throws_ok(
  $$
    INSERT INTO public.invitations (
      author_id, title, category, event_at, location, max_participants
    )
    VALUES (
      '00000000-0000-0000-0000-00000000a001',
      'Тестовый заголовок', 'Прогулка', '2099-12-05 18:00:00+00', '   ', 1
    )
  $$,
  '23514'
);
SELECT throws_ok(
  $$
    INSERT INTO public.invitations (
      author_id, title, category, event_at, location, max_participants
    )
    VALUES (
      '00000000-0000-0000-0000-00000000a001',
      'Тестовый заголовок', 'Прогулка', NULL, 'Тестовое место', 1
    )
  $$,
  '23502'
);
SELECT throws_ok(
  $$
    INSERT INTO public.invitations (
      author_id, title, category, event_at, location, max_participants
    )
    VALUES (
      '00000000-0000-0000-0000-00000000a001',
      'Тестовый заголовок', 'Прогулка', '2099-12-05 18:00:00+00', 'Тестовое место', 0
    )
  $$,
  '23514'
);

SELECT is(
  (SELECT role::text FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000000a001'),
  'user',
  'новый профиль получает роль user, даже если metadata передаёт moderator'
);

SELECT throws_ok(
  $$
    INSERT INTO auth.users (id, email, raw_user_meta_data)
    VALUES (
      '00000000-0000-0000-0000-00000000b001',
      'kt3-blank-name@example.invalid',
      '{"username":"   "}'::jsonb
    )
  $$,
  '23514',
  'Имя пользователя обязательно.',
  'регистрация отклоняет пустое имя'
);

SELECT throws_ok(
  $$
    INSERT INTO auth.users (id, email, raw_user_meta_data)
    VALUES (
      '00000000-0000-0000-0000-00000000b002',
      'kt3-invalid-name@example.invalid',
      '{"username":"x name"}'::jsonb
    )
  $$,
  '23514',
  'Имя пользователя должно содержать от 3 до 24 букв, цифр или знаков подчёркивания и начинаться с буквы.',
  'регистрация отклоняет имя с пробелом и недостаточной длиной'
);

SELECT throws_ok(
  $$
    INSERT INTO auth.users (id, email, raw_user_meta_data)
    VALUES (
      '00000000-0000-0000-0000-00000000b003',
      'kt3-taken-name@example.invalid',
      '{"username":"KT3_AUTHOR"}'::jsonb
    )
  $$,
  '23505',
  'duplicate key value violates unique constraint "profiles_username_lower_uidx"',
  'регистрация отклоняет занятое имя без учёта регистра'
);

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);

SELECT is(
  (
    SELECT count(id)::integer
    FROM public.invitations
    WHERE id = '10000000-0000-0000-0000-00000000a001'
  ),
  1,
  'гость видит опубликованное приглашение'
);
SELECT is(
  (
    SELECT count(id)::integer
    FROM public.invitations
    WHERE id = '10000000-0000-0000-0000-00000000a002'
  ),
  0,
  'гость не видит черновик'
);
SELECT is(
  (
    SELECT count(*)::integer
    FROM public.get_invitation_feed()
    WHERE invitation_id = '10000000-0000-0000-0000-00000000a001'
  ),
  1,
  'публичная RPC выдаёт только опубликованные приглашения'
);
SELECT throws_ok(
  $$SELECT author_id FROM public.invitations WHERE id = '10000000-0000-0000-0000-00000000a001'$$,
  '42501'
);
SELECT throws_ok($$SELECT username FROM public.profiles$$, '42501');
SELECT throws_ok($$SELECT invitation_id FROM public.participations$$, '42501');
SELECT throws_ok(
  $$SELECT public.join_invitation('10000000-0000-0000-0000-00000000a001'::uuid)$$,
  '42501'
);
SELECT throws_ok($$SELECT public.current_app_role()$$, '42501');

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a002', true);
SELECT is(
  public.current_app_role(),
  'user',
  'RPC возвращает роль текущего пользователя без раскрытия чужой роли'
);

SELECT lives_ok(
  $$
    INSERT INTO public.invitations (
      title, category, event_at, location, max_participants
    )
    VALUES (
      'Черновик текущего пользователя',
      'Тестовая категория',
      '2099-12-04 18:00:00+00',
      'Вымышленная тестовая точка',
      2
    )
  $$,
  'пользователь может создать черновик, не передавая author_id'
);
SELECT is(
  (
    SELECT count(id)::integer
    FROM public.invitations
    WHERE title = 'Черновик текущего пользователя'
      AND status = 'draft'::public.invitation_status
  ),
  1,
  'новый черновик получает автора из auth.uid() и статус draft'
);
SELECT lives_ok(
  $$
    UPDATE public.invitations
    SET title = 'Обновлённый черновик текущего пользователя'
    WHERE title = 'Черновик текущего пользователя'
  $$,
  'пользователь может редактировать собственный черновик'
);
SELECT lives_ok(
  $$DELETE FROM public.invitations WHERE title = 'Обновлённый черновик текущего пользователя'$$,
  'пользователь может удалить собственный черновик'
);
SELECT is(
  (SELECT count(id)::integer FROM public.invitations WHERE title = 'Обновлённый черновик текущего пользователя'),
  0,
  'собственный черновик удалён'
);

SELECT is(
  (
    SELECT count(id)::integer
    FROM public.invitations
    WHERE id = '10000000-0000-0000-0000-00000000a002'
  ),
  0,
  'пользователь не видит чужой черновик'
);
SELECT is(
  (
    SELECT count(id)::integer
    FROM public.profiles
    WHERE id = '00000000-0000-0000-0000-00000000a001'
  ),
  0,
  'пользователь не читает закрытый профиль другого пользователя'
);
SELECT lives_ok(
  $$UPDATE public.invitations SET title = 'Попытка изменить чужое приглашение' WHERE id = '10000000-0000-0000-0000-00000000a001'$$,
  'пользователь не может изменить чужое опубликованное приглашение'
);
SELECT is(
  (SELECT title FROM public.invitations WHERE id = '10000000-0000-0000-0000-00000000a001'),
  'Тестовая опубликованная прогулка',
  'чужое приглашение сохранило исходное название'
);
SELECT throws_ok(
  $$UPDATE public.invitations SET author_id = '00000000-0000-0000-0000-00000000a002' WHERE id = '10000000-0000-0000-0000-00000000a001'$$,
  '42501'
);
SELECT throws_ok(
  $$UPDATE public.profiles SET role = 'moderator' WHERE id = '00000000-0000-0000-0000-00000000a002'$$,
  '42501'
);
SELECT throws_ok(
  $$INSERT INTO public.participations (user_id, invitation_id) VALUES ('00000000-0000-0000-0000-00000000a002', '10000000-0000-0000-0000-00000000a001')$$,
  '42501'
);
SELECT lives_ok(
  $$SELECT public.join_invitation('10000000-0000-0000-0000-00000000a001'::uuid)$$,
  'пользователь может записаться через RPC'
);
SELECT throws_ok(
  $$SELECT public.join_invitation('10000000-0000-0000-0000-00000000a001'::uuid)$$,
  '23505',
  'Вы уже записаны на это мероприятие.',
  'повторный вызов RPC не создаёт второе участие'
);
SELECT is(
  (
    SELECT participant_count
    FROM public.get_invitation_feed()
    WHERE invitation_id = '10000000-0000-0000-0000-00000000a001'
  ),
  1::bigint,
  'публичная RPC показывает только счётчик участников'
);
SELECT is(
  (
    SELECT count(invitation_id)::integer
    FROM public.participations
  ),
  1,
  'пользователь видит только собственную запись об участии'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a003', true);
SELECT is(
  public.current_app_role(),
  'moderator',
  'RPC возвращает роль moderator текущему модератору'
);
SELECT is(
  (
    SELECT count(id)::integer
    FROM public.invitations
    WHERE id = '10000000-0000-0000-0000-00000000a003'
  ),
  1,
  'модератор читает собственный черновик напрямую по RLS'
);
SELECT is(
  (
    SELECT count(*)::integer
    FROM public.get_invitation_feed()
    WHERE invitation_id = '10000000-0000-0000-0000-00000000a003'
  ),
  0,
  'публичная RPC не выдаёт даже собственные черновики модератора'
);
SELECT lives_ok(
  $$UPDATE public.invitations SET title = 'Изменённый черновик модератора' WHERE id = '10000000-0000-0000-0000-00000000a003'$$,
  'модератор может редактировать собственный черновик'
);
SELECT is(
  (
    SELECT count(invitation_id)::integer
    FROM public.participations
    WHERE invitation_id = '10000000-0000-0000-0000-00000000a001'
  ),
  0,
  'модератор не видит запись другого участника'
);
SELECT lives_ok(
  $$DELETE FROM public.participations WHERE invitation_id = '10000000-0000-0000-0000-00000000a001'$$,
  'модератор не отменяет участие другого пользователя'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a002', true);
SELECT lives_ok(
  $$DELETE FROM public.participations WHERE invitation_id = '10000000-0000-0000-0000-00000000a001'$$,
  'пользователь может отменить собственное участие'
);
SELECT is(
  (SELECT count(invitation_id)::integer FROM public.participations),
  0,
  'собственное участие отменено'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a001', true);
SELECT throws_ok(
  $$SELECT public.join_invitation('10000000-0000-0000-0000-00000000a001'::uuid)$$,
  '23514',
  'Автор приглашения не может записаться на своё мероприятие.',
  'автор не может записаться на собственное мероприятие'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a003', true);

SELECT is(
  (
    SELECT count(id)::integer
    FROM public.invitations
    WHERE id = '10000000-0000-0000-0000-00000000a002'
  ),
  0,
  'модератор не видит чужой черновик'
);
SELECT is(
  (
    SELECT count(id)::integer
    FROM public.invitations
    WHERE id = '10000000-0000-0000-0000-00000000a003'
  ),
  1,
  'модератор видит собственный черновик'
);
SELECT lives_ok(
  $$UPDATE public.invitations SET title = 'Попытка модератора изменить чужое приглашение' WHERE id = '10000000-0000-0000-0000-00000000a001'$$,
  'модератор не может редактировать чужое опубликованное приглашение'
);
SELECT lives_ok(
  $$DELETE FROM public.invitations WHERE id = '10000000-0000-0000-0000-00000000a002'$$,
  'модератор не может удалить чужой черновик'
);
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a001', true);
SELECT is(
  (SELECT title FROM public.invitations WHERE id = '10000000-0000-0000-0000-00000000a001'),
  'Тестовая опубликованная прогулка',
  'модератор не изменил чужое опубликованное приглашение'
);
SELECT is(
  (SELECT count(id)::integer FROM public.invitations WHERE id = '10000000-0000-0000-0000-00000000a002'),
  1,
  'черновик сохранился после попытки модератора удалить его'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a003', true);
SELECT lives_ok(
  $$DELETE FROM public.invitations WHERE id = '10000000-0000-0000-0000-00000000a001'$$,
  'модератор может удалить чужое опубликованное приглашение'
);
SELECT is(
  (SELECT count(*)::integer FROM public.get_invitation_feed() WHERE invitation_id = '10000000-0000-0000-0000-00000000a001'),
  0,
  'удалённое модератором приглашение больше не выдаётся'
);

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
