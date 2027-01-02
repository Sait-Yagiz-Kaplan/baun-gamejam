alter table users add column if not exists must_change_password boolean not null default false;
alter table messages add column if not exists last_error text not null default '';
alter table messages add column if not exists reminder_key text;
create unique index if not exists one_reminder_key on messages(reminder_key) where reminder_key is not null;

alter table lessons add column if not exists location text not null default '';
alter table lessons add column if not exists description text not null default '';

create table if not exists lesson_staff(
  e uuid not null,
  lesson uuid not null,
  uid uuid not null references users,
  role text not null check(role in ('Eğitmen','Yardımcı')),
  primary key(e, lesson, uid, role),
  foreign key(e, lesson) references lessons(e, id) on delete cascade
);
insert into lesson_staff(e,lesson,uid,role)
  select e,id,teacher,'Eğitmen' from lessons where teacher is not null
  on conflict do nothing;
insert into lesson_staff(e,lesson,uid,role)
  select e,id,helper,'Yardımcı' from lessons where helper is not null
  on conflict do nothing;

alter table payments add column if not exists status text not null default 'Onaylandı' check(status in ('Bekliyor','Onaylandı','Ödendi'));
alter table payments add column if not exists paid_at timestamptz;
alter table payments add column if not exists payment_note text not null default '';
update payments set status='Ödendi' where paid and status<>'Ödendi';

create or replace function freeze() returns trigger language plpgsql as $$
begin
  if tg_table_name='payments' then
    if tg_op='UPDATE'
       and (to_jsonb(old) - array['paid','status','paid_at','payment_note','amount'])
         = (to_jsonb(new) - array['paid','status','paid_at','payment_note','amount'])
       and new.paid
       and new.status='Ödendi' then
      return new;
    end if;
  elsif tg_table_name='jury' then
    if not old.approved and tg_op='UPDATE' then return new; end if;
  elsif tg_table_name='games' then
    if tg_op='UPDATE'
       and (to_jsonb(old)-'final'-'public')=(to_jsonb(new)-'final'-'public')
       and (not old.final or new.final) then
      return new;
    end if;
  end if;
  raise exception 'immutable' using errcode='23514';
end $$;

drop index if exists valid_cert;
create unique index valid_cert on certificates(e, uid, (coalesce(details->>'role','Katılımcı'))) where not revoked;
