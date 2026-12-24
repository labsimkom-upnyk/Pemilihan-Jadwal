# Sistem Rebutan Jadwal Praktikum — Wajib Login Email UPN (`@student.upnyk.ac.id`)

Versi statis **GitHub Pages + Firebase Auth (Google Sign-In) + Cloud Firestore**:
- Praktikan **wajib login terlebih dahulu** memakai email resmi mahasiswa **`<NIM>@student.upnyk.ac.id`** (contoh: `112230073@student.upnyk.ac.id`).
- Nomor **NIM otomatis diekstrak dari email kampus** dan dikunci secara kriptografis oleh `firestore.rules` (anti-joki NIM & anti-input NIM teman).
- Saat war jadwal berlangsung, **tidak ada lagi formulir input NIM/Nama/Kelas/WA** — cukup klik Plug lalu tekan **Konfirmasi & Kunci Jadwal (1-klik)**.
- **Panel Asisten** menampilkan rekap real-time, integrasi Whitelist NIM (opsional, juga otomatis melengkapi kolom Nama & Kelas resmi pada rekap), dan ekspor **Excel Final (`.xlsx` 3 sheet)** + **CSV**.

---

## Langkah Setup Firebase (Sekali Saja, ±5 Menit)

### 1. Buat Project Firebase (Gratis — Paket Spark)
1. Buka [Firebase Console](https://console.firebase.google.com) → klik **Create a project**.
2. Daftarkan aplikasi Web (ikon **`</>`**) → salin objek `firebaseConfig`.
3. Tempel ke file **`firebase-config.js`** menggantikan nilai `ISI_...`.

### 2. Aktifkan Login Google (Wajib untuk Praktikan) & Email/Password (Asisten)
1. Di Firebase Console → **Build → Authentication** → **Get started**.
2. Di tab **Sign-in method**:
   - Aktifkan **Google** → pilih support email → **Save** *(wajib untuk login `@student.upnyk.ac.id`)*.
   - Aktifkan **Email/Password** → **Save** *(untuk login asisten)*.
3. Di tab **Users**, klik **Add user** untuk membuat akun asisten → **salin User UID**-nya.
4. Di tab **Settings → Authorized domains**, pastikan `localhost` ada (untuk uji lokal) dan tambahkan `<username-github>.github.io` (tanpa `https://` dan tanpa path) agar popup Google Sign-In tidak diblokir.

### 3. Aktifkan Cloud Firestore & Pasang `firestore.rules`
1. Di Firebase Console → **Build → Firestore Database** → **Create database** → pilih region `asia-southeast2` (Jakarta) atau `asia-southeast1` (Singapore) → **Start in production mode**.
2. Di tab **Data**, klik **Start collection**:
   - **Collection ID**: `admins`
   - **Document ID**: *(tempel User UID asisten dari langkah 2)*
   - Field: `active` | Tipe: `boolean` | Value: `true` → **Save**.
3. Di tab **Rules**, salin **seluruh isi file `firestore.rules`** → tempel → klik **Publish**.

### 4. Publikasikan ke GitHub Pages
1. Upload seluruh isi folder ini ke repositori GitHub (branch `main`).
2. Buka **Settings → Pages** → pilih **Branch: `main` / `/ (root)`** → **Save**.
3. Buka link GitHub Pages, masuk ke **Panel Asisten**, lalu klik **Inisialisasi 15 Plug & Pengaturan Awal**.
