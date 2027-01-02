alter table users add column if not exists anonymized boolean not null default false;
alter table applications add column if not exists verification_status text not null default 'Beklemede' check(verification_status in ('Beklemede','Doğrulandı','Reddedildi'));
alter table applications add column if not exists verification_method text not null default 'manual_pending';
alter table applications add column if not exists verification_note text not null default '';
alter table applications add column if not exists verified_by uuid references users;
alter table applications add column if not exists verified_at timestamptz;
update applications set verification_status='Doğrulandı', verification_method='synthetic_seed' where verified and verification_status='Beklemede';
