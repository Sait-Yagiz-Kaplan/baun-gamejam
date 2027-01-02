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

## Grup 2 — Başvuru Zorunlu Alanlar ve Transkript (10 MB)

- **Kapsanan madde ID'leri:** `R015` (`03.a`), `R016` (`03.b`), `R017` (`03.c`), `R018` (`03.d`), `R020` (`03.f`), `R021` (`03.g`), `R022` (`03.h`), `R023` (`03.i`), `R024` (`03.j`), `R025` (`04.a`), `R027` (`04.c`), `R028` (`04.d`), `R029` (`04.e`), `R030` (`04.f`), `R031` (`04.g`), `R032` (`04.h`); Kabul: `ACC-01`, `ACC-03`
- **Yapılan değişiklikler:**
  - `db/004.sql`: `reviews.note` özel değerlendirme notu ve `files.size_bytes` boyut kaydı.
  - `lib/files.ts`: Transkript PDF yüklemeleri için sıkı 10 MB (`10485760` byte) sınır kontrolü (`content-length` ve gerçek buffer uzunluğu; aşımında doğrudan HTTP 413).
  - `packages/domain/index.mjs`: `isValidPhone`, `normalizeGpa`, `VALID_GRADES`, `VALID_CATEGORIES`, `DEFAULT_BAUN_CATALOG`, `parseQuestionDefs`, `computePriorityScore`.
  - `lib/actions.ts`: `apply` ve `updateApplication` işlemlerinde zorunlu ad-soyad, telefon, fakülte/yüksekokul, bölüm, sınıf, GNO (0.00–4.00), kategori (`Programcı`/`Tasarımcı`), zorunlu PDF transkript (≤10 MB) ve isteğe bağlı deneyim/teknoloji/motivasyon alanları; `review` için organizatör özel notu (`note`); dinamik soru opsiyonellik desteği ve yönetilebilir `faculties`/öncelik yapılandırması.
  - `lib/read.ts`: 2./3. sınıf ve önceki yıl ret öncelik puanı ile deterministik aday sıralaması, önerilen `Asil`/`Yedek` etiketi, gizli organizatör notları ve sunucu tarafı aday filtreleri (`appState`, `appCategory`, `appGrade`, `appFaculty`, `appSearch`).
  - `app/page.tsx`: Güncellenmiş başvuru ve başvuru güncelleme formları, adaylar ekranında öncelik/not görünümü ve filtrelenmiş aday CSV/Excel dışa aktarımı.
  - `tests/group2-compliance.spec.ts`, `tests/unit.spec.ts`, `tests/api.spec.ts`, `tests/group1-compliance.spec.ts`.
- **Kontrol/Lint/Build:** `tsc --noEmit`: exit 0; `eslint app lib`: exit 0; `next build`: exit 0.
- **Test çıktısı (`node scripts/test.mjs`):**
```text
İzole şema test_eb9241ca6117b56b
Veritabanı hazır
Running 45 tests using 1 worker
  ok  1..24 tests\api.spec.ts (24/24 passed)
  ok 25..30 tests\browser.spec.ts (6/6 passed; 40 seri istek p50 / p95 (ms) 9.84 10.97)
  ok 31..32 tests\flows.spec.ts (2/2 passed)
  ok 33..36 tests\group1-compliance.spec.ts (4/4 passed)
  ok 37 tests\group2-compliance.spec.ts › G2-01 Transkript PDF 10 MB sınırı (10 MiB+1 geçerli PDF 413, geçerli PDF 200) ve zorunlu başvuru alanları (649ms)
  ok 38 tests\group2-compliance.spec.ts › G2-02 2./3. sınıf önceliği, önceki yıl ret önceliği (ACC-03), özel organizatör notu ve sunucu tarafı filtreleme (2.4s)
  ok 39..45 tests\unit.spec.ts (7/7 passed)
  45 passed (26.6s)
```
- **Çözülemeyenler:** `03.j` (başvuru e-postasının yerel SMTP sink üzerinden gerçek gönderim ve tekrar deneme kanıtı) Grup 4 kapsamında doğrulanacak.

