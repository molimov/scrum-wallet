-- =====================================================================
-- SCRUM WALLET — schema.sql
--
-- 方針
--   * 口座番号・カード番号・暗証番号の列は「作らない」。名前・種類・金額・日付だけ。
--   * 名前・メモ・理由の列は、端末で暗号化した文字列（e2:…）が入る。長さの上限は暗号文の長さ。frontend/js/fields.js
--   * 行は必ず user_id を持ち、RLS で「本人だけ」を基本にする。
--   * 相手（承諾済みのパートナー）に見せるのは次の3つだけ。
--       1) 共同ラベルの付いた支出（txs.joint = true）
--       2) 旅行などの積み立て（pots.kind = 'trip'）とその出し入れ
--       3) 表示名とフレンドコード
--     普段のデート用の取り分け（pots.kind = 'date'）は本人だけ。
--   * 未ログインで読める表は作らない（名前一覧も出さない）。
--     相手を探すときは、フレンドコードを知っている場合だけ RPC で1件返す。
--
-- 使い方: Supabase の SQL Editor にこのファイルをそのまま貼って実行する。
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- プロフィール ----------
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 20),
  friend_code  text not null unique default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)),
  public_key   jsonb,                           -- メモ暗号化の公開鍵（ECDH P-256）。相手はこれで二人の鍵を作る
  created_at   timestamptz not null default now()
);

