# BAÜN GameJam Aşama 3 — İlerleme Kaydı

- **Dal:** `dev/stage3-neon-compliance-20270102`
- **Başlangıç commit:** `f990353f4efccacf5ff710321354a8211a04f2b6`
- **Test ortamı:** İzole yerel PostgreSQL (`127.0.0.1:55440`, her koşuda geçici şema), yerel uygulama (`127.0.0.1:3088`), oyun sunucusu (`localhost:3079`), Chrome/Playwright, sentetik demo verileri. Sır/parola içermez.

## Başlangıç (Grup 0 — Doğrulama ve 148/24 Matris)

- **Durum:** Tamamlandı
- **Güncellenen dosyalar:** `docs/stage3/REQUIREMENTS-MATRIX.md`, `docs/stage3/PROGRESS.md`
- **Kontrol/Lint/Build:**
  - `tsc --noEmit`: exit 0
  - `eslint app lib`: exit 0
  - `next build`: exit 0 (Next.js 16.5.1 Turbopack)
- **Test çıktısı (`node scripts/test.mjs`):**
```text
İzole şema test_cfabd74056524fc7
Veritabanı hazır
Running 36 tests using 1 worker
  36 passed (14.9s)
  40 seri istek p50 / p95 (ms) 8.50 13.29
```
- **Çözülemeyenler (başlangıç):** Aşama 2 denetiminde 148 maddeden 9 Tamamlandı / 118 Kısmi / 9 Eksik / 11 Hatalı / 1 Doğrulanamadı (tahmin 55/88). Grup 1 ile geliştirmelere başlanıyor.

## Grup 1 — BAÜN Doğrulama ve Kişisel Veri

- **Kapsanan madde ID'leri:** `R001` (`01.a`), `R002` (`01.b`), `R003` (`01.c`), `R004` (`01.d`), `R005` (`01.e`), `R006` (`01.f`), `R019` (`03.e`), `R088` (`16.d`), `R098` (`18.e`), `R114` (`22.a`), `R115` (`22.b`), `R116` (`22.c`), `R117` (`22.d`), `R118` (`22.e`), `R129` (`24.e`), `R130` (`24.f`), `R131` (`24.g`)
- **Commit:** *(bu grup commit'i)*
- **Yapılan değişiklikler:**
  - `db/003.sql`: `users.anonymized` ve `applications` manuel doğrulama alanları (`verification_status`, `verification_method`, `verification_note`, `verified_by`, `verified_at`).
  - `packages/domain/index.mjs`: `isBaunEmail`, `isValidStudentNumber`, `maskName`, `sanitizeAudit`.
  - `lib/core.ts`: Oturum içinden `password` değiştirme (oturum rotasyonu), `logoutAll`, işlem dışı kalıcı 5 başarısız giriş/15dk hesap kilidi, parolasız `login_failed` ve hesap olayları denetim kaydı.
  - `lib/actions.ts`: `apply` için katı BAÜN alan adı ve 9–12 hane öğrenci numarası kontrolü (OBS varsayımı yok); `verify` için transkript PDF + BAÜN e-posta + öğrenci no ön koşulu ve manuel onay/ret kaydı; admin `access` öncesi/sonrası denetimi, `retention` ve `anonymize` işlemleri; tüm denetim kayıtlarında `sanitizeAudit`.
  - `lib/read.ts` & `app/api/[action]/route.ts`: `GET /api/verify` anonim çıktısında maskelenmiş sahip adı (`E*** A***`), anonim `/api/state` rol ve ders UID gizleme, 8 şartname rolünü yansıtan `effectiveRoles`.
  - `app/page.tsx`, `app/api/openapi/route.ts`, `scripts/db.mjs`, `tests/api.spec.ts`, `tests/unit.spec.ts`, `tests/group1-compliance.spec.ts`.
- **Kontrol/Lint/Build:**
  - `tsc --noEmit`: exit 0
  - `eslint app lib`: exit 0
  - `next build`: exit 0
- **Test çıktısı (`node scripts/test.mjs`):**
```text
İzole şema test_9aeadeccbfd19121
Veritabanı hazır
Running 42 tests using 1 worker
  ok  1..24 tests\api.spec.ts (24/24 passed)
  ok 25..30 tests\browser.spec.ts (6/6 passed; 40 seri istek p50 / p95 (ms) 10.03 11.01)
  ok 31..32 tests\flows.spec.ts (2/2 passed)
  ok 33 tests\group1-compliance.spec.ts › G1-01 BAÜN dışı .edu.tr ve @example.test başvuruları reddedilir, transkritsiz doğrulama engellenir (1.5s)
  ok 34 tests\group1-compliance.spec.ts › G1-02 Sertifika doğrulama gizliliği, anonim rol UID gizleme ve etkili roller (563ms)
  ok 35 tests\group1-compliance.spec.ts › G1-03 Parola değiştirme, tüm oturum iptali ve başarısız giriş hız sınırı (2.9s)
  ok 36 tests\group1-compliance.spec.ts › G1-04 Çoklu rol, etkinlik bazlı organizatör izolasyonu, retention ve anonimleştirme (821ms)
  ok 37..42 tests\unit.spec.ts (6/6 passed)
  42 passed (21.9s)
```
- **Çözülemeyenler / Harici bağımlılıklar:** Gerçek `@ogr.balikesir.edu.tr` e-posta kutusu doğrulaması canlı SMTP/üniversite erişimi gerektirir; yerel testlerde yalnızca sentetik `@ogr.balikesir.edu.test` kullanıldı. `01.f` (SMTP retry), `16.d` (tüm belge rol/QR akışı) ve `22.d` (tam IDOR matrisi) sıradaki gruplarda tamamlanacak.