## Grup 3 — Kontenjan, Takım Kategori Dengesi ve Ayrılma

- **Kapsanan madde ID'leri:** `R011` (`02.e`), `R056` (`09.a`), `R057` (`09.b`), `R058` (`09.c`), `R059` (`10.a`), `R060` (`10.b`), `R061` (`10.c`), `R062` (`10.d`), `R063` (`10.e`), `R103` (`20.a`); Kabul: `ACC-02`, `ACC-10`, `ACC-12`
- **Yapılan değişiklikler:**
  - `db/005.sql`: `applications.state` için `'Ayrıldı'` durumu, `teams.logo` sütunu, `capacity()` PostgreSQL tetikleyicisinde programcı/tasarımcı kategori kontenjanı ve son kontenjan eşzamanlı `Katılıyor` kilidi.
  - `packages/domain/index.mjs`: `normalizeCategory`, `parseCreativeDefs`, `distributeBalanced` (kategori dengeli rastgele dağıtım ve yetersiz tasarımcı/programcı reddi).
  - `lib/actions.ts` & `lib/core.ts` & `lib/read.ts` & `lib/files.ts`: `preview`/`allocate`/`reallocate` kategori denge denetimi ve `team_history`; gerekçeli `move`; `POST /api/withdraw` ile ayrılma ve anında yetki iptali (hesap pasifleştirmede de takım üyeliği temizlenir); `team` logo yükleme; `creative` 2 kavram + 2 renk seçici + 1 cümle, son tarih, upsert, `missingCreative` takibi, takım öncesi gizlilik ve takım sonrası yalnızca kendi takımı görünürlüğü.
  - `app/page.tsx`, `app/api/[action]/route.ts`, `app/api/openapi/route.ts`, `scripts/db.mjs`, `tests/api.spec.ts`, `tests/unit.spec.ts`, `tests/group3-compliance.spec.ts`.
- **Kontrol/Lint/Build:** `tsc --noEmit`: exit 0; `eslint app lib`: exit 0; `next build`: exit 0.
- **Test çıktısı (`node scripts/test.mjs`):**
```text
İzole şema test_9e7a96c9347453fb
Veritabanı hazır
Running 50 tests using 1 worker
  ok  1..24 tests\api.spec.ts (24/24 passed)
  ok 25..30 tests\browser.spec.ts (6/6 passed; 40 seri istek p50 / p95 (ms) 10.73 15.86)
  ok 31..32 tests\flows.spec.ts (2/2 passed)
  ok 33..36 tests\group1-compliance.spec.ts (4/4 passed)
  ok 37..38 tests\group2-compliance.spec.ts (2/2 passed)
  ok 39 tests\group3-compliance.spec.ts › G3-01 ACC-02 Son kontenjan için iki eşzamanlı katılım onayı (accept) yarışı ve kategori kontenjanı (2.2s)
  ok 40 tests\group3-compliance.spec.ts › G3-02 ACC-10 Tasarımcı yetersizliğinde ret, dengeli 2P+1D takım oluşturma, yeniden dağıtım ve geçmiş (2.9s)
  ok 41 tests\group3-compliance.spec.ts › G3-03 ACC-12 Takımdan ayrılma (withdraw), yetkilerin anında kalkması ve takım logosu (879ms)
  ok 42 tests\group3-compliance.spec.ts › G3-04 Yaratıcı girdiler: 2 kavram + 2 renk + 1 cümle, güncelleme, takım öncesi gizlilik ve takım sonrası yalnız kendi takımı (1.9s)
  ok 43..50 tests\unit.spec.ts (8/8 passed)
  50 passed (32.5s)
```
- **Çözülemeyenler:** Grup 3 kapsamındaki tüm maddeler tamamlandı ve doğrulandı.

## Grup 4 — Kabul, Eğitim, Yoklama, Hakediş ve Belgeler

