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

-- Използва се само за стари participant профили. Новите участници гласуват
-- чрез PIN-а на отбора и собственото си име от team_members.
alter table voters
add column if not exists team_id uuid references teams(id) on delete set null;

-- Старата votes таблица се запазва, за да не губим съществуващи тестови данни.
-- Новата voting система използва voting_sessions + performance_votes.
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
  status text not null default 'up_next',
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

-- Позволяваме и show-flow екраните за жури и гласуване.
alter table presentation_settings
drop constraint if exists presentation_settings_status_check;

alter table presentation_settings
add column if not exists reveal_place int;

alter table presentation_settings
add column if not exists reveal_score numeric;

alter table presentation_settings
add constraint presentation_settings_status_check
check (status in ('up_next', 'on_stage', 'jury', 'voting', 'voting_closed', 'break', 'final_reveal'));

create table if not exists voting_sessions (
  id uuid primary key default uuid_generate_v4(),
  team_id uuid not null references teams(id) on delete cascade,
  round_number int not null check (round_number between 1 and 2),
  status text not null default 'jury' check (status in ('jury', 'open', 'closed')),
  opened_at timestamptz,
  closed_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(team_id, round_number)
);

alter table voting_sessions
add column if not exists published_at timestamptz;

create table if not exists performance_votes (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid not null references voting_sessions(id) on delete cascade,
  voter_id uuid references voters(id) on delete cascade,
  team_member_id uuid references team_members(id) on delete cascade,
  voter_group text not null check (voter_group in ('jury', 'participant', 'audience')),
  vocal_score int not null check (vocal_score between 1 and 10),
  imitation_score int not null check (imitation_score between 1 and 10),
  stage_score int not null check (stage_score between 1 and 10),
  costume_score int not null check (costume_score between 1 and 10),
  fun_score int not null check (fun_score between 1 and 10),
  created_at timestamptz not null default now(),
  check (
    (voter_id is not null and team_member_id is null)
    or
    (voter_id is null and team_member_id is not null)
  ),
  unique(session_id, voter_id),
  unique(session_id, team_member_id)
);

-- Групата на гласа се определя от базата, а участникът не може да гласува
-- за собствения си отбор дори при директна заявка към таблицата.
create or replace function prepare_performance_vote()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_team_id uuid;
  participant_team_id uuid;
  resolved_role text;
begin
  select team_id
  into target_team_id
  from voting_sessions
  where id = new.session_id;

  if target_team_id is null then
    raise exception 'Невалидна сесия за гласуване.';
  end if;

  if new.team_member_id is not null then
    select team_id
    into participant_team_id
    from team_members
    where id = new.team_member_id;

    if participant_team_id is null then
      raise exception 'Участникът не е намерен.';
    end if;

    new.voter_group := 'participant';
  elsif new.voter_id is not null then
    select role, team_id
    into resolved_role, participant_team_id
    from voters
    where id = new.voter_id;

    if resolved_role is null then
      raise exception 'Гласуващият не е намерен.';
    end if;

    if resolved_role = 'judge' then
      new.voter_group := 'jury';
    elsif resolved_role = 'participant' then
      if participant_team_id is null then
        raise exception 'Участникът не е свързан с отбор.';
      end if;
      new.voter_group := 'participant';
    else
      new.voter_group := 'audience';
    end if;
  else
    raise exception 'Липсва гласуващ.';
  end if;

  if new.voter_group = 'participant' and participant_team_id = target_team_id then
    raise exception 'Не можеш да гласуваш за собствения си отбор.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prepare_performance_vote on performance_votes;
create trigger trg_prepare_performance_vote
before insert or update on performance_votes
for each row
execute function prepare_performance_vote();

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

-- Старата final_songs таблица се пази за съвместимост, но Рунд 2 вече
-- използва песните на самите финалисти от Рунд 1.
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
  round_one_score numeric,
  original_song_title text,
  original_song_artist text,
  selected_song_owner_team_id uuid references teams(id) on delete set null,
  selected_song_title text,
  selected_song_artist text,
  selected_at timestamptz,
  performance_order int check (performance_order between 1 and 5),
  tie_break_priority int not null default 0,
  created_at timestamptz not null default now(),
  unique(team_id),
  unique(placement)
);

