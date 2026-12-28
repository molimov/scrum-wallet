-- 2026-12-28：カテゴリの月の上限（出費の画面に「今月あといくら」を出す）
-- Supabase の SQL Editor で一度だけ実行してください。何度実行しても同じ結果になります。
alter table public.categories
  add column if not exists monthly_limit bigint
  check (monthly_limit is null or monthly_limit between 1 and 100000000);
comment on column public.categories.monthly_limit is '月の上限（円）。金額なので暗号化しない。空なら上限なし';
