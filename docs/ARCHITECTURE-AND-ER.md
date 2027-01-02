# Mimari, Teknoloji Gerekçeleri ve Veritabanı ER Diyagramı

## 1. Mimari Genel Bakış ve Teknoloji Gerekçeleri

BAÜN GameJam Yönetim Platformu, tek bir modüler TypeScript/Next.js uygulaması + yalıtılmış HTML5 oyun sunucusu + PostgreSQL tabanlı arka plan işçisi (worker) mimarisiyle tasarlanmıştır:

| Katman | Dizin / Dosya | Sorumluluk ve Gerekçe |
|---|---|---|
| Sunum (UI) | `app/page.tsx`, `app/layout.tsx`, `app/globals.css` | Next.js App Router + React 19 + Tailwind CSS. Rol bazlı çalışma alanı, açık/koyu tema, dinamik etkinlik temaları, erişilebilirlik (skip link, klavye odak, aria-live) ve mobil uyum. |
| HTTP / API Katmanı | `app/api/[action]/route.ts`, `app/api/openapi/route.ts` | Tek tip JSON/binary giriş noktası, 64 KB gövde sınırı (chunked dahil), CSRF (`Origin` + `x-jam`), hız sınırlama, merkezi `Problem` hata yanıtları ve canlı OpenAPI 3.1.0 şeması. |
| İş Mantığı & Servisler | `lib/core.ts`, `lib/actions.ts`, `lib/read.ts`, `lib/files.ts`, `lib/github.ts` | Oturum/kimlik, işlem sınırları (`BEGIN`/`COMMIT`/`ROLLBACK`), rol-etkinlik-kaynak yetkilendirme, dosya karantina/tarama/kota ve kesintiye dayanıklı GitHub API entegrasyonu. |
| Saf Alan Kuralları | `packages/domain/index.mjs` | Veritabanından bağımsız, birim testli saf iş kuralları: `scrypt` parola özeti, `weighted` puanlama, `distributeBalanced` kategori dengeli takım dağıtımı, `isBaunEmail`, `isValidStudentNumber`, `isValidPhone`, `normalizeGpa`, `computePriorityScore`, `inspectZipSafety`, `maskName`, `sanitizeAudit`. |
| Veri Katmanı | `db/001.sql` – `db/007.sql` | Parametreli `pg` sorguları ve sıralı SQL migrasyonları. Birleşik PK/FK kısıtları, kısmi unique indeksler ve PostgreSQL `BEFORE INSERT/UPDATE/DELETE` tetikleyicileri (`capacity`, `check_seats`, `freeze`). |
| Arka Plan İşçisi | `scripts/worker.mjs`, `scripts/mailer.mjs`, `scripts/tasks.mjs` | `FOR UPDATE SKIP LOCKED` ile eşzamanlı güvenli SMTP gönderimi, üstel geri çekilme (exponential backoff), süresi dolan davetlerde otomatik yedek terfi, eğitim/teslim/jüri hatırlatmaları. |
| İzole HTML5 Oyun Sunucusu | `scripts/player.mjs` | Ana uygulamadan ayrı alan adı/port (`localhost:3079`), `Sec-Fetch-Dest: iframe` zorunluluğu, sıkı CSP (`sandbox allow-scripts; default-src 'none'`), opak `null` origin ve çerez/oturum izolasyonu. |

### Harici Servis Kesintilerine Dayanıklılık
- **SMTP Kesintisi:** Kabul/başvuru/bildirim işlemleri aynı veritabanı transaction'ında `messages` kuyruğuna yazılır; SMTP hatasında ana iş kaydı korunur, `tries`/`last_error`/`retry` güncellenir ve organizatör manuel `retryMail` veya worker üstel tekrar denemesiyle teslim tamamlanır.
- **GitHub API Kesintisi:** `lib/github.ts` yalnız `github.com` alan adına izin verir (SSRF koruması), 2.5 sn zaman aşımı uygular ve 5xx/ağ kesintisinde `degraded: true` döndürerek başvuru/takım/teslim akışlarını asla engellemez.
- **OBS Entegrasyonu:** Şartname gereği OBS entegrasyonu varmış gibi varsayılmaz; BAÜN kurumsal e-posta alanı + 9–12 hane öğrenci no + zorunlu ≤10 MB PDF transkript ve organizatör manuel onay/ret kaydı (`verification_method = 'manual_evidence'`) kullanılır.

## 2. İlişkisel Veritabanı ER Diyagramı

