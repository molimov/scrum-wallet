-- 2026-12-26 「今月はなし」にした月を、繰り返しの側に覚えさせる
-- Supabase の SQL Editor で1回だけ実行する（何度実行しても同じ結果になる）
alter table public.recurrings add column if not exists skips text[] not null default '{}';
alter table public.recurrings drop constraint if exists recurrings_skips_check;
alter table public.recurrings add constraint recurrings_skips_check
  check (array_to_string(skips, ',') ~ '^([0-9]{4}-[0-9]{2}(,[0-9]{4}-[0-9]{2})*)?$' and cardinality(skips) <= 24);

-- 2026-12-26 お付き合い申請は、1人1件まで（申請した側・された側を問わず）
-- すでに2件以上ある人がいれば、承諾済みを残し、それ以外は古い方を残して消す（索引を作る前に）
delete from public.partnerships p using public.partnerships q
where p.id <> q.id
  and (p.requester in (q.requester, q.addressee) or p.addressee in (q.requester, q.addressee))
  and ((q.status = 'accepted' and p.status = 'pending')
       or (p.status = q.status and (p.created_at, p.id) > (q.created_at, q.id)));
-- 申請は、申請した側・された側を問わず、1人1件まで（上の2つの索引は列ごとなので、A→B と B→A が両方通ってしまう）
-- 同じ二人の組は1件まで
create unique index if not exists partnerships_pair_one on public.partnerships (least(requester, addressee), greatest(requester, addressee));
-- 第三者からの申請も含めて、すでに関わっている人への申請は断る。RLS で他人の行は見えないので、関数の権限で確かめる
create or replace function public.partnership_one_each()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- 同時に送られても順番に確かめる（二人それぞれの鍵を、小さい順に取る）
  perform pg_advisory_xact_lock(hashtextextended(least(new.requester, new.addressee)::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(greatest(new.requester, new.addressee)::text, 0));
  if exists (select 1 from partnerships p where p.id <> new.id
             and (p.requester in (new.requester, new.addressee) or p.addressee in (new.requester, new.addressee))) then
    raise exception 'partnership_exists' using errcode = '23505';
  end if;
  return new;
end $$;
revoke all on function public.partnership_one_each() from public, anon, authenticated;
drop trigger if exists partnerships_one_each on public.partnerships;
create trigger partnerships_one_each before insert on public.partnerships
  for each row execute function public.partnership_one_each();
