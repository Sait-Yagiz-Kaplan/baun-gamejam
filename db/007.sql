alter table events add column if not exists year int;
update events set year = extract(year from starts)::int where year is null;
alter table events alter column year set default extract(year from now())::int;
alter table events alter column year set not null;
create index if not exists events_year_idx on events(year, status);

create table if not exists theme_snapshots(
  id uuid primary key default gen_random_uuid(),
  e uuid not null references events on delete cascade,
  version int not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  unique(e, version)
);

create table if not exists jury_assignments(
  e uuid not null,
  game uuid not null,
  uid uuid not null references users,
  primary key(e, game, uid),
  foreign key(e, game) references games(e, id) on delete cascade
);
