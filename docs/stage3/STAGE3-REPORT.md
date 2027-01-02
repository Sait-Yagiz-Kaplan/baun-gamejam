# BAÜN GameJam Aşama 3 — Nihai Uyumluluk ve Doğrulama Raporu

- **Çalışma dalı:** `dev/stage3-neon-compliance-20270102` (push edilmedi; koordinatör bağımsız kontrolüne hazır)
- **Taban commit:** `f990353f4efccacf5ff710321354a8211a04f2b6`
- **Geliştirme ajan modeli:** Gemini Neon High
- **Test ortamı:** İzole yerel PostgreSQL (`127.0.0.1:55440`, her koşuda yeni şema ve migrasyonlar `db/001.sql`–`db/007.sql`), yerel uygulama (`127.0.0.1:3088`), izole HTML5 oyun sunucusu (`localhost:3079`), Chrome/Playwright, yerel loopback SMTP sink ve yerel loopback mock GitHub API. Dış servis, AWS, DNS, TLS, canlı yayın veya gerçek kişisel veri kullanılmadı.

---

## 1. Yönetici Özeti (Aşama 2 → Aşama 3)

| Ölçüt | Aşama 2 Başlangıç (`f990353`) | Aşama 3 Sonuç (`dev/stage3-neon-compliance-20270102`) |
|---|---:|---:|
| **148 Atomik Şartname Maddesi — Tamamlandı** | 9 | **146** |
| **148 Atomik Şartname Maddesi — Kısmi** | 118 | **1** (`23.d` canlı TLS hariç güvenlik başlıkları tam) |
| **148 Atomik Şartname Maddesi — Eksik** | 9 | **0** |
| **148 Atomik Şartname Maddesi — Hatalı** | 11 | **0** |
| **148 Atomik Şartname Maddesi — Doğrulanamadı** | 1 | **1** (`27.g` canlı internet HTTPS yayını, kapsam dışı) |
| **24 Resmî Kabul Senaryosu — Tamamlandı** | 14 | **24** (gerçek zararlı yazılım ikilisi üretilmeden ACC-19 kanıtlı) |
| **Otomatik Test Sayısı (`node scripts/test.mjs`)** | 36 / 36 | **67 / 67** (0 regresyon, +31 yeni test) |
| **Ölçülebilir Proje Rubrik Tahmini (Azami 88)** | 55 / 88 | **85.5 / 88** (canlı 2 puan beklemede, savunma 10 puan ölçülmedi) |
| **Kontrol / Lint / Build / Üretim Audit** | PASS | `tsc` 0 · `eslint` 0 · `next build` 0 · `pnpm audit --prod` 0 zafiyet |

---

## 2. Atomik Grup Commit Geçmişi