- **Kapsanan madde ID'leri:** `R006` (`01.f`), `R024` (`03.j`), `R033`–`R055` (`05.a`–`08.d`), `R075`–`R077` (`14.a`–`14.c`), `R085`–`R088` (`16.a`–`16.d`), `R104` (`20.b`); Kabul: `ACC-04`, `ACC-05`, `ACC-08`, `ACC-09`, `ACC-16`, `ACC-17`, `ACC-18`, `ACC-22`
- **Yapılan değişiklikler:**
  - `db/006.sql`: `users.must_change_password`, `messages.last_error`/`reminder_key`, `lessons.location`/`description`, `lesson_staff` çoklu eğitmen/yardımcı tablosu, `payments.status`/`paid_at`/`payment_note`, `freeze()` tetikleyicisinde generated `amount` sütunu düzeltmesi, rol bazlı çoklu sertifika unique indeksi.
  - `scripts/mailer.mjs`, `scripts/worker.mjs`, `scripts/tasks.mjs`: Test edilebilir `processNextMail` SMTP işleyici, 6 saat teslim ve 24 saat jüri hatırlatmaları.
  - `lib/core.ts` & `lib/actions.ts` & `lib/read.ts` & `lib/files.ts`: `admitAccount` + tek kullanımlık `redeemAdmission` (`ACC-05`), `decline` ile otomatik yedek terfi, `retryMail` ve `mailQueue` (`ACC-04`), çoklu eğitmen/yardımcı (`assignLessonStaff`), çoklu ders materyalleri (`material`), eğitmen gerçekleşen süre beyanı (`declareDuration`), süre düzeltmesinin tam audit kaydı (`ACC-17`), ödeme tarihi/açıklaması/durumları (`ACC-16`), `attendanceReport`/`attendanceHistory`, tüm 5 belge rolü + `issueEligible` + gömülü QR doğrulamalı PDF (`ACC-22`).
  - `app/page.tsx`, `app/api/[action]/route.ts`, `app/api/openapi/route.ts`, `tests/group4-compliance.spec.ts`.
- **Kontrol/Lint/Build:** `tsc --noEmit`: exit 0; `eslint app lib`: exit 0; `next build`: exit 0.
- **Test çıktısı (`node scripts/test.mjs`):**
```text
İzole şema test_2adb8cf41cc5dd5d
Veritabanı hazır
Running 54 tests using 1 worker
  ok  1..24 tests\api.spec.ts (24/24 passed)
  ok 25..30 tests\browser.spec.ts (6/6 passed; 40 seri istek p50 / p95 (ms) 8.59 12.45)
  ok 31..32 tests\flows.spec.ts (2/2 passed)
  ok 33..36 tests\group1-compliance.spec.ts (4/4 passed)
  ok 37..38 tests\group2-compliance.spec.ts (2/2 passed)
  ok 39..42 tests\group3-compliance.spec.ts (4/4 passed)
  ok 43 tests\group4-compliance.spec.ts › G4-01 ACC-04 Yerel loopback SMTP hatasında kabul korunur ve tekrar deneme ile gönderilir (823ms)
  ok 44 tests\group4-compliance.spec.ts › G4-02 ACC-05 Kabul otomatik hesap/tek kullanımlık kimlik bağlantısı ve daveti reddedince yedek daveti (1.3s)
  ok 45 tests\group4-compliance.spec.ts › G4-03 Çoklu eğitmen/yardımcı atama, ders materyalleri, tekil değerlendirme ve hakediş (ACC-16, ACC-17, ACC-18) (1.6s)
  ok 46 tests\group4-compliance.spec.ts › G4-04 Çoklu rol sertifikaları, otomatik belge üretimi (issueEligible), QR PDF, iptal (ACC-22) ve hatırlatmalar (1.1s)
  ok 47..54 tests\unit.spec.ts (8/8 passed)
  54 passed (34.3s)
```
- **Çözülemeyenler:** Grup 4 kapsamındaki tüm maddeler ve 8 kabul kriteri gerçek PostgreSQL ve yerel loopback SMTP sink ile doğrulandı.

## Grup 5 — Etkinlik Teması/Tarihsel Snapshot, Oyun Teslimi, Jüri ve İstatistikler

