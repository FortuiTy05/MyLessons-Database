-- 云同步结构补齐：让运行时状态与云端逐字段对齐
-- 作者：FortuiTy Liu ｜ 2026-12-10

alter table public.materials
  add column if not exists code text,
  add column if not exists slides int;

alter table public.settings
  add column if not exists blocked_dates jsonb not null default '[]'::jsonb;
