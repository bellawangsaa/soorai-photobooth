# SooraiTA Photobooth: Hand-Tracking Photobooth (Design)

Tanggal: 2026-12-05
Status: Draft, menunggu approval

## 1. Intent

Website photobooth yang jalan di **laptop** (di sebuah acara/booth). Tamu cukup ketik nama, lalu semua interaksi foto dilakukan **dengan tangan di depan kamera**, tanpa sentuh laptop. Tangan dilacak pakai **MediaPipe** (`@mediapipe/tasks-vision`, HandLandmarker). Hasilnya photo strip yang bisa langsung diambil tamu lewat **QR code** di HP mereka.

**Mekanisme** meniru konsep TokiCam (video `Refrensi Photobooth .MP4`): jendela ala Windows 95/98 yang "dipegang" dan mengikuti tangan, lalu ikut tercetak di foto. Hasil akhirnya strip bertema retro-OS.

**Tampilan** mengikuti moodboard `Moodboard  Early vintage windows camera.png`: kios/mesin berbahan logam brushed silver, bingkai metal tebal di sekeliling layar, TV CRT tua, layar kecil dalam bezel, chrome ala Tamagotchi, dan lemari arcade. Kesannya *hardware retro yang fisik*, bukan pastel/flat.

Referensi alur dan teknis: https://photobooth2310.vercel.app/ (Belly's Bar). Alur intinya sama (nama → foto → hasil), tapi versi ini lebih ringkas, tanpa sentuh, dan hasilnya dikirim lewat QR, bukan binder.

## 2. Alur (loop)

```
[1. Nama] → [2. Foto: pinch → 3× countdown+jepret] → [3. Upload → QR, timer 60 dtk] → kembali ke [1]
```

### 2.1 Layar Nama
- Satu input "Nama kamu" dan tombol mulai (bisa juga tekan Enter).
- Nama wajib diisi, maksimal ±20 karakter, dibersihkan dari karakter aneh sebelum dipakai di nama file atau strip.
- Kamera dan model MediaPipe **sudah dimuat sejak awal**, jadi waktu tamu masuk layar 2 tracking langsung jalan.

### 2.2 Layar Foto
- Preview kamera besar dan di-mirror, dibingkai bezel metal ala kios/CRT.
- **Jendela Windows 9x** dirender di atas video:
  - **Dua tangan terlihat (keputusan user: "dipegang di sisi"):** ujung telunjuk kiri dan kanan menempel di **titik tengah tepi kiri dan kanan** jendela. Lebar jendela = jarak antar telunjuk. Tinggi = lebar × rasio tetap (4:3, landscape). **Sudut garis antar telunjuk menentukan kemiringan** jendela, jadi kalau satu tangan lebih tinggi jendelanya ikut miring. Lebar dibatasi minimum/maksimum supaya tidak terlalu kecil atau keluar layar. Isi jendela dipotong dari area kamera yang tertutup jendela yang sudah diputar itu.
  - **Satu tangan:** jendela berukuran tetap "tergantung" di tangan itu (menempel di titik telunjuk/jempol).
  - **Tanpa tangan:** jendela tidak tampil.
  - Isi jendela adalah potongan kamera di area itu dengan efek retro (pixelate/dither/warna terbatas), dengan title bar `nama_favourite_person.jpeg` dan tombol `_ □ ×`.
  - Pergerakannya di-*smoothing* supaya tidak bergetar.
- **Pinch = trigger.** Ujung jempol dan telunjuk didekatkan lalu **ditahan ±0,5 detik**. Selama ditahan, muncul indikator kecil yang terisi di dekat jari. Setelah penuh, urutan foto dimulai.
- **Urutan foto:** 3 kali [countdown 3-2-1 → flash → jepret], otomatis tanpa perlu pinch lagi. Setelah pinch pertama, tangan bebas untuk pose atau memegang jendela.
- Setiap jepretan menyimpan frame kamera **beserta jendela retro yang sedang tampil**, jadi jendela ikut tercetak di foto seperti TokiCam.
- Slot 1/2/3 di pinggir layar terisi seiring foto diambil.
- **Cadangan:** tombol **Spasi** juga memulai urutan yang sama (kalau tracking gagal atau cahaya buruk). Pinch tidak bisa memicu urutan kedua selama urutan pertama berjalan.
- Petunjuk singkat di layar: "Cubit & tahan untuk mulai 🤏".

### 2.3 Layar QR
- Strip disusun di browser (canvas), di-export jadi JPEG, lalu di-upload ke **Vercel Blob**.
- Selama upload tampil status "Menyimpan…" bergaya progress bar Windows.
- Setelah berhasil, tampil:
  - preview strip,
  - **QR code** yang mengarah ke `https://<domain>/p/<id>`,
  - **timer 60 detik** (gaya jam digital, seperti di moodboard),
  - tombol "Selesai" untuk kembali lebih cepat.