alter table round_two_finalists
add column if not exists round_one_score numeric;

alter table round_two_finalists
add column if not exists original_song_title text;

alter table round_two_finalists
add column if not exists original_song_artist text;

alter table round_two_finalists
add column if not exists selected_song_owner_team_id uuid references teams(id) on delete set null;

alter table round_two_finalists
add column if not exists selected_song_title text;

alter table round_two_finalists
add column if not exists selected_song_artist text;

alter table round_two_finalists
add column if not exists selected_at timestamptz;

alter table round_two_finalists
add column if not exists performance_order int;

alter table round_two_finalists
add column if not exists tie_break_priority int not null default 0;

create unique index if not exists round_two_finalists_performance_order_unique
on round_two_finalists(performance_order)
where performance_order is not null;

create table if not exists show_state (
  id int primary key default 1,
  round_one_finalized_at timestamptz,
  round_two_started_at timestamptz,
  final_reveal_started_at timestamptz,
  final_reveal_step int not null default 0 check (final_reveal_step between 0 and 5),
  updated_at timestamptz not null default now(),
  check (id = 1)
);

insert into show_state (id)
values (1)
on conflict (id) do nothing;

-- Резултат за едно изпълнение:
--   средно жури × 60% + средно участници × 30% + средно всички останали × 10%.
drop view if exists round_two_finalists_public;
drop view if exists leaderboard;
drop view if exists voting_session_results;

create view voting_session_results as
with scored_votes as (
  select
    pv.session_id,
    pv.voter_group,
    (
      pv.vocal_score
      + pv.imitation_score
      + pv.stage_score
      + pv.costume_score
      + pv.fun_score
    ) / 5.0 as vote_score
  from performance_votes pv
)
select
  s.id as session_id,
  s.team_id,
  s.round_number,
  s.status,
  s.published_at,
  coalesce(avg(sv.vote_score) filter (where sv.voter_group = 'jury'), 0)::numeric as jury_average,
  coalesce(avg(sv.vote_score) filter (where sv.voter_group = 'participant'), 0)::numeric as participant_average,
  coalesce(avg(sv.vote_score) filter (where sv.voter_group = 'audience'), 0)::numeric as audience_average,
  (
    coalesce(avg(sv.vote_score) filter (where sv.voter_group = 'jury'), 0) * 0.60
    + coalesce(avg(sv.vote_score) filter (where sv.voter_group = 'participant'), 0) * 0.30
    + coalesce(avg(sv.vote_score) filter (where sv.voter_group = 'audience'), 0) * 0.10
  )::numeric as total_score,
  (count(sv.session_id) filter (where sv.voter_group = 'jury'))::int as jury_votes,
  (count(sv.session_id) filter (where sv.voter_group = 'participant'))::int as participant_votes,
  (count(sv.session_id) filter (where sv.voter_group = 'audience'))::int as audience_votes,
  count(sv.session_id)::int as total_votes
from voting_sessions s
left join scored_votes sv on sv.session_id = s.id
group by s.id, s.team_id, s.round_number, s.status, s.published_at;

-- Публичната класация от Рунд 1 остава отделна и се пази през целия шоу flow.
create view leaderboard as
select
  t.id as team_id,
  t.team_name,
  t.performance_title,
  t.image_url,
  coalesce(vsr.total_score, 0)::numeric as total_score,
  coalesce(vsr.total_votes, 0)::int as votes_count
from teams t
left join voting_session_results vsr
  on vsr.team_id = t.id
  and vsr.round_number = 1
  and vsr.status = 'closed'
  and vsr.published_at is not null;