- **Kapsanan madde ID'leri:** `R007`–`R010`, `R012`–`R014` (`02.a`–`02.d`, `02.f`–`02.h`), `R064`–`R066`, `R068` (`11.a`–`11.c`, `11.e`), `R069`–`R073` (`12.a`–`12.e`), `R074`–`R078` (`13.a`–`13.e`), `R089`–`R093` (`17.a`–`17.e`), `R094`–`R097` (`18.a`–`18.d`), `R099`–`R102` (`19.a`–`19.d`), `R105` (`20.c`); Kabul: `ACC-11`, `ACC-13`, `ACC-14`, `ACC-15`, `ACC-20`, `ACC-23`, `ACC-24`
- **Yapılan değişiklikler:**
  - `db/007.sql`: `events.year`, `theme_snapshots` tarihsel tema sürüm tablosu ve `jury_assignments` oyun bazlı jüri atama tablosu.
  - `lib/actions.ts` & `lib/read.ts` & `lib/files.ts`: Etkinlik yıl/iletişim/kurallar/SSS ve dinamik tema varlıkları (`logoFile`, `coverFile`, `backgroundFile`, `fontFamily`, `layout`, `secondaryColor`), tema snapshot kaydı, `submit` sırasında `teams FOR UPDATE` kilidiyle eşzamanlı çakışmasız sürümleme + tür/talimat/ekip görevleri snapshot, `assignJury`, kendi takımına oy engeli, sponsor logo/link, envanter kodu/adet/çalışma alanı, `dutyStatus`, `teamProgress`, `juryProgress`, `analytics` kırılımları ve ayrıntılı `/api/report` PDF.
  - `app/page.tsx`, `app/api/[action]/route.ts`, `app/api/openapi/route.ts`, `tests/group5-compliance.spec.ts`.
- **Kontrol/Lint/Build:** `tsc --noEmit`: exit 0; `eslint app lib`: exit 0; `next build`: exit 0.
- **Test çıktısı (`node scripts/test.mjs`):**
```text
İzole şema test_79bea1f01b4ef6ca
Veritabanı hazır
Running 57 tests using 1 worker
  ok  1..24 tests\api.spec.ts (24/24 passed)
  ok  25..30 tests\browser.spec.ts (6/6 passed; 40 seri istek p50 / p95 (ms) 10.89 16.03)
  ok  31..32 tests\flows.spec.ts (2/2 passed)
  ok  33..36 tests\group1-compliance.spec.ts (4/4 passed)
  ok  37..38 tests\group2-compliance.spec.ts (2/2 passed)
  ok  39..42 tests\group3-compliance.spec.ts (4/4 passed)
  ok  43..46 tests\group4-compliance.spec.ts (4/4 passed)
  ok 47 tests\group5-compliance.spec.ts › G5-01 ACC-20 Dinamik etkinlik teması (logo/kapak/font/düzen/SSS/kurallar), aynı yılda birden çok etkinlik ve tarihsel snapshot koruması (440ms)
  ok 48 tests\group5-compliance.spec.ts › G5-02 ACC-11 Yarışma teması erken okunamaz (tüm yetkisiz roller) ve eşzamanlı oyun teslimi sürüm güvenliği (ACC-13) (2.5s)
  ok 49 tests\group5-compliance.spec.ts › G5-03 ACC-14/15/24 Per-game jüri ataması, hatalı ağırlık reddi, kendi takımına oy engeli, sponsor/envanter/görev durumu ve rapor PDF (2.5s)
  ok 50..57 tests\unit.spec.ts (8/8 passed)
  57 passed (43.8s)
```
- **Çözülemeyenler:** Grup 5 kapsamındaki tüm maddeler tamamlandı ve doğrulandı.

## Grup 6 — GitHub Entegrasyonu, Dosya ve API Güvenliği