- Timer habis atau "Selesai" ditekan → reset semua state → kembali ke Layar Nama.
- **Kalau upload gagal (keputusan user: simpan lokal, upload belakangan):**
  - Upload dicoba otomatis beberapa kali (misalnya 3× dalam ±10 detik). Selama itu tetap tampil "Menyimpan…".
  - Kalau tetap gagal, strip **disimpan di laptop** dalam antrean IndexedDB. Sebagai cadangan kedua, strip juga **otomatis terdownload** ke folder Downloads laptop dengan nama `nama_YYYYMMDD-HHMMSS.jpg` *(keputusan Claude)*.
  - Layar QR berubah jadi **mode offline**: preview strip besar, pesan "Internet lagi bermasalah. Foto layar ini, atau minta fotomu ke panitia dengan nama **{nama}**", dan timer 60 detik yang sama serta tombol "Selesai".
  - Antrean di-upload ulang otomatis di background begitu online lagi (event `online` + percobaan berkala), tanpa mengganggu tamu yang sedang foto. Setelah berhasil, item dihapus dari antrean. Tidak ada QR susulan untuk tamu yang sudah pergi; panitia bisa mengirim manual dari folder Downloads.
  - Indikator kecil di pojok layar (gaya ikon tray Windows) menunjukkan jumlah foto yang masih mengantre.
- Timer 60 detik baru mulai setelah QR (atau layar mode offline) tampil.

### 2.4 Halaman Download `/p/[id]` (dibuka di HP tamu)
- Halaman mobile bergaya retro yang sama, berisi gambar strip dan tombol **Download** besar.
- Kalau foto sudah dihapus atau tidak ada: pesan "Foto sudah kedaluwarsa".

## 3. Hasil: Photo Strip

- **3 foto**, layout strip vertikal, satu desain frame tetap (tidak ada pilihan layout/filter/frame).
- Frame bertema retro-OS + kios silver dengan palet brand (lihat 4.1): setiap foto punya title bar jendela, ada taskbar bawah berisi nama tamu, tanggal, dan **logo Beyond The Visual** (mengikuti aturan logo 4.3).
- Ukuran output kira-kira 1200×3600 px atau mendekati rasio strip, JPEG kualitas ±0,85 (target < 1 MB).
- Konten frame (nama acara, logo, teks) ditaruh dalam satu file config supaya gampang diganti per event.

## 4. Arah Visual

Dua sumber dipakai bersamaan, baik di booth maupun di halaman `/p/[id]` dan di strip:
- **Moodboard** (`Moodboard  Early vintage windows camera.png`) menentukan *bentuk*: kios/hardware retro, bezel metal, CRT, chrome.
- **Brand book** (`Soorai & Beyond the Visual Brand book.pdf`) menentukan *identitas*: warna, font, dan logo.

Moodboard sendiri sudah punya kios dengan layar merah, jadi cocok dengan Vermilion. Rumusnya: **casing/hardware = silver & chrome (moodboard), isi layar dan aksen = palet brand.**

### 4.1 Palet (dari brand book hlm. 20–21)

| Nama | HEX | Pemakaian |
|---|---|---|
| Obsidian | `#111114` | latar layar, teks utama di atas terang |
| Oxblood | `#5E1B10` | latar sekunder, bayangan aksen |
| Vermilion | `#C72B08` | aksen utama: tombol, countdown, indikator pinch, title bar jendela aktif |
| Dark Cocoa | `#38291D` | latar alternatif/tekstur |
| Cloud Mist | `#C0D0DE` | aksen dingin (cocok dengan nuansa silver/chrome) |
| Soft Ivory | `#F2F1EB` | latar terang, teks di atas gelap |

Catatan: di brand book, Cloud Mist tertulis `HEX #DCD7B1`, tapi nilai RGB-nya (192, 208, 222) dan warna yang tampil adalah biru muda = **`#C0D0DE`**. Yang dipakai `#C0D0DE`.

Silver/chrome (casing) **bukan warna brand**. Dibuat dengan gradien abu netral dan tekstur brushed metal, dan tidak dipakai untuk teks atau logo.

### 4.2 Tipografi (brand book hlm. 14)
- **Instrument Serif** (regular & italic) untuk judul dan headline, misalnya "Masukkan nama kamu", "Scan untuk ambil fotomu". Tersedia di Google Fonts.
- **Open Sauce** (Light–Extrabold) untuk body, label, tombol. Gratis (Open Sauce One/Sans, open-source). Di-self-host di project.
- **Pengecualian bertema retro:** title bar jendela Windows 9x, taskbar, dan jam digital boleh memakai font pixel/sistem retro, karena itu elemen "hardware/OS" dari moodboard, bukan teks brand.

