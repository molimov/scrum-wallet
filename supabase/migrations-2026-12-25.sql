-- 12/25 の更新：繰り返しに「金額が毎月多少変わる」を足す
-- Supabase の SQL Editor で一度だけ実行する（schema.sql を最初に実行したプロジェクト向け）
alter table public.recurrings add column if not exists variable boolean not null default false;
-- 収入（給料など）は、多少変わるものとして始める
update public.recurrings set variable = true where kind = 'income';