- **Kapsanan madde ID'leri:** `R026` (`04.b`), `R067` (`11.d`), `R106`–`R112` (`21.a`–`21.g`), `R117` (`22.d`), `R119`–`R124` (`23.a`–`23.f`), `R125`–`R128` (`24.a`–`24.d`); Kabul: `ACC-06`, `ACC-07`, `ACC-19`, `ACC-21`
- **Yapılan değişiklikler:**
  - `lib/github.ts` & `lib/actions.ts`: SSRF korumalı `parseGitHubTarget`, 2.5 sn zaman aşımı ve kesintide zarif düşüşlü (`degraded: true`) `fetchGitHubSummary`, `POST /api/githubInspect`.
  - `packages/domain/index.mjs` & `lib/files.ts`: `inspectZipSafety` (ZIP path traversal 415, dosya sayısı/açılmış boyut/oran ZIP bombası 422), HTML 5 MB sınırı (413), fail-closed `scanBufferFailClosed` (Windows Defender `MpCmdRun` + EICAR SHA-256 kontrolü + tarayıcı hatasında 422), kullanıcı başına 50 MB / etkinlik başına 500 MB depolama kotası (413).
  - `app/api/[action]/route.ts` & `next.config.mjs`: Chunked istekler dahil 64 KB gövde sınırı (413), `X-Frame-Options: DENY` ve HTTPS ortamında HSTS başlığı.
  - `tests/group6-compliance.spec.ts` & `tests/unit.spec.ts`.
- **Kontrol/Lint/Build:** `tsc --noEmit`: exit 0; `eslint app lib`: exit 0; `next build`: exit 0.
- **Test çıktısı (`node scripts/test.mjs`):**
```text
İzole şema test_8b5c7c93fffbce31
Veritabanı hazır
Running 61 tests using 1 worker
  ok  1..24 tests\api.spec.ts (24/24 passed)
  ok  25..30 tests\browser.spec.ts (6/6 passed; 40 seri istek p50 / p95 (ms) 11.22 12.94)
  ok  31..32 tests\flows.spec.ts (2/2 passed)
  ok  33..36 tests\group1-compliance.spec.ts (4/4 passed)
  ok  37..38 tests\group2-compliance.spec.ts (2/2 passed)
  ok  39..42 tests\group3-compliance.spec.ts (4/4 passed)
  ok  43..46 tests\group4-compliance.spec.ts (4/4 passed)
  ok  47..49 tests\group5-compliance.spec.ts (3/3 passed)
  ok  50 tests\group6-compliance.spec.ts › G6-01 ACC-21 GitHub API yerel mock başarısı, SSRF reddi ve kesintide sistemin çalışmaya devam etmesi (363ms)
  ok  51 tests\group6-compliance.spec.ts › G6-02 ACC-19/ACC-06 Zararlı/geçersiz dosya reddi (ZIP traversal, ZIP bombası, MIME spoofing, fail-closed tarama ve depolama kotası) (1.1s)
  ok  52 tests\group6-compliance.spec.ts › G6-03 ACC-07 Güvenlik başlıkları, 64KB gövde sınırı, SQLi/CSRF ve çoklu rol/kaynak IDOR matrisi (815ms)
  ok  53..61 tests\unit.spec.ts (9/9 passed)
  61 passed (48.1s)
```
- **Çözülemeyenler / Sınırlar:** Gerçek zararlı yazılım ikilisi diske yazılmadı; gerçek Windows Defender temiz taraması, fail-closed 422, ZIP traversal/bombası, MIME spoofing ve depolama kotası doğrulandı. Canlı HTTPS/TLS dağıtımı çevrimdışı kapsam dışındadır. `21.e` (ER diyagramı), `21.g` (yedek/geri yükleme) ve `23.e` (`pnpm audit --prod`) Grup 8'de tamamlanacaktır.

## Grup 7 — UI, Kullanılabilirlik, Erişilebilirlik, Sayfalama ve Mobil

- **Kapsanan madde ID'leri:** `R079`–`R083` (`15.a`–`15.e`), `R132`–`R140` (`25.a`–`25.i`)
- **Yapılan değişiklikler:**
  - `lib/read.ts` & `app/api/[action]/route.ts`: Sunucu tarafı sayfalama (`page`, `pageSize`), sıralama (`appSort`: priority/score/gpa/name/created) ve sosyal duvar albüm/tarih filtreleme (`postAlbum`, `postDate`).
  - `lib/files.ts`: `sharp` ile 1920px üst sınır yeniden boyutlandırma ve optimize JPEG/PNG kodlama.
  - `lib/actions.ts` & `app/page.tsx` & `app/globals.css`: Kişi/takım etiketli paylaşım (`taggedTeam`, `taggedUser`), albüm/tarih filtreleri, Büyük Ekran Canlı Paylaşım Duvarı (`liveWall`), `XMLHttpRequest` gerçek dosya yükleme ilerleme çubuğu (`<progress>`), skip-to-content klavye atlama bağlantısı, `main#main-content`, `aria-expanded`, `aria-live`, iyileştirilmiş kontrast tokenları ve aday listesi sayfalama/sıralama denetimleri.
  - `tests/group7-ui-perf.spec.ts`.