### 4.3 Logo (brand book hlm. 12–19, 31–39)
- File tersedia: `BTV Logo white.png` (logo "Beyond The Visual by SOORAI STUDIO", versi putih/ivory, 2050×522, transparan).
- **Penempatan:** layar Nama (besar, di atas form), sudut layar Foto dan QR (kecil), taskbar strip foto, dan halaman `/p/[id]`.
- **Aturan wajib** dari brand book:
  - Ukuran minimum **24 px tinggi** di web/digital (logogram Soorai: 20 px).
  - Jaga **clear space** di sekeliling logo (kira-kira setinggi huruf kapital logo), jangan ada elemen lain di area itu.
  - Logo putih hanya di atas latar gelap/kontras tinggi (Obsidian, Oxblood, Vermilion, Dark Cocoa, foto kontras tinggi). Di atas Soft Ivory/terang pakai versi hitam.
  - **Dilarang:** memutar/memiringkan, flip/mirror, stretch/compress, mengubah warna/dua warna, gradien, stroke/outline, drop shadow keras, menaruh di atas latar kontras rendah, atau mengubah susunan logo.
- **Konsekuensi untuk desain booth:** logo **tidak boleh** ditaruh di dalam jendela retro yang miring/mengikuti tangan, tidak boleh kena efek dither/pixelate/scanline/CRT, dan tidak boleh ikut ter-mirror bersama video. Logo selalu di layer UI tetap yang tegak.
- **Versi hitam (keputusan Claude, sementara):** karena baru ada file putih, versi hitam dibuat dengan mewarnai ulang PNG putih ke Obsidian `#111114` secara solid (bentuk tidak diubah). Diganti file resmi kalau sudah tersedia.

### 4.4 Elemen
- Bezel metal tebal dengan sekrup/ventilasi, efek scanline/CRT tipis pada preview kamera (bukan pada logo), jam digital untuk countdown dan timer QR.
- Jendela Windows 9x memakai title bar Vermilion (aktif) atau Obsidian/abu (non-aktif) dengan teks Soft Ivory.
- Strip foto: latar Obsidian atau Vermilion, logo putih di taskbar bawah, tanggal, nama tamu.
- Animasi: flash saat jepret, jendela "pop" muncul, transisi layar seperti menyalakan CRT.
- Desain detail dikerjakan builder memakai skill `frontend-design` / `ui-ux-pro-max`, dicek dengan `web-design-guidelines`.

## 5. Teknis

- **Framework:** Next.js (App Router) + TypeScript, deploy di Vercel.
- **Hand tracking:** `@mediapipe/tasks-vision` HandLandmarker, `runningMode: "VIDEO"`, `numHands: 2`, delegate GPU dengan fallback CPU. File WASM di-host sendiri di `public/` (lihat skill `mediapipe-wasm-setup`), dan model `.task` juga di-host sendiri supaya tidak bergantung CDN saat acara. Semua kode MediaPipe hanya jalan di client (tanpa SSR).
- **Deteksi pinch:** jarak landmark 4 (ujung jempol) ke 8 (ujung telunjuk), dinormalisasi dengan ukuran tangan (misalnya jarak 0→9), dengan hysteresis supaya tidak berkedip. Threshold dan durasi tahan disimpan sebagai konstanta yang mudah di-tune.
- **Render:** video + overlay canvas. Komposit foto dibuat di canvas offscreen (frame kamera + jendela retro + frame strip).
- **Upload:** Vercel Blob *client upload* (`@vercel/blob/client` + route handler `/api/upload` untuk token). Nama file acak (id tidak bisa ditebak). Token Blob hanya ada di server.
- **Keamanan upload (keputusan Claude):** `/api/upload` hanya memberi token kalau request membawa *booth key* rahasia (env `BOOTH_KEY`, dimasukkan sekali di laptop lewat URL `/?key=...` lalu disimpan di localStorage). Token dibatasi ke `image/jpeg` dan maksimal ±3 MB. Tujuannya supaya orang luar tidak bisa menghabiskan kuota Blob.
- **Banyak orang di frame (keputusan Claude):** maksimal satu jendela. Kalau terdeteksi dua tangan, jendela dibentang di antara keduanya walau dari orang berbeda (ikut seru, gaya TokiCam). Pinch dari tangan mana pun bisa memicu. Tidak ada logika pemilihan orang.
- **QR:** dibuat di client (misalnya library `qrcode`).
- **Retensi:** foto dihapus otomatis **setelah 7 hari** lewat Vercel Cron harian yang menghapus blob berumur > 7 hari.
- **Halaman `/p/[id]`:** server component yang mengambil URL blob berdasarkan id; tombol download memakai URL blob dengan `download`.