```mermaid
erDiagram
    users ||--o{ tickets : "has sessions/tokens"
    users ||--o{ roles : "assigned in events"
    users ||--o{ applications : "applies"
    users ||--o{ files : "uploads"
    users ||--o{ reviews : "reviews"
    users ||--o{ lesson_staff : "teaches/assists"
    users ||--o{ rates : "hourly rate"
    users ||--o{ payments : "earns fee"
    users ||--o{ jury : "scores"
    users ||--o{ jury_assignments : "assigned game"
    users ||--o{ votes : "votes"
    users ||--o{ entries : "authors"
    users ||--o{ certificates : "receives"
    users ||--o{ messages : "receives"
    users ||--o{ audit : "performs"

    events ||--o{ theme_snapshots : "theme history"
    events ||--o{ roles : "scoped roles"
    events ||--o{ files : "event files"
    events ||--o{ teams : "has teams"
    events ||--o{ applications : "receives"
    events ||--o{ lessons : "schedules"
    events ||--o{ games : "hosts"
    events ||--o{ entries : "records"
    events ||--o{ certificates : "issues"
    events ||--o{ messages : "notifies"
    events ||--o{ audit : "traces"

    teams ||--o{ applications : "members"
    teams ||--o{ games : "submits versions"
    teams ||--o{ entries : "tasks/devlogs/mentor"
    files ||--o{ applications : "transcript PDF"
    files ||--o{ teams : "team logo"
    files ||--o{ games : "ZIP/HTML asset"

    applications ||--o{ reviews : "evaluated by"
    applications ||--o{ attendance : "attends"
    lessons ||--o{ lesson_staff : "multi staff"
    lessons ||--o{ attendance : "session attendance"
    lessons ||--o{ rates : "lesson tariffs"
    lessons ||--o{ payments : "approved fees"

    games ||--o{ jury : "jury scores"
    games ||--o{ jury_assignments : "assigned judges"
    games ||--o{ votes : "public votes"

    users {
        uuid id PK
        text email UK
        text name
        text pass
        boolean active
        boolean admin
        boolean disabled
        boolean anonymized
        boolean must_change_password
        text bio
    }
    events {
        uuid id PK
        text title UK
        int year
        text status
        int seats
        timestamptz opens
        timestamptz closes
        timestamptz starts
        timestamptz ends
        timestamptz results
        jsonb config
    }
    theme_snapshots {
        uuid id PK
        uuid e FK
        int version
        jsonb snapshot
        timestamptz created_at
    }
    applications {
        uuid e PK
        uuid uid PK
        jsonb info
        uuid transcript FK
        boolean verified
        text verification_status
        text verification_method
        text verification_note
        uuid verified_by FK
        timestamptz verified_at
        text state
        text reason
        timestamptz deadline
        uuid team FK
        timestamptz created
    }
    teams {
        uuid id PK
        uuid e FK
        text name
        text profile
        text repo
        uuid logo FK
    }
    lessons {
        uuid id PK
        uuid e FK
        text title
        timestamptz at
        int minutes
        uuid teacher FK
        uuid helper FK
        text location
        text description
        text material
        text qr
        timestamptz until_at
    }
    lesson_staff {
        uuid e PK
        uuid lesson PK
        uuid uid PK
        text role PK
    }
    payments {
        uuid id PK
        uuid e FK
        uuid lesson FK
        uuid uid FK
        numeric rate
        int minutes
        numeric amount
        boolean paid
        text status
        timestamptz paid_at
        text payment_note
        text note
    }
    games {
        uuid id PK
        uuid e FK
        uuid team FK
        uuid uid FK
        int version
        jsonb info
        uuid asset FK
        boolean final
        boolean public
        timestamptz created
    }
    certificates {
        uuid id PK
        uuid e FK
        uuid uid FK
        timestamptz issued
        boolean revoked
        jsonb details
    }
```

## 3. Veritabanı Bütünlük Kısıtları ve Tetikleyiciler

- **Mükerrer Kayıt Engelleri:** `applications(e,uid)`, `reviews(e,applicant,uid)`, `attendance(e,lesson,uid)`, `rates(e,lesson,uid)`, `jury(e,game,uid)`, `votes(e,uid)`, `lesson_staff(e,lesson,uid,role)`, `jury_assignments(e,game,uid)`, `games(team,version)`, `one_final` kısmi unique indeksi, `original_fee` kısmi unique indeksi, `liked` kısmi unique indeksi, `valid_cert` (etkinlik + kullanıcı + rol) kısmi unique indeksi, `one_reminder` ve `one_reminder_key`.
- **Kontenjan ve Eşzamanlılık (`capacity()` + `seats_check()`):** `events` satırını `FOR UPDATE` ile kilitleyerek hem toplam kontenjanı hem programcı/tasarımcı kategori kontenjanlarını eşzamanlı davet ve katılım onaylarında (SQLSTATE `23514`) garanti eder.
- **Değişmezlik (`freeze()`):** Onaylı `payments` (ödeme durumu geçişi hariç), onaylı `jury` puanları, kesinleşmiş `games` sürümleri ve tüm `audit` kayıtları güncelleme/silmeye karşı DB tetikleyicisiyle korunur.