-- 登録と同時に、プロフィールと設定の行を作る（メールの確認がオンだと、登録直後はまだログインしていないため、端末からは作れない）
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(left(trim(new.raw_user_meta_data->>'display_name'), 20), ''), 'わたし'))
  on conflict (id) do nothing;
  insert into public.settings (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ---------- パートナー（お付き合い申請） ----------
create table if not exists public.partnerships (
  id          uuid primary key default gen_random_uuid(),
  requester   uuid not null references auth.users(id) on delete cascade,
  addressee   uuid not null references auth.users(id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending','accepted')),
  created_at  timestamptz not null default now(),
  accepted_at timestamptz,
  check (requester <> addressee)
);
-- 1人につき有効な関係は1つまで（申請中・承諾済みを含む）
create unique index if not exists partnerships_requester_one on public.partnerships(requester);
create unique index if not exists partnerships_addressee_one on public.partnerships(addressee);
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

-- a と b が承諾済みのパートナーか
create or replace function public.is_partner(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from partnerships
    where status = 'accepted'
      and ((requester = a and addressee = b) or (requester = b and addressee = a))
  );
$$;

-- フレンドコードから相手を1人だけ引く（一覧は返さない）
create or replace function public.find_by_friend_code(code text)
returns table (id uuid, display_name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name from profiles p
  where p.friend_code = upper(trim(code)) and p.id <> auth.uid()
  limit 1;
$$;
-- 関数は既定で誰でも（未ログインでも）呼べるので、ログインした人だけにする
revoke all on function public.find_by_friend_code(text) from public, anon;
grant execute on function public.find_by_friend_code(text) to authenticated;
revoke all on function public.is_partner(uuid, uuid) from public, anon;
grant execute on function public.is_partner(uuid, uuid) to authenticated;

-- ---------- 口座（お金の置き場） ----------
create table if not exists public.accounts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  institution text not null default '' check (char_length(institution) <= 1000), -- 金融機関名（例: ゆうちょ銀行）。表示のまとめに使う
  name        text not null check (char_length(name) between 1 and 1000), -- 呼び名（例: ゆうちょ 通常貯金）
  kind        text not null check (kind in ('bank','cash','emoney','transit')),
  color       text not null default '#5C6679' check (color ~ '^#[0-9A-Fa-f]{6}$'),  -- 画面の style に入るので形を決める
  opening_balance bigint not null default 0,         -- 登録した日の残高
  opening_date    date   not null default current_date,
  sort        int  not null default 0,
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------- カード（払い方） ----------
create table if not exists public.cards (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  institution text not null default '' check (char_length(institution) <= 1000),
  name        text not null check (char_length(name) between 1 and 1000), -- 例: JP BANK カード
  kind        text not null check (kind in ('credit','debit')),
  account_id  uuid not null references public.accounts(id) on delete restrict, -- 引き落とし／紐づく口座
  closing_day smallint check (closing_day between 0 and 31),  -- 0 = 月末締め（クレジットのみ）
  pay_day     smallint check (pay_day between 1 and 31),      -- 引き落とし日（クレジットのみ）
  pay_month_offset smallint not null default 1,               -- 締めた月の何か月後に引き落とすか
  color       text not null default '#5C6679' check (color ~ '^#[0-9A-Fa-f]{6}$'),  -- 画面の style に入るので形を決める
  sort        int  not null default 0,
  archived    boolean not null default false,
  created_at  timestamptz not null default now(),
  check (kind = 'debit' or (closing_day is not null and pay_day is not null))
);

-- ---------- カテゴリ ----------
create table if not exists public.categories (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind     text not null check (kind in ('spend','income')),
  name     text not null check (char_length(name) between 1 and 1000),
  color    text not null default '#5C6679' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  icon     text check (icon ~ '^[a-z0-9_]{1,40}$'),  -- Material Symbols の名前（空なら名前から推す）
  sort     int  not null default 0,
  archived boolean not null default false,
  monthly_limit bigint check (monthly_limit is null or monthly_limit between 1 and 100000000)  -- 月の上限（円）。空なら上限なし
);

-- ---------- 取り分け（共同財布の中身） ----------
create table if not exists public.pots (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind          text not null check (kind in ('trip','date')),  -- trip: 相手にも見える／date: 本人だけ
  name          text not null check (char_length(name) between 1 and 1000),
  account_id    uuid not null references public.accounts(id) on delete restrict, -- どの口座のお金を割り当てるか
  target        bigint,             -- 目標額（trip）／月の予算（date）
  due_date      date,               -- 期日（trip）
  scene         text check (scene in ('sea','mountain','lake','field','city','oldtown','abroad','onsen','fun')),  -- 旅の一番の目的（trip の絵：sea, mountain, lake, field, city, oldtown, abroad, onsen, fun）
  leftover_rule text not null default 'carry' check (leftover_rule in ('carry','return','trip')), -- date の余り
  leftover_pot  uuid references public.pots(id) on delete set null,  -- 'trip' のときの移し先
  pair_ref      uuid,               -- 二人で同じ旅行に積み立てるとき、両方の pot に同じ値を入れる（作った側の pot.id）
  closed        boolean not null default false,
  created_at    timestamptz not null default now()
);

-- 取り分けの出し入れ（＋で割り当て、−で解除）
create table if not exists public.pot_moves (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pot_id   uuid not null references public.pots(id) on delete cascade,
  date     date not null default current_date,
  amount   bigint not null,
  note     text not null default '' check (char_length(note) <= 1000)
);

-- ---------- 取引（支出・収入・移動） ----------
create table if not exists public.txs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('spend','income','move')),
  date        date not null,
  amount      bigint not null check (amount > 0),
  category_id uuid references public.categories(id) on delete set null,
  account_id  uuid references public.accounts(id) on delete restrict, -- 支出: 払った口座／収入: 入金先／移動: 出どころ
  card_id     uuid references public.cards(id) on delete restrict,    -- 支出をカードで払ったとき／カードからチャージしたとき（移動）
  to_account_id uuid references public.accounts(id) on delete restrict, -- 移動先
  fee         bigint not null default 0 check (fee >= 0),             -- 移動の手数料（ATM など）
  planned     boolean not null default false,  -- 予定（まだ使っていない）
  joint       boolean not null default false,  -- 共同ラベル（相手にも見える）
  pot_id      uuid references public.pots(id) on delete set null,     -- 取り分けから払ったとき
  memo        text not null default '' check (char_length(memo) <= 4000),  -- 端末で暗号化した文字列（e1:iv:暗号文）。frontend/js/crypto.js
  recurring_id uuid,
  created_at  timestamptz not null default now(),
  constraint txs_kind_check check ( (kind = 'spend'  and (account_id is not null) <> (card_id is not null))
       or (kind = 'income' and account_id is not null and card_id is null)
       or (kind = 'move'   and to_account_id is not null and (
             (account_id is not null and card_id is null and account_id <> to_account_id)   -- 口座 → 口座
          or (account_id is null and card_id is not null))) )                              -- カード → 口座（カードからチャージ）
);
create index if not exists txs_user_date on public.txs(user_id, date);

-- ---------- 繰り返し（固定費・サブスク・給料） ----------
create table if not exists public.recurrings (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('spend','income')),
  name        text not null check (char_length(name) between 1 and 1000),
  amount      bigint not null check (amount > 0),
  freq        text not null default 'monthly' check (freq in ('monthly','yearly')),
  month       smallint check (month between 1 and 12),          -- 毎年のときの月
  day         smallint not null check (day between 1 and 31),
  category_id uuid references public.categories(id) on delete set null,
  account_id  uuid references public.accounts(id) on delete restrict,
  card_id     uuid references public.cards(id) on delete restrict,
  active      boolean not null default true,
  variable    boolean not null default false,  -- 毎月多少変わる（光熱費・給料など）。その日に額を聞く。false なら日付が来たら自動で記入
  skips       text[] not null default '{}' check (array_to_string(skips, ',') ~ '^([0-9]{4}-[0-9]{2}(,[0-9]{4}-[0-9]{2})*)?$' and cardinality(skips) <= 24),  -- 「今月はなし」にした月（'YYYY-MM'）。作り直さない
  check (freq = 'monthly' or month is not null)
);

