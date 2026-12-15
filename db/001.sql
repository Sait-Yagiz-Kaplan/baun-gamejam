create table users(id uuid primary key default gen_random_uuid(), email text unique not null, name text not null, pass text not null, active boolean default false, admin boolean default false, disabled boolean default false, bio text default '');
create table tickets(hash text primary key, uid uuid references users not null, kind text not null, expires timestamptz not null);
create table limits(key text primary key,n int not null,until_at timestamptz not null);
create table events(id uuid primary key default gen_random_uuid(), title text not null unique,status text not null check(status in ('Taslak','Yayında','Arşiv')), seats int not null check(seats>0), opens timestamptz not null, closes timestamptz not null, starts timestamptz not null, ends timestamptz not null, results timestamptz not null, config jsonb not null,check(opens<closes and closes<=starts and starts<ends and ends<=results));
create table roles(e uuid references events,uid uuid references users,role text,primary key(e,uid,role));
create table files(id uuid primary key default gen_random_uuid(),e uuid references events not null,uid uuid references users not null,mime text not null, data bytea,unique(e,id,uid));
create table teams(id uuid primary key default gen_random_uuid(),e uuid not null references events,name text not null,profile text default '',repo text default '',unique(e,id),unique(e,name));
create table applications(e uuid references events,uid uuid references users,info jsonb not null,transcript uuid, verified boolean default false,state text default 'İncelemede',reason text,deadline timestamptz,team uuid,created timestamptz default now(),primary key(e,uid),foreign key(e,team) references teams(e,id),foreign key(e,transcript,uid) references files(e,id,uid));
create function capacity() returns trigger language plpgsql as $$
declare cap int;
begin
 select seats into cap from events where id=new.e for update;
 if new.state in ('Davet','Katılıyor') and (select count(*) from applications where e=new.e and uid<>new.uid and state in ('Davet','Katılıyor'))>=cap then raise exception 'capacity' using errcode='23514'; end if;
 return new;
end $$;
create trigger capacity before insert or update on applications for each row execute function capacity();
create table reviews(e uuid, applicant uuid, uid uuid references users, marks jsonb, score numeric not null check(score between 0 and 100),primary key(e,applicant,uid),foreign key(e,applicant) references applications);
create table lessons(id uuid primary key default gen_random_uuid(),e uuid references events not null,title text not null,at timestamptz not null,minutes int check(minutes>0),teacher uuid not null references users,helper uuid references users,material text,qr text,until_at timestamptz,unique(e,id),check(teacher<>helper));
create table attendance(e uuid,lesson uuid,uid uuid,state text not null,primary key(e,lesson,uid),foreign key(e,lesson) references lessons(e,id),foreign key(e,uid) references applications);
create table payments(id uuid primary key default gen_random_uuid(), e uuid not null,lesson uuid not null,uid uuid not null references users,rate numeric(12,2) not null,minutes int not null,amount numeric generated always as(round(rate*minutes/60,2)) stored,paid boolean default false,note text not null,foreign key(e,lesson) references lessons(e,id));
create unique index original_fee on payments(lesson,uid) where note='';
create table games(id uuid primary key default gen_random_uuid(), e uuid not null,team uuid not null,uid uuid not null references users,version int not null,info jsonb not null,asset uuid,created timestamptz default now(),final boolean default false,public boolean default false,unique(e,id),unique(team,version),foreign key(e,team) references teams(e,id),foreign key(e,asset,uid) references files(e,id,uid),check(not public or final));
create unique index one_final on games(team) where final;
create table jury(e uuid,game uuid,uid uuid references users,marks jsonb,score numeric check(score between 0 and 100),feedback text,approved boolean default false,primary key(e,game,uid),foreign key(e,game) references games(e,id));
create table votes(e uuid, game uuid not null,uid uuid references users,primary key(e,uid),foreign key(e,game) references games(e,id));
create table entries(id uuid primary key default gen_random_uuid(),e uuid references events not null,uid uuid not null references users,team uuid,kind text not null,body jsonb not null,parent uuid,created timestamptz default now(),hidden boolean default false,unique(e,id),foreign key(e,parent) references entries(e,id), foreign key(e,team) references teams(e,id));
create unique index liked on entries(parent,uid) where kind='like';
create table certificates(id uuid primary key default gen_random_uuid(),e uuid references events not null,uid uuid references users not null,issued timestamptz default now(),revoked boolean default false,details jsonb not null);
create unique index valid_cert on certificates(e,uid) where not revoked;
create table messages(id uuid primary key default gen_random_uuid(),uid uuid references users not null,e uuid references events,body text not null,due timestamptz default now(),seen boolean default false,sent boolean default false,tries int default 0,retry timestamptz default now(),private boolean default false);
create table audit(id bigint generated always as identity,uid uuid references users,e uuid references events,action text,details jsonb,at timestamptz default now());
create function freeze() returns trigger language plpgsql as $$
begin
 if tg_table_name='payments' then
 if (to_jsonb(old)-'paid')=(to_jsonb(new)-'paid') and new.paid then return new; end if;
 elsif tg_table_name='jury' then if not old.approved and tg_op='UPDATE' then return new; end if;
 elsif tg_table_name='games' then if (to_jsonb(old)-'final'-'public')=(to_jsonb(new)-'final'-'public') and (not old.final or new.final) then return new; end if;
 end if;
 raise exception 'immutable' using errcode='23514';
end $$;
create trigger fixed_pay before update or delete on payments for each row execute function freeze();
create trigger fixed_score before update or delete on jury for each row execute function freeze();
create trigger fixed_game before update or delete on games for each row execute function freeze();
create trigger fixed_audit before update or delete on audit for each row execute function freeze();
create index inbox on messages(uid,due);
create index feed on entries(e,kind,created);
create index trace on audit(e,at);