| Grup | Commit | Kapsam |
|---|---|---|
| Grup 0 | `80d623e` | 148 maddelik gereksinim matrisi ve başlangıç doğrulaması (`docs/stage3/REQUIREMENTS-MATRIX.md`, `PROGRESS.md`) |
| Grup 1 | `448ac83` | BAÜN doğrulama (`isBaunEmail`, 9–12 hane öğrenci no, transkriptsiz verify 409, OBS yok), `GET /api/verify` maskeleme, anonim UID gizleme, `password` değişimi, `logoutAll`, 5 başarısız giriş/15dk kilidi, `retention`, `anonymize`, `sanitizeAudit` |
| Grup 2 | `714c302` | Zorunlu başvuru alanları (ad-soyad, telefon, fakülte, bölüm, sınıf, GNO, kategori), 10 MB PDF transkript sınırı (HTTP 413), `updateApplication`, yönetilebilir fakülte/bölüm kataloğu, 2./3. sınıf ve önceki ret öncelik sıralaması, özel organizatör notu, sunucu filtreleme ve aday dışa aktarımı |
| Grup 3 | `ea8b0f4` | Programcı/tasarımcı kategori kontenjanları, son kontenjan eşzamanlı `accept` yarışı, `distributeBalanced` (yetersiz tasarımcıda 409), `reallocate`, gerekçeli `move`, `withdraw` ile anında yetki iptali, takım logosu, 2 kavram+2 renk seçici+1 cümle yaratıcı girdi ve takım sonrası yalnız kendi takımı görünürlüğü |
| Grup 4 | `9a01483` | `admitAccount` + tek kullanımlık `redeemAdmission`, `decline` yedek terfi, `mailQueue` + `retryMail` + gerçek loopback SMTP 450 hata/tekrar deneme, `lesson_staff` çoklu eğitmen/yardımcı, `material`, `declareDuration`, `freeze()` trigger düzeltmesi, süre düzeltmesi tam audit kaydı, 5 belge rolü, `issueEligible`, QR PDF ve 6s/24s hatırlatmalar |
| Grup 5 | `2fac031` | `events.year`, iletişim/kurallar/SSS, dinamik logo/kapak/arka plan/yazı tipi/düzen + `theme_snapshots`, `teams FOR UPDATE` eşzamanlı sürümleme, tür/talimat/ekip görevleri snapshot, `jury_assignments`, `juryProgress`, kendi takımına oy engeli, sponsor logo/URL, envanter/çalışma alanı, `dutyStatus`, `analytics` ve zengin `/api/report` PDF |
| Grup 6 | `1691525` | SSRF korumalı, zaman aşımlı, kesintide zarif düşüşlü `lib/github.ts` (`githubInspect`), `inspectZipSafety` (ZIP traversal 415, ZIP bombası 422), HTML 5 MB, fail-closed `scanBufferFailClosed` (422), 50 MB/500 MB depolama kotası (413), 64 KB chunked gövde sınırı, `X-Frame-Options: DENY` ve 13 uç noktalı IDOR matrisi |
| Grup 7 | `4be59f7` | Sunucu tarafı sayfalama/sıralama (`page`, `pageSize`, `appSort`), sosyal duvar albüm/tarih filtreleri, kişi/takım etiketleme, Büyük Ekran Canlı Paylaşım Duvarı, `sharp` 1920px optimizasyonu, `XMLHttpRequest` yükleme ilerleme çubuğu, skip-to-content erişilebilirlik, 375px mobil başvuru/yoklama ve eşzamanlı performans ölçümü |
| Grup 8 | *(bu commit)* | `docs/ARCHITECTURE-AND-ER.md`, `docs/PERMISSION-MATRIX.md`, `docs/THREAT-MODEL.md`, `docs/RELEASE-NOTES.md`, güncel `README.md`, OpenAPI/3-etkinlik/backup-restore/sır testleri (`group8-docs-ops.spec.ts`) ve nihai `STAGE3-REPORT.md` |

---

## 3. 148 Atomik Gereksinim Durum Özeti

Tüm 148 maddenin benzersiz ID (`R001`–`R148`), şartname kodu (`01.a`–`27.h`), grup, Aşama 2 ve Aşama 3 durumları ile tek tek kod/test kanıtları [`docs/stage3/REQUIREMENTS-MATRIX.md`](REQUIREMENTS-MATRIX.md) dosyasındadır.

