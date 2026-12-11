BEGIN;

SELECT no_plan();

SELECT has_table('public', 'profiles', 'profiles существует');
SELECT has_table('public', 'invitations', 'invitations существует');
SELECT has_table('public', 'participations', 'participations существует');
SELECT has_column('public', 'profiles', 'role', 'роль хранится отдельно от метаданных Auth');
SELECT has_column('public', 'invitations', 'description', 'описание можно хранить отдельно от обязательных полей');
SELECT has_column('public', 'invitations', 'max_participants', 'лимит участников хранится в приглашении');
SELECT has_column('public', 'participations', 'user_id', 'участие связано с пользователем');
SELECT has_column('public', 'participations', 'invitation_id', 'участие связано с приглашением');

SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.profiles'::regclass),
  'RLS включён на profiles'
);
SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.invitations'::regclass),
  'RLS включён на invitations'
);
SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.participations'::regclass),
  'RLS включён на participations'
);

SELECT ok(
  has_column_privilege('anon', 'public.invitations', 'title', 'SELECT'),
  'гость может читать публичные поля приглашения'
);
SELECT ok(
  NOT has_column_privilege('anon', 'public.invitations', 'author_id', 'SELECT'),
  'гость не может получить идентификатор автора из таблицы'
);
SELECT ok(
  NOT has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE'),
  'пользователь не может менять свою роль'
);
SELECT ok(
  NOT has_column_privilege('authenticated', 'public.profiles', 'role', 'SELECT'),
  'пользователь не может читать роль профиля через таблицу'
);
SELECT ok(
  NOT has_column_privilege('authenticated', 'public.profiles', 'id', 'UPDATE'),
  'пользователь не может менять идентификатор профиля'
);
SELECT ok(
  NOT has_type_privilege('authenticated', 'public.app_role', 'USAGE'),
  'клиент не получает право использовать тип с ролями'
);
SELECT ok(
  NOT has_column_privilege('authenticated', 'public.invitations', 'author_id', 'UPDATE'),
  'пользователь не может менять автора приглашения'
);
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.participations', 'INSERT'),
  'прямая вставка участия запрещена'
);
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.participations', 'UPDATE'),
  'прямое изменение участия запрещено'
);
SELECT ok(
  has_function_privilege('authenticated', 'public.join_invitation(uuid)', 'EXECUTE'),
  'запись доступна вошедшему пользователю через RPC'
);
SELECT ok(
  NOT has_function_privilege('anon', 'public.join_invitation(uuid)', 'EXECUTE'),
  'гость не может вызывать RPC записи'
);
SELECT ok(
  has_function_privilege('authenticated', 'public.current_app_role()', 'EXECUTE'),
  'вошедший пользователь может получить собственную роль через RPC'
);
SELECT ok(
  NOT has_function_privilege('anon', 'public.current_app_role()', 'EXECUTE'),
  'гость не может получить роль через RPC'
);
SELECT is(
  (
    SELECT pronargs::integer
    FROM pg_proc
    WHERE oid = 'public.current_app_role()'::regprocedure
  ),
  0,
  'RPC роли не принимает ID пользователя'
);
SELECT ok(
  (
    SELECT prosecdef
    FROM pg_proc
    WHERE oid = 'public.current_app_role()'::regprocedure
  ),
  'RPC роли работает с правами владельца функции'
);
SELECT ok(
  (
    SELECT 'search_path=""' = ANY (proconfig)
    FROM pg_proc
    WHERE oid = 'public.current_app_role()'::regprocedure
  ),
  'RPC роли использует пустой search_path'
);
SELECT ok(
  NOT has_function_privilege('anon', 'private.is_moderator()', 'EXECUTE'),
  'вспомогательная проверка роли не доступна гостю'
);
SELECT is(
  (
    SELECT proargnames
    FROM pg_proc
    WHERE oid = 'public.join_invitation(uuid)'::regprocedure
  ),
  ARRAY['p_invitation_id']::text[],
  'RPC записи не принимает user_id или id участия от клиента'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM pg_proc AS function
    JOIN pg_namespace AS schema ON schema.oid = function.pronamespace
    CROSS JOIN LATERAL unnest(function.proargnames) AS result_column(name)
    WHERE schema.nspname = 'public'
      AND function.proname = 'get_invitation_feed'
      AND result_column.name = ANY (
        ARRAY['author_id', 'user_id', 'participation_id', 'email', 'role']
      )
  ),
  'публичная выдача не объявляет приватные поля в результате'
);

SELECT * FROM finish();
ROLLBACK;
