# BAUN GameJam doğrulama raporu

## Kapsam

15 Aralık 2026 tarihinde Windows masaüstü, kullanıcı profili, OneDrive ve bağlı GitHub hesabında önceki proje ve kaynak PDF bulunamadı. Kullanıcı talimatındaki iş akışları esas alındı. PDF'nin yedi sayfası, AGENTS.md, 424 maddelik plan ve 24 resmî kabul senaryosu ile karşılaştırma yapılamadı. Gereksinimlerin karşılanma yüzdesi hesaplanamaz.

[Çalıştırma çıktısı](test-results.txt) her kontrolün adını ve süresini içerir. 01–24 numaraları yalnızca bu depodaki entegrasyon testlerini tanımlar.

## Çalışan ve kısmi alanlar

| Alan | Uygulanan yol | Açık kalan sınır |
|---|---|---|
| Hesaplar | Kayıt, aktivasyon, giriş, sıfırlama, profil, pasifleştirme, etkinlik rolleri | Üniversite alan adı, etkinleştirilmiş posta adresi üzerinden kontrol edilir. Ayrı öğrenci e-postası akışı ve OBS yok. |
| Etkinlik | Takvim, kapasite, taslak, yayın, arşiv, kopya, ön izleme, renk, zamanlanmış tema | Tema tasarım aracı ve sürümler arası geri alma yok. |
| Başvuru | Dinamik sorular, özel PDF, portfolyo ve GitHub bağlantısı, manuel doğrulama, bağımsız puan, gerekçeli karar, bekleme listesi | Serbest metin alanları var. Görsel form tasarımcısı ve GitHub API analizi yok. Harici bağlantılar erişilemese de inceleme kaydedilebilir. |
| Eğitim | Atama, program, bağlantılı materyal, soru ve yanıt, değerlendirme, mazeret, yoklama geçmişi | Materyal sürümleme ve soru bazında zincirleme yanıt yok. Mazeret kararı yoklama kaydına manuel işlenir. |
| Hakediş | Kişi ve ders tarifesi, plan ve gerçekleşen dakika, onay, ayrı düzeltme, ödeme takibi | Eğitmenin süre beyanı ve ayrı onay makamı akışı yok. Ödeme dışarıda yapılır. |
| Takımlar | Dinamik ve gizli girdiler, beceriye göre dengeli rastgele ön izleme, elle düzenleme, profil, görev, devlog, mentor yanıtı | Çok boyutlu denge, otomatik yaratıcı girdi eşleştirmesi ve sürükle bırak yok. |
| Teslim | Sürüm sayacı, takıma özel görünüm, süre kontrolü, final ve yayın onayı, kalıcı oyun sayfası | Kapak, ekran ve video harici bağlantı olarak tutulur. ZIP indirilir. Yalnızca tek dosyalı HTML5 çalışır. |
| Jüri | Ağırlıklar, taslak, onay kilidi, geri bildirim, eşitlik sırası, kategori ve halk oyu | Kategoriler manuel atanır. Tüm jüri tamamlanmadan kesinleşmeyi engelleyen kurul akışı yok. |
| İletişim | Zamanlı duyuru, okundu bilgisi, ertelenen SMTP, bildirim, albüm ve etiket alanları, beğeni, yorum, şikâyet ve gizleme | Duvar 10 saniyede yenilenir. Video bağlantıdır. Albüm ve etiket yönetimi temel düzeyde. Şablonlar kod içinde. |
| Belgeler | Devam yüzdesi, kişisel PDF, UUID doğrulama, iptal | Şablon özelleştirmesi başlıkla sınırlı. |
| Operasyon | Nakit ve ayni sponsor, gelir, gider, ekipman, takıma tahsis, ikram ve görev kayıtları | Stok hareketi, iade, muhasebe mutabakatı ve ayrıntılı yemek planı yok. |
| Raporlar | Veritabanı toplamları, karşılaştırma, CSV, Excel, başvuru PDF'si | Özel rapor tasarımcısı ve her rapor için ayrı PDF yok. |

## Kalite ve güvenlik

- Windows'ta Node 24.19.0, pnpm 10.34.10, PostgreSQL 17.12 ve gerçek Chrome ile production build üzerinde test edildi. Ekran görüntüleri doğrudan yerel demo kayıtlarından alındı.
- Yerel 40 seri istek ölçümü `GET /api/state` için Playwright HTTP istemcisiyle yapıldı. Örnekler sentetiktir. Ağ gecikmesi, eşzamanlı yük veya üretim kapasitesi hakkında sonuç vermez.
- Testler arasında oturum çerezi, istek kaynağı, hız sınırı, farklı etkinliğin takımına erişim, dosya sahipliği, içerik türü, süreli QR, onaylı kayıtların değişmezliği ve eşzamanlı kayıt yarışları bulunur. Chrome testinde oyun çerçevesinin origin değeri ve çerez erişimi denetlendi.
- Windows Defender ile geçerli PNG kabulü denendi. Linux CI testinde tarayıcı yazılımı olmayan işlem dosyayı reddeder. ClamAV ile gerçek zararlı örnek, S3, dış SMTP ve canlı TLS sınanmadı. Eşzamanlılık kontrolleri sınırlı yarışlardır. Bağımsız sızma testi veya tam erişilebilirlik denetimi yapılmadı.
- [GitHub Actions kurulum ve geri yükleme doğrulaması](https://github.com/Sait-Yagiz-Kaplan/baun-gamejam/actions/runs/49475006611) geliştirme Compose yığınını başlattı, üç etkinliği API'den okudu ve yeni veritabanına kurtardı. Üretim Compose yapılandırması sözdizimi kontrolünden geçti. İnternete açık dağıtım yapılmadı.
- Kullanılan güvenlik referansları arasında [OWASP parola saklama rehberi](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) ve [MDN CSP sandbox](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/sandbox) bulunur.

## Üretim öncesi

Resmî PDF kabul eşleştirmesini, doğrulanmış veri saklama ve silme politikasını, yüksek trafikte dosya kotalarını, özel kova ve SMTP kontrollerini, tarama altyapısını, yedeklerin düzenli şifrelenmesini ve güvenlik incelemesini tamamlayın. Kullanılmayan ekleri temizleme ve başarısız kuyruk işlerini operatörün yeniden başlatması için otomasyon bulunmuyor.
