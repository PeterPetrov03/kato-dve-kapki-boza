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

alter table teams
add column if not exists image_url text;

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
  role text not null check (role in ('judge', 'host', 'participant', 'audience', 'stage_worker', 'technical_team', 'makeup_costume', 'paid_dancer', 'musician', 'vocal_coach')),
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


create table if not exists presentation_settings (
  id int primary key default 1,
  is_visible boolean not null default false,
  status text not null default 'up_next' check (status in ('up_next', 'on_stage', 'break')),
  team_id uuid references teams(id) on delete set null,
  round_number int not null default 1 check (round_number between 1 and 2),
  song_title text,
  original_artist text,
  updated_at timestamptz not null default now(),
  check (id = 1)
);

insert into presentation_settings (id)
values (1)
on conflict (id) do nothing;


-- Public bucket for team profile photos. Uploads happen through the protected server API.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'team-images',
  'team-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public read team images" on storage.objects;
create policy "public read team images"
on storage.objects for select
using (bucket_id = 'team-images');

create table if not exists final_songs (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  artist text,
  is_taken boolean not null default false,
  taken_by_team_id uuid references teams(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists round_two_finalists (
  id uuid primary key default uuid_generate_v4(),
  team_id uuid not null references teams(id) on delete cascade,
  placement int not null check (placement between 1 and 5),
  song_id uuid references final_songs(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(team_id),
  unique(placement)
);

drop view if exists leaderboard;

create view leaderboard as
select
  t.id as team_id,
  t.team_name,
  t.performance_title,
  t.image_url,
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
group by t.id, t.team_name, t.performance_title, t.image_url;

alter table teams enable row level security;
alter table team_members enable row level security;
alter table voters enable row level security;
alter table votes enable row level security;
alter table app_settings enable row level security;
alter table presentation_settings enable row level security;
alter table final_songs enable row level security;
alter table round_two_finalists enable row level security;
-- Обновяване на позволените роли при вече съществуваща база.
alter table voters
drop constraint if exists voters_role_check;

alter table voters
add constraint voters_role_check
check (role in ('judge', 'host', 'participant', 'audience', 'stage_worker', 'technical_team', 'makeup_costume', 'paid_dancer', 'musician', 'vocal_coach'));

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

-- Настройките се променят само през защитения server API с service role key.
drop policy if exists "public update settings" on app_settings;


drop policy if exists "public read presentation settings" on presentation_settings;
create policy "public read presentation settings"
on presentation_settings for select using (true);

drop policy if exists "public update presentation settings" on presentation_settings;

do $$
begin
  begin
    alter publication supabase_realtime add table presentation_settings;
  exception
    when duplicate_object then null;
  end;
end $$;

drop policy if exists "public read final songs" on final_songs;
create policy "public read final songs" on final_songs for select using (true);

drop policy if exists "public insert final songs" on final_songs;
create policy "public insert final songs" on final_songs for insert with check (true);

drop policy if exists "public update final songs" on final_songs;
create policy "public update final songs" on final_songs for update using (true) with check (true);

drop policy if exists "public read round two finalists" on round_two_finalists;
create policy "public read round two finalists" on round_two_finalists for select using (true);

drop policy if exists "public insert round two finalists" on round_two_finalists;
create policy "public insert round two finalists" on round_two_finalists for insert with check (true);

drop policy if exists "public update round two finalists" on round_two_finalists;
create policy "public update round two finalists" on round_two_finalists for update using (true) with check (true);

drop policy if exists "public delete round two finalists" on round_two_finalists;
create policy "public delete round two finalists" on round_two_finalists for delete using (true);