# Rol ve Yetki Matrisi (BAÜN GameJam)

Tüm yetkilendirme kuralları sunucu tarafında (`lib/core.ts`, `lib/actions.ts`, `lib/read.ts`, `lib/files.ts`) **rol + etkinlik kapsamı + kaynak sahipliği** birlikte denetlenerek uygulanır.

## 1. Tanımlı Roller (8 Şartname Rolü + Mentor)

| Rol | Kapsam | Kaynak |
|---|---|---|
| `Sistem yöneticisi` | Global (`users.admin = true`) | Tüm etkinlikler, hesap yönetimi (`access`, `retention`, `anonymize`), ilk etkinlik oluşturma |
| `Organizatör` | Etkinlik bazlı (`roles.role = 'Organizatör'`) | Yalnız atandığı etkinlikte etkinlik/tema, aday inceleme/doğrulama/karar, takım, eğitim, hakediş, bütçe, moderasyon, sertifika |
| `Eğitmen` | Etkinlik + ders bazlı (`roles` + `lesson_staff`) | Atandığı derslerde QR/yoklama, materyal, soru yanıtı, gerçekleşen süre beyanı; yalnız kendi tarifesi ve hakedişi |
| `Yardımcı` | Etkinlik + ders bazlı (`roles` + `lesson_staff`) | Atandığı derslerde QR/yoklama, materyal, soru yanıtı, gerçekleşen süre beyanı; yalnız kendi tarifesi ve hakedişi |
| `Jüri` | Etkinlik + (opsiyonel) oyun bazlı (`roles` + `jury_assignments`) | Yalnız final sürümler (kendi takımı/oyunu hariç), kendi puan/taslak/onayı; başka jüri satırına erişemez |
| `Mentor` | Etkinlik bazlı (`roles.role = 'Mentor'`) | Mentor destek taleplerini okuma ve yanıtlama (`support`) |
| `Katılımcı` | Etkinlik bazlı (`applications.state = 'Katılıyor'`) | Takım çalışma alanı, yaratıcı girdiler (takım öncesi yalnız kendi, sonrası yalnız kendi takımı), QR yoklama, ders soru/değerlendirme, oyun teslimi, ayrılma (`withdraw`) |
| `Başvuru sahibi` | Etkinlik bazlı (`applications` kaydı veya giriş yapmış kullanıcı) | BAÜN e-postası ile başvuru (`apply`), inceleme aşamasında güncelleme (`updateApplication`), davet onayı/reddi (`accept`/`decline`), kendi transkriptini indirme |
| `Ziyaretçi` | Anonim (`u.id` yok) | Yayımlanmış/arşiv etkinlikler, yayımlanmış oyunlar, genel sosyal gönderiler, maskelenmiş sertifika doğrulama (`/api/verify`), OpenAPI/sağlık |

## 2. Uç Nokta Yetki ve Kaynak Sahipliği Matrisi