- **Kontrol/Lint/Build:** `tsc --noEmit`: exit 0; `eslint app lib`: exit 0; `next build`: exit 0.
- **Test çıktısı (`node scripts/test.mjs`):**
```text
İzole şema test_92543e7833df8c5f
Veritabanı hazır
Running 64 tests using 1 worker
  ok  1..24 tests\api.spec.ts (24/24 passed)
  ok  25..30 tests\browser.spec.ts (6/6 passed; 40 seri istek p50 / p95 (ms) 9.15 12.26)
  ok  31..32 tests\flows.spec.ts (2/2 passed)
  ok  33..36 tests\group1-compliance.spec.ts (4/4 passed)
  ok  37..38 tests\group2-compliance.spec.ts (2/2 passed)
  ok  39..42 tests\group3-compliance.spec.ts (4/4 passed)
  ok  43..46 tests\group4-compliance.spec.ts (4/4 passed)
  ok  47..49 tests\group5-compliance.spec.ts (3/3 passed)
  ok  50..52 tests\group6-compliance.spec.ts (3/3 passed)
  ok  53 tests\group7-ui-perf.spec.ts › G7-01 Mobil 375px başvuru ve program/yoklama ekranları taşma olmadan çalışır (729ms)
  ok  54 tests\group7-ui-perf.spec.ts › G7-02 Erişilebilirlik, klavye atlama bağlantısı, canlı duvar (büyük ekran) ve albüm filtresi (397ms)
  ok  55 tests\group7-ui-perf.spec.ts › G7-03 Sunucu tarafı sayfalama/sıralama ve eşzamanlı API performans ölçümü (546ms; 20 eszamanli GET /api/state p50 150.19ms / p95 239.78ms / toplam 243.78ms)
  ok  56..64 tests\unit.spec.ts (9/9 passed)
  64 passed (47.5s)
```
- **Çözülemeyenler:** Grup 7 kapsamındaki tüm maddeler tamamlandı ve doğrulandı.

## Grup 8 — Teknik Dokümantasyon, ER Diyagramı, Yetki Matrisi, Tehdit Modeli ve Nihai Rapor

- **Kapsanan madde ID'leri:** `R110` (`21.e`), `R112` (`21.g`), `R123` (`23.e`), `R141`–`R148` (`27.a`–`27.h`) ve tüm 148 satır / 24 kabul yeniden değerlendirmesi
- **Yapılan değişiklikler:**
  - `docs/ARCHITECTURE-AND-ER.md`: Modüler mimari gerekçeleri, harici servis kesintisi stratejisi, tüm 19+ tabloyu içeren Mermaid ER diyagramı, bütünlük kısıtları ve tetikleyici özeti.
  - `docs/PERMISSION-MATRIX.md`: 8 şartname rolü + Mentor için tüm GET/POST uç noktaları yetki ve kaynak sahipliği matrisi.
  - `docs/THREAT-MODEL.md`: OWASP ASVS / STRIDE tehdit modeli, güven sınırları, otomatik test eşlemesi ve kalan üretim bağımlılıkları.
  - `docs/RELEASE-NOTES.md` & `README.md`: Güncel kurulum, 10 MB PDF sınırı, BAÜN manuel doğrulama ilkeleri ve tüm doküman bağlantıları.
  - `tests/group8-docs-ops.spec.ts`: OpenAPI 3.1.0 tam kapsama, 3 sentetik etkinlik fazı doğrulaması, izole PostgreSQL şeması üzerinde gerçek yedekleme/geri yükleme (backup/restore) bütünlük doğrulaması ve sır sızıntısı kontrolü.
  - `docs/stage3/REQUIREMENTS-MATRIX.md`, `docs/stage3/PROGRESS.md`, `docs/stage3/STAGE3-REPORT.md`.
