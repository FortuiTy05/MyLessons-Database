-- 学习进度规划 · 数据字典
-- 作者：FortuiTy Liu ｜ 2026-12-10
-- 依据：FortuiTyLiu_学习进度规划_V1设计说明.md 第 2 节
-- 说明：全部业务表含 id / user_id / created_at，全部启用 RLS。
--      前端仅持 anon key + 登录后 JWT；service_role 只在 Edge Function 服务端使用。

create extension if not exists pgcrypto;

create table public.semesters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  start_date date not null,
  end_date date not null,
  status text not null default 'active' check (status in ('active', 'archived'))
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  semester_id uuid not null references public.semesters(id) on delete cascade,
  name text not null,
  code text,
  demand_level text not null default 'normal' check (demand_level in ('high', 'normal')),
  exam_date date,
  color text
);

create table public.requirements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  course_id uuid not null references public.courses(id) on delete cascade,
  parent_id uuid references public.requirements(id) on delete set null,
  type text not null default 'scope' check (type in ('scope', 'knowledge', 'chapter')),
  title text not null,
  sort_order int not null default 0
);

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  semester_id uuid references public.semesters(id) on delete cascade,
  course_id uuid references public.courses(id) on delete cascade,
  requirement_id uuid references public.requirements(id) on delete set null,
  kind text not null check (kind in ('exam_scope', 'past_paper', 'slides', 'assignment', 'dataset', 'guide', 'tool')),
  title text not null,
  code text,
  slides int,
  file_url text,
  storage_path text,
  note text
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  semester_id uuid not null references public.semesters(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  requirement_id uuid references public.requirements(id) on delete set null,
  title text not null,
  note text,
  due_date date not null,
  estimated_hours numeric(5, 2) not null default 0,
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  priority_suggested text not null default 'P3' check (priority_suggested in ('P0','P1','P2','P3')),
  priority_manual text check (priority_manual in ('P0','P1','P2','P3')),
  priority_locked boolean not null default false,
  completed_at timestamptz
);

create table public.task_points (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  title text not null,
  sort_order int not null default 0,
  done boolean not null default false,
  checked_at timestamptz
);

create table public.progress_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  semester_id uuid references public.semesters(id) on delete cascade,
  course_id uuid references public.courses(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete cascade,
  snapshot_date date not null,
  total_points int not null default 0,
  done_points int not null default 0,
  progress_pct numeric(6, 2) not null default 0
);

create table public.plan_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  planned_start date not null,
  planned_end date not null,
  source text not null default 'auto' check (source in ('auto', 'manual')),
  locked boolean not null default false,
  unique (task_id)
);

create table public.settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  daily_available_hours numeric(5, 2) not null default 3,
  reminder_lead_minutes int not null default 60,
  ics_token uuid not null default gen_random_uuid() unique,
  priority_bands jsonb not null default '{"p0_max":1,"p1_max":3,"p2_max":7}'::jsonb,
  demand_boost text not null default 'same_band_first',
  calendar_url text,
  term_start date,
  term_end date,
  blocked_dates jsonb not null default '[]'::jsonb
);
create unique index settings_one_per_user on public.settings (user_id);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  endpoint text not null,
  keys jsonb not null,
  unique (user_id, endpoint)
);

-- 索引
create index courses_semester_idx on public.courses (semester_id);
create index requirements_course_idx on public.requirements (course_id, sort_order);
create index materials_course_idx on public.materials (course_id);
create index tasks_semester_idx on public.tasks (semester_id, due_date);
create index tasks_course_idx on public.tasks (course_id);
create index task_points_task_idx on public.task_points (task_id, sort_order);
create index snapshots_date_idx on public.progress_snapshots (user_id, snapshot_date);
create index plan_items_start_idx on public.plan_items (planned_start);

-- RLS：统一策略，作用于 authenticated 角色
-- ICS 订阅端点不走登录态：Edge Function 用 service_role 按不可猜测的 ics_token
-- 精确取回 user_id，再按该 user_id 过滤，只输出 VEVENT 字段。
do $$
declare
  t text;
  tbls text[] := array[
    'semesters','courses','requirements','materials','tasks','task_points',
    'progress_snapshots','plan_items','settings','push_subscriptions'
  ];
begin
  foreach t in array tbls loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy own_rows on public.%I for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t
    );
  end loop;
end $$;

-- 归档学期只读由应用层控制：不额外开放写策略，界面禁用所有编辑入口。