| Uç Nokta | Ziyaretçi | Başvuru Sahibi | Katılımcı | Eğitmen / Yardımcı | Jüri | Mentor | Organizatör (İlgili Etkinlik) | Sistem Yöneticisi | Kaynak Sahipliği / Ek Kısıt |
|---|---|---|---|---|---|---|---|---|---|
| `GET /api/state` | Genel | Kendi başvuru | Kendi takım/devam | Kendi ders/ücret | Final oyunlar | Mentor talepleri | Tam etkinlik verisi | Tam | Tema `starts` öncesi gizli; anonimde rol/ders UID gizli |
| `GET /api/verify` | Maskeli | Maskeli/Sahip | Maskeli/Sahip | Maskeli/Sahip | Maskeli/Sahip | Maskeli/Sahip | Tam | Tam | Anonim çıktıda ad `A*** B***` maskeli |
| `GET /api/pdf` | Geçerli belge | Geçerli belge | Geçerli belge | Geçerli belge | Geçerli belge | Geçerli belge | Geçerli belge | Geçerli belge | İptal edilmiş belgede 403 |
| `GET /api/file` | Yalnız genel | + Kendi dosyası | + Takım/ders/duvar | + Ders materyali | + Final oyun | + Genel | Etkinlik tümü | Tümü | Transkript yalnız sahip + ilgili organizatör/admin |
| `POST /api/login, register, activate, forgot, reset, redeemAdmission` | Evet | Evet | Evet | Evet | Evet | Evet | Evet | Evet | Hız sınırı + hesap bazlı 5 başarısız giriş/15dk kilidi |
| `POST /api/profile, password, logout, logoutAll, disable` | Hayır (403) | Evet | Evet | Evet | Evet | Evet | Evet | `disable` hariç | `password` mevcut parola doğrulaması + oturum rotasyonu |
| `POST /api/access, retention, anonymize` | 403 | 403 | 403 | 403 | 403 | 403 | 403 | Evet | Yönetici hesabı pasifleştirilemez/anonimleştirilemez |
| `POST /api/create, edit, copy, role, unassign` | 403 | 403 | 403 | 403 | 403 | 403 | Evet | Evet | Çapraz etkinlik 403; Jüri başvuru sahibi olamaz |
| `POST /api/apply, updateApplication` | 403 | BAÜN e-posta | 409 (mevcut) | BAÜN e-posta | 403 | BAÜN e-posta | BAÜN e-posta | BAÜN e-posta | Zorunlu alanlar + ≤10 MB PDF + BAÜN domain |
| `POST /api/verify, review, decide, admitAccount, retryMail, githubInspect` | 403 | 403 | 403 | 403 | 403 | 403 | Evet | Evet | `verify` transkript+BAÜN e-posta+öğrenci no gerektirir |
| `POST /api/accept, decline` | 403 | Davetli sahip | 409 | 409 | 409 | 409 | 409 | 409 | Yalnız `state='Davet'` kendi başvurusu |
| `POST /api/withdraw` | 403 | Davetli sahip | Kendi | — | — | — | Etkinlik üyesi | Evet | `state='Ayrıldı'`, `team=null`, yetkiler anında kalkar |
| `POST /api/preview, allocate, reallocate, move` | 403 | 403 | 403 | 403 | 403 | 403 | Evet | Evet | Kategori denge kuralı (yetersiz tasarımcıda 409) |
| `POST /api/lesson, assignLessonStaff, reschedule` | 403 | 403 | 403 | 403 | 403 | 403 | Evet | Evet | Çoklu eğitmen/yardımcı `lesson_staff` |
| `POST /api/qr, attend, answer, material` | 403 | 403 | 403 | Atandığı ders | 403 | 403 | Evet | Evet | Yalnız `lesson.teacher/helper` veya `lesson_staff` |
| `POST /api/scan, question, rating, excuse` | 403 | 403 | Evet | 403 | 403 | 403 | 403 | 403 | `scan` süreli QR (403) + mükerrer yoklama (409) |
| `POST /api/declareDuration` | 403 | 403 | 403 | Atandığı ders | 403 | 403 | 403 | 403 | Yalnız ders görevlisi |
| `POST /api/tariff, pay, paid` | 403 | 403 | 403 | 403 | 403 | 403 | Evet | Evet | Onaylı kayıt değişmez (`23514`), düzeltme tam audit |
| `POST /api/team, task, log, mentor, progress, creative, submit` | 403 | 403 | Kendi takımı | 403 | 403 | 403 | 403 | 403 | Takım sahipliği; `submit` teslim aralığında ve `FOR UPDATE` |
| `POST /api/support` | 403 | 403 | 403 | 403 | 403 | Evet | Evet | Evet | Mentor talebi yanıtı |
| `POST /api/final, publish, assignJury` | 403 | 403 | 403 | 403 | 403 | 403 | Evet | Evet | Final sürüm sonrası değiştirilemez |
| `POST /api/judge` | 403 | 403 | 403 | 403 | Atanan oyun | 403 | 403 | 403 | Kendi takımı hariç; onay sonrası kilitli (`409`) |
| `POST /api/vote` | 403 | Evet | Kendi takımı hariç | Evet | Evet | Evet | Evet | Evet | Etkinlik başına 1 oy (`votes` PK), sonuç öncesi |
| `POST /api/post, like, comment, report` | 403 | Herkes gönderi | Evet | Herkes gönderi | Herkes gönderi | Herkes gönderi | Evet | Evet | `post` yalnız katılımcı/organizatör |
| `POST /api/hide, sponsor, income, expense, equipment, food, duty, dutyStatus, award, announce, issue, issueEligible, revoke` | 403 | 403 | 403 | 403 | 403 | 403 | Evet | Evet | Yalnız ilgili etkinlik organizatörü / sistem yöneticisi |

## 3. Otomatik Negatif Yetki Kanıtları

- `tests/api.spec.ts` (02, 03, 11, 12, 14, 16, 17, 22, 23)
- `tests/group1-compliance.spec.ts` (G1-01, G1-02, G1-03, G1-04)
- `tests/group3-compliance.spec.ts` (G3-03 ayrılan üye 403, G3-04 yaratıcı girdi izolasyonu)
- `tests/group4-compliance.spec.ts` (G4-03 başka eğitmen ücret izolasyonu)
- `tests/group5-compliance.spec.ts` (G5-02 erken tema gizliliği, G5-03 jüri atama ve kendi takımına oy 403)
- `tests/group6-compliance.spec.ts` (G6-03 13 kritik uç noktada 3 rol için 39 adet 403 denetimi)