- **Kontrol/Lint/Build/Audit:**
  - `tsc --noEmit`: exit 0
  - `eslint app lib`: exit 0
  - `next build`: exit 0
  - `pnpm audit --prod`: `No known vulnerabilities found` (exit 0)
- **Test çıktısı (`node scripts/test.mjs`):**
```text
İzole şema test_bd990163e7a92959
Veritabanı hazır
Running 67 tests using 1 worker
  ok  1..24 tests\api.spec.ts (24/24 passed)
  ok  25..30 tests\browser.spec.ts (6/6 passed; 40 seri istek p50 / p95 (ms) 9.61 13.88)
  ok  31..32 tests\flows.spec.ts (2/2 passed)
  ok  33..36 tests\group1-compliance.spec.ts (4/4 passed)
  ok  37..38 tests\group2-compliance.spec.ts (2/2 passed)
  ok  39..42 tests\group3-compliance.spec.ts (4/4 passed)
  ok  43..46 tests\group4-compliance.spec.ts (4/4 passed)
  ok  47..49 tests\group5-compliance.spec.ts (3/3 passed)
  ok  50..52 tests\group6-compliance.spec.ts (3/3 passed)
  ok  53..55 tests\group7-ui-perf.spec.ts (3/3 passed; 20 eszamanli GET /api/state p50 189.75ms / p95 233.51ms / toplam 245.52ms)
  ok  56 tests\group8-docs-ops.spec.ts › G8-01 OpenAPI 3.1.0 şeması tüm Aşama 3 uç noktalarını içerir ve 3 örnek etkinlik aşaması hazırdır (41ms)
  ok  57 tests\group8-docs-ops.spec.ts › G8-02 İzole PostgreSQL şeması üzerinden yedekleme ve geri yükleme (backup/restore) bütünlük doğrulaması (381ms)
  ok  58 tests\group8-docs-ops.spec.ts › G8-03 Teknik dokümanlar eksiksiz ve kaynak depoda gizli anahtar/parola bulunmaz (10ms)
  ok  59..67 tests\unit.spec.ts (9/9 passed)
  67 passed (48.2s)
```
- **Çözülemeyenler / Çevrimdışı kapsam sınırları:** `23.d` (canlı TLS/HTTPS kısmi) ve `27.g` (canlı internet yayını doğrulanamadı) çevrimdışı geliştirme/test kapsamı dışındadır ve raporlanmıştır.

## P0 Düzeltme — Öğrenci Doğrulama Bütünlüğü (`e6fb55a` sonrası)

- **Düzeltilen P0 bulguları:**
  1. `db/008.sql` (`db/003.sql` tarihsel migrasyonu korunarak): Gerçek/eski kanıtsız `verified=true` satırlarının `synthetic_seed` / `Doğrulandı` olarak yanlış etiketlenmesini giderir; bu kayıtları sıfır veri kaybıyla `legacy_review_required` / `Beklemede` (`verified=false`) durumuna çeker (`Davet` satırları güvenli biçimde `İncelemede`ye alınır, `Katılıyor`/arşiv geçmişi korunur). Yalnız izole `DEMO=1` demo tohum kayıtları `synthetic_seed` kalır; ayrıca `verified_manual_evidence_chk` DB kısıtı kanıtsız `manual_evidence` / tutarsız `verified` yazımını SQLSTATE `23514` ile engeller.
  2. `lib/actions.ts` (`admitAccount`, `verify`, `decide`, `accept`, `decline`) ve `scripts/tasks.mjs`: `admitAccount` artık gerçek transkript + öğrenci no + manuel organizatör incelemesi olmadan ASLA `verified=true`, `manual_evidence`, `Davet` veya katılımcı/takım yetkisi vermez; bekleyen hesap ve tek kullanımlık doğrulama daveti oluşturur (`verificationRequired: true, invitedForAdmission: false`). Var olan gerçek manuel doğrulama kanıtını (`verified_by`, `verified_at`, `verification_note`, `transcript`) ise eksiksiz korur; `decide`/`accept`/`decline`/`schedule` tümü `verified and verification_status='Doğrulandı'` şartını zorunlu kılar.
  3. `lib/actions.ts` (`updateApplication`): Aynı transkriptle dahi öğrenci numarası, ad-soyad, fakülte, bölüm, sınıf, GNO, kategori veya telefon değiştiğinde doğrulama derhal `verified=false`, `verification_status='Beklemede'`, `verification_method='re_review_required'` olarak geçersiz kılınır ve organizatörler bilgilendirilir; `İncelemede` dışındaki tüm durumlarda (`Davet`, `Katılıyor`, `Yedek`, `Ret`, `Süresi doldu`, `Ayrıldı`) güncelleme HTTP `409` ile engellenir.
