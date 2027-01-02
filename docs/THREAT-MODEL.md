# Tehdit Analizi ve Güvenlik Modeli (OWASP ASVS / STRIDE)

Bu belge, BAÜN GameJam platformunun güvenlik yüzeylerini, tehdit senaryolarını, uygulanan kontrolleri, otomatik test kanıtlarını ve kalan üretim bağımlılıklarını belgeler.

## 1. Güven Sınırları

1. **İstemci Tarayıcı ↔ Ana Uygulama (`APP_ORIGIN`)**: Güvenilmez istemci girdisi; `HttpOnly` çerez + CSRF (`Origin` + `x-jam`) + Zod/tip doğrulaması + 64 KB JSON gövde sınırı.
2. **Ana Uygulama ↔ PostgreSQL**: Parametreli sorgular, işlem sınırları (`BEGIN`/`COMMIT`/`ROLLBACK`), satır kilitleri (`FOR UPDATE`), bütünlük ve değişmezlik tetikleyicileri.
3. **Ana Uygulama ↔ İzole HTML5 Oyun Sunucusu (`GAME_ORIGIN`)**: Ayrı alan adı/port, `Sec-Fetch-Dest: iframe`, `sandbox allow-scripts`, `default-src 'none'`, opak `null` origin (çerez ve DOM erişimi yok).
4. **Ana Uygulama ↔ Dosya Tarama / Depolama**: Geçici karantina (`0o600`, rastgele UUID ad), sihirli bayt + MIME + yapı doğrulaması (PDF/ZIP/HTML/PNG/JPEG), antivirüs fail-closed tarama (`MpCmdRun.exe` / `clamdscan`), depolama kotası.
5. **Arka Plan İşçisi ↔ Harici Servisler (SMTP, GitHub API)**: Asenkron kuyruk ve zaman aşımı; harici servis kesintisi ana iş akışlarını durdurmaz.

## 2. STRIDE Tehdit ve Önlem Tablosu