## 6. Goals / Non-goals / Anti-goals

**Goals**
- Tamu bisa menyelesaikan satu sesi tanpa menyentuh laptop setelah mengetik nama.
- Jendela retro mengikuti tangan dengan mulus (target ≥ 24 fps di laptop biasa).
- QR bisa di-scan dan foto bisa didownload di HP dalam waktu 60 detik.

**Non-goals (versi ini)**
- Pilihan filter, layout, atau frame.
- Galeri/binder semua foto, halaman admin.
- Cetak foto fisik.
- Mode HP/tablet untuk booth (booth hanya laptop landscape). Hanya halaman `/p/[id]` yang mobile.
- Stiker tempel (ada di TokiCam). Bisa jadi tambahan setelah versi ini.

**Anti-goals (gagal walau "jalan")**
- Pinch sering kepicu tanpa sengaja, atau malah susah dipicu.
- Jendela bergetar atau tertinggal jauh dari tangan.
- Tampilan terlihat seperti template web modern biasa, bukan hardware retro sesuai moodboard.
- Tamu kehabisan waktu 60 detik karena upload lambat.

## 7. Constraints

- Jalan di Chrome di laptop (macOS) dengan webcam bawaan, layar landscape, fullscreen.
- Butuh internet untuk upload dan QR. Tanpa internet, booth tetap bisa memotret (mode offline, lihat 2.3), dengan syarat halaman dan model MediaPipe sudah termuat sebelumnya.
- Kamera butuh HTTPS (Vercel) atau localhost.
- Paket gratis (Hobby) Vercel Blob terbatas (±1 GB). Retensi 7 hari menjaga pemakaian tetap kecil.

## 8. Approaches yang Dipertimbangkan

**Penyimpanan foto (untuk QR):**
- **Vercel Blob (dipilih).** Upload cepat, halaman download sendiri yang bersih di HP, setup satu klik, dan bisa auto-hapus. Kekurangan: kuota gratis kecil.
- Google Drive via Apps Script (dipakai di referensi). Kuota besar dan foto terkumpul di Drive, tapi upload lambat, pengalaman download di HP ribet, dan rawan error deploy ulang skrip. Tidak dipilih.
- Supabase/Cloudinary. Mirip Blob tapi butuh akun tambahan. Tidak dipilih.

**Stack:**
- **Next.js (dipilih).** Booth, endpoint upload, dan halaman `/p/[id]` ada dalam satu project. Skill MediaPipe yang terpasang ditulis untuk Next.js.
- Vite + React. Endpoint dan halaman download harus dirakit manual. Tidak dipilih.
- HTML/JS biasa. Sulit untuk halaman download dan keamanan token. Tidak dipilih.

## 9. Keputusan User vs Keputusan Claude

**Diputuskan user:** dipakai di laptop; alur 4 langkah (nama → foto dengan pinch+countdown → QR 60 detik → kembali); mekanisme TokiCam dengan visual moodboard; Vercel Blob; Next.js; daftar detail di bawah ini (disetujui sekaligus).

**Diputuskan user setelah review:** jendela dipegang di sisi kiri/kanan dengan rasio tetap dan bisa miring; kalau internet mati, foto disimpan di laptop dan di-upload belakangan.

**Ditambahkan user:** logo `BTV Logo white.png` dan brand book Soorai & Beyond the Visual wajib dipakai di booth, strip, dan web. Moodboard tetap jadi acuan bentuk.

**Keputusan Claude (belum dicek user):** cara menggabungkan moodboard dan brand (casing silver, layar dan aksen warna brand); Cloud Mist pakai `#C0D0DE`; font pixel hanya untuk elemen OS retro; logo tidak pernah masuk jendela miring atau efek; versi hitam logo dibuat sementara dari PNG putih; booth key untuk mengamankan upload; satu jendela walau ada banyak orang; auto-download ke folder Downloads saat offline; 3× retry sebelum masuk mode offline; rasio jendela 4:3.

**Usulan Claude yang disetujui user:** strip 3 foto; satu pinch memulai 3 jepretan otomatis; pinch ditahan ±0,5 detik dengan indikator; jendela di antara dua tangan atau tergantung di satu tangan; nama di title bar, taskbar, dan strip; tombol "Selesai"; auto-hapus 7 hari; Spasi sebagai cadangan; tombol coba lagi saat upload gagal; tanpa pilihan filter/frame.

## 10. Diserahkan ke Builder

- Detail visual dan aset frame strip (dalam arah visual bagian 4).
- Efek isi jendela (pixelate/dither/dll.), smoothing, dan nilai threshold pinch.
- Struktur folder, nama komponen, dan pilihan library QR.
- Animasi dan transisi.