-- ---------- メモの鍵（本人だけ） ----------
-- 秘密の鍵を「回復コード」から作った鍵で包んだもの。回復コードはサーバーに来ないので、ここだけでは開けない
create table if not exists public.user_keys (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  wrapped text not null,
  salt    text not null,
  iv      text not null,
  updated_at timestamptz not null default now()
);
alter table public.user_keys enable row level security;
create policy user_keys_own on public.user_keys for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- 残高合わせ ----------
create table if not exists public.balance_checks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  date       date not null default current_date,
  actual     bigint not null,
  diff       bigint not null,
  reason     text not null default '' check (char_length(reason) <= 1000)
);

-- ---------- 設定（1人1行） ----------
create table if not exists public.settings (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  saving_plan bigint not null default 0,                 -- 今月の貯金予定額
  deduct      jsonb  not null default '{"saving":true,"pots":true,"fixed":true,"card":true}',
  spend_view  text   not null default 'both' check (spend_view in ('both','treemap','calendar')),
  cal_amount  boolean not null default true,
  pick_mode   text    not null default 'auto' check (pick_mode in ('auto','freq','inst')),  -- 記入の選び方：カテゴリで自動／よく使う順／金融機関から
  quick_text  boolean not null default false,  -- ひとことで記入（端末の中だけで読み取る）
  bank_game   boolean not null default true,    -- 積み立てのときにミニゲームで貯金箱に入れる
  notify      jsonb   not null default '{"on":false,"level":"mid","kinds":{}}'  -- 通知（量・種類ごと）
);

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.profiles       enable row level security;
alter table public.partnerships   enable row level security;
alter table public.accounts       enable row level security;
alter table public.cards          enable row level security;
alter table public.categories     enable row level security;
alter table public.pots           enable row level security;
alter table public.pot_moves      enable row level security;
alter table public.txs            enable row level security;
alter table public.recurrings     enable row level security;
alter table public.balance_checks enable row level security;
alter table public.settings       enable row level security;

-- profiles: 自分と、パートナー（申請中を含む）だけ読める
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or exists (select 1 from partnerships p
         where (p.requester = auth.uid() and p.addressee = profiles.id)
            or (p.addressee = auth.uid() and p.requester = profiles.id)));
create policy profiles_write on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- partnerships: 当事者だけ。申請は自分から、承諾は相手だけ
create policy pship_read on public.partnerships for select to authenticated
  using (auth.uid() in (requester, addressee));
create policy pship_request on public.partnerships for insert to authenticated
  with check (requester = auth.uid() and status = 'pending');
create policy pship_accept on public.partnerships for update to authenticated
  using (addressee = auth.uid() and status = 'pending') with check (addressee = auth.uid() and status = 'accepted');
-- 承諾で書きかえられるのは status と accepted_at だけ（ファイルの最後の「表の権限」で決める）
create policy pship_delete on public.partnerships for delete to authenticated
  using (auth.uid() in (requester, addressee));

