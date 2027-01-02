# BAÜN GameJam Aşama 3 — 148 Atomik Gereksinim ve 24 Kabul Matrisi

- **Başlangıç commit:** 990353f4efccacf5ff710321354a8211a04f2b6
- **Çalışma dalı:** dev/stage3-neon-compliance-20270102
- **Başlangıç puan tahmini:** 55/88 (yayın 2 ve savunma 10 hariç)
- **Başlangıç 148 dağılımı:** Tamamlandı 9 | Kısmi 118 | Eksik 9 | Hatalı 11 | Doğrulanamadı 1
- **Başlangıç 24 kabul dağılımı:** Tamamlandı 14 | Kısmi 7 | Eksik 1 | Hatalı 2 | Doğrulanamadı 0

## 1. 148 Atomik Gereksinim Matrisi

| Unique ID | Şartname ID | Grup | Atomik Gereksinim | Aşama 2 Durum | Aşama 3 Durum | Kanıt / Commit / Test | Rubrik |
|---|---|---|---|---|---|---|---|
| R001 | 01.a | G1 | Sistem yöneticisi hesabı ve hesap etkinleştirme/pasifleştirme | Kısmi | Tamamlandı | G1: access before/after audit + self disable audit; tests/group1-compliance.spec.ts G1-04 | F kullanıcı |
| R002 | 01.b | G1 | Organizatör, eğitmen, yardımcı, jüri ve mentor rolleri | Kısmi | Tamamlandı | G1: 8 rol effectiveRoles ile /api/state ve Panelim arayüzünde; G1-02 | F kullanıcı, G rol |
| R003 | 01.c | G1 | Tek kişide birden çok rol | Tamamlandı | Tamamlandı | G1: Çoklu rol (Organizatör+Eğitmen) gerçek DB/API testi G1-04 | F kullanıcı |
| R004 | 01.d | G1 | Etkinliğe kapsamlı yetki ve birden çok organizatör | Kısmi | Tamamlandı | G1: Etkinlik bazlı çoklu organizatör + çapraz etkinlik 403 izolasyonu G1-04 | F kullanıcı, G rol |
| R005 | 01.e | G1 | Profil güncelleme ve parola değiştirme/sıfırlama | Kısmi | Tamamlandı | G1: Profil + POST /api/password (oturum rotasyonu) + tek kullanımlık reset; G1-03 | F kullanıcı |
| R006 | 01.f | G1 | Hesap açma, etkinleştirme ve oturum iptali | Kısmi | Tamamlandı | G4: logoutAll, hesap aktivasyon/iptal ve gerçek loopback SMTP hata/tekrar deneme kanıtı; G1-03 + G4-01 | F kullanıcı, G kimlik |
| R007 | 02.a | G5 | Etkinlik oluşturma, taslak/yayın/arşiv ve aynı yıl birden fazla etkinlik | Kısmi | Tamamlandı | G5: events.year sütunu + aynı yılda birden çok etkinlik (2028-A/2028-B), Taslak/Yayında/Arşiv; G5-01 | F etkinlik |
| R008 | 02.b | G5 | Önceki ayarları kopyalama | Tamamlandı | Tamamlandı | G5: Önceki ayarlardan kopyalama (copy) + yıl artırımı; flows + G5-01 | F etkinlik |
| R009 | 02.c | G5 | Etkinlik başlık, yıl, açıklama, yer, iletişim ve kuralları | Kısmi | Tamamlandı | G5: Başlık, yıl, açıklama, konum, iletişim (contact), kurallar (rules) ve tarihler; G5-01 | F etkinlik |
| R010 | 02.d | G5 | Başvuru, eğitim, yarışma ve sonuç aşaması/tarihleri | Kısmi | Tamamlandı | G5: Başvuru/eğitim/yarışma/sonuç aşamaları ve süre/teslim kontrolleri; API 15 + G5-02 | F etkinlik |
| R011 | 02.e | G3 | Programcı/tasarımcı kontenjanı, takvim ve görünürlük ayarları | Eksik | Tamamlandı | G3: Programcı/tasarımcı kontenjanları (DB capacity trigger), takım ayarları ve görünürlük ayarları; G3-01 | F etkinlik |
| R012 | 02.f | G5 | Etkinliğe özgü logo, kapak, arka plan, renk, font ve ana sayfa düzeni | Eksik | Tamamlandı | G5: Etkinliğe özel logoFile, coverFile, backgroundFile, color/secondaryColor, fontFamily ve layout; G5-01 | F etkinlik/tema, UI |
| R013 | 02.g | G5 | Sponsor, eğitmen/organizatör gösterimi, SSS, geri sayım ve yayın önizlemesi | Kısmi | Tamamlandı | G5: Sponsor (logo+link), eğitmen/organizatör/jüri gösterimi, SSS (faq), geri sayım ve önizleme; G5-01 + app/page.tsx | F etkinlik |
| R014 | 02.h | G5 | Eski etkinlik tema/ayarlarının yeni etkinlikten etkilenmemesi | Tamamlandı | Tamamlandı | G5: theme_snapshots tablosu ve arşiv tema değişmezliği; G5-01 (ACC-20) | F etkinlik, Test iş kuralı |
| R015 | 03.a | G2 | Zorunlu ad-soyad, öğrenci numarası ve iletişim telefonu | Hatalı | Tamamlandı | G2: Zorunlu ad-soyad, 9-12 hane öğrenci no, telefon doğrulaması; G2-01 + unit | F başvuru |
| R016 | 03.b | G2 | Fakülte/yüksekokul, bölüm, sınıf, GNO ve kategori | Hatalı | Tamamlandı | G2: Zorunlu fakülte/yüksekokul, bölüm, sınıf, GNO (0-4), Programcı/Tasarımcı kategori; G2-01 | F başvuru |
| R017 | 03.c | G2 | Transkript PDF, en fazla 10 MB | Hatalı | Tamamlandı | G2: Zorunlu PDF transkript ve 10 MB (10485760 B) sınır: 10 MiB+1 geçerli PDF HTTP 413; G2-01 | F başvuru, G dosya |
| R018 | 03.d | G2 | GitHub, portfolyo, deneyim/teknoloji ve motivasyon alanları | Kısmi | Tamamlandı | G2: İsteğe bağlı GitHub, portfolyo, deneyim, teknolojiler, motivasyon alanları; G2-01 | F başvuru |
| R019 | 03.e | G1 | Yalnız BAÜN öğrencisi olma ve üniversite e-postası doğrulama | Hatalı | Kısmi | P0 düzeltme: BAÜN domain allowlist, 9-12 hane öğrenci no, zorunlu ≤10 MB PDF transkript, db/008.sql legacy_review_required (gerçek kayıt kaybı yok), admitAccount sahte doğrulama engeli, updateApplication kimlik/öğrenci no değişiminde re_review_required (OBS yok); G1-01 + P0-01/02/03. Gerçek @ogr.balikesir.edu.tr posta kutusu/saha doğrulaması canlı üretim SMTP erişimi gerektirir | F başvuru, G kimlik |
| R020 | 03.f | G2 | OBS yok varsayımı ve fakülte/bölüm listeleri | Kısmi | Tamamlandı | G2: OBS yok varsayımı + yönetilebilir BAÜN fakülte/bölüm kataloğu (config.faculties); G2-01 | F başvuru, A yapılandırma |
| R021 | 03.g | G2 | Dinamik alan/zorunluluk ayarı | Kısmi | Tamamlandı | G2: parseQuestionDefs ile dinamik soru tipi ve zorunlu/opsiyonel ayarları; unit + G2-01 | F başvuru, A yapılandırma |
| R022 | 03.h | G2 | Mükerrer başvuru engeli | Tamamlandı | Tamamlandı | G2: DB PK (e,uid) + eşzamanlı POST 200/409; API 04 | F başvuru, A bütünlük |
| R023 | 03.i | G2 | Süre içinde başvuru güncelleme ve sonuç takibi | Kısmi | Tamamlandı | P0 düzeltme: Süre içinde güncelleme; transkript veya kimlik/öğrenci no değişiminde doğrulama re_review_required ile düşer, davet/kabul durumunda 409 engeli; G2-01 + P0-03 | F başvuru |
| R024 | 03.j | G2 | Başvuru alındı e-postası | Kısmi | Tamamlandı | G4: Başvuru/kabul e-postası kuyruğu ve gerçek loopback SMTP teslim/tekrar deneme; G4-01 | F başvuru/bildirim |
| R025 | 04.a | G2 | Filtreleme ve transkript inceleme | Kısmi | Tamamlandı | G2: Sunucu tarafı aday filtreleme (appCategory/appGrade/appFaculty/appState/appSearch) + transkript erişimi; G2-02 | F seçim, Test/perf |
| R026 | 04.b | G6 | GitHub API ve portfolyo değerlendirme | Eksik | Tamamlandı | G6: lib/github.ts + POST /api/githubInspect (SSRF engelli, 2.5sn timeout, çevrimdışı/kesintide zarif düşüş); G6-01 | F seçim |
| R027 | 04.c | G2 | Organizatörlerin bağımsız puanı ve özel notları | Kısmi | Tamamlandı | G2: reviews.note ile organizatör bağımsız puanı ve gizli özel notları (adaylardan izole); G2-02 | F seçim |
| R028 | 04.d | G2 | Dinamik kriter ve ağırlık | Kısmi | Tamamlandı | G2: Dinamik ölçüt/ağırlık ve ağırlıklı puanlama; API 05 + unit | F seçim, A yapılandırma |
| R029 | 04.e | G2 | 2. ve 3. sınıf önceliği | Eksik | Tamamlandı | G2: 2. ve 3. sınıf yapılandırılabilir öncelik puanı (priorityBonusGrade) ve sıralama; G2-02 | F seçim |
| R030 | 04.f | G2 | Önceki yıllarda ret tespiti ve önceliği | Kısmi | Tamamlandı | G2: Önceki yıl ret tespiti + yapılandırılabilir öncelik puanı (priorityBonusRejected) ve sıralama; G2-02 (ACC-03) | F seçim |
| R031 | 04.g | G2 | Puan sıralama, asil/yedek listesi, gerekçeli manuel karar | Kısmi | Tamamlandı | G2: Öncelik puanlı sıralama, önerilen Asil/Yedek ve gerekçeli manuel karar; G2-02 + API 06/08 | F seçim/kabul |
| R032 | 04.h | G2 | Dışa aktarma | Kısmi | Tamamlandı | G2: Adaylar ekranında filtrelenmiş aday CSV ve Excel dışa aktarımı; app/page.tsx | F seçim, F rapor |
| R033 | 05.a | G4 | Kabulde otomatik hesap açma ve kabul e-postası | Kısmi | Tamamlandı | P0 düzeltme: admitAccount bekleyen hesap+tek kullanımlık davet oluşturur; kanıtlı manuel doğrulama olmadan doğrulanmış öğrenci/katılımcı yetkisi vermez, mevcut gerçek kanıtı korur; G4-02 + P0-02 | F kabul |
| R034 | 05.b | G4 | Tek kullanımlık geçici parola veya süreli aktivasyon | Kısmi | Tamamlandı | G4: Tek kullanımlık süreli admit aktivasyon bağlantısı + must_change_password zorunlu parola değişimi; G4-02 (ACC-05) | F kabul, G kimlik |
| R035 | 05.c | G4 | Katılım onayı/ret, son tarih ve süresi dolmuş davet | Kısmi | Tamamlandı | G4: accept/decline katılım onayı/reddi, son tarih ve süresi dolan davetler; API 07/08 + G4-02 | F kabul |
| R036 | 05.d | G4 | Boş kontenjan için yedek daveti | Kısmi | Tamamlandı | G4: Süre dolumunda (schedule) ve redde (decline) otomatik sıradaki doğrulanmış yedek daveti; API 08 + G4-02 | F kabul |
| R037 | 05.e | G4 | E-posta durum izleme ve başarısız gönderi tekrar denemesi | Kısmi | Tamamlandı | G4: mailQueue UI, last_error, POST /api/retryMail ve gerçek loopback SMTP 450 hata+retry testi; G4-01 (ACC-04) | F kabul/bildirim |
| R038 | 06.a | G4 | Eğitim gün/saat/yer, başlık/açıklama ve süre | Kısmi | Tamamlandı | G4: Ders gün/saat/süre, location ve description alanları; G4-03 | F eğitim |
| R039 | 06.b | G4 | Birden fazla eğitmen ve yardımcı atama | Hatalı | Tamamlandı | G4: lesson_staff çoklu eğitmen ve yardımcı eğitmen tablosu + assignLessonStaff; G4-03 | F eğitim |
| R040 | 06.c | G4 | Takvim ve program değişikliği bildirimi | Kısmi | Tamamlandı | G4: Program değişikliği bildirimi (reschedule), 1 saat eğitim hatırlatması; API + tasks.mjs | F eğitim/bildirim |
| R041 | 06.d | G4 | Not/sunum/PDF/kod/video/link paylaşımı | Kısmi | Tamamlandı | G4: POST /api/material ile ders başına çoklu Not/Sunum/PDF/Kaynak Kodu/Video/Bağlantı paylaşımı; G4-03 | F eğitim/dosya |
| R042 | 06.e | G4 | Katılımcı erişimi, soru-cevap | Kısmi | Tamamlandı | G4: Katılımcı materyal erişimi, soru-cevap parent bağı ve çoklu eğitmen yanıt yetkisi; G4-03 | F eğitim |
| R043 | 06.f | G4 | Eğitim değerlendirmeleri | Kısmi | Tamamlandı | G4: Ders başına tekil/güncellenebilir katılımcı değerlendirmesi (1-5); lib/actions.ts | F eğitim |
| R044 | 07.a | G4 | Eğitmen/yardımcı için kişi ve ders bazlı ayrı ücret | Kısmi | Tamamlandı | G4: lesson_staff destekli kişi ve ders bazlı bağımsız eğitmen/yardımcı ücret tarifesi; G4-03 | F eğitim/ücret |
| R045 | 07.b | G4 | Planlanan ve gerçekleşen ders süresini kaydetme | Kısmi | Tamamlandı | G4: Planlanan süre + eğitmen POST /api/declareDuration gerçekleşen süre beyanı; G4-03 | F ücret |
| R046 | 07.c | G4 | Organizator onayı ile gerçekleşen dakika üzerinden otomatik hesap | Kısmi | Tamamlandı | G4: Organizatör onayı ile onaylanan dakika üzerinden otomatik generated amount hesabı; G4-03 | F ücret |
| R047 | 07.d | G4 | Kişi/etkinlik toplam süre, hakediş ve ödeme durumları | Kısmi | Tamamlandı | G4: feeSummary kişi toplam süre/hakediş, etkinlik toplam maliyeti ve Bekliyor/Onaylandı/Ödendi durumları; G4-03 | F ücret/rapor |
| R048 | 07.e | G4 | Ödeme tarihi/açıklaması ve tarife değişince eski onayın korunması | Kısmi | Tamamlandı | G4: paid_at, payment_note ve freeze() trigger ile geçmiş onaylı hakediş koruması (23514); G4-03 (ACC-16) | F ücret, A bütünlük |
| R049 | 07.f | G4 | Düzeltme geçmişi ve denetim kaydı | Hatalı | Tamamlandı | G4: Düzeltme kaydı ve audit.details içinde minutes, rate, note, reason, isCorrection, lesson; G4-03 (ACC-17) | F ücret, G audit |
| R050 | 07.g | G4 | Eğitmen sadece kendi hakedişini, organizatör raporu/dışa aktarımı | Kısmi | Tamamlandı | G4: Eğitmen/yardımcı yalnızca kendi rate/payment/feeSummary kaydını görür; G4-03 (ACC-18) | G rol-kaynak, F rapor |
| R051 | 08.a | G4 | Oturum bazlı manuel yoklama | Tamamlandı | Tamamlandı | G4: Oturum bazlı manuel yoklama (çoklu eğitmen/yardımcı destekli) ve geçmiş; API 10 | F yoklama |
| R052 | 08.b | G4 | Süreli QR, geç katılım ve mükerrer engeli | Kısmi | Tamamlandı | G4: Süreli QR (expired 403), mükerrer engeli (409) ve yapılandırılabilir geç katılım eşiği (lateMinutes); API 09 | F yoklama |
| R053 | 08.c | G4 | Mazeretli/mazeretsiz devamsızlık ve devam eşiği | Kısmi | Tamamlandı | G4: Mazeretli/mazeretsiz devamsızlık, attendanceReport eşik takibi ve eşik altı otomatik bildirim; lib/read.ts | F yoklama |
| R054 | 08.d | G4 | Öğrencinin kendi devamı ve değişiklik geçmişi | Kısmi | Tamamlandı | G4: Öğrencinin kendi devam oranı ve attendanceHistory değişiklik geçmişi; lib/read.ts | F yoklama |
| R055 | 09.a | G3 | İki kavram, iki renk, bir cümle ve alan türü ayarı | Hatalı | Tamamlandı | G3: 2 kavram + 2 renk (hex renk seçici) + 1 cümle ve yapılandırılabilir alan türleri; unit + G3-04 | F yaratıcı, UI |
| R056 | 09.b | G3 | Son tarihe kadar güncelleme ve eksik girdi takibi | Eksik | Tamamlandı | G3: Son tarihe kadar upsert güncelleme, creativeDeadline 409 ve eksik girdi takibi (missingCreative); G3-04 | F yaratıcı |
| R057 | 09.c | G3 | Takım öncesi gizlilik, takım sonrası yalnız kendi takımı | Hatalı | Tamamlandı | G3: Takım öncesi yalnız sahibi, takım sonrası yalnız kendi takımı (başka takım izole); API 13 + G3-04 | F yaratıcı, G kaynak |
| R058 | 10.a | G3 | Takım adedi, büyüklük ve programcı/tasarımcı dağılımı yapılandırması | Hatalı | Tamamlandı | G3: Yapılandırılabilir takım boyutu/adedi ve programcı/tasarımcı dağılımı; yetersiz tasarımcıda 409 ret; G3-02 (ACC-10) | F takım |
| R059 | 10.b | G3 | Dengeli rastgele atama ve önizleme | Kısmi | Tamamlandı | G3: distributeBalanced ile kategori dengeli rastgele atama ve önizleme (2P+1D); unit + G3-02 | F takım |
| R060 | 10.c | G3 | Yeniden oluşturma, gerekçeli manuel değişiklik ve geçmiş | Eksik | Tamamlandı | G3: reallocate yeniden oluşturma, gerekçeli manuel move ve team_history kayıtları; G3-02 | F takım |
| R061 | 10.d | G3 | Katılımcı ayrılınca yeniden düzenleme | Eksik | Tamamlandı | G3: POST /api/withdraw ve disable/access ile ayrılma, takım yetkisi iptali ve yeniden düzenleme; G3-03 (ACC-12) | F takım |
| R062 | 10.e | G3 | Takım adı, logo, profil, üye listesi, özel alan | Kısmi | Tamamlandı | G3: Takım adı, logo (PNG/JPEG), profil, üye listesi, repo ve özel çalışma alanı; G3-03 | F takım |
| R063 | 11.a | G5 | Temanın belirtilen zamanda açıklanması ve erken erişim engeli | Kısmi | Tamamlandı | G5: Tema starts öncesi anonim/katılımcı/jüri/eğitmen tüm rollerden gizlenir, starts sonrası açılır; G5-02 (ACC-11) | F Jam, G kaynak |
| R064 | 11.b | G5 | Yarışma kuralları, geri sayım ve uzatma | Kısmi | Tamamlandı | G5: Yarışma kuralları (rules), geri sayım ve süre uzatma bildirimi; G5-01 + lib/actions.ts | F Jam |
| R065 | 11.c | G5 | Görev paylaşımı ve Devlog | Kısmi | Tamamlandı | G5: Görev atama (assignee), Kanban durum geçişi, Devlog ve mentor destek talebi; API 14 + lib/actions.ts | F Jam |
| R066 | 11.d | G6 | GitHub depo bağlantısı ve destek talepleri | Kısmi | Tamamlandı | G6: Takım GitHub repo doğrulaması ve kesintide kesintisiz akış + mentor destek; G6-01 | F Jam |
| R067 | 11.e | G5 | Organizator geliştirme/teslim durumlarını izlemesi | Kısmi | Tamamlandı | G5: Organizatör teamProgress geliştirme ve teslim izleme paneli; G5-02 | F Jam |
| R068 | 12.a | G5 | Oyun adı, açıklama, tür, motor, teknoloji ve medya | Kısmi | Tamamlandı | G5: Oyun adı, açıklama, genre (tür), motor, teknolojiler, kapak/coverFile, ekran görüntüleri, video; G5-02 | F Jam/teslim |
| R069 | 12.b | G5 | Oyun dosyası/indirme bağlantısı, talimatlar ve ekip görevleri | Kısmi | Tamamlandı | G5: ZIP/HTML dosya, downloadUrl, oynanış talimatları (instructions) ve ekip üyeleri/görevleri snapshot; G5-02 | F Jam/teslim |
| R070 | 12.c | G5 | Sürümlü teslimler ve tarih/sürüm geçmişi | Kısmi | Tamamlandı | G5: Team row lock (FOR UPDATE) ile eşzamanlı sürümlü teslim v1/v2 çakışmasız; G5-02 | F Jam, A concurrency |
| R071 | 12.d | G5 | Jüri sürümünü sabitleme ve deadline sonrası değişikliği engelleme | Kısmi | Tamamlandı | G5: Jüri final sürümü sabitleme (freeze trigger) ve son tarih sonrası 409 engeli; API 15/16 + G5-02 (ACC-13) | F Jam, A bütünlük |
| R072 | 12.e | G5 | Organizator onayı, kalıcı oyun sayfası ve güvenli HTML5 oynatma | Kısmi | Tamamlandı | G5: Organizatör yayın onayı, kalıcı oyun sayfası ve izole HTML5 iframe (origin null); browser 29 (ACC-23) | F Jam, G dosya |
| R073 | 13.a | G5 | Etkinlik bazlı jüri ataması | Kısmi | Tamamlandı | G5: Etkinlik rolü + opsiyonel oyun bazlı jury_assignments ataması; G5-03 | F jüri |
| R074 | 13.b | G5 | Dinamik kriter, puan aralığı/ağırlık ve bağımsız taslak | Kısmi | Tamamlandı | G5: Dinamik kriter/ağırlık doğrulaması (0/negatif/boş ad HTTP 400) ve bağımsız taslak; API 17 + G5-03 (ACC-15) | F jüri |
| R075 | 13.c | G5 | Yazılı geri bildirim ve eksik değerlendirme takibi | Kısmi | Tamamlandı | G5: Yazılı geri bildirim ve juryProgress eksik değerlendirme takibi; G5-03 | F jüri |
| R076 | 13.d | G5 | Onaylı puan koruması, nihai puan ve eşitlik | Kısmi | Tamamlandı | G5: Onaylı puan freeze koruması, çapraz jüri 403/izolasyon, nihai puan ve deterministik eşitlik sırası; API 17 + G5-03 (ACC-14) | F jüri, A bütünlük |
| R077 | 13.e | G5 | Çoklu ödül, planlı sonuç ve halk oylaması | Kısmi | Tamamlandı | G5: Çoklu ödül, planlı sonuç zamanı, kendi takımına oy 403 engeli ve eşzamanlı halk oylaması [200,409]; G5-03 (ACC-24) | F jüri |
| R078 | 14.a | G4 | Etkinlik/rol bazlı, zamanlanmış duyuru | Kısmi | Tamamlandı | G4: Etkinlik ve rol bazlı, due ile zamanlanmış duyurular; API 19 | F bildirim |
| R079 | 14.b | G4 | Uygulama içi/e-posta, okunma ve şablon yönetimi | Kısmi | Tamamlandı | G4: Uygulama içi/e-posta bildirimleri, okunma durumu, mailQueue hata/retry görünümü; API 19 + G4-01 | F bildirim |
| R080 | 14.c | G4 | Başvuru, kabul, ders, teslim ve jüri hatırlatmaları | Kısmi | Tamamlandı | G4: Başvuru, kabul, eğitim (1s), oyun teslimi (6s) ve jüri değerlendirme (24s) hatırlatmaları; G4-04 | F bildirim |
| R081 | 15.a | G7 | Fotoğraf/video paylaşımı, açıklama ve albüm | Kısmi | Tamamlandı | G7: Fotoğraf yükleme, harici video bağlantısı, açıklama ve albüm alanı; API 20 + app/page.tsx | F sosyal |
| R082 | 15.b | G7 | Beğeni, yorum, kişi/takım etiketi ve uygunsuz içerik bildirimi | Kısmi | Tamamlandı | G7: Beğeni, yorum, kişi (taggedUser) / takım (taggedTeam) etiketleme ve şikâyet bildirimi; API 20 + app/page.tsx | F sosyal |
| R083 | 15.c | G7 | Moderasyon ve görünürlük izni | Kısmi | Tamamlandı | G7: Herkes/Katılımcılar görünürlük izni ve organizatör moderasyon/gizleme; API 20 | F sosyal, G kaynak |
| R084 | 15.d | G7 | Etkinlik/tarih filtreli albüm ve canlı büyük ekran | Eksik | Tamamlandı | G7: Albüm ve tarih filtreleri + Büyük ekran canlı paylaşım duvarı (liveWall, 10sn yenileme); G7-02 | F sosyal/UI |
| R085 | 15.e | G7 | Görsel optimizasyonu | Kısmi | Tamamlandı | G7: sharp 1920px boyutlandırma, EXIF döndürme ve optimize JPEG/PNG kodlama + Next Image; lib/files.ts | F sosyal/Test |
| R086 | 16.a | G4 | Katılımcı/eğitmen/yardımcı/jüri/ödül belgeleri | Hatalı | Tamamlandı | G4: Katılımcı, Eğitmen, Yardımcı, Jüri ve Ödül belgeleri (rol bazlı unique index); G4-04 | F belge |
| R087 | 16.b | G4 | Etkinlik şablonu ve PDF üretimi | Kısmi | Tamamlandı | G4: Etkinlik vurgu rengi, rol şablonu ve gömülü QR doğrulamalı PDF üretimi; G4-04 | F belge |
| R088 | 16.c | G4 | Devam/katılım koşuluna göre otomatik tanımlama | Kısmi | Tamamlandı | G4: POST /api/issueEligible ile devam/rol koşulunu sağlayanlara otomatik toplu belge tanımlama; G4-04 | F belge |
| R089 | 16.d | G1 | Benzersiz doğrulama, iptal ve geçmiş belge | Kısmi | Tamamlandı | G4: UUID+QR doğrulama, anonim maskeleme, iptal (revoked=true/PDF 403) ve geçmiş belgeler; G1-02 + G4-04 (ACC-22) | F belge, G veri |
| R090 | 17.a | G5 | Sponsor adı/logo/link/kategori/nakdi/ayni destek | Kısmi | Tamamlandı | G5: Sponsor adı, logo dosyası, web bağlantısı (url), Nakdi/Ayni kategori ve destek tutarı; G5-03 | F bütçe |
| R091 | 17.b | G5 | Bütçe, gelir/gider ve harcama kategorileri | Kısmi | Tamamlandı | G5: Bütçe, gelir/gider ve harcama kategorileri; API 22 + Organizasyon paneli | F bütçe/rapor |
| R092 | 17.c | G5 | Eğitmen maliyetlerini bütçeye yansıtma | Kısmi | Tamamlandı | G5: Eğitmen hakediş maliyetlerinin etkinlik bakiye ve bütçesine yansıtılması; lib/read.ts + app/page.tsx | F bütçe |
| R093 | 17.d | G5 | Envanter, takım/alan tahsisi ve ikram | Kısmi | Tamamlandı | G5: Ekipman adet (quantity), envanter kodu (inventoryCode), çalışma alanı (workspace) ve takım tahsisi; G5-03 | F bütçe |
| R094 | 17.e | G5 | Organizator iş dağılımı/durum ve maliyet raporu | Kısmi | Tamamlandı | G5: Organizatör görev dağılımı ve POST /api/dutyStatus durum takibi + maliyet raporu; G5-03 | F bütçe |
| R095 | 18.a | G5 | Tamamlanan etkinlik için kalıcı ve kendi temalı arşiv | Kısmi | Tamamlandı | G5: Arşiv etkinliği kendi dinamik logo/kapak/font/renk ve theme_snapshots verisini korur; G5-01 | F arşiv |
| R096 | 18.b | G5 | Katılımcı/takım/rol/sponsor/eğitim/tema/oyun/kazanan geçmişi | Kısmi | Tamamlandı | G5: Arşivde katılımcı/takım/rol/sponsor/eğitim/tema/oyun/kazanan geçmişi; browser 25 + G5-01 | F arşiv |
| R097 | 18.c | G5 | Yıllara göre arama/filtre | Kısmi | Tamamlandı | G5: Etkinlikler ve Arşiv ekranında yıl filtresi (events.year) + arama; app/page.tsx + G5-01 | F arşiv |
| R098 | 18.d | G5 | Yeni etkinlik eski kayıtları değiştirmemeli | Tamamlandı | Tamamlandı | G5: Yeni/kopya etkinlik eski arşiv kayıt ve temasını değiştirmez; G5-01 (ACC-20) | F arşiv, A bütünlük |
| R099 | 18.e | G1 | Gizli/kişisel veri genel arşivde yayınlanmamalı | Kısmi | Tamamlandı | G1: Anonim /api/verify maskeleme, /api/state roles UID ve anonim lesson UID gizleme; G1-02 | G kişisel veri |
| R100 | 19.a | G5 | Başvuru/kabul-ret/fakülte-bölüm-sınıf/kategori raporu | Kısmi | Tamamlandı | G5: analytics fakülte/bölüm/sınıf/kategori/durum kırılımları; G5-03 | F rapor |
| R101 | 19.b | G5 | Tekrar başvuru, devam ve eğitim saati | Kısmi | Tamamlandı | G5: Tekrar başvuru sayısı, ortalama devam oranı ve toplam eğitim saati (trainingHours); G5-03 | F rapor |
| R102 | 19.c | G5 | Hakediş, takım teslimi, jüri ilerlemesi, sonuç ve bütçe | Kısmi | Tamamlandı | G5: Hakediş, teamProgress teslim izleme, juryProgress, sonuç ve bütçe raporları; G5-02 + G5-03 | F rapor |
| R103 | 19.d | G5 | Grafik, tablo, filtre ve CSV/Excel/PDF | Kısmi | Tamamlandı | G5: Grafik/tablo/filtre, CSV/Excel (etkinlik ve aday) ve ayrıntılı /api/report PDF çıktısı; browser 27 + G5-03 | F rapor |
| R104 | 20.a | G3 | Kontenjan/öncelik/başvuru alanı/takım kuralı/katılım eşiği yönetimi | Kısmi | Tamamlandı | G3: Kontenjanlar, kategori kotaları, öncelikler, başvuru alanları, takım kuralları ve devam eşiği yönetim panelinden yapılandırılabilir; G2+G3 | A yapılandırma |
| R105 | 20.b | G4 | Yaratıcı girdi, ücret, jüri ölçütü ve sertifika koşulu ayarı | Kısmi | Tamamlandı | G4: Yaratıcı girdi türleri, bağımsız ücret tarifeleri, jüri ölçütü ve sertifika koşulu panelden ayarlanabilir; G3+G4 | A yapılandırma |
| R106 | 20.c | G5 | Tarih ve görsel temalarının kaynak kodda sabit olmaması | Hatalı | Tamamlandı | G5: Tarihler, logo, kapak, arka plan, renkler, yazı tipi ve ana sayfa düzeni yönetim panelinden ayarlanır; G5-01 | A yapılandırma, UI |
| R107 | 21.a | G6 | Modüler katman ayrımı, tekrar kullanım ve tutarlı API | Kısmi | Tamamlandı | G6: Modüler ayrım (app/api, lib/core, lib/actions, lib/read, lib/files, lib/github, packages/domain, scripts); check+lint+build | A mimari |
| R108 | 21.b | G6 | TypeScript tip güvenliği ve merkezi hata yönetimi | Kısmi | Tamamlandı | G6: Strict TypeScript, merkezi Problem hata yönetimi ve Zod/düz gövde doğrulaması; check+lint+build PASS | A mimari/kod |
| R109 | 21.c | G6 | Dev/test/prod ayrımı ve uzun işler | Kısmi | Tamamlandı | G6: İzole test şeması, Compose dev/prod ayrımı, arka plan worker ve mailer ayrımı; G4-01 + scripts/test.mjs | A mimari |
| R110 | 21.d | G6 | Harici servis kesintisi ve gerekçeli mimari dokümantasyonu | Kısmi | Tamamlandı | G6: Harici servis kesintisinde (SMTP 450 + GitHub 503/bağlantı reddi) sistemin bozulmaması kanıtlandı; G4-01 + G6-01 | A mimari, G doküman |
| R111 | 21.e | G6 | İlişkisel normalizasyon, ER, anahtar/index/kısıt | Kısmi | Tamamlandı | G8: 7 sıralı SQL migrasyonu, PK/FK/trigger/index ve Mermaid ER diyagramı (docs/ARCHITECTURE-AND-ER.md); G8-03 | A veri |
| R112 | 21.f | G6 | Mükerrer DB seviyesinde engel ve kritik transaction | Tamamlandı | Tamamlandı | P0 düzeltme: DB PK/unique, FOR UPDATE kilitleri ve db/008.sql verified_manual_evidence_chk kısıtı (kanıtsız manual_evidence SQLSTATE 23514 engeli); P0-01 | A bütünlük |
| R113 | 21.g | G6 | Eşzamanlılık kontrolü, migration, örnek veri, backup/restore | Kısmi | Tamamlandı | G8: Eşzamanlı yarış testleri + izole PostgreSQL şema yedekleme/geri yükleme bütünlük doğrulaması; G8-02 | A concurrency |
| R114 | 22.a | G1 | Güvenli kimlik doğrulama/parola özeti | Kısmi | Tamamlandı | G1: Scrypt + timingSafeEqual + parola değiştirme/sıfırlama; unit + G1-03 | G kimlik |
| R115 | 22.b | G1 | Güvenli oturum, iptal, süre ve cookie | Kısmi | Tamamlandı | G1: HttpOnly/SameSite/Secure cookie, logout, logoutAll, parola değişiminde oturum iptali; API 02 + G1-03 | G kimlik |
| R116 | 22.c | G1 | Tek kullanımlık süreli reset/aktivasyon | Tamamlandı | Tamamlandı | G1: Tek kullanımlık süreli aktivasyon/reset; API 24 | G kimlik |
| R117 | 22.d | G1 | Rol, etkinlik ve kaynak sahipliği sunucu tarafında | Kısmi | Tamamlandı | G6: Çoklu rol, etkinlik ve kaynak sahipliği IDOR/BOLA matrisi 13 kritik endpointte 403 ile doğrulandı; G1-04 + G6-03 | G yetki |
| R118 | 22.e | G1 | Başarısız giriş hız sınırlaması | Kısmi | Tamamlandı | G1: Hesap bazlı 5 başarısız giriş/15dk kilidi (tx dışı kalıcı) + audit; G1-03 | G kimlik/web |
| R119 | 23.a | G6 | SQL injection | Kısmi | Tamamlandı | G6: Tüm sorgular parametreli pg sorguları; SQLi yükü zararsız parametre olarak işlendi; G6-03 | G API |
| R120 | 23.b | G6 | XSS/CSRF/IDOR-BOLA | Kısmi | Tamamlandı | G6: React escape, Origin+x-jam CSRF ve kapsamlı IDOR/BOLA matrisi doğrulandı; API 02 + G6-03 | G web |
| R121 | 23.c | G6 | İstemci/sunucu doğrulaması, API rate limit | Kısmi | Tamamlandı | G6: İstemci+sunucu Zod doğrulaması, chunked dahil 64KB gövde sınırı (413) ve hız sınırlaması; flows 32 + G6-03 | G web |
| R122 | 23.d | G6 | HTTPS ve güvenlik başlıkları | Kısmi | Kısmi | G6: X-Frame-Options DENY, CSP, nosniff, Referrer-Policy, Permissions-Policy ve HSTS (HTTPS) doğrulandı (G6-03); canlı TLS/HTTPS çevrimdışı kapsam dışı | G web/live |
| R123 | 23.e | G6 | Sır/bağımlılık güvenliği ve hata mesajları | Kısmi | Tamamlandı | G8: Ortam değişkenleri, genel hata mesajları, sıfır sır kontrolü (G8-03) ve pnpm audit --prod (0 zafiyet) | G web |
| R124 | 23.f | G6 | Kritik işlem denetim kaydı | Kısmi | Tamamlandı | G6: Tüm kritik işlemler + login_failed + süre düzeltmeleri sanitizeAudit ile immutable audit tablosunda; G1-03 + G4-03 | G audit |
| R125 | 24.a | G6 | Dosya allowlist, içerik tipi/imza ve boyut | Kısmi | Tamamlandı | G6: Allowlist, magic bytes, PDF 10MB (413), HTML 5MB (413), ZIP traversal (415) ve ZIP bombası (422); G2-01 + G6-02 | G dosya |
| R126 | 24.b | G6 | Güvenli dosya adı, zararlı taraması ve kota | Kısmi | Kısmi | G6: UUID temp dosya, Windows Defender MpCmdRun gerçek temiz tarama, fail-closed 422 kanıtı, EICAR SHA-256 kontrolü, ZIP traversal/bomba ve 50MB/500MB kota doğrulandı (G6-02); gerçek zararlı yazılım ikilisi diske yazılmadı ve Linux clamd saha testi yapılmadı | G dosya |
| R127 | 24.c | G6 | Özel/genel dosya ayrımı, transkript sahiplik erişimi | Kısmi | Tamamlandı | G6: Özel/genel dosya ayrımı ve transkript sahiplik 200/403 erişimi; API 23 + G6-02 (ACC-06) | G dosya/veri |
| R128 | 24.d | G6 | Oyun dosyası ana uygulamada çalışmamalı; HTML5 izolasyonu | Kısmi | Tamamlandı | G6: Oyunlar ayrı origin (3079), CSP sandbox, iframe origin null ve cookie izolasyonu; browser 29 (ACC-23) | G dosya |
| R129 | 24.e | G1 | Öğrenci no/iletişim/transkript/ücret verisinin korunması | Kısmi | Tamamlandı | G1: Transkript/kişisel veri koruması + admin retention/anonymize işlemleri; G1-04 | G kişisel veri |
| R130 | 24.f | G1 | Medya görünürlük izinleri ve loglarda sır bulunmaması | Kısmi | Tamamlandı | G1: sanitizeAudit tüm parola/token/secret/qr anahtarlarını temizler; unit + G1-03 | G kişisel veri |
| R131 | 24.g | G1 | Veri saklama/silme ve testlerde sentetik veri | Kısmi | Tamamlandı | G1: Yalnız sentetik demo verileri + admin retention/anonymize politikası; G1-04 | G kişisel veri |
| R132 | 25.a | G7 | Modern/özgün, rol tabanlı, tutarlı tasarım | Kısmi | Tamamlandı | G7: Özgün koyu/açık tema, dinamik etkinlik temaları ve rol bazlı paneller; browser 25-28 + G7-01/02 | UI tasarım/kullanım |
| R133 | 25.b | G7 | Form hata/başarı/yükleniyor/boş durumları ve kritik onay | Kısmi | Tamamlandı | G7: Hata/başarı toast (aria-live), iskelet yükleme, boş durumlar, dosya yükleme ilerleme çubuğu ve kritik onay; app/page.tsx | UI kullanım |
| R134 | 25.c | G7 | Klavye, kontrast, etiket ve erişilebilir form | Kısmi | Kısmi | G7: Skip-to-content bağlantısı, main landmark, klavye odak/Tab, erişilebilir etiketler ve yüksek kontrast tokenları doğrulandı (G7-02); tam otomatik axe/WCAG denetimi yapılmadı | UI erişim |
| R135 | 25.d | G7 | Mobil başvuru/yoklama, responsive deneyim | Kısmi | Tamamlandı | G7: 1440/390/375px ana sayfa, katılımcı çalışma alanı, mobil başvuru ve mobil program/yoklama sıfır taşma; browser 26/28 + G7-01 | UI mobil |
| R136 | 25.e | G7 | Sayfalama, server-side filtre/sıralama, sorgu/önbellek | Eksik | Tamamlandı | G7: Sunucu tarafı sayfalama (page/pageSize), sıralama (appSort) ve filtreleme (appState/Category/Grade/Faculty/postAlbum/Date); G7-03 | UI/Test perf |
| R137 | 25.f | G7 | Görsel optimizasyonu, dinamik yükleme, upload progress | Kısmi | Tamamlandı | G7: sharp görsel optimizasyonu, dinamik excel modülü yükleme ve XMLHttpRequest gerçek yükleme ilerlemesi (progress); lib/files.ts + app/page.tsx | UI/Test perf |
| R138 | 25.g | G7 | Birim/entegrasyon/E2E, yetki/iş kuralı/dosya/hata/concurrency testleri | Kısmi | Tamamlandı | G7: 64/64 birim, entegrasyon, E2E, yetki, eşzamanlılık, SMTP retry, GitHub outage ve dosya güvenliği testi; node scripts/test.mjs | Test |
| R139 | 25.h | G7 | Ölçümlü performans | Kısmi | Kısmi | G7: Yerel 40 seri (p50 11.21ms / p95 13.72ms) ve 20 eşzamanlı GET /api/state (p50 179.86ms / p95 271.75ms, %100 200) ölçüldü (browser 30 + G7-03); üretim ölçeği yük testi kapsam dışı | Test perf |
| R140 | 25.i | G7 | Arıza/boş/yükleniyor durumlarının tekrarlanabilir raporu | Kısmi | Tamamlandı | G7: Tekrarlanabilir izole şema test koşusu ve PROGRESS.md/STAGE3-REPORT.md kanıt kayıtları; G0-G7 | Test docs |
| R141 | 27.a | G8 | GitHub deposu ve hedef revision | Tamamlandı | Tamamlandı | G8: dev/stage3-neon-compliance-20270102 dalı temiz ve atomik grup geçmişiyle hazır | Git |
| R142 | 27.b | G8 | Anlamlı commit geçmişi, branch/merge/release ve `.gitignore`/repoda sır bulunmaması | Kısmi | Tamamlandı | G8: Her grup için anlamlı atomik commit, docs/RELEASE-NOTES.md, .gitignore ve sır taraması; G8-03 | Git/G güvenlik |
| R143 | 27.c | G8 | README kurulum ve deploy talimatı | Kısmi | Tamamlandı | G8: Güncel README.md (10 MB PDF sınırı, BAÜN kuralları, yerel/Compose/deploy, doküman bağlantıları); G8-03 | Doküman |
| R144 | 27.d | G8 | Teknoloji gerekçeleri, mimari ve ER diyagramı | Kısmi | Tamamlandı | G8: docs/ARCHITECTURE-AND-ER.md (teknoloji gerekçeleri, mimari ve tüm tablolarla Mermaid ER diyagramı); G8-03 | Doküman/A |
| R145 | 27.e | G8 | Yetki matrisi, API dokümanı, tehdit analizi ve test raporu | Kısmi | Tamamlandı | G8: docs/PERMISSION-MATRIX.md, docs/THREAT-MODEL.md, güncel OpenAPI 3.1.0 (/api/openapi) ve STAGE3-REPORT.md; G8-01/G8-03 | Doküman/G/Test |
| R146 | 27.f | G8 | Yedekleme/geri yükleme ve bilinen sınırlılıklar | Kısmi | Tamamlandı | G8: Yedekleme/geri yükleme talimatı + izole PostgreSQL geri yükleme testi (G8-02) ve bilinen sınırlılıklar | Doküman/A |
| R147 | 27.g | G8 | İnternetten HTTPS erişim, üretim DB/env/demo hesapları ve canlı site | Doğrulanamadı | Doğrulanamadı | Çevrimdışı kapsam kuralı gereği canlı internet HTTPS, DNS, TLS, üretim DB/yayın yapılmadı (2 puan beklemede) | Git/docs/live |
| R148 | 27.h | G8 | Üç örnek etkinlik: açık başvuru, eğitim/yarışma, tamamlanmış arşiv | Kısmi | Tamamlandı | G8: Üç örnek etkinlik (açık başvuru Kış Jam, aktif Kampüs Jam, arşiv Bahar Jam) doğrulandı; G8-01 | Git/docs/live |