| Tehdit (STRIDE) | Saldırı Vektörü | Uygulanan Kontrol | Doğrulama Testi |
|---|---|---|---|
| **Spoofing (Kimlik Sahteciliği)** | BAÜN dışı `.edu.tr` veya kişisel e-postayla öğrenci gibi başvurma | `isBaunEmail()` yalnız `@ogr.balikesir.edu.tr` / `@balikesir.edu.tr` (yerel `DEMO=1` sentetik `.test`) kabul eder; 9–12 hane öğrenci no + zorunlu PDF transkript + manuel organizatör doğrulaması (OBS varsayımı yok) | `G1-01`, `unit.spec.ts` |
| **Spoofing / Brute Force** | Parola deneme saldırısı, çalınan eski oturum veya tek kullanımlık bağlantının tekrarı | `scrypt` (N=131072) + `timingSafeEqual`; hesap bazlı 5 başarısız giriş/15dk kalıcı kilit (HTTP 429); parola değişiminde oturum rotasyonu; `DELETE ... RETURNING` ile tek kullanımlık aktivasyon/sıfırlama/kabul bağlantıları; `logoutAll` | `API 02/24`, `G1-03`, `G4-02` |
| **Tampering (Veri Kurcalama)** | Onaylı hakedişi, onaylı jüri puanını, final oyun sürümünü veya audit kaydını değiştirme | PostgreSQL `freeze()` tetikleyicisi (`SQLSTATE 23514`); süre düzeltmeleri yalnızca yeni denetimli kayıt olarak eklenir; `audit` satırları güncellenemez/silinemez | `API 11/17`, `G4-03`, `G5-03` |
| **Tampering (Yarış Durumları)** | Eşzamanlı başvuru, son kontenjana eşzamanlı davet/kabul, eşzamanlı oyun teslimi, eşzamanlı halk oyu | DB PK/unique kısıtları, `events FOR UPDATE` (`capacity()` trigger), `teams FOR UPDATE` sürüm kilidi | `API 04/06/18`, `G3-01`, `G5-02`, `G5-03` |
| **Repudiation (İnkâr)** | Kritik idari işlemlerin, başarısız girişlerin veya ücret düzeltmelerinin izlenememesi | Değiştirilemez `audit` tablosu + `sanitizeAudit()` (parola/token/secret/qr temizlenir); ücret düzeltmesinde `minutes`, `rate`, `note`, `reason`, `isCorrection` eksiksiz kaydedilir | `G1-03`, `G1-04`, `G4-03` |
| **Information Disclosure (Bilgi Sızıntısı)** | Başkasının transkriptine, başka eğitmenin ücretine, erken yarışma temasına, yaratıcı girdilere veya genel sertifika doğrulamasında tam ada erişim | Sunucu tarafı sahiplik/etkinlik filtreleri; `GET /api/verify` anonimde ad maskeleme (`A*** T***`); anonim `/api/state` rol/ders UID gizleme; tema `starts` öncesi tüm yetkisiz rollerden gizli; yaratıcı girdiler takım öncesi yalnız sahip, sonrası yalnız kendi takımı; admin `retention`/`anonymize` | `API 01/13/22/23`, `G1-02`, `G1-04`, `G3-04`, `G4-03`, `G5-02`, `G6-02` |
| **Elevation of Privilege (IDOR / BOLA / CSRF / XSS / SQLi)** | Çapraz etkinlik organizatör çağrısı, başka jürinin puanını ezme, ayrılan üyenin takım işlemi yapması, SQL injection, CSRF, SSRF | Tüm mutasyonlarda rol+etkinlik+sahiplik denetimi; parametreli `pg` sorguları; `Origin` + `x-jam` CSRF koruması; `next.config.mjs` CSP (`frame-ancestors 'none'`) + `X-Frame-Options: DENY` + `nosniff`; `lib/github.ts` yalnız `github.com` izin listesi | `API 02/03/12`, `G1-04`, `G3-03`, `G5-03`, `G6-01`, `G6-03` |
| **Dosya & Zararlı Yazılım / DoS** | 10 MB üstü transkript, MIME spoofing, ZIP path traversal (`../`), ZIP bombası, depolama doldurma, >64 KB JSON gövde, HTML5 oyunundan çerez çalma | PDF 10 MB (413), HTML 5 MB (413), genel 15 MB (413), 64 KB JSON (413 chunked dahil), `inspectZipSafety` (traversal 415, bomba 422), fail-closed antivirüs taraması (`scanBufferFailClosed` 422), 50 MB/kullanıcı & 500 MB/etkinlik kota (413), ayrı origin HTML5 sandbox (`origin === "null"`) | `Browser 29`, `G2-01`, `G6-02`, `G6-03` |

## 3. Bilinen Sınırlılıklar ve Üretim Gereksinimleri

- **Canlı HTTPS / TLS ve DNS:** Üretimde Caddy veya ters vekil üzerinden geçerli TLS sertifikası ve ayrı `APP_ORIGIN` / `GAME_ORIGIN` alan adları zorunludur (çevrimdışı test kapsamında canlı dağıtım yapılmamıştır).
- **Gerçek BAÜN E-posta Teslimi:** Gerçek `@ogr.balikesir.edu.tr` hesap doğrulaması üretim SMTP sunucusu ve üniversite posta kutusu erişimi gerektirir; yerel doğrulama sentetik `@ogr.balikesir.edu.test` hesapları ve loopback SMTP sink ile yapılmıştır.
- **Linux Antivirüs Servisi:** Windows ortamında yerel `MpCmdRun.exe`, Linux/Compose üretim ortamında güncel imzalı `clamd`/`clamdscan` servisinin ayakta olması gerekir (fail-closed: tarayıcı yoksa yükleme reddedilir).
- **Hız Sınırlama ve Ters Vekil:** Üretimde ters vekil arkasında `PROXY=1` ile güvenilir `x-real-ip` başlığı yalnız vekil tarafından set edilmelidir.
