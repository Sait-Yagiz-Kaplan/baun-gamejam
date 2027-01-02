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
