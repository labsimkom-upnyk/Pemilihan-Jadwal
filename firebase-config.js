/**
 * KONFIGURASI FIREBASE PROJECT KAMU
 *
 * Cara mengisi (3 menit):
 * 1. Buka https://console.firebase.google.com → Buat Project baru (gratis Spark plan).
 * 2. Klik ikon Web (</>) → Daftarkan Web App → Salin nilai `firebaseConfig` ke bawah ini.
 * 3. Aktifkan Firestore Database & Authentication (Email/Password) sesuai panduan di README.md.
 * 4. Salin isi file `firestore.rules` ke tab Firestore → Rules → Publish.
 *
 * Catatan keamanan:
 * `apiKey` Firebase Web bersifat publik secara desain (bukan rahasia server).
 * Keamanan data dijamin sepenuhnya oleh `firestore.rules` dan Firebase Authentication.
 */
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCwinsjrGqNWKeo8UpfZ2ebLtul01yrxAk',
  authDomain: 'pemilihan-jadwal.firebaseapp.com',
  projectId: 'pemilihan-jadwal',
  storageBucket: 'pemilihan-jadwal.firebasestorage.app',
  messagingSenderId: '824095966323',
  appId: '1:824095966323:web:99ba3b600c16a285725606'
};

export function isFirebaseConfigured() {
  const cfg = FIREBASE_CONFIG;
  return Boolean(
    cfg &&
      cfg.apiKey &&
      cfg.projectId &&
      !String(cfg.apiKey).startsWith('ISI_') &&
      !String(cfg.projectId).startsWith('ISI_')
  );
}
