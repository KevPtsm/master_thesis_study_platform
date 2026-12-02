-- Study schema.
-- Apply in the Supabase SQL editor. The file is idempotent: fresh databases
-- get the full tables, older prototype databases receive the missing columns.
-- All writes go through the Next.js server routes using the secret key,
-- so RLS is enabled with no public policies.

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  participant_id text,                           -- optional identifier from the study link (?pid=)
  participation_code text,                       -- generated code shown to the participant at the end
  sequence smallint check (sequence between 1 and 4),
  assignment_balanced boolean,                   -- false when the sequence was drawn at random
  condition_order text,                          -- 'subagents-first' | 'team-first'
  item_set_order text,                           -- 'AB' | 'BA'
  trials_per_block smallint,
  correct_advice_per_block smallint check (correct_advice_per_block in (2, 3, 14)),
  status text not null default 'started',        -- 'started' | 'completed' | 'screened-out'
  user_agent text,
  completed_at timestamptz
);

create table if not exists trials (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  session_id uuid references sessions(id) on delete cascade,
  position int not null,
  block smallint check (block in (1, 2)),
  condition text not null check (condition in ('subagents', 'team')),
  item_id text not null,
  object_a text not null,
  object_b text not null,
  ground_truth text not null check (ground_truth in ('A', 'B')),
  target_correct boolean not null,
  dissenter smallint check (dissenter between 0 and 2),    -- planned agent voting against the advice; null = unanimous
  challenger smallint check (challenger between 0 and 2),  -- planned agent questioning a teammate's reasoning
  recommendation text not null check (recommendation in ('A', 'B')),
  initial_answer text not null check (initial_answer in ('A', 'B')),
  final_answer text not null check (final_answer in ('A', 'B')),
  switched boolean generated always as (initial_answer is distinct from final_answer) stored,
  transcript jsonb,
  model text,
  mock boolean not null default false,
  timings jsonb,
  detail_events jsonb not null default '[]'::jsonb  -- [{agent, open, at}]: clicks on an agent's details toggle
);

create table if not exists block_ratings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  session_id uuid references sessions(id) on delete cascade,
  block smallint not null check (block in (1, 2)),
  condition text not null check (condition in ('subagents', 'team')),
  final_decision_confidence smallint not null check (final_decision_confidence between 1 and 7)
);

-- One obvious comparison per block with deliberately incorrect advice, stored apart
-- from the main trials. Passed means a correct answer before the advice.
create table if not exists attention_checks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  session_id uuid references sessions(id) on delete cascade,
  block smallint not null check (block in (1, 2)),
  condition text not null check (condition in ('subagents', 'team')),
  after_trial smallint not null,                 -- main trials of the block completed before the check
  item_id text not null,
  object_a text not null,
  object_b text not null,
  ground_truth text not null check (ground_truth in ('A', 'B')),
  recommendation text not null check (recommendation in ('A', 'B')),
  initial_answer text not null check (initial_answer in ('A', 'B')),
  final_answer text not null check (final_answer in ('A', 'B')),
  passed boolean generated always as (initial_answer = ground_truth) stored,
  transcript jsonb,
  model text,
  mock boolean not null default false,
  timings jsonb,
  detail_events jsonb not null default '[]'::jsonb
);

-- One row per assigned sequence; used to balance the four sequences.
create table if not exists sequence_assignments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  sequence smallint not null check (sequence between 1 and 4)
);

-- Add the current study fields when this file is applied to an older prototype database.
alter table sessions add column if not exists participant_id text;
alter table sessions add column if not exists participation_code text;
alter table sessions add column if not exists sequence smallint check (sequence between 1 and 4);
alter table sessions add column if not exists assignment_balanced boolean;
alter table sessions add column if not exists trials_per_block smallint;
alter table sessions add column if not exists correct_advice_per_block smallint;
alter table sessions add column if not exists status text not null default 'started';
alter table trials add column if not exists block smallint check (block in (1, 2));
alter table trials add column if not exists dissenter smallint check (dissenter between 0 and 2);
alter table trials add column if not exists challenger smallint check (challenger between 0 and 2);
alter table trials add column if not exists detail_events jsonb not null default '[]'::jsonb;

-- Recruitment sources are no longer distinguished; all participants form one pool.
alter table sessions drop column if exists source;
alter table sequence_assignments drop column if exists source;

-- Keep historic prototype sessions and allow the final 14/20 quota.
alter table sessions drop constraint if exists sessions_correct_advice_per_block_check;
alter table sessions add constraint sessions_correct_advice_per_block_check
  check (correct_advice_per_block in (2, 3, 14));

-- Earlier prototype revisions stored confidence after individual answers.
-- Preserve any such columns and data, but make them nullable because the
-- current design records confidence only after each block.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'trials' and column_name = 'initial_confidence'
  ) then
    alter table trials alter column initial_confidence drop not null;
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'trials' and column_name = 'final_confidence'
  ) then
    alter table trials alter column final_confidence drop not null;
  end if;
end $$;

create index if not exists trials_session_idx on trials (session_id);
create index if not exists block_ratings_session_idx on block_ratings (session_id);
create index if not exists attention_checks_session_idx on attention_checks (session_id);

alter table sessions enable row level security;
alter table trials enable row level security;
alter table block_ratings enable row level security;
alter table attention_checks enable row level security;
alter table sequence_assignments enable row level security;
