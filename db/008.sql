-- Preserve db/003.sql historical migration and remediate weak/evidenceless legacy verifications without losing any records.
-- Only isolated DEMO=1 synthetic_seed rows (matching synthetic test domains) or applications with complete manual evidence remain verified.
do $$
declare
  is_demo boolean := false;
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = current_schema() and table_name = 'installation'
  ) then
    select coalesce((select demo from installation where singleton limit 1), false) into is_demo;
  end if;

  -- Step 1: Any legacy 'Davet' row lacking genuine evidence (and not isolated demo synthetic_seed)
  -- is safely returned to 'İncelemede' (preserving the application row and satisfying invited constraint)
  -- with verification_method='legacy_review_required' and verification_status='Beklemede'.
  update applications a
  set
    state = 'İncelemede',
    deadline = null,
    reason = coalesce(nullif(a.reason, ''), 'Eski davet kanıtsız doğrulama nedeniyle yeniden incelemeye alındı'),
    verified = false,
    verification_status = 'Beklemede',
    verification_method = 'legacy_review_required',
    verification_note = case
      when a.verification_note = '' then 'Eski sürüm doğrulaması: transkript ve manuel doğrulama kanıtı yeniden incelenmelidir'
      else a.verification_note
    end,
    verified_by = null,
    verified_at = null
  from users u
  where u.id = a.uid
    and a.state = 'Davet'
    and (a.verified or a.verification_status = 'Doğrulandı' or a.verification_method = 'synthetic_seed')
    and not (
      is_demo
      and a.verification_method = 'synthetic_seed'
      and u.email ~* '@(example\.test|ogr\.balikesir\.edu\.test|balikesir\.edu\.test)$'
    )
    and not (
      a.verification_method = 'manual_evidence'
      and a.verified = true
      and a.verification_status = 'Doğrulandı'
      and a.verified_by is not null
      and a.verified_at is not null
      and a.transcript is not null
      and coalesce(a.info->>'student', '') ~ '^[0-9]{9,12}$'
    );

  -- Step 2: Any other row (İncelemede, Yedek, Katılıyor, Ret, Süresi doldu, Ayrıldı)
  -- lacking genuine manual evidence (and not isolated demo synthetic_seed) keeps its state/history
  -- intact (zero data loss) while being flagged legacy_review_required / Beklemede / verified=false.
  update applications a
  set
    verified = false,
    verification_status = 'Beklemede',
    verification_method = 'legacy_review_required',
    verification_note = case
      when a.verification_note = '' then 'Eski sürüm doğrulaması: transkript ve manuel doğrulama kanıtı yeniden incelenmelidir'
      else a.verification_note
    end,
    verified_by = null,
    verified_at = null
  from users u
  where u.id = a.uid
    and a.state <> 'Davet'
    and (a.verified or a.verification_status = 'Doğrulandı' or a.verification_method = 'synthetic_seed')
    and not (
      is_demo
      and a.verification_method = 'synthetic_seed'
      and u.email ~* '@(example\.test|ogr\.balikesir\.edu\.test|balikesir\.edu\.test)$'
    )
    and not (
      a.verification_method = 'manual_evidence'
      and a.verified = true
      and a.verification_status = 'Doğrulandı'
      and a.verified_by is not null
      and a.verified_at is not null
      and a.transcript is not null
      and coalesce(a.info->>'student', '') ~ '^[0-9]{9,12}$'
    );
end $$;

alter table applications drop constraint if exists verified_manual_evidence_chk;
alter table applications add constraint verified_manual_evidence_chk check(
  (not verified or verification_status = 'Doğrulandı')
  and (
    verification_method <> 'manual_evidence'
    or verification_status <> 'Doğrulandı'
    or (verified and verified_by is not null and verified_at is not null and transcript is not null)
  )
  and (
    verification_method <> 'legacy_review_required'
    or (not verified and verification_status = 'Beklemede')
  )
);
