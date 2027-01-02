# BAUN GameJam

Balıkesir Üniversitesi Bilgisayar Mühendisliği İleri İnternet Programlama dönem projesi şartnamesine uygun olarak geliştirilmiş Türkçe kamp ve Game Jam yönetim platformu. Üç sentetik etkinlikle (başvurusu açık `Kış Jam`, yarışma aşamasında `Kampüs Jam`, arşivlenmiş `Bahar Jam`) yerel denemeye hazırdır.

![BAUN GameJam ana sayfası](reports/desktop.png)

[Telefon](reports/mobile.png) · [Organizatör](reports/organizer.png) · [Oyun](reports/game.png) · [Mimari ve ER Diyagramı](docs/ARCHITECTURE-AND-ER.md) · [Yetki Matrisi](docs/PERMISSION-MATRIX.md) · [Tehdit Analizi](docs/THREAT-MODEL.md) · [Sürüm Notları](docs/RELEASE-NOTES.md) · [148 Madde Matrisi](docs/stage3/REQUIREMENTS-MATRIX.md) · [Aşama 3 Raporu](docs/stage3/STAGE3-REPORT.md)

## Bu Windows bilgisayarında

Yerel kurulum kullanıcı profilindeki `.baun-tools` dizininde PostgreSQL ve pnpm kullanır. Proje klasöründe şu komutları çalıştırın.

```powershell
Set-Location "$HOME\Desktop\baun-gamejam"
$env:Path = "$HOME\.baun-tools\node_modules\.bin;" + $env:Path
node scripts/start-local.mjs
```

