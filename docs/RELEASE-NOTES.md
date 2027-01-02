# Sürüm Notları (BAÜN GameJam)

## Aşama 3 — Şartname Tam Uyum Geliştirmeleri (`dev/stage3-neon-compliance-20270102`)

### Grup 1 — BAÜN Doğrulama ve Kişisel Veri Güvenliği
- Katı BAÜN e-posta alanı doğrulaması (`@ogr.balikesir.edu.tr` / `@balikesir.edu.tr`; `DEMO=1` sentetik `.test`), 9–12 hane öğrenci numarası ve transkriptsiz doğrulama engeli (OBS varsayımı olmadan manuel onay/ret kaydı).
- Oturum içinden parola değiştirme (`POST /api/password`) ve oturum rotasyonu, tüm oturumları kapatma (`POST /api/logoutAll`), hesap bazlı 5 başarısız giriş/15dk hız sınırı.
- `GET /api/verify` anonim kişisel veri maskelemesi, anonim `/api/state` rol/ders UID gizlemesi, 8 şartname rolü (`effectiveRoles`), admin `retention` ve `anonymize` işlemleri, `sanitizeAudit`.

### Grup 2 — Başvuru Zorunlu Alanlar ve 10 MB Transkript
- Zorunlu ad-soyad, telefon, fakülte/yüksekokul, bölüm, sınıf, GNO (0.00–4.00), kategori (`Programcı`/`Tasarımcı`), zorunlu ≤10 MB PDF transkript (`10485760` byte üstü doğrudan HTTP 413) ve isteğe bağlı deneyim/teknoloji/motivasyon alanları.
- Süre içinde başvuru güncelleme (`POST /api/updateApplication`), yönetilebilir BAÜN fakülte/bölüm kataloğu, dinamik opsiyonel/zorunlu sorular.
- 2./3. sınıf ve önceki yıl ret öncelik puanı ile deterministik aday sıralaması (`Asil`/`Yedek`), organizatör özel değerlendirme notları (`reviews.note`), sunucu tarafı aday filtreleme ve filtrelenmiş aday CSV/Excel dışa aktarımı.

### Grup 3 — Kontenjan, Takım Kategori Dengesi ve Ayrılma
- Programcı/tasarımcı kategori kontenjanları ve son kontenjan eşzamanlı `accept` yarışı koruması (`capacity()` trigger).
- Kategori dengeli rastgele takım dağıtımı (`distributeBalanced`), yetersiz tasarımcı/programcı durumunda HTTP 409 reddi, yeniden oluşturma (`reallocate`), gerekçeli taşıma (`move`), takım geçmişi (`team_history`) ve takım logosu.
- Katılımcı ayrılma (`POST /api/withdraw`) ve hesap pasifleştirmede anında takım yetkisi iptali.
- Yaratıcı girdiler: 2 kavram + 2 renk seçici + 1 cümle, son tarihe kadar güncelleme, eksik girdi takibi, takım öncesi gizlilik ve takım sonrası yalnızca kendi takımı görünürlüğü.

### Grup 4 — Kabul, Eğitim, Yoklama, Hakediş ve Belgeler
- Otomatik hesap açma ve tek kullanımlık süreli kabul aktivasyon bağlantısı (`admitAccount`, `redeemAdmission`), daveti reddedince otomatik yedek terfi (`decline`), e-posta kuyruğu görünümü ve manuel tekrar deneme (`retryMail`) + gerçek loopback SMTP 450 hata/retry kanıtı.
- Çoklu eğitmen ve yardımcı atama (`lesson_staff`, `assignLessonStaff`), ders konum/açıklama, ders başına çoklu materyal (`material`), tekil ders değerlendirmesi.
- Eğitmen gerçekleşen süre beyanı (`declareDuration`), onaylı hakediş değişmezliği (`freeze()` trigger düzeltmesi), ödeme durumu/tarihi/açıklaması ve süre düzeltmesinin tam audit kaydı.
- Tüm 5 belge rolü (`Katılımcı`, `Eğitmen`, `Yardımcı`, `Jüri`, `Ödül`), otomatik toplu belge üretimi (`issueEligible`), gömülü QR kodlu PDF ve eğitim/teslim/jüri hatırlatmaları.

### Grup 5 — Dinamik Etkinlik Temaları, Tarihsel Snapshot, Teslim ve Jüri
- Etkinlik yılı (`events.year`), iletişim, kurallar, SSS, dinamik logo/kapak/arka plan/yazı tipi/düzen ve `theme_snapshots` tarihsel koruma.
- `teams FOR UPDATE` kilidi ile eşzamanlı çakışmasız oyun teslim sürümleme, tür/talimat/ekip görevleri snapshot.
- Oyun bazlı jüri ataması (`jury_assignments`), jüri eksik değerlendirme ilerlemesi (`juryProgress`), kendi takımına oy engeli, sponsor logo/link, envanter/çalışma alanı, görev durumu (`dutyStatus`), ayrıntılı istatistik kırılımları (`analytics`) ve zenginleştirilmiş `/api/report` PDF.

### Grup 6 — GitHub Entegrasyonu, Dosya ve API Güvenliği
- SSRF korumalı, zaman aşımlı, kesintide zarif düşüşlü `lib/github.ts` (`POST /api/githubInspect`).
- ZIP path traversal (415) ve ZIP bombası (422) koruması (`inspectZipSafety`), HTML 5 MB sınırı, fail-closed antivirüs taraması (`scanBufferFailClosed`), 50 MB/kullanıcı ve 500 MB/etkinlik depolama kotası.
- Chunked istekler dahil 64 KB JSON gövde sınırı, `X-Frame-Options: DENY`, HSTS (HTTPS), SQLi/CSRF ve 13 kritik uç noktada çoklu rol IDOR matrisi.

### Grup 7 — UI, Kullanılabilirlik, Erişilebilirlik, Sayfalama ve Mobil
- Sunucu tarafı sayfalama/sıralama (`page`, `pageSize`, `appSort`), sosyal duvar albüm/tarih filtreleri, kişi/takım etiketleme, Büyük Ekran Canlı Paylaşım Duvarı, `sharp` 1920px görsel optimizasyonu, `XMLHttpRequest` gerçek dosya yükleme ilerlemesi, skip-to-content klavye atlama, kontrast iyileştirmesi ve 375px mobil başvuru/yoklama + eşzamanlı API performans ölçümleri.

### Grup 8 — Teknik Dokümantasyon ve Son Doğrulama
- `docs/ARCHITECTURE-AND-ER.md`, `docs/PERMISSION-MATRIX.md`, `docs/THREAT-MODEL.md`, `docs/RELEASE-NOTES.md`, güncel `README.md`, `docs/stage3/REQUIREMENTS-MATRIX.md`, `docs/stage3/PROGRESS.md` ve `docs/stage3/STAGE3-REPORT.md`.
