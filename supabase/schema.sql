-- Като две капки боза - Supabase schema
-- Paste this in Supabase SQL Editor and run it.

create extension if not exists "uuid-ossp";

create table if not exists teams (
  id uuid primary key default uuid_generate_v4(),
  team_name text not null,
  team_type text not null check (team_type in ('solo', 'duet', 'trio', 'group')),
  performance_title text not null,
  performance_original_artist text,
  image_url text,
  pin text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists team_members (
  id uuid primary key default uuid_generate_v4(),
  team_id uuid not null references teams(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique(name)
);

create table if not exists voters (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  role text not null check (role in ('judge', 'participant', 'audience')),
  pin text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists votes (
  id uuid primary key default uuid_generate_v4(),
  voter_id uuid not null references voters(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  vocal_score int not null check (vocal_score between 1 and 10),
  imitation_score int not null check (imitation_score between 1 and 10),
  stage_score int not null check (stage_score between 1 and 10),
  costume_score int not null check (costume_score between 1 and 10),
  fun_score int not null check (fun_score between 1 and 10),
  created_at timestamptz not null default now(),
  unique(voter_id, team_id)
);

create table if not exists app_settings (
  id int primary key default 1,
  registration_open boolean not null default true,
  voting_open boolean not null default false,
  leaderboard_visible boolean not null default false,
  updated_at timestamptz not null default now(),
  check (id = 1)
);

insert into app_settings (id)
values (1)
on conflict (id) do nothing;

create or replace view leaderboard as
select
  t.id as team_id,
  t.team_name,
  t.performance_title,
  coalesce(
    sum(
      ((v.vocal_score + v.imitation_score + v.stage_score + v.costume_score + v.fun_score) / 5.0) *
      case vr.role
        when 'judge' then 0.60
        when 'participant' then 0.30
        when 'audience' then 0.10
        else 0
      end
    ),
    0
  ) as total_score,
  count(v.id) as votes_count
from teams t
left join votes v on v.team_id = t.id
left join voters vr on vr.id = v.voter_id
group by t.id, t.team_name, t.performance_title;

-- For simple camp usage. Later we can tighten RLS.
alter table teams enable row level security;
alter table team_members enable row level security;
alter table voters enable row level security;
alter table votes enable row level security;
alter table app_settings enable row level security;

drop policy if exists "public read teams" on teams;
create policy "public read teams" on teams for select using (true);
drop policy if exists "public insert teams" on teams;
create policy "public insert teams" on teams for insert with check (true);

drop policy if exists "public read members" on team_members;
create policy "public read members" on team_members for select using (true);
drop policy if exists "public insert members" on team_members;
create policy "public insert members" on team_members for insert with check (true);

drop policy if exists "public read voters" on voters;
create policy "public read voters" on voters for select using (true);
drop policy if exists "public insert voters" on voters;
create policy "public insert voters" on voters for insert with check (true);

drop policy if exists "public read votes" on votes;
create policy "public read votes" on votes for select using (true);
drop policy if exists "public insert votes" on votes;
create policy "public insert votes" on votes for insert with check (true);

drop policy if exists "public read settings" on app_settings;
create policy "public read settings" on app_settings for select using (true);
