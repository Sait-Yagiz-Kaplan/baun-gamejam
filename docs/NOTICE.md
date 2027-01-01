# Kaynaklar ve üçüncü taraf bildirimleri

2 Ocak 2027 · Bu envanter projeye lisans vermez. Yayımlama yetkisi ve proje lisansı konusunda hak sahibinin kararı gerekir.

## Görsel ve veri kaynakları

- Depo sahibi siteye girilen tüm demo kayıtlarının ve ekranlarda görülen demo bilgilerinin kurgu olduğunu bildirdi. Bu beyan Git yazar kimliğini, dış hedefleri veya görsel haklarını kapsamaz.
- scripts/db.mjs içindeki 12 demo hesabı örnek alan adını kullanır. scripts/test.mjs yerel ve izole bir şema kurar. tests/browser.spec.ts iki ana sayfa ve bir yönetici paneli görüntüsü üretir. reports/desktop.png ve mobile.png görünüm boyutlarıyla, organizer.png örnek kayıtlarla uyumlu. reports/game.png için oyunun akışı test edilir ancak aynı dosyayı kaydeden test adımı yok. Bu dört dosyanın birebir yakalama geçmişi belgelenmemiştir. scripts/orbit.html demo oyunu da yayın yetkisi incelemesine dahildir.
- public/scene0.png, scene1.png ve scene2.png için scripts/art.mjs sabit başlangıç değerleriyle SVG üretir ve Sharp ile PNG kaydeder. Node 24.19.0 ve Sharp 0.35.6 ile ayrı boş dizinde üç dosyanın SHA-256 ve RGBA değerleri eşleşti. Bu sonuç çizimlerin hak sahipliğini belirlemez.
- app/icon.svg bağımsız bir 16 × 16 SVG çizimidir. İçinde kaynak, lisans veya dış görsel başvurusu görülmedi. İlk eklenmesi ve sahneler aynı commit içinde olsa da üretici betik bu ikonu yazmaz. Çizimin yol verisi app/page.tsx içindeki iki ek şekilli logonun başlangıcıyla birebir eşleşir. Renkler proje arayüzüyle uyumludur. Ayrı bir üçüncü taraf lisansı varsayılmamıştır.
- Arayüzdeki Lucide simgeleri için lucide-react paketindeki ISC ve listelenen simgelere ait MIT metinlerini birlikte koruyun. Manrope ve Space Grotesk değişken fontları Fontsource üzerinden gelir. Font dosyalarıyla birlikte OFL metinlerini ve telif bildirimlerini taşıyın. Dockerfile ve lib/files.ts ile kullanılan DejaVu için gerçek imajdaki sürüm ve telif dosyasını ayrıca doğrulayın.

## Kaynak yayını ve dağıtım

[564 paketlik liste](PACKAGES.md) kilit dosyasındaki ad ve sürümlere dayanır. 473 yerel manifestin 454’sinde kökte belge bulundu. 19’unda kök belgesi bulunamadı. Kalan 91 için resmi npm sürüm kaydındaki ad, sürüm ve bütünlük alanı doğrulandı. Beyanlar paket içindeki bütün dosyaların lisansını kanıtlamaz. Platform seçenekleri ve geliştirme araçları listeye dahildir.

Kaynak yayını öncesi kendi kodunuz, örnek içerik, ekranlarda görülen öğeler ve kopyalanmış parçalar için hakları doğrulayın. Kaynakta mevcut atıfları koruyun. Kilit dosyasındaki referans tek başına paketin dağıtıldığını göstermez.

Web çıktısı, indirilebilir paket, PDF veya konteyner dağıtımı öncesinde gerçekten kopyalanan dosyaları ve sürümleri çıkarın. Bu liste tam lisans metinlerinin yerine geçmez. İç içe gelen kod, yerel ikililer, taban imajları ve sistem paketleri ayrıca incelenmelidir.

| Grup | Dağıtım kontrolü |
|---|---|
| MIT, ISC, BSD-2/3-Clause | Telif, izin, koşul ve sorumluluk reddi metinlerini koruyun. BSD-3 onay izlenimi kısıtını kontrol edin. |
| Apache-2.0 | Lisans kopyası, ilgili bildirimler, varsa NOTICE ve değişen dosya açıklamaları. |
| BlueOak-1.0.0, Python-2.0 | Lisans metni ve gerekli atıflar, Python türevleri için değişiklik özeti. |
| MIT-0, 0BSD, CC0-1.0 | Tam metinleri bileşen kaydında tutun ve ayrı üçüncü taraf haklarını kontrol edin. |
| MPL-2.0 | Kapsanan dosyalar ve değişiklikleri için kaynak erişimini ve bildirimlerini sağlayın. |
| LGPL-3.0-or-later ve AND ifadeleri | Sharp ve libvips ikililerinde tüm birleşik koşulları inceleyin. GPL ve LGPL metinleri, ilgili kaynak, yeniden bağlama veya uygun değiştirilebilir paylaşımlı kitaplık yöntemi ve kullanıcı haklarını doğrulayın. |
| CC-BY-4.0 | caniuse-lite verisi taşınıyorsa atıf, lisans bağlantısı ve değişiklik bilgisini ekleyin. |
| OFL-1.1 | Fontla telif ve lisansı koruyun. Değişiklikte ayrılmış adları kontrol edin. |