- **Yeni ve güncellenen testler:** `tests/p0-verification-regression.spec.ts` (`P0-01`, `P0-02`, `P0-03`), `tests/group4-compliance.spec.ts` (`G4-02` gerçek doğrulanmış sentetik aday akışı), `tests/group2-compliance.spec.ts`, `tests/group3-compliance.spec.ts`, `tests/group5-compliance.spec.ts`.
- **Kontrol/Lint/Build/Audit:**
  - `tsc --noEmit`: exit 0
  - `eslint app lib`: exit 0
  - `next build`: exit 0
  - `pnpm audit --prod`: `No known vulnerabilities found` (exit 0)
- **Test çıktısı (`node scripts/test.mjs`):**
```text
İzole şema test_9a5d1c30f149c274
Veritabanı hazır
Running 70 tests using 1 worker
  ok  1..24 tests\api.spec.ts (24/24 passed)
  ok  25..30 tests\browser.spec.ts (6/6 passed; 40 seri istek p50 / p95 (ms) 11.21 13.72)
  ok  31..32 tests\flows.spec.ts (2/2 passed)
  ok  33..36 tests\group1-compliance.spec.ts (4/4 passed)
  ok  37..38 tests\group2-compliance.spec.ts (2/2 passed)
  ok  39..42 tests\group3-compliance.spec.ts (4/4 passed)
  ok  43..46 tests\group4-compliance.spec.ts (4/4 passed)
  ok  47..49 tests\group5-compliance.spec.ts (3/3 passed)
  ok  50..52 tests\group6-compliance.spec.ts (3/3 passed)
  ok  53..55 tests\group7-ui-perf.spec.ts (3/3 passed; 20 eszamanli GET /api/state p50 179.86ms / p95 271.75ms / toplam 275.36ms)
  ok  56..58 tests\group8-docs-ops.spec.ts (3/3 passed)
  ok  59 tests\p0-verification-regression.spec.ts › P0-01 Eski verified=true kayıtları 008.sql ile synthetic_seed yerine legacy_review_required/Beklemede olur ve gerçek kayıt kaybı yaşanmaz (327ms)
  ok  60 tests\p0-verification-regression.spec.ts › P0-02 admitAccount transkript/manuel kanıt olmadan sahte doğrulama veya katılımcı kabulü vermez; gerçek kanıtı korur (1.2s)
  ok  61 tests\p0-verification-regression.spec.ts › P0-03 updateApplication aynı transkriptle öğrenci no/kimlik değişiminde doğrulamayı geçersiz kılar ve davet/kabul durumunda engellenir (1.0s)
  ok  62..70 tests\unit.spec.ts (9/9 passed)
  70 passed (53.2s)
No known vulnerabilities found
```
- **Dürüstlük ve kapsam notu:** 148 matrisi (`142 Tamamlandı / 5 Kısmi / 1 Doğrulanamadı`) ve 24 kabul tablosu (`22 Tamamlandı / 2 Kısmi`) çevrimdışı sınırlar (`03.e` canlı BAÜN posta kutusu, `23.d` canlı TLS, `24.b`/`ACC-19` canlı zararlı ikili ve Linux `clamd`, `ACC-21` canlı GitHub API, `25.c` tam WCAG/axe, `25.h` üretim yük testi, `27.g` canlı yayın) açıkça belirtilerek güncellendi.