create view round_two_finalists_public as
with round_two_scores as (
  select
    vsr.team_id,
    vsr.total_score::numeric as final_score
  from voting_session_results vsr
  where vsr.round_number = 2
    and vsr.status = 'closed'
),
ranked as (
  select
    rtf.team_id,
    rts.final_score,
    row_number() over (
      order by
        rts.final_score desc nulls last,
        rtf.tie_break_priority desc,
        rtf.round_one_score desc nulls last,
        rtf.placement asc
    )::int as final_place
  from round_two_finalists rtf
  left join round_two_scores rts on rts.team_id = rtf.team_id
)
select
  rtf.team_id,
  t.team_name,
  t.image_url,
  rtf.placement as round_one_placement,
  rtf.original_song_title,
  rtf.original_song_artist,
  rtf.selected_song_owner_team_id,
  rtf.selected_song_title,
  rtf.selected_song_artist,
  rtf.performance_order,
  case
    when ss.final_reveal_step >= 5 then ranked.final_score
    else null
  end as total_score,
  case
    when ss.final_reveal_step >= 5 then ranked.final_place
    else null
  end as final_place
from round_two_finalists rtf
join teams t on t.id = rtf.team_id
cross join show_state ss
left join ranked on ranked.team_id = rtf.team_id
where ss.round_two_started_at is not null;

alter table teams enable row level security;
alter table team_members enable row level security;
alter table voters enable row level security;
alter table votes enable row level security;
alter table app_settings enable row level security;
alter table presentation_settings enable row level security;
alter table voting_sessions enable row level security;
alter table performance_votes enable row level security;
alter table final_songs enable row level security;
alter table round_two_finalists enable row level security;
alter table show_state enable row level security;

-- Обновяване на позволените роли при вече съществуваща база.
alter table voters
drop constraint if exists voters_role_check;

alter table voters
add constraint voters_role_check
check (role in ('judge', 'host', 'participant', 'audience', 'stage_worker', 'technical_team', 'makeup_costume', 'paid_dancer', 'musician', 'vocal_coach'));

-- Опит за автоматично свързване на стари participant профили към отбор
-- при абсолютно съвпадение на името.
update voters v
set team_id = tm.team_id
from team_members tm
where v.role = 'participant'
  and v.team_id is null
  and lower(trim(v.name)) = lower(trim(tm.name));

drop policy if exists "public read teams" on teams;
create policy "public read teams" on teams for select using (true);

drop policy if exists "public insert teams" on teams;
create policy "public insert teams" on teams for insert with check (true);

drop policy if exists "public read members" on team_members;
create policy "public read members" on team_members for select using (true);

drop policy if exists "public insert members" on team_members;
create policy "public insert members" on team_members for insert with check (true);

-- PIN кодовете на гласуващите вече не се четат директно от браузъра.
drop policy if exists "public read voters" on voters;

drop policy if exists "public insert voters" on voters;
create policy "public insert voters" on voters for insert with check (true);

-- Старата votes таблица вече не приема публични заявки.
drop policy if exists "public read votes" on votes;
drop policy if exists "public insert votes" on votes;

drop policy if exists "public read settings" on app_settings;
create policy "public read settings" on app_settings for select using (true);

-- Настройките се променят само през защитения server API с service role key.
drop policy if exists "public update settings" on app_settings;

drop policy if exists "public read presentation settings" on presentation_settings;
create policy "public read presentation settings"
on presentation_settings for select using (true);

drop policy if exists "public update presentation settings" on presentation_settings;

-- Новите сесии и гласове се четат/пишат само през server API.
drop policy if exists "public read voting sessions" on voting_sessions;
drop policy if exists "public insert voting sessions" on voting_sessions;
drop policy if exists "public update voting sessions" on voting_sessions;
drop policy if exists "public read performance votes" on performance_votes;
drop policy if exists "public insert performance votes" on performance_votes;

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

-- Рунд 2 се управлява само през защитените admin API routes (service role).
drop policy if exists "public insert round two finalists" on round_two_finalists;
drop policy if exists "public update round two finalists" on round_two_finalists;
drop policy if exists "public delete round two finalists" on round_two_finalists;

drop policy if exists "public read show state" on show_state;
create policy "public read show state" on show_state for select using (true);

grant select on show_state to anon, authenticated;
grant select on round_two_finalists to anon, authenticated;
grant select on round_two_finalists_public to anon, authenticated;

-- Пазим суровите резултати от сесиите скрити от браузъра.
-- Публиката вижда само контролираните leaderboard views.
revoke all on voting_session_results from anon, authenticated;
grant select on leaderboard to anon, authenticated;
grant select on round_two_finalists_public to anon, authenticated;
