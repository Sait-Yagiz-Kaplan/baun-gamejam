create table rates(
 e uuid not null, lesson uuid not null, uid uuid references users not null,
 hourly numeric(12,2) not null check(hourly>0),
 primary key(e,lesson,uid),
 foreign key(e,lesson) references lessons(e,id)
);
alter table applications add constraint states check(state in ('İncelemede','Ret','Yedek','Davet','Katılıyor','Süresi doldu'));
alter table applications add constraint confirmed check(team is null or state='Katılıyor');
alter table applications add constraint invited check(state<>'Davet' or (deadline is not null and verified));
create function seats_check() returns trigger language plpgsql as $$
begin
 if new.seats < (select count(*) from applications where e=new.id and state in ('Davet','Katılıyor')) then raise exception 'capacity' using errcode='23514'; end if;
 return new;
end $$;
create trigger check_seats before update of seats on events for each row execute function seats_check();
alter table messages add column reminder uuid references lessons on delete cascade;
create unique index one_reminder on messages(reminder,uid);
create index valid_tickets on tickets(uid,kind,expires);
create index pending_mail on messages(retry,due) where not sent;
create index participant_teams on applications(team);
create index event_games on games(e,public);
create index event_roles on roles(uid,e);
create index event_courses on lessons(e,at);
