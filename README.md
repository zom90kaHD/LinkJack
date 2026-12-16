# Link Board — halaman link pribadi

Halaman **link-in-bio** ala Linktree: avatar, nama, bio, lalu tombol-tombol link.
Dibuat murni dengan **HTML, CSS, dan JavaScript** — tanpa framework, tanpa backend, tanpa internet.

## Cara buka

- Klik dua kali `index.html`, atau
- Klik dua kali `Buka Board.bat`

Disarankan **Google Chrome / Microsoft Edge** versi terbaru.

## Siapa bisa ngapain

| | Pengunjung (tanpa PIN) | Pemilik (setelah PIN) |
|---|---|---|
| Lihat profil & link | ✅ | ✅ |
| Klik link | ✅ | ✅ |
| Lihat link yang disembunyikan | ❌ | ✅ |
| Tambah / edit / hapus link | ❌ | ✅ |
| Ubah profil (foto, nama, bio) | ❌ | ✅ |
| Import / Export backup | ❌ | ✅ |

- Tombol **🔒 Masuk** di kanan atas untuk masuk mode pemilik.
- Sudah masuk → tombol jadi **🔓 Kunci**.
- **Ganti PIN** ada di footer (muncul hanya saat kamu masuk).

> Catatan jujur: PIN hanya penghalang di tampilan, **bukan enkripsi**.
> Orang yang paham DevTools tetap bisa melihat data yang tersimpan di browser.

## Fitur

- **Tambah link**: tombol `＋ Link` (khusus pemilik)
- **Thumbnail**: klik kotak gambar, drag & drop, atau paste `Ctrl+V`
- **Beberapa link per tombol**: link pertama jadi tombol utama, sisanya jadi chip kecil di bawahnya
- **Deskripsi**: satu baris penjelasan di bawah judul
- **Sembunyikan**: sembunyikan link dari pengunjung tanpa menghapus
- **Urutkan**: tombol ↑ ↓ untuk menggeser posisi link
- **Copy link**: ikon ⧉ di baris alat pemilik
- **Profil**: foto, nama, username, bio — lewat tombol `👤 Profil`
- **Ikon sosial media**: TikTok, Instagram, YouTube, X, WhatsApp, Website — isi username atau link di menu Profil
- **Tema terang / gelap**: tombol ☀️ / 🌙 di kanan atas, pilihan tersimpan otomatis
- Klik thumbnail untuk melihat gambar ukuran besar (`Esc` menutup)
- `Ctrl+Enter` saat mengisi form = simpan
- **Backup**: `⬇` menyimpan semua link + gambar + profil ke satu file `.json`; `⬆` memuatnya kembali

## Struktur file

```
index.html     -> struktur halaman
style.css      -> tampilan
app.js         -> semua logika (PIN, profil, link, upload, backup)
README.md      -> file ini
Buka Board.bat -> shortcut membuka halaman
```

## Ganti nama default

Di `index.html`:

```html
<body data-owner="Mariyo" data-owner-full="Mariyo Marcellinus">
```

- `data-owner` → nama pendek
- `data-owner-full` → nama lengkap (dipakai saat profil belum diisi)

Nama, username, dan bio yang kamu isi lewat `👤 Profil` akan menimpa nilai default ini.

## Penyimpanan data

Data disimpan **di browser perangkat ini** memakai IndexedDB (cadangan otomatis ke localStorage bila IndexedDB tidak tersedia).

- Data tetap ada walau file HTML ditutup atau folder dipindah.
- Data terikat pada browser yang dipakai. Buka di browser lain = halaman kosong.
- Jangan pakai mode Incognito — data hilang saat jendela ditutup.
- Pindah komputer/browser: `⬇` (export) dulu, lalu `⬆` (import) di tempat baru.
- Menghapus data browser akan menghapus isi halaman, jadi rutin export.

## Lupa PIN?

PIN disimpan sebagai hash di `localStorage` dengan kunci `tiktok_board_pin_v1`.

1. Buka halaman di browser.
2. Tekan `F12` → tab **Application** (Chrome) / **Storage** (Firefox).
3. Pilih **Local Storage** pada halaman ini, hapus baris `tiktok_board_pin_v1`.
4. Tutup tab lalu buka lagi — akan diminta membuat PIN baru.

Menghapus PIN **tidak** menghapus link dan profil.
