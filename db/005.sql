alter table applications drop constraint if exists states;
alter table applications add constraint states check(state in ('İncelemede','Ret','Yedek','Davet','Katılıyor','Süresi doldu','Ayrıldı'));
alter table teams add column if not exists logo uuid;
alter table teams drop constraint if exists teams_logo_fkey;
alter table teams add constraint teams_logo_fkey foreign key(logo) references files(id) on delete set null;

create or replace function capacity() returns trigger language plpgsql as $$
declare
  cap int;
  cfg jsonb;
  overbook boolean;
  prog_cap int;
  des_cap int;
  cat text;
begin
  select seats, config into cap, cfg from events where id=new.e for update;
  overbook := coalesce((cfg->>'allowOverbookInvites')::boolean, false);
  prog_cap := coalesce(nullif(cfg->>'programmerSeats','')::int, 0);
  des_cap := coalesce(nullif(cfg->>'designerSeats','')::int, 0);
  cat := coalesce(new.info->>'category', '');

  if overbook then
    if new.state = 'Katılıyor' and (
      select count(*) from applications where e=new.e and uid<>new.uid and state='Katılıyor'
    ) >= cap then
      raise exception 'capacity' using errcode='23514';
    end if;
    if new.state = 'Katılıyor' and cat = 'Programcı' and prog_cap > 0 and (
      select count(*) from applications where e=new.e and uid<>new.uid and state='Katılıyor' and info->>'category'='Programcı'
    ) >= prog_cap then
      raise exception 'category_capacity' using errcode='23514';
    end if;
    if new.state = 'Katılıyor' and cat = 'Tasarımcı' and des_cap > 0 and (
      select count(*) from applications where e=new.e and uid<>new.uid and state='Katılıyor' and info->>'category'='Tasarımcı'
    ) >= des_cap then
      raise exception 'category_capacity' using errcode='23514';
    end if;
  else
    if new.state in ('Davet','Katılıyor') and (
      select count(*) from applications where e=new.e and uid<>new.uid and state in ('Davet','Katılıyor')
    ) >= cap then
      raise exception 'capacity' using errcode='23514';
    end if;
    if new.state in ('Davet','Katılıyor') and cat = 'Programcı' and prog_cap > 0 and (
      select count(*) from applications where e=new.e and uid<>new.uid and state in ('Davet','Katılıyor') and info->>'category'='Programcı'
    ) >= prog_cap then
      raise exception 'category_capacity' using errcode='23514';
    end if;
    if new.state in ('Davet','Katılıyor') and cat = 'Tasarımcı' and des_cap > 0 and (
      select count(*) from applications where e=new.e and uid<>new.uid and state in ('Davet','Katılıyor') and info->>'category'='Tasarımcı'
    ) >= des_cap then
      raise exception 'category_capacity' using errcode='23514';
    end if;
  end if;
  return new;
end $$;
