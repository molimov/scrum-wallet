-- 2026-12-28（2本目）：PayPay・交通系IC などへの「カードからのチャージ」を記入できるようにする
-- 移動（move）の出どころに、口座の代わりにカード（card_id）を許す。
-- Supabase の SQL Editor で一度だけ実行してください。何度実行しても同じ結果になります。
alter table public.txs drop constraint if exists txs_check;
alter table public.txs drop constraint if exists txs_kind_check;
alter table public.txs add constraint txs_kind_check check (
     (kind = 'spend'  and (account_id is not null) <> (card_id is not null))
  or (kind = 'income' and account_id is not null and card_id is null)
  or (kind = 'move'   and to_account_id is not null and (
        (account_id is not null and card_id is null and account_id <> to_account_id)   -- 口座 → 口座（ATM・PayPay へ銀行から）
     or (account_id is null and card_id is not null)                                   -- カード → 口座（カードからチャージ）
  ))
);