[Uygulamayı aç](http://127.0.0.1:3077). Yerel çalıştırıcı eksik süreçleri başlatır, mevcut hizmetlere dokunmaz. Terminali açık tutun. PostgreSQL yalnızca 127.0.0.1 üzerinde 55437 portunu kullanır. Yerel SMTP, iletileri `.local/mail` altına EML olarak kaydeder. Parolayı görmek için ayrı bir terminalde proje dizininden şu komutu kullanın.

```powershell
node --env-file=.env -p "process.env.DEMO_PASSWORD"
```

Tüm demo kullanıcılarında yalnızca bu kuruluma özgü ortak parola kullanılır. Bu değeri Git'e yüklemeyin.

| E-posta | Deneme yolu |
|---|---|
| ogrenci@ogr.balikesir.edu.test, ogrenci2@ogr.balikesir.edu.test | Kış Jam → BAÜN başvuru formu (zorunlu alanlar + ≤10 MB PDF transkript) |
| aday@example.test | BAÜN dışı alan adı reddi ve mentor/oylama akışı |
| org@example.test | Adaylar → manuel doğrulama → puan + özel not → gerekçeli davet |
| admin@example.test | Hesaplar (retention/anonimleştirme) ve etkinlik yönetimi |
| efe@example.test, ada@example.test | Kampüs Jam → Takım, görev, yaratıcı girdi, teslim ve ayrılma |
| egitmen@example.test | Kampüs Jam → Program, çoklu eğitmen, QR, materyal ve hakediş |
| asistan@example.test | Program → manuel yoklama ve bağımsız yardımcı ücreti |
| juri@example.test | Organizatör bir sürümü kesinleştirdikten sonra Jüri |
| cem@example.test, deniz@example.test, ece@example.test, can@example.test | Diğer takımlar ve katılımcı akışları |

Arşivde Bahar Jam → Oyun vitrini → Yörünge Sinyali ile tek dosyalık HTML5 oyununu açın. Oyun sunucusu yalnızca izin verilen çerçeveden gelen istekleri kabul eder. Yerel QR akışı aynı bilgisayarda bağlantıyla denenebilir. Başka bir cihaz için erişilebilir HTTPS kurulumu gerekir.

## Temiz yerel kurulum

Node 24 ve Docker Compose v2 gereklidir. Depoyu klonladıktan sonra kök dizinde çalıştırın. İlk komut yalnızca yeni bir ortam dosyası oluşturur. Mevcut dosyaya yazmaz.

```sh
node scripts/local.mjs
docker compose -f compose.yml -f compose.dev.yml up --build -d
docker compose -f compose.yml -f compose.dev.yml ps
```

Uygulama 127.0.0.1:3077, oyunlar localhost:3079, Mailpit 127.0.0.1:8025 üzerinden çalışır. ClamAV imzaları hazır olana kadar yüklemeler reddedilir. Veriler kalıcı PostgreSQL diskinde tutulur. Aynı portlarda çalışan yerel süreçlerle Compose'u beraber başlatmayın.

```sh
docker compose -f compose.yml -f compose.dev.yml down
```

### Node ve harici PostgreSQL ile geliştirme

Node 24, PostgreSQL 17, pnpm 10.34.10 ve Chrome kullanıldı. Windows dışındaki sistemlerde `pnpm exec playwright install --with-deps chromium` çalıştırın. Linux üzerinde dosya kabulü için çalışan clamd ve yapılandırılmış clamdscan gerekir.

```sh
npm install -g pnpm@10.34.10
pnpm install --frozen-lockfile
node scripts/local.mjs
# .env içindeki DATABASE_URL değerini boş yerel veritabanına göre ayarlayın.
pnpm db
pnpm check
pnpm lint
pnpm build
pnpm test
pnpm audit --prod
```

Testleri 3088 ve 3079 portları boşken çalıştırın. Test komutu geçici bir şema oluşturur. Yerel veritabanı rolü şema oluşturabilmelidir. Ardından üç ayrı terminalde `pnpm dev` veya `pnpm start`, `pnpm worker` ve `pnpm player` çalıştırın. Geliştirme sunucusu ile üretim derlemesini aynı anda çalıştırmayın.

## Mimari ve güvenlik

- Next.js App Router ve TypeScript strict kullanılıyor. HTTP işlemleri `app/api`, erişim ve iş kuralları `lib`, ortak hesaplamalar `packages/domain` altında. [OpenAPI](http://127.0.0.1:3077/api/openapi) istek alanlarını listeler.
- Ayrı NestJS katmanı eklenmedi. Tek uygulamanın oturum, yetki ve işlem sınırlarını Next.js Route Handlers içinde tutmak seçildi. Prisma yerine parametreli pg sorguları ve sıralı SQL migrasyonları kullanıldı. Birleşik foreign key, kısmi unique index ve PostgreSQL tetikleyicileri doğrudan şemada görülebilir.
- Kimlik doğrulama uygulama içinde. Node scrypt, rastgele tuz, özetlenmiş 12 saatlik oturum, tek kullanımlık aktivasyon ve sıfırlama, HttpOnly ve SameSite cookie, HTTPS ortamında Secure, Origin ve özel başlık kontrolü uygulanır. Yetki, etkinlik ve kaynak ilişkileri sunucuda denetlenir. Uygulama seviyesinde bağımsız güvenlik incelemesi yapılmadı.
- PostgreSQL kuyruğunda satır kilidi ve SKIP LOCKED ile SMTP gönderimi, gecikmeli yeniden deneme, davet süresi ve eğitim hatırlatmaları var. Altı başarısız denemeden sonra operatör incelemesi gerekir. İleti sunucuya ulaşıp işlem geri alınırsa tekrar gönderim olabilir.
- Transkript PDF belgeleri 10 MB (`10485760` byte), HTML5 oyunları 5 MB, genel görsel/ZIP dosyaları 15 MB ile sınırlıdır; kullanıcı başına 50 MB ve etkinlik başına 500 MB depolama kotası uygulanır. Geçici karantina, ZIP path traversal/bomba kontrolü ve fail-closed Defender/clamdscan taraması sonrası depolanır. ZIP yalnızca indirilir. HTML oyunları ayrı bir alan adı, CSP ve sandbox ile çalışır. Geliştirmede ikili veriler PostgreSQL'de saklanır. S3 için özel kova, BUCKET, S3_ENDPOINT, AWS_REGION ve AWS kimlik bilgilerini ortamdan sağlayın. Herkese açık kova kullanmayın.
- Görsel token'lar `app/globals.css`, etkinlik rengi, yazı tipi, düzeni ve dinamik logo/kapak/arka plan varlıkları yönetim ekranından ayarlanır ve `theme_snapshots` tablosunda tarihsel olarak korunur. Dinamik form soruları virgülle (opsiyonel için `?` veya `|optional`), ölçütler `Oynanış:60,Sanat:40` biçiminde girilir. Onaylı puanlar ortalanır; eşitlikte oy sayısı, ardından teslim zamanı ve kayıt kimliği kullanılır.
- BAÜN öğrencilik doğrulaması yalnız `@ogr.balikesir.edu.tr` / `@balikesir.edu.tr` (yerel `DEMO=1` modunda sentetik `@ogr.balikesir.edu.test`) alan adlarını, 9–12 haneli öğrenci numarasını ve zorunlu PDF transkripti kabul eder; OBS entegrasyonu varmış gibi varsayılmaz, tüm onay/ret kararları organizatör manuel doğrulaması olarak kaydedilir.
- Teknik dokümantasyon: [Mimari ve ER Diyagramı](docs/ARCHITECTURE-AND-ER.md), [Rol ve Yetki Matrisi](docs/PERMISSION-MATRIX.md), [Tehdit Analizi](docs/THREAT-MODEL.md), [Sürüm Notları](docs/RELEASE-NOTES.md).

## Üretim dağıtımı

Yalnızca yetkili sunucuda ve ayrı, boş üretim veritabanıyla çalıştırın. Demo diskini yeniden kullanmayın. `.env.example` üzerinden DEMO=0, MAIL_LOCAL=0, rastgele onaltılık POSTGRES_PASSWORD, HTTPS APP_ORIGIN ve GAME_ORIGIN belirleyin. İki farklı alan adı kullanın. Kapsayıcılar arasındaki bağlantıyı Compose kurar. Geçerli SMTP_URL ve MAIL_FROM, ilk kurulum için ADMIN_EMAIL ve en az 16 karakterli ADMIN_PASSWORD gereklidir. Demo parolasını tanımlamayın. İlk yönetici oluşturulduktan sonra başlangıç bilgilerini kaldırın. DNS ve güvenlik duvarı ayarlarını doğrulayın. Alan adını değiştirirseniz CSP için tekrar derleyin.

```sh
docker compose -f compose.yml -f compose.prod.yml config -q
docker compose -f compose.yml -f compose.prod.yml up --build -d
docker compose -f compose.yml -f compose.prod.yml ps
```

Caddy 80 ve 443 üzerinden sertifikaları yönetir. Web, oyun, tarayıcı hizmeti ve veritabanı doğrudan dışarı açılmaz. Sağlık kontrolü `GET /api/health` veritabanı bağlantısı kullanır. SMTP, tarama, kova ve disk kullanımını ayrıca izleyin. Sırlar için erişim kısıtlı ortam dosyası veya sunucunun gizli bilgi yöneticisini kullanın.

### Yedekleme ve geri yükleme

Aşağıdaki örnekte geri yükleme yeni bir veritabanına yapılır. Üretimle aynı Compose proje adını ve ortam dosyasını kullanın. Yedekler kişisel veri içerir. Şifreleyip sunucu dışında saklayın. S3 kullanılıyorsa nesne sürümlerini de yedekleyin.

```sh
docker compose exec -T db pg_dump -U jam -Fc -f /tmp/baun.dump jam
docker compose cp db:/tmp/baun.dump ./baun.dump
docker compose cp ./baun.dump db:/tmp/restore.dump
docker compose exec -T db createdb -U jam restored
docker compose exec -T db pg_restore -U jam --exit-on-error -d restored /tmp/restore.dump
docker compose exec -T db psql -U jam -d restored -c "select count(*) from events"
```

Kayıtları ve nesneleri kontrol ettikten sonra planlı bakımda bağlantı ayarlarını geri yüklenen veritabanına yönlendirin. Geçersiz oturumları ve bekleyen e-postaları kontrol edin.