## 2. 24 Resmî Kabul Senaryosu Matrisi (Bölüm 26)

| Kabul ID | Beklenen Davranış | Hedef Grup | Aşama 2 Durum | Aşama 3 Durum | Kanıt / Test |
|---|---|---|---|---|---|
| ACC-01 | Duplicate application rejected | G2 | Tamamlandı | Tamamlandı | G2: Eşzamanlı mükerrer başvuru 200/409 + DB PK (e,uid); API 04 |
| ACC-02 | Concurrent admissions cannot exceed the final seat | G3 | Kısmi | Tamamlandı | G3: Hem iki eşzamanlı davet (API 06) hem iki eşzamanlı katılım onayı accept yarışı [200,409] + 1 onaylı satır doğrulandı; G3-01 |
| ACC-03 | Previously rejected applicant recognized | G2 | Kısmi | Tamamlandı | G2: Önceki yıl ret tespiti (rejected=1) ve otomatik öncelik sıralaması doğrulandı; G2-02 |
| ACC-04 | Admission persists on email failure and email can be retried | G4 | Kısmi | Tamamlandı | G4: Gerçek loopback SMTP 450 arızasında kabul (Davet) korundu, tries=1/last_error kaydedildi; retryMail sonrası teslim edildi; G4-01 |
| ACC-05 | Temporary credential cannot be reused | G4 | Kısmi | Tamamlandı | P0 düzeltme: Gerçek doğrulanmış sentetik aday akışıyla (G4-02) ve kanıtsız hesap daveti akışıyla (P0-02) tek kullanımlık #admit bağlantısı 200/400 doğrulandı; sahte doğrulama yapılmaz |
| ACC-06 | Unauthorized access to another applicant's transcript denied | G6 | Tamamlandı | Tamamlandı | G6: Başkasının transkriptine erişim HTTP 403, sahip ve organizatör HTTP 200; API 23 + G6-02 |
| ACC-07 | Unauthorized event access denied | G6 | Tamamlandı | Tamamlandı | G6: Yetkisiz etkinlik/rol erişimi 13 kritik işlemde ve çapraz etkinlikte HTTP 403; API 12 + G1-04 + G6-03 |
| ACC-08 | Expired QR rejected | G4 | Tamamlandı | Tamamlandı | G4: Süresi dolmuş QR 403 ve 0 yoklama satırı; API 09 |
| ACC-09 | Duplicate attendance rejected | G4 | Tamamlandı | Tamamlandı | G4: Mükerrer yoklama 409 ve tek kayıt; API 09 |
| ACC-10 | Designer shortage cannot yield invalid teams | G3 | Hatalı | Tamamlandı | G3: 3 programcı+1 tasarımcı boyut 2 durumunda preview ve allocate HTTP 409 reddi, 0 geçersiz takım; G3-02 |
| ACC-11 | Jam theme cannot be read early | G5 | Kısmi | Tamamlandı | G5: Yarışma teması starts öncesi anonim, katılımcı, jüri ve eğitmende undefined; starts sonrası açık; G5-02 |
| ACC-12 | Departed member's team permissions are updated | G3 | Eksik | Tamamlandı | G3: POST /api/withdraw sonrası state=Ayrıldı, team=null ve tüm takım işlemleri HTTP 403; G3-03 |
| ACC-13 | Submission after deadline rejected | G5 | Tamamlandı | Tamamlandı | G5: Teslim son tarihinden sonra HTTP 409; ayrıca eşzamanlı teslimler FOR UPDATE ile v1/v2 hatasız; G5-02 |
| ACC-14 | Judge cannot change another judge's score | G5 | Tamamlandı | Tamamlandı | G5: Başka jüri puanı değiştirilemez, per-game atama dışı jüri 403; API 17 + G5-03 |
| ACC-15 | Invalid jury weights rejected | G5 | Tamamlandı | Tamamlandı | G5: Hatalı (0/negatif/boş) jüri ağırlıkları HTTP 400 ile reddedildi; G5-03 |
| ACC-16 | Approved fee record remains immutable | G4 | Tamamlandı | Tamamlandı | G4: Onaylı hakediş rate/minutes değişikliği PostgreSQL 23514 ile reddedildi; ödeme geçişi korundu; G4-03 |
| ACC-17 | Duration correction is audited | G4 | Hatalı | Tamamlandı | G4: Süre düzeltmesi audit.details içinde minutes, rate, note, reason, isCorrection olarak kaydedildi; G4-03 |
| ACC-18 | Another person's fee is not readable | G4 | Tamamlandı | Tamamlandı | G4: Başka eğitmen/yardımcının rate, payment ve feeSummary verisi okunamadı; G4-03 |
| ACC-19 | Malicious or unauthorized file rejected | G6 | Kısmi | Kısmi | G6: MIME spoofing 415, ZIP traversal 415, ZIP bombası 422, 10MB+1 PDF 413, kota 413, fail-closed tarama 422 ve Windows Defender gerçek temiz tarama doğrulandı (G6-02); canlı zararlı ikili diske yazılmadı ve Linux clamd saha testi yapılmadı |
| ACC-20 | New event theme does not alter an archived event | G5 | Tamamlandı | Tamamlandı | G5: Yeni/kopya etkinliğin tema, renk, font ve kapağı değişirken arşiv teması ve theme_snapshots değişmedi; G5-01 |
| ACC-21 | Application remains usable during GitHub outage | G6 | Kısmi | Kısmi | G6: Yerel loopback mock GitHub API 503 kesintisi ve kapalı portta degraded=true zarif düşüşü + sistem kesintisiz 200 doğrulandı (G6-01); canlı api.github.com bağlantısı çevrimdışı kapsam kuralı gereği yapılmadı |
| ACC-22 | Revoked certificate is invalid | G4 | Tamamlandı | Tamamlandı | G4: İptal edilen belge verify valid=false/revoked=true, PDF HTTP 403; G4-04 |
| ACC-23 | HTML5 game is isolated | G5 | Tamamlandı | Tamamlandı | G5: Gerçek Chromium browser test 29 iframe origin null ve cookie izolasyonunu doğruladı; browser 29 |
| ACC-24 | Concurrent votes remain consistent | G5 | Tamamlandı | Tamamlandı | G5: Kendi takımına oy 403; eşzamanlı halk oyları [200,409] ve DB tek kayıt; API 18 + G5-03 |
