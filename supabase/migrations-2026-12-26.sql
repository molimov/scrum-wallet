-- 2026-12-26 「今月はなし」にした月を、繰り返しの側に覚えさせる
-- Supabase の SQL Editor で1回だけ実行する（何度実行しても同じ結果になる）
alter table public.recurrings add column if not exists skips text[] not null default '{}';
alter table public.recurrings drop constraint if exists recurrings_skips_check;
alter table public.recurrings add constraint recurrings_skips_check
  check (array_to_string(skips, ',') ~ '^([0-9]{4}-[0-9]{2}(,[0-9]{4}-[0-9]{2})*)?$' and cardinality(skips) <= 24);