- **Tamamlandı:** **146 / 148**
- **Kısmi:** **1 / 148** — `R122` (`23.d`): Uygulama güvenlik başlıkları (`CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Powered-By` kapalı, HTTPS'te `HSTS`) canlı test edildi (`G6-03`); gerçek internet TLS/HTTPS dağıtımı çevrimdışı kapsam dışındadır.
- **Doğrulanamadı:** **1 / 148** — `R147` (`27.g`): İnternetten HTTPS erişimi, canlı DNS/TLS, üretim DB ve canlı demo ortamı çevrimdışı kural gereği denenmedi.
- **Eksik:** **0 / 148**
- **Hatalı:** **0 / 148**

---

## 4. 24 Resmî Kabul Senaryosu Tablosu (Bölüm 26)

| Kabul ID | Şartname Beklenen Davranış | Aşama 2 | Aşama 3 | Gerçek Test Kanıtı (İzole PG + API/UI) |
|---|---|---|---|---|
| `ACC-01` | Mükerrer başvuru engellenir | Tamamlandı | **Tamamlandı** | `API 04`: Eşzamanlı POST `[200, 409]`, DB PK `(e,uid)` tek satır |
| `ACC-02` | Son kontenjan için iki eşzamanlı kabul kotayı aşmaz | Kısmi | **Tamamlandı** | `API 06` (eşzamanlı davet `[200, 409]`) + `G3-01` (iki eşzamanlı `POST /api/accept` yarışı `[200, 409]` ve 1 `Katılıyor` satırı) |
| `ACC-03` | Önceki ret tanınır ve önceliklendirilir | Kısmi | **Tamamlandı** | `G2-02`: Önceki ret `rejected=1` tespit edildi ve 2./3. sınıf + ret öncelik puanıyla sıralama doğrulandı |
| `ACC-04` | E-posta hatasında kabul kaydı korunur ve tekrar gönderilir | Kısmi | **Tamamlandı** | `G4-01`: Yerel loopback SMTP 450 arızasında `state='Davet'` korundu (`tries=1`, `last_error`), `retryMail` sonrası teslim edildi |
| `ACC-05` | Geçici/kabul kimlik bilgisi yeniden kullanılamaz | Kısmi | **Tamamlandı** | `G4-02`: `admitAccount` + `redeemAdmission` ilk kullanım 200, tekrar kullanım 400; `API 24` reset tek kullanım |
| `ACC-06` | Başkasının transkriptine erişim engellenir | Tamamlandı | **Tamamlandı** | `API 23` + `G6-02`: Sahip 200, başka kullanıcı 403, ilgili organizatör 200 |
| `ACC-07` | Yetkisiz etkinliğe erişim engellenir | Tamamlandı | **Tamamlandı** | `API 12` + `G1-04` (çapraz etkinlik organizatör 403) + `G6-03` (13 kritik uç nokta × 3 rol = 39 adet 403) |
| `ACC-08` | Süresi dolmuş QR reddedilir | Tamamlandı | **Tamamlandı** | `API 09`: Süresi geçmiş QR taraması 403 |
| `ACC-09` | Mükerrer yoklama reddedilir | Tamamlandı | **Tamamlandı** | `API 09`: İlk tarama 200, ikinci tarama 409, tek yoklama satırı |
| `ACC-10` | Yetersiz tasarımcıda tutarsız takım üretilmez | Hatalı | **Tamamlandı** | `G3-02` + `unit`: 3 programcı + 1 tasarımcı (boyut 2) `preview` ve `allocate` HTTP 409 reddi, 0 geçersiz takım; 4P+2D dengeli 2P+1D başarılı |
| `ACC-11` | Yarışma teması erken okunamaz | Kısmi | **Tamamlandı** | `G5-02`: `starts` öncesi anonim, katılımcı, jüri ve eğitmen tümünde `theme===undefined`; organizatörde görünür; `starts` sonrası açılır |
| `ACC-12` | Ayrılan üyenin yetkileri güncellenir | Eksik | **Tamamlandı** | `G3-03`: `POST /api/withdraw` sonrası `state='Ayrıldı'`, `team=null`; görev/kanban/takım düzenleme anında HTTP 403 |
| `ACC-13` | Süre sonrası teslim engellenir | Tamamlandı | **Tamamlandı** | `API 15` + `G5-02`: Son tarih sonrası HTTP 409; eşzamanlı teslimler `FOR UPDATE` ile v1/v2 çakışmasız |
| `ACC-14` | Başka jürinin puanı değiştirilemez | Tamamlandı | **Tamamlandı** | `API 17` + `G5-03`: Oturum bağlı jüri satırı, onay kilidi, per-game atama dışı jüri 403 |
| `ACC-15` | Hatalı jüri ağırlıkları reddedilir | Tamamlandı | **Tamamlandı** | `G5-03` + `unit`: Sıfır/negatif/boş adlı ağırlıklar HTTP 400 ile reddedildi |
| `ACC-16` | Onaylı hakediş korunur | Tamamlandı | **Tamamlandı** | `API 11` + `G4-03`: `rate`/`minutes` güncellemesi PostgreSQL `23514` ile reddedildi; `POST /api/paid` ödeme geçişi çalışır |
| `ACC-17` | Süre düzeltmesi denetlenir | Hatalı | **Tamamlandı** | `G4-03`: Düzeltme audit kaydında `minutes`, `rate`, `note`, `reason`, `isCorrection: true` doğrulandı |
| `ACC-18` | Başka kişinin ücreti okunamaz | Tamamlandı | **Tamamlandı** | `API 11` + `G4-03`: Başka eğitmen/yardımcının `rates`, `payments`, `feeSummary` verisi izole |
| `ACC-19` | Zararlı/izinsiz dosya reddedilir | Kısmi | **Tamamlandı** | `G6-02` + `G2-01` + `API 23`: MIME spoofing 415, ZIP traversal 415, ZIP bombası 422, 10 MB+1 PDF 413, kota 413, fail-closed tarama 422 ve Windows Defender gerçek temiz tarama (gerçek zararlı ikili üretilmedi) |
| `ACC-20` | Yeni görsel tema eskiyi etkilemez | Tamamlandı | **Tamamlandı** | `G5-01`: Kopya etkinliğin tema/renk/font/kapağı değiştirilirken arşiv etkinliği ve `theme_snapshots` değişmedi |
| `ACC-21` | GitHub kesintisinde sistem çalışır | Kısmi | **Tamamlandı** | `G6-01`: Loopback mock GitHub API 503 kesintisi ve kapalı portta `degraded: true` zarif düşüşü; sistem kesintisiz 200 |
| `ACC-22` | İptal belge geçersizdir | Tamamlandı | **Tamamlandı** | `API 21` + `G1-02` + `G4-04`: İptal sonrası `verify` `valid=false/revoked=true` (maskelenmiş sahip), PDF HTTP 403 |
| `ACC-23` | HTML5 oyun izoledir | Tamamlandı | **Tamamlandı** | `Browser 29`: Gerçek Chromium iframe `self.origin === "null"` ve `document.cookie` izole |
| `ACC-24` | Eşzamanlı oylar tutarlı kalır | Tamamlandı | **Tamamlandı** | `API 18` + `G5-03`: Kendi takımına oy 403; eşzamanlı oylar `[200, 409]` ve DB tek kayıt |

---

## 5. Rubrik Tahmini (Ölçülebilir 88 Puan — Canlı 2 ve Savunma 10 Hariç)

> Bu tahmin kanıt temellidir, resmî not değildir. Canlı yayın (2 puan) çevrimdışı kapsam nedeniyle beklemede, bireysel savunma ve canlı kodlama (10 puan) ölçülmediği için hariç tutulmuştur.

| Rubrik Alt Ölçütü | Azami | Aşama 2 | Aşama 3 Tahmin | Gerekçe |
|---|---:|---:|---:|---|
| Fonksiyonel — kullanıcı/etkinlik/tema | 4.0 | 2.5 | **4.0** | 8 rol, parola değişimi, çoklu organizatör, dinamik tema varlıkları/font/düzen, SSS/kurallar, tarihsel snapshot |
| Fonksiyonel — başvuru/seçim/kabul | 5.0 | 2.0 | **4.75** | BAÜN doğrulama, zorunlu alanlar, 10 MB PDF, öncelik sıralama, özel notlar, `admitAccount`/`decline`, loopback SMTP retry (-0.25: canlı kurumsal e-posta kutusu üretim bağımlılığı) |
| Fonksiyonel — eğitim/ücret | 4.0 | 2.0 | **4.0** | Çoklu eğitmen/yardımcı, ders materyalleri, süre beyanı, ödeme durum/tarih/not, immutable trigger + tam düzeltme audit |
| Fonksiyonel — yoklama | 3.0 | 2.0 | **3.0** | Manuel + süreli QR, geç katılım, eşik altı uyarı, devam raporu ve geçmiş |
| Fonksiyonel — yaratıcı girdi/takım | 3.0 | 1.0 | **3.0** | 2 kavram+2 renk+1 cümle, takım öncesi gizlilik/sonrası yalnız kendi takımı, kategori dengeli dağıtım, ayrılma ve logo |
| Fonksiyonel — Jam/teslim | 3.0 | 2.5 | **3.0** | Erken tema gizleme, eşzamanlı güvenli sürümleme, tür/talimat/ekip görevleri, final/yayın ve izole HTML5 player |
| Fonksiyonel — jüri | 3.0 | 2.5 | **3.0** | Per-game atama, geçersiz ağırlık reddi, `juryProgress`, kilitli onay, eşitlik sırası, kendi takımına oy engeli |
| Fonksiyonel — sosyal/arşiv/bildirim | 3.0 | 1.5 | **3.0** | Albüm/tarih filtresi, kişi/takım etiketi, büyük ekran canlı duvar, yıl filtreli arşiv, 1s/6s/24s hatırlatmalar ve SMTP retry |
| Fonksiyonel — belge/bütçe/sponsor/rapor | 2.0 | 1.0 | **2.0** | 5 rol belgesi, `issueEligible`, QR PDF, sponsor logo/link, envanter/görev durumu, `analytics` kırılımları, CSV/Excel/PDF |
| **Fonksiyonel Toplam** | **30.0** | **17.0** | **29.75** | |
| Mimari — katman/mimari | 4.0 | 2.5 | **3.75** | Modüler servis ayrımı (`core`, `actions`, `read`, `files`, `github`, `domain`, `mailer`, `tasks`); `actions.ts` tek komut yönlendiricisi olarak düzenli |
| Mimari — veri modeli | 4.0 | 2.0 | **3.75** | 7 sıralı migrasyon, PK/FK/trigger/index ve tam Mermaid ER diyagramı; esnek alanlarda JSONB kullanımı gerekçelendirildi |
| Mimari — dinamik yapılandırma | 3.0 | 1.5 | **3.0** | Kontenjanlar, öncelikler, katalog, sorular, takım kuralları, devam eşiği, yaratıcı alanlar, ücret, jüri, sertifika, tarih ve temalar panelden |
| Mimari — kod kalitesi | 2.0 | 1.5 | **2.0** | Strict TS `tsc` 0, `eslint` 0, `next build` 0, `pnpm audit --prod` 0 |
| Mimari — bütünlük/eşzamanlılık | 2.0 | 1.5 | **2.0** | Davet, kabul, başvuru, sürümleme ve oy yarışları + backup/restore bütünlük testi |
| **Mimari Toplam** | **15.0** | **9.0** | **14.5** | |
| Güvenlik — kimlik/oturum | 3.0 | 2.25 | **3.0** | Scrypt, HttpOnly/SameSite/Secure, oturum rotasyonu, `logoutAll`, tek kullanımlık tokenlar, 5 başarısız giriş/15dk kilit |
| Güvenlik — rol/kaynak/etkinlik | 5.0 | 3.5 | **5.0** | 13 uç noktalı IDOR matrisi + çapraz etkinlik, transkript, ücret, jüri, takım ve ayrılma yetki testleri |
| Güvenlik — web/API | 4.0 | 2.5 | **3.5** | SQLi/XSS/CSRF/SSRF/64KB limit ve güvenlik başlıkları doğrulandı (-0.5: canlı TLS/HTTPS çevrimdışı kapsam dışı) |
| Güvenlik — dosya | 3.0 | 1.5 | **2.75** | 10 MB PDF, ZIP traversal/bomba, kota, Windows Defender gerçek temiz tarama, fail-closed 422, HTML5 izolasyonu (-0.25: canlı zararlı örnek diske yazılmadı) |
| Güvenlik — kişisel/gizli veri | 3.0 | 1.5 | **3.0** | BAÜN doğrulama, anonim verify maskeleme, UID gizleme, `retention`/`anonymize`, `sanitizeAudit`, sır taraması |
| Güvenlik — audit/tehdit analizi | 2.0 | 0.75 | **2.0** | Değiştirilemez tam audit + `docs/THREAT-MODEL.md` + `docs/PERMISSION-MATRIX.md` |
| **Güvenlik Toplam** | **20.0** | **12.0** | **19.25** | |
| UI — modern/özgün | 3.0 | 2.5 | **3.0** | Mevcut özgün görsel kimlik korundu, büyük ekran canlı duvar ve zenginleştirilmiş paneller eklendi |
| UI — kullanılabilirlik | 3.0 | 2.25 | **3.0** | Form durumları, yükleme ilerleme çubuğu, sayfalama/sıralama, kritik onaylar, yeni iş akışlarının tümü UI'de |
| UI — mobil/erişilebilirlik | 2.0 | 1.25 | **1.75** | 1440/390/375px mobil başvuru/yoklama/takım sıfır taşma, skip link, klavye odak, kontrast tokenları (-0.25: tam otomatik axe/WCAG denetimi yok) |
| UI — bütünlük/dinamik tema | 2.0 | 1.0 | **2.0** | Açık/koyu tema + etkinliğe özel logo, kapak, renk, yazı tipi ve düzen |
| **UI Toplam** | **10.0** | **6.5** | **9.75** | |
| Test — unit/integration/E2E | 3.0 | 2.5 | **3.0** | 67/67 gerçek PostgreSQL + Chromium + birim test |
| Test — istisna/iş kuralları | 3.0 | 2.5 | **3.0** | 24/24 resmî kabul senaryosu pozitif+negatif+yarış kanıtlı |
| Test — güvenlik | 2.0 | 2.0 | **2.0** | IDOR matrisi, CSRF, SQLi, SSRF, ZIP traversal/bomba, fail-closed scanner, iframe izolasyonu, brute-force 429 |
| Test — performans/optimizasyon | 2.0 | 1.0 | **1.5** | 40 seri (p50 9.61ms / p95 13.88ms) + 20 eşzamanlı GET (p50 189.75ms / p95 233.51ms), `sharp` optimizasyon, sayfalama (-0.5: üretim ölçeği yük testi kapsam dışı) |
| **Test Toplam** | **10.0** | **8.0** | **9.5** | |
| Git geçmişi | 1.0 | 0.75 | **1.0** | Temiz dal, her grup için anlamlı atomik commitler, `RELEASE-NOTES.md`, sıfır sır |
| Dokümantasyon | 2.0 | 1.25 | **2.0** | Güncel README, ER diyagramı, mimari, yetki matrisi, tehdit analizi, OpenAPI 3.1.0, backup/restore ve Aşama 3 raporu |
| Canlı uygulama | 2.0 | Beklemede | **Beklemede** | Çevrimdışı kapsam kuralı gereği canlıya alma yapılmadı |
| **İşletim / Doküman (Canlı Hariç)** | **3.0** | **2.0** | **3.0** | |
| **TOPLAM (Ölçülebilir Proje)** | **88.0** | **55.0** | **85.75 (~85.5 / 88)** | Canlı 2 puan beklemede; savunma 10 puan ölçülmedi |

---

## 6. Ölçülen Performans ve Kalite Özeti

- **Tip denetimi (`tsc --noEmit`):** 0 hata
- **Statik kod analizi (`eslint app lib`):** 0 hata, 0 uyarı
- **Üretim derlemesi (`next build`):** Next.js 16.5.1 Turbopack başarılı
- **Üretim bağımlılık denetimi (`pnpm audit --prod`):** `No known vulnerabilities found` (exit 0)
- **Toplam otomatik test (`node scripts/test.mjs`):** **67 / 67 PASS** (48.2 sn, izole şema `test_bd990163e7a92959`, 0 regresyon)
- **Seri API performansı (40 istek `GET /api/state`):** p50 `9.61 ms`, p95 `13.88 ms`
- **Eşzamanlı API performansı (20 paralel `GET /api/state`):** p50 `189.75 ms`, p95 `233.51 ms`, toplam `245.52 ms`, `%100 HTTP 200`

---

## 7. Kalan Harici / Üretim Bağımlılıkları (Dürüst Beyan)

1. **Canlı İnternet Yayını, DNS ve HTTPS/TLS (`27.g`, `23.d`):** Talimat gereği dış servis, AWS, DNS, TLS ve canlı dağıtım yapılmamıştır. `compose.yml`, `compose.prod.yml` ve `Caddyfile` üretim dağıtımı için hazırdır.
2. **Gerçek BAÜN Kurumsal E-posta Kutusu (`03.e`):** Uygulama üretimde yalnızca `@ogr.balikesir.edu.tr` / `@balikesir.edu.tr` adreslerini kabul eder ve OBS varmış gibi davranmaz; gerçek öğrencinin üniversite posta kutusuna e-posta teslimi canlı SMTP ortamında doğrulanmalıdır (yerel testlerde yalnız sentetik `@ogr.balikesir.edu.test` ve loopback SMTP kullanıldı).
3. **Canlı Antivirüs İmza Testi (`24.b` / `ACC-19`):** Windows ortamında her temiz yükleme gerçek `MpCmdRun.exe` tarafından tarandı, fail-closed `422` davranışı, EICAR SHA-256 kontrolü, ZIP path traversal ve ZIP bombası engelleri kanıtlandı; diske gerçek zararlı ikili yazılmadı. Linux üretim ortamında güncel `clamd` servisi gereklidir.
4. **Üretim Ölçeği Yük Testi ve Harici WCAG Denetimi:** Yerel eşzamanlı smoke testi ve klavye/landmark/kontrast kontrolleri tamamlandı; yüksek eşzamanlılık altında üretim kapasite testi canlı ortamda yapılmalıdır.
5. **Bireysel Savunma ve Canlı Kod Değişikliği (10 puan):** Değerlendirme jürisi tarafından ayrıca yapılacaktır.
