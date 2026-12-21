# Backend Web Gabut (Cloudflare)

Sejak 21 Desember 2026 backend pesan anonim berjalan di Cloudflare, tanpa layanan Google:

- Worker: `web-gabut` — https://web-gabut.ulissayang10.workers.dev/
  - `GET /` mengembalikan `{ result: "success", data: [{ pesan, timestamp }] }`
  - `POST /` menerima form field `pesan` (maks. 1000 karakter, rate-limit 5 pesan/menit/IP)
- Penyimpanan: Workers KV namespace `web-gabut`, kunci `messages` (array JSON, maks. 1000 pesan terakhir).
- Kode Worker ada di `backend/worker.js`; binding KV bernama `DB`.

GitHub Pages (statis) + Worker/KV tidak pause karena lama tidak diakses, jadi situs tetap hidup tanpa ping berkala. Repo harus tetap public agar GitHub Pages gratis jalan.