-- 本人だけの表（読み書きとも）
do $$
declare t text;
begin
  foreach t in array array['accounts','cards','categories','recurrings','balance_checks','settings'] loop
    execute format('create policy %1$s_own on public.%1$s for all to authenticated
                    using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- txs: 本人は全部。相手は joint の支出だけ読める（書けない）
create policy txs_own on public.txs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy txs_partner_read on public.txs for select to authenticated
  using (joint and kind = 'spend' and public.is_partner(user_id, auth.uid()));

-- pots: 本人は全部。相手は trip だけ読める
create policy pots_own on public.pots for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy pots_partner_read on public.pots for select to authenticated
  using (kind = 'trip' and public.is_partner(user_id, auth.uid()));

create policy pot_moves_own on public.pot_moves for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy pot_moves_partner_read on public.pot_moves for select to authenticated
  using (public.is_partner(user_id, auth.uid())
         and exists (select 1 from pots where pots.id = pot_moves.pot_id and pots.kind = 'trip'));

-- 相手に見せる支出では、口座・カードの名前は渡さない（列ではなく行で守るため、
-- 画面側は相手の txs について amount / date / category名 / memo のみ表示する）。
-- カテゴリ名だけは相手の joint 支出に付いているものを読めるようにする。
create policy categories_partner_read on public.categories for select to authenticated
  using (public.is_partner(user_id, auth.uid())
         and exists (select 1 from txs where txs.category_id = categories.id and txs.joint));


-- =====================================================================
-- 通知（PWA の Web Push）
--   予定表は端末が作る（frontend/js/push.js）。ここに置くのは「種類・時刻・重複よけの印」だけで、
--   金額・口座名・メモは置かない。送るのは supabase/functions/notify（5分ごと）。
-- =====================================================================
create table if not exists public.push_subs (       -- 通知を受け取る端末
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  device     text,
  created_at timestamptz not null default now()
);
create table if not exists public.push_queue (      -- 通知の予定表
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,     -- 受け取る人
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('short7','short3','short1','short0','payday','card','yearly','datelow','forgot','partner','monthly')),
  tag        text not null check (length(tag) <= 120),
  send_at    timestamptz not null,
  sent_at    timestamptz,
  unique (user_id, tag)
);
create index if not exists push_queue_due on public.push_queue (send_at) where sent_at is null;
alter table public.push_subs  enable row level security;
alter table public.push_queue enable row level security;
create policy push_subs_own on public.push_subs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- 予定表：自分の分は読み書きできる。相手の予定表には「共同財布に記入した」の行だけ置ける（読めない）
create policy push_queue_own on public.push_queue for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and created_by = auth.uid());
create policy push_queue_partner on public.push_queue for insert to authenticated
  with check (kind = 'partner' and created_by = auth.uid() and public.is_partner(user_id, auth.uid())
              and send_at between now() - interval '5 minutes' and now() + interval '5 minutes'
              and exists (select 1 from txs where 'partner-' || txs.id::text = tag and txs.user_id = auth.uid() and txs.joint));

-- 5分ごとに notify を呼ぶ（pg_cron と pg_net を有効にしてから、<project-ref> と service_role キーを Vault に入れて実行）
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<service_role key>', 'service_role_key');
--   select cron.schedule('wallet-notify', '*/5 * * * *', $$
--     select net.http_post(
--       url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/notify',
--       headers := jsonb_build_object('Content-Type', 'application/json',
--                  'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')),
--       body := '{}'::jsonb) $$);


drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- 表の権限（Data API から触れるもの）
--   プロジェクト作成時の「Grant API access to new tables automatically」はオフにする前提。
--   ログインした人（authenticated）だけに渡し、ログインしていない人（anon）には何も渡さない。
--   どの行に触れるかは、上の RLS で決まる。
-- =====================================================================
revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update, delete on
  public.profiles, public.accounts, public.cards, public.categories, public.pots, public.pot_moves,
  public.txs, public.recurrings, public.balance_checks, public.settings, public.user_keys,
  public.push_subs, public.push_queue
  to authenticated;
-- パートナー：承諾で書きかえられるのは status と accepted_at だけ（申請した人を別の人に差しかえられないように）
grant select, insert, delete on public.partnerships to authenticated;
grant update (status, accepted_at) on public.partnerships to authenticated;
-- 通知を送る関数（supabase/functions/notify）は service_role で読む
grant all on all tables in schema public to service_role;
