import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  runTransaction,
  writeBatch,
  serverTimestamp,
  Timestamp,
  query,
  orderBy
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';

import { FIREBASE_CONFIG, isFirebaseConfigured } from '../firebase-config.js';
import {
  UPN_STUDENT_DOMAIN,
  UPN_NIM_REGEX,
  SOFTWARE_1_OPTIONS,
  SOFTWARE_2_OPTIONS,
  MANDATORY_SOFTWARE,
  ACARA_LIST,
  DAYS_ORDER,
  DEFAULT_SW_QUOTA,
  DEFAULT_SESSION_QUOTA,
  DEFAULT_TOTAL_QUOTA,
  DEFAULT_PLUGS,
  DEFAULT_CONFIG,
  getHolidaysForDay,
  extractNimFromUpnEmail,
  normalizeNim,
  normalizeText,
  generateTicketCode
} from './schedule-data.js';
import {
  exportFinalExcel,
  exportFinalCsv,
  parseWhitelistText,
  parseWhitelistFile
} from './excel-client.js';

// ==================== STATE ====================
const state = {
  previewMode: !isFirebaseConfigured(),
  db: null,
  auth: null,

  config: { ...DEFAULT_CONFIG },
  configExists: false,
  plugs: [],
  prevFilledById: new Map(),
  activeDay: 'ALL',
  selectedByPlug: new Map(), // plugId -> { sw1, sw2 }
  onlyAvailable: false,
  isBooking: false,
  isRefreshingPlugs: false,
  refreshCooldownUntil: 0,

  // Logged-in UPN Student session
  student: null, // { uid, email, nim, displayName }
  myRegistration: null,
  studentUnsubs: [],

  // Logged-in Admin session
  adminUser: null,
  isAdminVerified: false,
  registrationsRaw: [],
  whitelistMap: new Map(),
  adminUnsubs: [],

  // Tracks whether user clicked Admin Google login vs Student Google login
  pendingAdminLogin: false
};

// Preview Mode in-memory store (dipakai HANYA ketika firebase-config.js belum diisi)
const demoStore = {
  config: { ...DEFAULT_CONFIG },
  plugs: DEFAULT_PLUGS.map((p) => ({
    ...p,
    filled: 0,
    sw1Filled: { Micromine: 0, Minescape: 0 },
    sw2Filled: { Deswik: 0, Vulcan: 0 },
    lastBookedNim: ''
  })),
  registrations: new Map(),
  whitelist: new Map()
};

const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toJsDate(ts) {
  if (!ts) return null;
  if (ts instanceof Date) return ts;
  if (typeof ts.toDate === 'function') return ts.toDate();
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatWib(dateOrTs, withMs = false) {
  const d = toJsDate(dateOrTs);
  if (!d) return '-';
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const pad = (n, l = 2) => String(n).padStart(l, '0');
  const base = `${pad(wib.getUTCDate())}/${pad(wib.getUTCMonth() + 1)}/${wib.getUTCFullYear()} ${pad(wib.getUTCHours())}:${pad(wib.getUTCMinutes())}:${pad(wib.getUTCSeconds())}`;
  return withMs ? `${base}.${pad(wib.getUTCMilliseconds(), 3)} WIB` : `${base} WIB`;
}

function toWibDatetimeLocalValue(dateOrTs) {
  const d = toJsDate(dateOrTs);
  if (!d) return '';
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(wib.getUTCDate())}T${pad(wib.getUTCHours())}:${pad(wib.getUTCMinutes())}`;
}

function parseWibDatetimeLocal(val) {
  const s = String(val || '').trim();
  if (!s) return null;
  // Format input datetime-local "YYYY-MM-DDTHH:mm" dianggap WIB (+07:00)
  const d = new Date(`${s}:00+07:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function getCloseAtDate() {
  return toJsDate(state.config.closeAt);
}

function isDeadlineExpired() {
  const d = getCloseAtDate();
  return Boolean(d && Date.now() >= d.getTime());
}

function isWindowActive() {
  return Boolean(state.config.registrationOpen) && !isDeadlineExpired();
}

function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (days > 0) return `${days}h ${pad(hrs)}j ${pad(mins)}m ${pad(secs)}d`;
  return `${pad(hrs)}j ${pad(mins)}m ${pad(secs)}d`;
}

function showToast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('toastContainer').appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3800);
}

function setLiveIndicator(mode, text) {
  $('liveBadge').className = `live-badge ${mode} hidden`;
  $('liveText').textContent = text;
}

// ==================== NAVIGATION ====================
function switchView(viewName) {
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });
  document.querySelectorAll('.view').forEach((sec) => sec.classList.remove('active'));
  const map = { schedule: 'viewSchedule', admin: 'viewAdmin' };
  $(map[viewName])?.classList.add('active');
}

document.querySelectorAll('.nav-tab').forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

// ==================== BACKEND INITIALIZATION ====================
function initBackend() {
  if (state.previewMode) {
    $('setupBanner').classList.remove('hidden');
    $('backendLabel').textContent = 'Pratinjau Lokal (Belum Terhubung Firebase)';
    $('prodGoogleLoginBox').classList.add('hidden');
    $('previewStudentLoginForm').classList.remove('hidden');
    $('adminGoogleDivider').classList.add('hidden');
    $('btnAdminGoogleLogin').classList.add('hidden');
    $('adminLoginSubtitle').innerHTML =
      'Sedang dalam <strong>Mode Pratinjau Lokal</strong>. Masukkan email &amp; password apa saja untuk melihat simulasi Panel Asisten.';
    setLiveIndicator('connecting', 'PRATINJAU LOKAL');
    syncFromDemoStore();
    return;
  }

  try {
    const app = initializeApp(FIREBASE_CONFIG);
    state.db = getFirestore(app);
    state.auth = getAuth(app);
    $('backendLabel').textContent = `Firestore • ${FIREBASE_CONFIG.projectId}`;
    listenConfigPublic();
    watchFirebaseAuth();
  } catch (err) {
    setLiveIndicator('offline', 'Gagal Inisialisasi Firebase');
    showToast(`Gagal menghubungkan Firebase: ${err.message}`, 'error');
  }
}

function normalizePlugRecord(id, data) {
  const sw1Quota = {
    Micromine: Number(data.sw1Quota?.Micromine ?? DEFAULT_SW_QUOTA),
    Minescape: Number(data.sw1Quota?.Minescape ?? DEFAULT_SW_QUOTA)
  };
  const sw2Quota = {
    Deswik: Number(data.sw2Quota?.Deswik ?? DEFAULT_SW_QUOTA),
    Vulcan: Number(data.sw2Quota?.Vulcan ?? DEFAULT_SW_QUOTA)
  };
  const sw1Filled = {
    Micromine: Number(data.sw1Filled?.Micromine ?? 0),
    Minescape: Number(data.sw1Filled?.Minescape ?? 0)
  };
  const sw2Filled = {
    Deswik: Number(data.sw2Filled?.Deswik ?? 0),
    Vulcan: Number(data.sw2Filled?.Vulcan ?? 0)
  };
  const quota = Number(data.quota ?? sw1Quota.Micromine + sw1Quota.Minescape);
  const filled = Number(data.filled ?? 0);
  const remaining = Math.max(0, quota - filled);
  const dayKey = data.dayKey || String(data.dayId || '').split(',')[0].trim() || 'Senin';
  return {
    id,
    plugNumber: Number(data.plugNumber),
    dayKey,
    dateIso: data.dateIso,
    dateLabel: data.dateLabel,
    dayId: data.dayId || dayKey,
    shift: Number(data.shift),
    waktu: data.waktu,
    mandatorySoftware: data.mandatorySoftware || MANDATORY_SOFTWARE,
    sw1Quota,
    sw2Quota,
    sw1Filled,
    sw2Filled,
    quota,
    filled,
    remaining,
    isFull: remaining <= 0
  };
}

function getSwRemaining(plug, sw1, sw2) {
  const q1 = Number(plug.sw1Quota?.[sw1] ?? DEFAULT_SW_QUOTA);
  const f1 = Number(plug.sw1Filled?.[sw1] ?? 0);
  const q2 = Number(plug.sw2Quota?.[sw2] ?? DEFAULT_SW_QUOTA);
  const f2 = Number(plug.sw2Filled?.[sw2] ?? 0);
  return {
    sw1Quota: q1,
    sw1Filled: f1,
    sw1Rem: Math.max(0, q1 - f1),
    sw2Quota: q2,
    sw2Filled: f2,
    sw2Rem: Math.max(0, q2 - f2),
    canBookPair: f1 < q1 && f2 < q2 && plug.filled < plug.quota
  };
}

function syncFromDemoStore() {
  state.config = { ...demoStore.config };
  state.configExists = true;
  if (state.student) {
    state.myRegistration = demoStore.registrations.get(state.student.nim) || null;
  } else {
    state.myRegistration = null;
  }
  applyPlugsSnapshot(demoStore.plugs.map((p) => normalizePlugRecord(p.id, p)));
  if (state.isAdminVerified) {
    state.registrationsRaw = Array.from(demoStore.registrations.values());
    state.whitelistMap = new Map(demoStore.whitelist);
    renderAdminDashboard();
  }
}

function listenConfigPublic() {
  onSnapshot(
    doc(state.db, 'config', 'main'),
    (snap) => {
      if (snap.exists()) {
        state.configExists = true;
        state.config = { ...DEFAULT_CONFIG, ...snap.data() };
      } else {
        state.configExists = false;
        state.config = { ...DEFAULT_CONFIG };
      }
      renderHeaderAndKpi();
      renderScheduleGrid();
      updateInitDbCard();
    },
    (err) => {
      setLiveIndicator('offline', 'Koneksi Terputus');
      showToast(`Gagal membaca config/main: ${err.message}`, 'error');
    }
  );
}

function stopStudentListeners() {
  state.studentUnsubs.forEach((u) => {
    try {
      u();
    } catch {
      // Ignore
    }
  });
  state.studentUnsubs = [];
}

function stopAdminListeners() {
  state.adminUnsubs.forEach((u) => {
    try {
      u();
    } catch {
      // Ignore
    }
  });
  state.adminUnsubs = [];
}

function startPlugsListener() {
  const plugsQuery = query(collection(state.db, 'plugs'), orderBy('plugNumber', 'asc'));
  return onSnapshot(
    plugsQuery,
    (snap) => {
      setLiveIndicator('connected', 'LIVE • Real-time');
      const list = snap.docs.map((d) => normalizePlugRecord(d.id, d.data()));
      applyPlugsSnapshot(list);
      updateInitDbCard();
    },
    (err) => {
      setLiveIndicator('offline', 'Error Firestore');
      showToast(`Gagal sinkronisasi jadwal: ${err.message}`, 'error');
    }
  );
}

async function fetchPlugsOnce({ manual = false } = {}) {
  if (state.previewMode) {
    renderHeaderAndKpi();
    renderScheduleGrid();
    return;
  }
  const now = Date.now();
  if (manual && now < state.refreshCooldownUntil) return;
  if (state.isRefreshingPlugs) return;

  state.isRefreshingPlugs = true;
  const btn = $('btnRefreshPlugs');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Memuat...';
  }
  if (manual) {
    state.refreshCooldownUntil = now + 3000;
  }

  try {
    const plugsQuery = query(collection(state.db, 'plugs'), orderBy('plugNumber', 'asc'));
    const snap = await getDocs(plugsQuery);
    setLiveIndicator('connected', state.isAdminVerified ? 'LIVE • Real-time' : 'ONLINE • Mode Hemat');
    const list = snap.docs.map((d) => normalizePlugRecord(d.id, d.data()));
    applyPlugsSnapshot(list);
    updateInitDbCard();
    if (manual) showToast('Kuota sesi diperbarui.', 'success');
  } catch (err) {
    setLiveIndicator('offline', 'Error Firestore');
    showToast(`Gagal memuat kuota jadwal: ${err.message}`, 'error');
  } finally {
    state.isRefreshingPlugs = false;
    if (btn) {
      if (manual) {
        const remainingMs = Math.max(0, state.refreshCooldownUntil - Date.now());
        setTimeout(() => {
          btn.disabled = false;
          btn.textContent = 'Refresh Kuota';
        }, remainingMs);
      } else {
        btn.disabled = false;
        btn.textContent = 'Refresh Kuota';
      }
    }
  }
}

async function fetchMyRegistrationOnce(nim) {
  try {
    const snap = await getDoc(doc(state.db, 'registrations', nim));
    if (snap.exists()) {
      const data = snap.data();
      state.myRegistration = {
        ...data,
        nim: snap.id,
        plugNumber: Number(data.plugNumber),
        shift: Number(data.shift),
        createdAtDate: toJsDate(data.createdAt)
      };
    } else {
      state.myRegistration = null;
    }
  } catch {
    state.myRegistration = null;
  }
  renderStudentGateAndLockedCard();
  renderScheduleGrid();
}

function startStudentListeners(nim) {
  stopStudentListeners();
  setLiveIndicator('connecting', 'Memuat Jadwal...');
  // Mode hemat Spark: ambil data 1x saat login (tanpa broadcast onSnapshot ke 280 layar)
  fetchPlugsOnce({ manual: false });
  fetchMyRegistrationOnce(nim);
}

function startAdminListeners() {
  stopAdminListeners();

  // Pastikan Plugs tetap sinkron walaupun Admin tidak pakai email student UPN
  const unsubPlugs = startPlugsListener();

  const unsubRegs = onSnapshot(
    collection(state.db, 'registrations'),
    (snap) => {
      state.registrationsRaw = snap.docs.map((d) => {
        const data = d.data();
        return {
          ...data,
          nim: d.id,
          plugNumber: Number(data.plugNumber),
          shift: Number(data.shift),
          createdAtDate: toJsDate(data.createdAt)
        };
      });
      renderAdminDashboard();
    },
    (err) => showToast(`Gagal membaca registrations: ${err.message}`, 'error')
  );

  const unsubWl = onSnapshot(
    collection(state.db, 'whitelist'),
    (snap) => {
      const m = new Map();
      snap.docs.forEach((d) => {
        const data = d.data();
        m.set(d.id, {
          nim: d.id,
          nama: data.nama || '',
          kelas: data.kelas || ''
        });
      });
      state.whitelistMap = m;
      renderAdminDashboard();
    },
    (err) => showToast(`Gagal membaca whitelist: ${err.message}`, 'error')
  );

  state.adminUnsubs.push(unsubPlugs, unsubRegs, unsubWl);
}

// ==================== AUTH STATE WATCHER (FIREBASE) ====================
function watchFirebaseAuth() {
  onAuthStateChanged(state.auth, async (user) => {
    stopStudentListeners();
    stopAdminListeners();
    $('adminUidHelper').classList.add('hidden');
    $('gateLoginError').classList.add('hidden');

    if (!user) {
      state.student = null;
      state.myRegistration = null;
      state.adminUser = null;
      state.isAdminVerified = false;
      setLiveIndicator('connecting', 'Menunggu Login UPN');
      renderStudentGateAndLockedCard();
      showAdminLoggedIn(false);
      return;
    }

    const emailLower = String(user.email || '').trim().toLowerCase();
    const extractedNim = extractNimFromUpnEmail(emailLower);

    // Cek apakah akun ini terdaftar sebagai Admin di admins/{uid}
    let isAdminDocActive = false;
    try {
      const adminSnap = await getDoc(doc(state.db, 'admins', user.uid));
      isAdminDocActive = adminSnap.exists() && adminSnap.data().active === true;
    } catch {
      isAdminDocActive = false;
    }

    if (isAdminDocActive) {
      state.adminUser = user;
      state.isAdminVerified = true;
      $('adminCurrentEmail').textContent = user.email || user.uid;
      showAdminLoggedIn(true);
      updateInitDbCard();
      startAdminListeners();
    } else {
      state.adminUser = null;
      state.isAdminVerified = false;
      showAdminLoggedIn(false);
    }

    // Jika mahasiswa valid (@student.upnyk.ac.id & emailVerified)
    if (extractedNim && user.emailVerified) {
      state.student = {
        uid: user.uid,
        email: emailLower,
        nim: extractedNim,
        displayName: normalizeText(user.displayName || '')
      };
      renderStudentGateAndLockedCard();
      if (!isAdminDocActive) {
        startStudentListeners(extractedNim);
      } else {
        // Admin yang juga pakai email student: tetap dengar myRegistration
        const unsubMyReg = onSnapshot(doc(state.db, 'registrations', extractedNim), (snap) => {
          state.myRegistration = snap.exists()
            ? { ...snap.data(), nim: snap.id, createdAtDate: toJsDate(snap.data().createdAt) }
            : null;
          renderStudentGateAndLockedCard();
          renderScheduleGrid();
        });
        state.studentUnsubs.push(unsubMyReg);
      }
      state.pendingAdminLogin = false;
      return;
    }

    // Jika bukan email student UPN dan bukan admin aktif
    if (!isAdminDocActive) {
      if (state.pendingAdminLogin || $('viewAdmin').classList.contains('active')) {
        const helper = $('adminUidHelper');
        helper.innerHTML = `
          <strong>Akun berhasil login, tetapi UID belum terdaftar sebagai Admin di Firestore!</strong><br />
          Buka Firebase Console → Firestore Database → koleksi <code>admins</code> → Document ID:
          <div style="display:flex;align-items:center;gap:0.5rem;margin:0.45rem 0;">
            <code>${esc(user.uid)}</code>
            <button type="button" id="btnCopyUid" class="btn btn-xs btn-outline">Salin UID</button>
          </div>
          Tambahkan field <code>active</code> (boolean) = <code>true</code>, lalu masuk kembali.
        `;
        helper.classList.remove('hidden');
        $('btnCopyUid')?.addEventListener('click', () => {
          navigator.clipboard?.writeText(user.uid);
          showToast('UID disalin ke clipboard.', 'success');
        });
      } else {
        const errBox = $('gateLoginError');
        errBox.textContent = `Akses ditolak: email "${emailLower}" bukan email mahasiswa UPN resmi (<NIM>@${UPN_STUDENT_DOMAIN}). Silakan pilih akun kampus UPN kamu.`;
        errBox.classList.remove('hidden');
        showToast(`Wajib login dengan email @${UPN_STUDENT_DOMAIN}.`, 'error');
      }
      state.pendingAdminLogin = false;
      await signOut(state.auth);
      return;
    }

    // Admin login dengan akun non-student (misal gmail/email asisten) → arahkan ke tab Admin
    state.student = null;
    renderStudentGateAndLockedCard();
    state.pendingAdminLogin = false;
    switchView('admin');
  });
}

// ==================== STUDENT LOGIN HANDLERS ====================
$('btnGoogleUpnLogin').addEventListener('click', async () => {
  if (state.previewMode) return;
  $('gateLoginError').classList.add('hidden');
  const btn = $('btnGoogleUpnLogin');
  btn.disabled = true;

  try {
    state.pendingAdminLogin = false;
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({
      hd: UPN_STUDENT_DOMAIN,
      prompt: 'select_account'
    });
    await signInWithPopup(state.auth, provider);
  } catch (err) {
    if (err.code !== 'auth/popup-closed-by-user') {
      const box = $('gateLoginError');
      box.textContent =
        err.code === 'auth/unauthorized-domain'
          ? 'Domain website belum ditambahkan ke Authorized Domains di Firebase Console (Authentication → Settings → Authorized domains).'
          : `Gagal login Google: ${err.message}`;
      box.classList.remove('hidden');
    }
  } finally {
    btn.disabled = false;
  }
});

// Preview Mode Student Login Form
$('previewStudentLoginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const errBox = $('gateLoginError');
  errBox.classList.add('hidden');

  const email = $('previewEmailInput').value.trim().toLowerCase();
  const nim = extractNimFromUpnEmail(email);
  if (!nim) {
    errBox.textContent = `Format email ditolak! Wajib menggunakan format <NIM>@${UPN_STUDENT_DOMAIN} (contoh: 112230073@${UPN_STUDENT_DOMAIN}).`;
    errBox.classList.remove('hidden');
    return;
  }

  const displayName = normalizeText($('previewNameInput').value || `Praktikan ${nim}`);
  state.student = {
    uid: `demo-uid-${nim}`,
    email,
    nim,
    displayName
  };
  setLiveIndicator('connected', 'PRATINJAU AKTIF');
  syncFromDemoStore();
  renderStudentGateAndLockedCard();
  showToast(`Login berhasil! NIM otomatis terbaca: ${nim}`, 'success');
});

$('btnStudentLogout').addEventListener('click', async () => {
  if (state.previewMode) {
    state.student = null;
    state.myRegistration = null;
    setLiveIndicator('connecting', 'PRATINJAU LOKAL');
    renderStudentGateAndLockedCard();
    showToast('Keluar dari akun mahasiswa.', 'info');
    return;
  }
  await signOut(state.auth);
  showToast('Berhasil keluar dari akun UPN.', 'info');
});

// ==================== SNAPSHOT & UI RENDERING ====================
function applyPlugsSnapshot(plugsList) {
  const changedIds = new Set();
  if (state.plugs.length > 0) {
    for (const p of plugsList) {
      const prev = state.prevFilledById.get(p.id);
      if (prev !== undefined && prev !== p.filled) {
        changedIds.add(p.id);
      }
    }
  }

  state.plugs = plugsList;
  state.prevFilledById.clear();
  for (const p of plugsList) {
    state.prevFilledById.set(p.id, p.filled);
  }

  renderHeaderAndKpi();
  renderStudentGateAndLockedCard();
  renderScheduleGrid(changedIds);

  if (state.isAdminVerified) {
    renderAdminDashboard();
  }
}

function renderStudentGateAndLockedCard() {
  const loggedIn = Boolean(state.student);
  $('studentLoginGate').classList.toggle('hidden', loggedIn);
  $('studentMainArea').classList.toggle('hidden', !loggedIn);
  $('studentSessionPill').classList.toggle('hidden', !loggedIn);

  if (!loggedIn) return;

  $('sessionNimBadge').textContent = state.student.nim;
  $('sessionNameBadge').textContent = state.student.displayName || state.student.email;
  $('kpiMyNim').textContent = state.student.nim;

  // Kartu tiket/ringkasan atas (#myLockedCard) disembunyikan di halaman praktikan
  $('myLockedCard').classList.add('hidden');
}

function renderAcaraOverview() {
  const el = $('acaraOverviewGrid');
  if (!el) return;
  el.innerHTML = ACARA_LIST.map((ac) => {
    const swText = ac.slot1Software === ac.slot2Software
      ? `20 ${ac.slot1Software} (Wajib)`
      : `${ac.slot1Count} ${ac.slot1Software} + ${ac.slot2Count} ${ac.slot2Software}`;
    return `
      <div class="acara-item">
        <div class="acara-item-top">
          <span class="acara-code">${esc(ac.code)}</span>
          <span class="acara-range">${esc(ac.rangeLabel)}</span>
        </div>
        <div class="acara-title">${esc(ac.title)}</div>
        <div class="acara-meta">
          <span>Kuota/sesi: <strong>${esc(swText)}</strong></span>
        </div>
      </div>
    `;
  }).join('');
}

function getPlugSelection(plugId) {
  if (state.selectedByPlug.has(plugId)) {
    return state.selectedByPlug.get(plugId);
  }
  if (state.myRegistration && state.myRegistration.plugId === plugId) {
    return {
      sw1: state.myRegistration.software1 || SOFTWARE_1_OPTIONS[0],
      sw2: state.myRegistration.software2 || SOFTWARE_2_OPTIONS[0]
    };
  }
  return { sw1: SOFTWARE_1_OPTIONS[0], sw2: SOFTWARE_2_OPTIONS[0] };
}

function syncSoftwareSelectorUI() {
  // Inline per-row software selector; no top bar to sync.
}

function renderHeaderAndKpi() {
  const cfg = state.config;
  const active = isWindowActive();
  const expired = isDeadlineExpired();
  const closeAtDate = getCloseAtDate();

  $('siteTitle').textContent = cfg.practicumTitle;
  $('gateTitle').textContent = `Masuk — ${cfg.practicumTitle}`;
  document.title = `${cfg.practicumTitle} — UPNVY`;

  const pill = $('openStatusPill');
  pill.textContent = active ? 'DIBUKA' : expired ? 'BATAS WAKTU HABIS' : 'DITUTUP';
  pill.className = `status-pill ${active ? 'open' : 'closed'}`;

  const banner = $('announcementBanner');
  banner.className = 'banner hidden';
  $('bannerHeading').textContent = active
    ? 'Pemilihan & Pindah Plug Real-Time (1-Klik)'
    : expired
    ? 'Batas Waktu Pemilihan & Ganti Jadwal Telah Berakhir'
    : 'Pendaftaran Sedang Ditutup oleh Asisten';
  $('announcementText').textContent = cfg.announcement;

  const dlBadge = $('deadlineCountdownBadge');
  if (closeAtDate) {
    dlBadge.classList.remove('hidden');
    if (expired) {
      dlBadge.className = 'deadline-badge expired';
      dlBadge.textContent = `Batas waktu habis (${formatWib(closeAtDate)})`;
    } else {
      dlBadge.className = 'deadline-badge';
      dlBadge.textContent = `Sisa waktu: ${formatCountdown(closeAtDate.getTime() - Date.now())} (s.d. ${formatWib(closeAtDate)})`;
    }
  } else {
    dlBadge.classList.add('hidden');
  }

  $('validationModeBadge').textContent = cfg.whitelistEnabled
    ? 'Verifikasi: Email @student.upnyk.ac.id + Wajib Whitelist NIM'
    : 'Verifikasi: Email @student.upnyk.ac.id';

  const rawQuota = state.plugs.reduce((s, p) => s + p.quota, 0);
  const totalQuota = rawQuota > 0 ? Math.min(rawQuota, DEFAULT_TOTAL_QUOTA) : DEFAULT_TOTAL_QUOTA;
  const totalFilled = state.plugs.reduce((s, p) => s + p.filled, 0);
  const totalRemaining = Math.max(0, totalQuota - totalFilled);
  const availPlugs = state.plugs.filter((p) => !p.isFull).length;

  $('kpiFilled').textContent = totalFilled;
  $('kpiQuota').textContent = totalQuota;
  $('kpiRemaining').textContent = totalRemaining;
  $('kpiAvailPlugs').textContent = availPlugs;
  renderAcaraOverview();
  syncSoftwareSelectorUI();
}

function renderMiniSwBar(label, filled, quota, isSelected) {
  const rem = Math.max(0, quota - filled);
  const pct = quota > 0 ? Math.min(100, Math.round((filled / quota) * 100)) : 100;
  const full = rem <= 0;
  const low = !full && rem <= 2;
  const fillCls = full ? 'full' : low ? 'low' : '';
  return `
    <div class="sw-quota-box ${isSelected ? 'selected' : ''} ${full ? 'full' : ''}">
      <div class="sw-quota-row">
        <span>${esc(label)}</span>
        <span class="mono-sm">${filled}/${quota}</span>
      </div>
      <div class="sw-mini-bar">
        <div class="sw-mini-fill ${fillCls}" style="width:${pct}%"></div>
      </div>
    </div>
  `;
}

function renderScheduleGrid(changedIds = new Set()) {
  const container = $('scheduleContainer');
  const active = isWindowActive();
  const expired = isDeadlineExpired();
  const alreadyLocked = Boolean(state.myRegistration);

  if (state.plugs.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        Jadwal 15 Sesi (ACARA 1–6) belum diinisialisasi di Firestore. Asisten silakan login di tab <strong>Panel Asisten</strong> lalu klik <strong>Inisialisasi 15 Sesi &amp; Pengaturan Awal</strong>.
      </div>`;
    return;
  }

  let plugs = state.plugs;
  if (state.activeDay !== 'ALL') {
    plugs = plugs.filter((p) => (p.dayKey || p.dayId) === state.activeDay);
  }
  if (state.onlyAvailable) {
    plugs = plugs.filter((p) => !p.isFull);
  }

  if (plugs.length === 0) {
    container.innerHTML = `<div class="empty-state">Tidak ada sesi yang tersedia pada filter saat ini.</div>`;
    return;
  }

  const groups = new Map();
  for (const p of plugs) {
    const dk = p.dayKey || p.dayId;
    if (!groups.has(dk)) {
      groups.set(dk, { dayKey: dk, items: [] });
    }
    groups.get(dk).items.push(p);
  }

  const html = [];
  for (const [, group] of groups) {
    const holidayBanner = `<span class="day-subtitle">Berlaku di seluruh ACARA 1–6</span>`;

    const rowsHtml = group.items
      .map((p) => {
        const isMySession = alreadyLocked && state.myRegistration.plugId === p.id;
        const mySw1 = isMySession ? state.myRegistration.software1 || '' : '';
        const mySw2 = isMySession ? state.myRegistration.software2 || '' : '';
        const hasBothSw = isMySession && Boolean(mySw1 && mySw2);
        const isFull = p.isFull && !isMySession;
        const isLow = !isFull && !isMySession && p.remaining <= 3;
        const rowClass = isMySession
          ? hasBothSw
            ? 'is-selected'
            : 'is-selected needs-sw'
          : isFull
          ? 'is-full'
          : isLow
          ? 'is-low'
          : '';
        const flashClass = changedIds.has(p.id) ? 'flash-update' : '';

        const canEnterSession = active && !isMySession && !p.isFull;

        let btnClass = 'btn-primary';
        let btnText = 'Pilih';
        if (isMySession) {
          btnClass = hasBothSw ? 'btn-emerald' : '';
          btnText = hasBothSw ? 'Terpilih ✓' : '';
        } else if (!active) {
          btnClass = 'btn-locked';
          btnText = expired ? 'Berakhir' : 'Ditutup';
        } else if (p.isFull) {
          btnClass = 'btn-locked';
          btnText = 'Penuh';
        } else if (alreadyLocked) {
          btnClass = 'btn-switch';
          btnText = 'Pilih';
        }

        const actionHtml =
          isMySession && !hasBothSw
            ? ''
            : `<button
                type="button"
                class="btn btn-sm ${btnClass} btn-pick-plug"
                data-plug-id="${esc(p.id)}"
                ${canEnterSession ? '' : 'disabled'}
              >
                ${esc(btnText)}
              </button>`;

        const sw1F = p.sw1Filled || { Micromine: 0, Minescape: 0 };
        const sw1Q = p.sw1Quota || { Micromine: 10, Minescape: 10 };
        const sw2F = p.sw2Filled || { Deswik: 0, Vulcan: 0 };
        const sw2Q = p.sw2Quota || { Deswik: 10, Vulcan: 10 };

        const makeSwChip = (groupKey, name, filled, quota) => {
          const isChosen = (groupKey === 'sw1' ? mySw1 : mySw2) === name;
          const swFull = filled >= quota && !isChosen;
          const canClickSw = active && isMySession && !swFull && !isChosen;
          const cls = `session-sw-chip is-clickable${isChosen ? ' selected' : ''}${swFull ? ' full' : ''}`;
          const tip = isChosen
            ? `${name} sudah dipilih`
            : swFull
            ? `Kuota ${name} sudah penuh (${filled}/${quota})`
            : `Klik untuk mengunci ${name} di ${group.dayKey} Sesi ${p.shift}`;
          return `<button type="button" class="${cls}" data-plug-id="${esc(p.id)}" data-sw-group="${groupKey}" data-sw-name="${esc(name)}" title="${esc(tip)}" aria-pressed="${isChosen ? 'true' : 'false'}" ${canClickSw ? '' : 'disabled'}>${esc(name)} <strong>${filled}/${quota}</strong></button>`;
        };

        const swDrawerHtml = isMySession
          ? `
            <div class="session-sw-drawer">
              <span class="sw-drawer-label">Pilih Software:</span>
              <div class="session-col-quotas">
                ${makeSwChip('sw1', 'Micromine', sw1F.Micromine, sw1Q.Micromine)}
                ${makeSwChip('sw1', 'Minescape', sw1F.Minescape, sw1Q.Minescape)}
                <span class="sw-pair-sep" aria-hidden="true">|</span>
                ${makeSwChip('sw2', 'Deswik', sw2F.Deswik, sw2Q.Deswik)}
                ${makeSwChip('sw2', 'Vulcan', sw2F.Vulcan, sw2Q.Vulcan)}
              </div>
            </div>
          `
          : '';

        return `
          <div class="session-row ${rowClass} ${flashClass}" data-plug-id="${esc(p.id)}">
            <div class="session-row-main">
              <div class="session-col-sesi">Sesi ${p.shift}</div>
              <div class="session-col-jam mono-sm">${esc(p.waktu)}</div>
              <div class="session-col-cap">
                <span class="session-sw-chip spry ${p.isFull ? 'full' : ''}">Sesi <strong>${p.filled}/${p.quota}</strong></span>
              </div>
              <div class="session-col-action">
                ${actionHtml}
              </div>
            </div>
            ${swDrawerHtml}
          </div>
        `;
      })
      .join('');

    html.push(`
      <div class="day-group day-group-compact">
        <div class="day-group-header">
          <h3 class="day-title">${esc(group.dayKey)}</h3>
        </div>
        <div class="session-list">${rowsHtml}</div>
      </div>
    `);
  }

  container.innerHTML = html.join('');
  container.querySelectorAll('.session-sw-chip.is-clickable:not(:disabled)').forEach((chip) => {
    chip.addEventListener('click', () =>
      handleSoftwareChipClick(chip.dataset.plugId, chip.dataset.swGroup, chip.dataset.swName, chip)
    );
  });
  container.querySelectorAll('.btn-pick-plug:not(:disabled)').forEach((btn) => {
    btn.addEventListener('click', () => handleDirectPlugClick(btn.dataset.plugId, btn));
  });
}

$('dayChips').querySelectorAll('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    state.activeDay = chip.dataset.day;
    $('dayChips').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
    renderScheduleGrid();
  });
});

$('filterAvailableOnly').addEventListener('change', (e) => {
  state.onlyAvailable = e.target.checked;
  renderScheduleGrid();
});

$('btnRefreshPlugs')?.addEventListener('click', () => {
  fetchPlugsOnce({ manual: true });
});

function applyBookingResultLocally(booked) {
  if (!booked || state.previewMode) return;
  const prevReg = state.myRegistration;
  state.myRegistration = booked;

  const isSamePlug = prevReg && prevReg.plugId === booked.plugId;
  state.plugs = state.plugs.map((p) => {
    const next = {
      ...p,
      sw1Filled: { ...(p.sw1Filled || { Micromine: 0, Minescape: 0 }) },
      sw2Filled: { ...(p.sw2Filled || { Deswik: 0, Vulcan: 0 }) }
    };
    if (prevReg && !isSamePlug && p.id === prevReg.plugId) {
      next.filled = Math.max(0, Number(next.filled || 0) - 1);
      if (prevReg.software1) next.sw1Filled[prevReg.software1] = Math.max(0, Number(next.sw1Filled[prevReg.software1] || 0) - 1);
      if (prevReg.software2) next.sw2Filled[prevReg.software2] = Math.max(0, Number(next.sw2Filled[prevReg.software2] || 0) - 1);
    }
    if (p.id === booked.plugId) {
      if (!isSamePlug) {
        next.filled = Number(next.filled || 0) + 1;
      } else if (prevReg) {
        if (prevReg.software1 && prevReg.software1 !== booked.software1) {
          next.sw1Filled[prevReg.software1] = Math.max(0, Number(next.sw1Filled[prevReg.software1] || 0) - 1);
        }
        if (prevReg.software2 && prevReg.software2 !== booked.software2) {
          next.sw2Filled[prevReg.software2] = Math.max(0, Number(next.sw2Filled[prevReg.software2] || 0) - 1);
        }
      }
      if (booked.software1 && (!isSamePlug || !prevReg || prevReg.software1 !== booked.software1)) {
        next.sw1Filled[booked.software1] = Number(next.sw1Filled[booked.software1] || 0) + 1;
      }
      if (booked.software2 && (!isSamePlug || !prevReg || prevReg.software2 !== booked.software2)) {
        next.sw2Filled[booked.software2] = Number(next.sw2Filled[booked.software2] || 0) + 1;
      }
    }
    return normalizePlugRecord(p.id, next);
  });
}

// ==================== 2-STAGE DIRECT BOOKING: TAHAP 1 SESI -> TAHAP 2 SOFTWARE ====================
async function handleDirectPlugClick(plugId, clickedBtn) {
  if (state.isBooking || !state.student) return;
  if (state.myRegistration && state.myRegistration.plugId === plugId) return;
  const plug = state.plugs.find((p) => p.id === plugId);
  if (!plug || plug.isFull || !isWindowActive()) return;

  const isSwitch = Boolean(state.myRegistration);
  state.isBooking = true;
  document.querySelectorAll('.btn-pick-plug, .session-sw-chip.is-clickable').forEach((b) => (b.disabled = true));
  if (clickedBtn) clickedBtn.textContent = isSwitch ? 'Memindahkan...' : 'Mengunci...';

  try {
    const booked = await submitOrSwitchPlug(plugId, '', '');
    if (!state.isAdminVerified) {
      applyBookingResultLocally(booked);
    }
    const dk = booked.dayKey || booked.dayId;
    showToast(
      isSwitch
        ? `Pindah ke ${dk} Sesi ${booked.shift}! Kursi & software sesi sebelumnya otomatis dilepas. Sekarang pilih software di baris ini.`
        : `Kursi ${dk} Sesi ${booked.shift} diamankan (${booked.ticketCode})! Sekarang klik software langsung di baris ini.`,
      'success'
    );
  } catch (err) {
    showToast(err.message || 'Gagal mengunci sesi.', 'error');
    if (!state.isAdminVerified && !state.previewMode) {
      fetchPlugsOnce({ manual: false });
    }
  } finally {
    state.isBooking = false;
    renderHeaderAndKpi();
    renderStudentGateAndLockedCard();
    renderScheduleGrid();
  }
}

async function handleSoftwareChipClick(plugId, groupKey, swName) {
  if (state.isBooking || !state.student || !state.myRegistration) return;
  if (state.myRegistration.plugId !== plugId) {
    showToast('Pilih sesi ini dulu sebelum memilih software.', 'warn');
    return;
  }
  if (!isWindowActive()) {
    showToast('Pendaftaran sudah ditutup / batas waktu habis.', 'error');
    return;
  }

  const nextSw1 = groupKey === 'sw1' ? swName : state.myRegistration.software1 || '';
  const nextSw2 = groupKey === 'sw2' ? swName : state.myRegistration.software2 || '';
  if (nextSw1 === (state.myRegistration.software1 || '') && nextSw2 === (state.myRegistration.software2 || '')) {
    return;
  }

  state.isBooking = true;
  document.querySelectorAll('.session-sw-chip.is-clickable').forEach((b) => (b.disabled = true));

  try {
    const updated = await submitOrSwitchPlug(plugId, nextSw1, nextSw2);
    if (!state.isAdminVerified) {
      applyBookingResultLocally(updated);
    }
    const dk = updated.dayKey || updated.dayId;
    showToast(`${swName} berhasil dikunci di ${dk} Sesi ${updated.shift}!`, 'success');
  } catch (err) {
    showToast(err.message || `Gagal memilih ${swName}.`, 'error');
    if (!state.isAdminVerified && !state.previewMode) {
      fetchPlugsOnce({ manual: false });
    }
  } finally {
    state.isBooking = false;
    renderHeaderAndKpi();
    renderStudentGateAndLockedCard();
    renderScheduleGrid();
  }
}

async function submitOrSwitchPlug(plugId, software1, software2) {
  if (!state.student) throw new Error('Kamu harus login dengan email UPN terlebih dahulu.');
  const { uid, email, nim, displayName } = state.student;

  // ===== MODE PRATINJAU LOKAL =====
  if (state.previewMode) {
    if (!isWindowActive()) {
      throw new Error(
        isDeadlineExpired()
          ? 'Batas waktu pemilihan & ganti jadwal telah berakhir.'
          : 'Pendaftaran sedang DITUTUP oleh asisten.'
      );
    }
    if (demoStore.config.whitelistEnabled && !demoStore.whitelist.has(nim)) {
      throw new Error(`NIM ${nim} tidak terdaftar di daftar Whitelist Asisten.`);
    }
    const newPlug = demoStore.plugs.find((p) => p.id === plugId);
    if (!newPlug) throw new Error('Sesi tidak ditemukan.');

    newPlug.sw1Filled = newPlug.sw1Filled || { Micromine: 0, Minescape: 0 };
    newPlug.sw2Filled = newPlug.sw2Filled || { Deswik: 0, Vulcan: 0 };
    const sw1Quota = software1 ? Number(newPlug.sw1Quota?.[software1] ?? DEFAULT_SW_QUOTA) : 0;
    const sw2Quota = software2 ? Number(newPlug.sw2Quota?.[software2] ?? DEFAULT_SW_QUOTA) : 0;

    const existing = demoStore.registrations.get(nim);
    if (
      existing &&
      existing.plugId === plugId &&
      (existing.software1 || '') === (software1 || '') &&
      (existing.software2 || '') === (software2 || '')
    ) {
      return existing;
    }

    const sameSession = existing && existing.plugId === plugId;
    const sw1Changing = !sameSession || (existing.software1 || '') !== (software1 || '');
    const sw2Changing = !sameSession || (existing.software2 || '') !== (software2 || '');

    if (!existing && demoStore.registrations.size >= DEFAULT_TOTAL_QUOTA) {
      throw new Error(`Kuota total praktikum sudah PENUH (${DEFAULT_TOTAL_QUOTA}/${DEFAULT_TOTAL_QUOTA}).`);
    }
    if (!sameSession && newPlug.filled >= newPlug.quota) {
      throw new Error(`Terlambat! Kuota ${newPlug.dayKey} Sesi ${newPlug.shift} baru saja PENUH (${newPlug.filled}/${newPlug.quota}).`);
    }
    if (sw1Changing && software1 && (newPlug.sw1Filled[software1] || 0) >= sw1Quota) {
      throw new Error(`Kuota ${software1} di ${newPlug.dayKey} Sesi ${newPlug.shift} sudah PENUH (${newPlug.sw1Filled[software1]}/${sw1Quota}).`);
    }
    if (sw2Changing && software2 && (newPlug.sw2Filled[software2] || 0) >= sw2Quota) {
      throw new Error(`Kuota ${software2} di ${newPlug.dayKey} Sesi ${newPlug.shift} sudah PENUH (${newPlug.sw2Filled[software2]}/${sw2Quota}).`);
    }

    const now = new Date();
    const ticketCode = sameSession && existing.ticketCode ? existing.ticketCode : generateTicketCode(newPlug.plugNumber);

    if (existing) {
      const oldPlug = demoStore.plugs.find((p) => p.id === existing.plugId);
      if (oldPlug) {
        oldPlug.sw1Filled = oldPlug.sw1Filled || { Micromine: 0, Minescape: 0 };
        oldPlug.sw2Filled = oldPlug.sw2Filled || { Deswik: 0, Vulcan: 0 };
        if (!sameSession && oldPlug.filled > 0) oldPlug.filled -= 1;
        if (sw1Changing && existing.software1 && oldPlug.sw1Filled[existing.software1] > 0) {
          oldPlug.sw1Filled[existing.software1] -= 1;
        }
        if (sw2Changing && existing.software2 && oldPlug.sw2Filled[existing.software2] > 0) {
          oldPlug.sw2Filled[existing.software2] -= 1;
        }
        oldPlug.lastBookedNim = nim;
      }
      if (!sameSession) newPlug.filled += 1;
      if (sw1Changing && software1) newPlug.sw1Filled[software1] = (newPlug.sw1Filled[software1] || 0) + 1;
      if (sw2Changing && software2) newPlug.sw2Filled[software2] = (newPlug.sw2Filled[software2] || 0) + 1;
      newPlug.lastBookedNim = nim;

      Object.assign(existing, {
        plugId: newPlug.id,
        plugNumber: newPlug.plugNumber,
        dayKey: newPlug.dayKey,
        dateLabel: newPlug.dateLabel,
        dayId: newPlug.dayId,
        shift: newPlug.shift,
        waktu: newPlug.waktu,
        software1: software1 || '',
        software2: software2 || '',
        mandatorySoftware: MANDATORY_SOFTWARE,
        ticketCode,
        updatedAt: now,
        updatedAtDate: now
      });
      syncFromDemoStore();
      return existing;
    }

    // Pilihan pertama (Tahap 1: kunci kursi sesi dulu, software kosong)
    newPlug.filled += 1;
    if (software1) newPlug.sw1Filled[software1] = (newPlug.sw1Filled[software1] || 0) + 1;
    if (software2) newPlug.sw2Filled[software2] = (newPlug.sw2Filled[software2] || 0) + 1;
    newPlug.lastBookedNim = nim;
    const reg = {
      nim,
      uid,
      email,
      displayName,
      plugId: newPlug.id,
      plugNumber: newPlug.plugNumber,
      dayKey: newPlug.dayKey,
      dateLabel: newPlug.dateLabel,
      dayId: newPlug.dayId,
      shift: newPlug.shift,
      waktu: newPlug.waktu,
      software1: software1 || '',
      software2: software2 || '',
      mandatorySoftware: MANDATORY_SOFTWARE,
      ticketCode,
      createdAt: now,
      createdAtDate: now,
      updatedAt: now,
      updatedAtDate: now
    };
    demoStore.registrations.set(nim, reg);
    syncFromDemoStore();
    return reg;
  }

  // ===== MODE PRODUKSI: ATOMIC FIRESTORE TRANSACTION =====
  const cfgRef = doc(state.db, 'config', 'main');
  const destRef = doc(state.db, 'plugs', plugId);
  const regRef = doc(state.db, 'registrations', nim);

  try {
    return await runTransaction(state.db, async (tx) => {
      const [cfgSnap, destSnap, regSnap] = await Promise.all([
        tx.get(cfgRef),
        tx.get(destRef),
        tx.get(regRef)
      ]);

      if (!cfgSnap.exists() || cfgSnap.data().registrationOpen !== true) {
        throw new Error('CLOSED::Pendaftaran jadwal saat ini sedang DITUTUP oleh asisten.');
      }
      const closeAtTs = cfgSnap.data().closeAt;
      if (closeAtTs && typeof closeAtTs.toMillis === 'function' && Date.now() >= closeAtTs.toMillis()) {
        throw new Error('EXPIRED::Batas waktu pemilihan & ganti jadwal sudah berakhir.');
      }
      if (!destSnap.exists()) {
        throw new Error('NOTFOUND::Sesi tidak ditemukan.');
      }

      const dest = normalizePlugRecord(destSnap.id, destSnap.data());
      const sw1Quota = software1 ? Number(dest.sw1Quota[software1] ?? DEFAULT_SW_QUOTA) : 0;
      const sw2Quota = software2 ? Number(dest.sw2Quota[software2] ?? DEFAULT_SW_QUOTA) : 0;

      if (regSnap.exists()) {
        const existing = regSnap.data();
        const sameSession = existing.plugId === plugId;
        if (
          sameSession &&
          (existing.software1 || '') === (software1 || '') &&
          (existing.software2 || '') === (software2 || '')
        ) {
          return { ...existing, nim, createdAtDate: toJsDate(existing.createdAt) };
        }
        const sw1Changing = !sameSession || (existing.software1 || '') !== (software1 || '');
        const sw2Changing = !sameSession || (existing.software2 || '') !== (software2 || '');

        if (!sameSession && dest.filled >= dest.quota) {
          throw new Error(`FULL::Gagal pindah: kuota ${dest.dayKey} Sesi ${dest.shift} baru saja PENUH.`);
        }
        if (sw1Changing && software1 && (dest.sw1Filled[software1] || 0) >= sw1Quota) {
          throw new Error(`FULL::Kuota ${software1} di ${dest.dayKey} Sesi ${dest.shift} baru saja PENUH.`);
        }
        if (sw2Changing && software2 && (dest.sw2Filled[software2] || 0) >= sw2Quota) {
          throw new Error(`FULL::Kuota ${software2} di ${dest.dayKey} Sesi ${dest.shift} baru saja PENUH.`);
        }

        const nextDestSw1 = { ...dest.sw1Filled };
        const nextDestSw2 = { ...dest.sw2Filled };
        const ticketCode = sameSession && existing.ticketCode ? existing.ticketCode : generateTicketCode(dest.plugNumber);
        const ts = serverTimestamp();

        if (sameSession) {
          if (sw1Changing) {
            if (existing.software1) nextDestSw1[existing.software1] = Math.max(0, (nextDestSw1[existing.software1] || 0) - 1);
            if (software1) nextDestSw1[software1] = (nextDestSw1[software1] || 0) + 1;
          }
          if (sw2Changing) {
            if (existing.software2) nextDestSw2[existing.software2] = Math.max(0, (nextDestSw2[existing.software2] || 0) - 1);
            if (software2) nextDestSw2[software2] = (nextDestSw2[software2] || 0) + 1;
          }
          tx.update(destRef, { sw1Filled: nextDestSw1, sw2Filled: nextDestSw2, lastBookedNim: nim });
        } else {
          const oldRef = doc(state.db, 'plugs', existing.plugId);
          const oldSnap = await tx.get(oldRef);
          if (oldSnap.exists()) {
            const oldPlug = normalizePlugRecord(oldSnap.id, oldSnap.data());
            const nextOldSw1 = { ...oldPlug.sw1Filled };
            const nextOldSw2 = { ...oldPlug.sw2Filled };
            if (existing.software1) nextOldSw1[existing.software1] = Math.max(0, (nextOldSw1[existing.software1] || 0) - 1);
            if (existing.software2) nextOldSw2[existing.software2] = Math.max(0, (nextOldSw2[existing.software2] || 0) - 1);
            tx.update(oldRef, {
              filled: Math.max(0, oldPlug.filled - 1),
              sw1Filled: nextOldSw1,
              sw2Filled: nextOldSw2,
              lastBookedNim: nim
            });
          }
          if (software1) nextDestSw1[software1] = (nextDestSw1[software1] || 0) + 1;
          if (software2) nextDestSw2[software2] = (nextDestSw2[software2] || 0) + 1;
          tx.update(destRef, {
            filled: dest.filled + 1,
            sw1Filled: nextDestSw1,
            sw2Filled: nextDestSw2,
            lastBookedNim: nim
          });
        }

        const updatedFields = {
          plugId,
          plugNumber: dest.plugNumber,
          dayKey: dest.dayKey,
          dateLabel: dest.dateLabel,
          dayId: dest.dayId,
          shift: dest.shift,
          waktu: dest.waktu,
          software1: software1 || '',
          software2: software2 || '',
          mandatorySoftware: MANDATORY_SOFTWARE,
          ticketCode,
          updatedAt: ts
        };
        tx.update(regRef, updatedFields);
        return { ...existing, ...updatedFields, nim, createdAtDate: toJsDate(existing.createdAt) || new Date() };
      }

      if (dest.filled >= dest.quota) {
        throw new Error(`FULL::Terlambat! Kuota ${dest.dayKey} Sesi ${dest.shift} baru saja PENUH.`);
      }
      if (software1 && (dest.sw1Filled[software1] || 0) >= sw1Quota) {
        throw new Error(`FULL::Kuota ${software1} di ${dest.dayKey} Sesi ${dest.shift} baru saja PENUH.`);
      }
      if (software2 && (dest.sw2Filled[software2] || 0) >= sw2Quota) {
        throw new Error(`FULL::Kuota ${software2} di ${dest.dayKey} Sesi ${dest.shift} baru saja PENUH.`);
      }

      const nextDestSw1 = { ...dest.sw1Filled };
      const nextDestSw2 = { ...dest.sw2Filled };
      if (software1) nextDestSw1[software1] = (nextDestSw1[software1] || 0) + 1;
      if (software2) nextDestSw2[software2] = (nextDestSw2[software2] || 0) + 1;
      const ticketCode = generateTicketCode(dest.plugNumber);
      const ts = serverTimestamp();

      tx.update(destRef, {
        filled: dest.filled + 1,
        sw1Filled: nextDestSw1,
        sw2Filled: nextDestSw2,
        lastBookedNim: nim
      });

      const payload = {
        nim,
        uid,
        email,
        displayName,
        plugId,
        plugNumber: dest.plugNumber,
        dayKey: dest.dayKey,
        dateLabel: dest.dateLabel,
        dayId: dest.dayId,
        shift: dest.shift,
        waktu: dest.waktu,
        software1: software1 || '',
        software2: software2 || '',
        mandatorySoftware: MANDATORY_SOFTWARE,
        ticketCode,
        createdAt: ts,
        updatedAt: ts
      };
      tx.set(regRef, payload);
      return { ...payload, createdAtDate: new Date() };
    });
  } catch (err) {
    const rawMsg = String(err?.message || '');
    if (rawMsg.includes('::')) {
      throw new Error(rawMsg.split('::').slice(1).join('::'));
    }
    if (err?.code === 'permission-denied') {
      throw new Error(
        state.config.whitelistEnabled
          ? `Ditolak server: NIM ${nim} tidak terdaftar pada Whitelist Asisten, batas waktu sudah habis, atau kuota penuh.`
          : 'Ditolak server: kuota baru saja penuh, batas waktu telah berakhir, atau pendaftaran ditutup.'
      );
    }
    throw new Error(`Gagal memproses pilihan (${err?.code || 'error'}): ${rawMsg}`);
  }
}

// ==================== RECEIPT RENDER ====================
function renderReceiptHtml(reg) {
  const dk = reg.dayKey || reg.dayId;
  return `
    <div class="receipt-item">
      <span class="receipt-label">Kode Tiket</span>
      <span class="receipt-val mono">${esc(reg.ticketCode)}</span>
    </div>
    <div class="receipt-item">
      <span class="receipt-label">Hari &amp; Sesi (Acara 1–6)</span>
      <span class="receipt-val">${esc(dk)} • Sesi ${reg.shift}</span>
    </div>
    <div class="receipt-item span-2">
      <span class="receipt-label">Waktu Praktikum</span>
      <span class="receipt-val">${esc(reg.waktu)}</span>
    </div>
    <div class="receipt-item">
      <span class="receipt-label">Software 1 (Acara 1–3)</span>
      <span class="receipt-val">${esc(reg.software1 || '-')}</span>
    </div>
    <div class="receipt-item">
      <span class="receipt-label">Software 2 (Acara 5–6)</span>
      <span class="receipt-val">${esc(reg.software2 || '-')}</span>
    </div>
    <div class="receipt-item span-2">
      <span class="receipt-label">Software Wajib (Acara 4)</span>
      <span class="receipt-val">${esc(reg.mandatorySoftware || MANDATORY_SOFTWARE)}</span>
    </div>
    <div class="receipt-item">
      <span class="receipt-label">NIM (Dari Email UPN)</span>
      <span class="receipt-val mono">${esc(reg.nim)}</span>
    </div>
    <div class="receipt-item">
      <span class="receipt-label">Nama Akun</span>
      <span class="receipt-val">${esc(reg.displayName || '-')}</span>
    </div>
    <div class="receipt-item span-2">
      <span class="receipt-label">Email UPN Terverifikasi</span>
      <span class="receipt-val mono-sm">${esc(reg.email)}</span>
    </div>
    <div class="receipt-item span-2">
      <span class="receipt-label">Waktu Kunci Server</span>
      <span class="receipt-val mono-sm">${esc(formatWib(reg.createdAtDate || reg.createdAt, true))}</span>
    </div>
  `;
}

async function copyTicketText(reg) {
  if (!reg) return;
  const dk = reg.dayKey || reg.dayId;
  const lines = [
    'BUKTI JADWAL PRAKTIKUM LAB SIMKOM 2027',
    `Kode Tiket     : ${reg.ticketCode}`,
    `NIM            : ${reg.nim}`,
    `Email UPN      : ${reg.email}`,
    `Nama           : ${reg.displayName || '-'}`,
    `Hari & Sesi    : ${dk} | Sesi ${reg.shift} (${reg.waktu})`,
    `Software 1     : ${reg.software1 || '-'} (Acara 1-3)`,
    `Software Wajib : ${reg.mandatorySoftware || MANDATORY_SOFTWARE} (Acara 4)`,
    `Software 2     : ${reg.software2 || '-'} (Acara 5-6)`,
    `Waktu Kunci    : ${formatWib(reg.createdAtDate || reg.createdAt, true)}`
  ];
  try {
    await navigator.clipboard.writeText(lines.join('\n'));
    showToast('Bukti tiket disalin ke clipboard.', 'success');
  } catch {
    showToast('Gagal menyalin otomatis. Silakan screenshot bukti ini.', 'warn');
  }
}

$('btnCopyMyTicket').addEventListener('click', () => copyTicketText(state.myRegistration));

// ==================== ADMIN PANEL AUTH & CONTROLS ====================
function showAdminLoggedIn(loggedIn) {
  $('adminLoginCard').classList.toggle('hidden', loggedIn);
  $('adminDashboard').classList.toggle('hidden', !loggedIn);
}

function updateInitDbCard() {
  if (!state.isAdminVerified || state.previewMode) {
    $('initDbCard').classList.add('hidden');
    return;
  }
  const needsInit = !state.configExists || state.plugs.length < 15;
  $('initDbCard').classList.toggle('hidden', !needsInit);
}

$('adminLoginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errBox = $('adminLoginError');
  errBox.classList.add('hidden');
  $('adminUidHelper').classList.add('hidden');

  const email = $('adminEmailInput').value.trim();
  const password = $('adminPasswordInput').value;

  if (state.previewMode) {
    state.adminUser = { email: email || 'asisten-demo@upnyk.ac.id', uid: 'demo-admin' };
    state.isAdminVerified = true;
    $('adminCurrentEmail').textContent = `${state.adminUser.email} (Mode Pratinjau)`;
    showAdminLoggedIn(true);
    syncFromDemoStore();
    showToast('Masuk ke simulasi Panel Asisten.', 'info');
    return;
  }

  const btn = $('btnAdminLoginSubmit');
  btn.disabled = true;
  btn.textContent = 'Memverifikasi...';

  try {
    state.pendingAdminLogin = true;
    await signInWithEmailAndPassword(state.auth, email, password);
    $('adminPasswordInput').value = '';
  } catch (err) {
    state.pendingAdminLogin = false;
    errBox.textContent =
      err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found'
        ? 'Email atau password asisten salah.'
        : `Gagal login: ${err.message}`;
    errBox.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Masuk dengan Email & Password';
  }
});

$('btnAdminGoogleLogin').addEventListener('click', async () => {
  if (state.previewMode) return;
  $('adminLoginError').classList.add('hidden');
  $('adminUidHelper').classList.add('hidden');
  try {
    state.pendingAdminLogin = true;
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(state.auth, provider);
  } catch (err) {
    state.pendingAdminLogin = false;
    if (err.code !== 'auth/popup-closed-by-user') {
      $('adminLoginError').textContent = `Gagal login Google Admin: ${err.message}`;
      $('adminLoginError').classList.remove('hidden');
    }
  }
});

$('btnAdminLogout').addEventListener('click', async () => {
  if (state.previewMode) {
    state.adminUser = null;
    state.isAdminVerified = false;
    showAdminLoggedIn(false);
    showToast('Keluar dari Panel Asisten.', 'info');
    return;
  }
  await signOut(state.auth);
  showToast('Berhasil keluar dari Panel Asisten.', 'info');
});

$('btnInitFirestore').addEventListener('click', async () => {
  if (state.previewMode) return;
  const btn = $('btnInitFirestore');
  btn.disabled = true;
  btn.textContent = 'Menginisialisasi...';

  try {
    const batch = writeBatch(state.db);
    if (!state.configExists) {
      batch.set(doc(state.db, 'config', 'main'), {
        ...DEFAULT_CONFIG,
        updatedAt: serverTimestamp()
      });
    }
    const existingIds = new Set(state.plugs.map((p) => p.id));
    for (const p of DEFAULT_PLUGS) {
      if (!existingIds.has(p.id)) {
        batch.set(doc(state.db, 'plugs', p.id), {
          plugNumber: p.plugNumber,
          dayKey: p.dayKey,
          dateIso: p.dateIso,
          dateLabel: p.dateLabel,
          dayId: p.dayId,
          shift: p.shift,
          waktu: p.waktu,
          mandatorySoftware: p.mandatorySoftware,
          sw1Quota: p.sw1Quota,
          sw2Quota: p.sw2Quota,
          sw1Filled: { Micromine: 0, Minescape: 0 },
          sw2Filled: { Deswik: 0, Vulcan: 0 },
          quota: p.quota,
          filled: 0,
          lastBookedNim: ''
        });
      }
    }
    await batch.commit();
    showToast('Berhasil! 15 Sesi (ACARA 1–6) dan pengaturan awal telah dibuat di Firestore.', 'success');
  } catch (err) {
    showToast(`Gagal inisialisasi Firestore: ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Inisialisasi 15 Sesi & Pengaturan Awal';
  }
});

document.querySelectorAll('.subtab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.subtab').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.admin-tab').forEach((t) => t.classList.remove('active'));
    const map = {
      registrations: 'adminTabRegistrations',
      quotas: 'adminTabQuotas',
      whitelist: 'adminTabWhitelist'
    };
    $(map[btn.dataset.admintab])?.classList.add('active');
  });
});

// ==================== ENRICHED ADMIN DATA & RENDER ====================
function getEnrichedRegistrations() {
  return [...state.registrationsRaw]
    .map((r) => {
      const wl = state.whitelistMap.get(r.nim);
      return {
        ...r,
        whitelistStatus: wl ? 'verified' : 'unlisted',
        resolvedNama: wl?.nama || r.displayName || '',
        resolvedKelas: wl?.kelas || ''
      };
    })
    .sort((a, b) => {
      if (a.plugNumber !== b.plugNumber) return a.plugNumber - b.plugNumber;
      const ta = a.createdAtDate ? a.createdAtDate.getTime() : 0;
      const tb = b.createdAtDate ? b.createdAtDate.getTime() : 0;
      return ta - tb;
    });
}

function getEnrichedWhitelist() {
  const regByNim = new Map(state.registrationsRaw.map((r) => [r.nim, r]));
  return Array.from(state.whitelistMap.values())
    .map((w) => {
      const reg = regByNim.get(w.nim);
      return {
        ...w,
        registered: Boolean(reg),
        plugNumber: reg ? reg.plugNumber : null
      };
    })
    .sort((a, b) => a.nim.localeCompare(b.nim));
}

function renderAdminDashboard() {
  if (!state.isAdminVerified) return;
  const cfg = state.config;
  const rawQuota = state.plugs.reduce((s, p) => s + p.quota, 0);
  const totalQuota = rawQuota > 0 ? Math.min(rawQuota, DEFAULT_TOTAL_QUOTA) : DEFAULT_TOTAL_QUOTA;
  const regs = getEnrichedRegistrations();
  const wl = getEnrichedWhitelist();

  const openLbl = $('adminOpenLabel');
  openLbl.textContent = cfg.registrationOpen ? 'DIBUKA' : 'DITUTUP';
  openLbl.className = `status-pill ${cfg.registrationOpen ? 'open' : 'closed'}`;
  $('btnToggleOpen').textContent = cfg.registrationOpen ? 'Tutup Sekarang' : 'Buka Pendaftaran';

  $('adminTotalRegs').textContent = regs.length;
  $('adminTotalQuota').textContent = totalQuota;

  const wlLbl = $('adminWhitelistLabel');
  wlLbl.textContent = cfg.whitelistEnabled ? 'AKTIF (KETAT)' : 'NONAKTIF';
  wlLbl.className = `status-pill ${cfg.whitelistEnabled ? 'open' : 'neutral'}`;
  $('btnToggleWhitelist').textContent = cfg.whitelistEnabled ? 'Nonaktifkan' : 'Aktifkan';

  $('adminWlDone').textContent = wl.filter((w) => w.registered).length;
  $('adminWlTotal').textContent = wl.length;

  const plugFilter = $('adminPlugFilter');
  if (plugFilter.options.length <= 1 && state.plugs.length > 0) {
    state.plugs.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.dayKey || p.dayId} — Sesi ${p.shift} (${p.waktu})`;
      plugFilter.appendChild(opt);
    });
  }

  if (document.activeElement !== $('settingTitle')) $('settingTitle').value = cfg.practicumTitle;
  if (document.activeElement !== $('settingAnnouncement')) $('settingAnnouncement').value = cfg.announcement;
  if (document.activeElement !== $('settingCloseAt')) $('settingCloseAt').value = toWibDatetimeLocalValue(cfg.closeAt);
  $('settingWhitelistEnabled').checked = cfg.whitelistEnabled;

  renderAdminRegistrationsTable(regs);
  renderAdminQuotaTable();
  renderAdminWhitelistTable(wl);
}

function renderAdminRegistrationsTable(regsInput) {
  const regs = regsInput || getEnrichedRegistrations();
  const q = $('adminSearchInput').value.trim().toLowerCase();
  const plugF = $('adminPlugFilter').value;
  const statusF = $('adminStatusFilter').value;

  const filtered = regs.filter((r) => {
    if (plugF !== 'ALL' && r.plugId !== plugF) return false;
    if (statusF !== 'ALL' && r.whitelistStatus !== statusF) return false;
    if (q) {
      const hay = `${r.nim} ${r.email} ${r.resolvedNama} ${r.displayName} ${r.resolvedKelas} ${r.ticketCode}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const tbody = $('adminRegsTbody');
  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="table-empty">Tidak ada data pendaftar yang cocok.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map(
      (r, i) => `
      <tr>
        <td class="mono-sm">${i + 1}</td>
        <td>
          <strong>${esc(r.dayKey || r.dayId)}</strong> <span class="shift-tag">Sesi ${r.shift}</span>
          <div class="muted-sm">${esc(r.waktu)}</div>
        </td>
        <td>
          <span class="sw-pill-tag">${esc(r.software1 || '-')}</span>
          <span class="sw-pill-tag">${esc(r.software2 || '-')}</span>
          <span class="sw-pill-tag spry">${esc(r.mandatorySoftware || MANDATORY_SOFTWARE)}</span>
        </td>
        <td class="mono font-bold">${esc(r.nim)}</td>
        <td>
          <strong>${esc(r.resolvedNama || '-')}</strong>
          <div class="mono-sm muted">${esc(r.email)} • ${esc(r.ticketCode)}</div>
        </td>
        <td>${esc(r.resolvedKelas || '-')}</td>
        <td class="mono-sm">${esc(formatWib(r.createdAtDate, true))}</td>
        <td>
          <div class="action-group">
            <button class="btn btn-xs btn-outline btn-move-reg" data-nim="${esc(r.nim)}">Pindah</button>
            <button class="btn btn-xs btn-danger-outline btn-del-reg" data-nim="${esc(r.nim)}">Hapus</button>
          </div>
        </td>
      </tr>
    `
    )
    .join('');

  tbody.querySelectorAll('.btn-del-reg').forEach((btn) => {
    btn.addEventListener('click', () => handleAdminDeleteRegistration(btn.dataset.nim));
  });
  tbody.querySelectorAll('.btn-move-reg').forEach((btn) => {
    btn.addEventListener('click', () => openMoveModal(btn.dataset.nim));
  });
}

$('adminSearchInput').addEventListener('input', () => renderAdminRegistrationsTable());
$('adminPlugFilter').addEventListener('change', () => renderAdminRegistrationsTable());
$('adminStatusFilter').addEventListener('change', () => renderAdminRegistrationsTable());

function renderAdminQuotaTable() {
  const tbody = $('adminQuotaTbody');
  if (state.plugs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Klik Inisialisasi 15 Sesi terlebih dahulu.</td></tr>';
    return;
  }

  const byDay = new Map();
  for (const p of state.plugs) {
    const dk = p.dayKey || p.dayId;
    if (!byDay.has(dk)) byDay.set(dk, []);
    byDay.get(dk).push(p);
  }

  const rows = [];
  for (const [dayKey, items] of byDay) {
    rows.push(`
      <tr class="quota-day-row">
        <td colspan="7">${esc(dayKey)}</td>
      </tr>
    `);
    for (const p of items) {
      const sw1F = p.sw1Filled || { Micromine: 0, Minescape: 0 };
      const sw1Q = p.sw1Quota || { Micromine: 10, Minescape: 10 };
      const sw2F = p.sw2Filled || { Deswik: 0, Vulcan: 0 };
      const sw2Q = p.sw2Quota || { Deswik: 10, Vulcan: 10 };
      const minPerSw = Math.max(sw1F.Micromine, sw1F.Minescape, sw2F.Deswik, sw2F.Vulcan, 1);
      rows.push(`
      <tr>
        <td><strong>Sesi ${p.shift}</strong></td>
        <td class="mono-sm">${esc(p.waktu)}</td>
        <td class="mono-sm">${sw1F.Micromine}/${sw1Q.Micromine} • ${sw1F.Minescape}/${sw1Q.Minescape}</td>
        <td class="mono-sm">${sw2F.Deswik}/${sw2Q.Deswik} • ${sw2F.Vulcan}/${sw2Q.Vulcan}</td>
        <td class="mono-sm">${p.filled} / ${p.quota}</td>
        <td>
          <input type="number" class="input quota-input mono" id="quotaInput-${esc(p.id)}" value="${sw1Q.Micromine}" min="${minPerSw}" max="250" />
        </td>
        <td>
          <button class="btn btn-xs btn-primary btn-save-quota" data-id="${esc(p.id)}" data-num="${p.plugNumber}">Simpan</button>
        </td>
      </tr>
    `);
    }
  }
  tbody.innerHTML = rows.join('');

  tbody.querySelectorAll('.btn-save-quota').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const num = btn.dataset.num;
      const perSw = Number($(`quotaInput-${id}`).value);
      const plug = state.plugs.find((p) => p.id === id);
      if (!Number.isInteger(perSw) || perSw < 1 || perSw > 250) {
        showToast('Kuota per software harus angka 1–250.', 'error');
        return;
      }
      if (plug) {
        const minNeeded = Math.max(
          plug.sw1Filled.Micromine,
          plug.sw1Filled.Minescape,
          plug.sw2Filled.Deswik,
          plug.sw2Filled.Vulcan
        );
        if (perSw < minNeeded) {
          showToast(`Kuota per software tidak bisa < ${minNeeded} (sudah terisi).`, 'error');
          return;
        }
      }
      const sw1Quota = { Micromine: perSw, Minescape: perSw };
      const sw2Quota = { Deswik: perSw, Vulcan: perSw };
      const quota = perSw * 2;
      try {
        if (state.previewMode) {
          const dp = demoStore.plugs.find((p) => p.id === id);
          if (dp) {
            dp.sw1Quota = sw1Quota;
            dp.sw2Quota = sw2Quota;
            dp.quota = quota;
          }
          syncFromDemoStore();
        } else {
          await updateDoc(doc(state.db, 'plugs', id), { sw1Quota, sw2Quota, quota });
        }
        showToast(`Kuota Sesi #${num} diperbarui: ${perSw}/software (${quota} total).`, 'success');
      } catch (err) {
        showToast(`Gagal mengubah kuota: ${err.message}`, 'error');
      }
    });
  });
}

function renderAdminWhitelistTable(wlInput) {
  const wl = wlInput || getEnrichedWhitelist();
  const q = $('wlSearchInput').value.trim().toLowerCase();
  const st = $('wlStatusFilter').value;

  const filtered = wl.filter((w) => {
    if (st === 'registered' && !w.registered) return false;
    if (st === 'unregistered' && w.registered) return false;
    if (q) {
      const hay = `${w.nim} ${w.nama} ${w.kelas}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const tbody = $('adminWhitelistTbody');
  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Belum ada data Whitelist NIM yang sesuai.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map(
      (w, idx) => `
      <tr>
        <td class="mono-sm">${idx + 1}</td>
        <td class="mono font-bold">${esc(w.nim)}</td>
        <td>${esc(w.nama || '-')}</td>
        <td>${esc(w.kelas || '-')}</td>
        <td>
          ${
            w.registered
              ? `<span class="status-pill open">Sudah Pilih (Plug ${w.plugNumber})</span>`
              : '<span class="status-pill warn">Belum Memilih</span>'
          }
        </td>
        <td>
          <button class="btn btn-xs btn-danger-outline btn-del-wl" data-nim="${esc(w.nim)}">Hapus</button>
        </td>
      </tr>
    `
    )
    .join('');

  tbody.querySelectorAll('.btn-del-wl').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nim = btn.dataset.nim;
      try {
        if (state.previewMode) {
          demoStore.whitelist.delete(nim);
          syncFromDemoStore();
        } else {
          await deleteDoc(doc(state.db, 'whitelist', nim));
        }
        showToast(`NIM ${nim} dihapus dari Whitelist.`, 'info');
      } catch (err) {
        showToast(`Gagal menghapus whitelist: ${err.message}`, 'error');
      }
    });
  });
}

$('wlSearchInput').addEventListener('input', () => renderAdminWhitelistTable());
$('wlStatusFilter').addEventListener('change', () => renderAdminWhitelistTable());

// ==================== ADMIN MUTATIONS ====================
async function saveConfigPatch(patch) {
  const next = { ...state.config, ...patch };
  const closeAtDate = toJsDate(next.closeAt);
  if (state.previewMode) {
    Object.assign(demoStore.config, { ...next, closeAt: closeAtDate });
    syncFromDemoStore();
    return;
  }
  await setDoc(doc(state.db, 'config', 'main'), {
    practicumTitle: String(next.practicumTitle || DEFAULT_CONFIG.practicumTitle).trim().slice(0, 120),
    announcement: String(next.announcement ?? '').trim().slice(0, 500),
    registrationOpen: Boolean(next.registrationOpen),
    whitelistEnabled: Boolean(next.whitelistEnabled),
    closeAt: closeAtDate ? Timestamp.fromDate(closeAtDate) : null,
    updatedAt: serverTimestamp()
  });
}

$('btnToggleOpen').addEventListener('click', async () => {
  const nextVal = !state.config.registrationOpen;
  try {
    await saveConfigPatch({ registrationOpen: nextVal });
    showToast(nextVal ? 'Pendaftaran DIBUKA secara real-time!' : 'Pendaftaran DITUTUP secara real-time!', nextVal ? 'success' : 'warn');
  } catch (err) {
    showToast(`Gagal mengubah status: ${err.message}`, 'error');
  }
});

$('btnToggleWhitelist').addEventListener('click', async () => {
  const nextVal = !state.config.whitelistEnabled;
  if (nextVal && state.whitelistMap.size === 0) {
    if (!confirm('Daftar Whitelist NIM masih kosong! Jika diaktifkan sekarang, tidak ada praktikan yang bisa mendaftar sampai kamu mengimpor NIM. Tetap aktifkan?')) {
      return;
    }
  }
  try {
    await saveConfigPatch({ whitelistEnabled: nextVal });
    showToast(nextVal ? 'Filter Whitelist NIM DIAKTIFKAN.' : 'Filter Whitelist NIM DINONAKTIFKAN.', 'info');
  } catch (err) {
    showToast(`Gagal mengubah mode whitelist: ${err.message}`, 'error');
  }
});

$('btnClearCloseAt').addEventListener('click', () => {
  $('settingCloseAt').value = '';
});

$('settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const closeAt = parseWibDatetimeLocal($('settingCloseAt').value);
    await saveConfigPatch({
      practicumTitle: $('settingTitle').value.trim() || DEFAULT_CONFIG.practicumTitle,
      announcement: $('settingAnnouncement').value.trim(),
      whitelistEnabled: $('settingWhitelistEnabled').checked,
      closeAt
    });
    showToast(
      closeAt
        ? `Pengaturan tersimpan! Batas waktu aktif hingga ${formatWib(closeAt)}.`
        : 'Pengaturan tersimpan (tanpa batas waktu otomatis).',
      'success'
    );
  } catch (err) {
    showToast(`Gagal menyimpan pengaturan: ${err.message}`, 'error');
  }
});

$('bulkQuotaForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const perSw = Number($('bulkQuotaInput').value);
  if (!Number.isInteger(perSw) || perSw < 1 || perSw > 250) {
    showToast('Kuota per software harus bilangan bulat 1–250.', 'error');
    return;
  }
  const conflict = state.plugs.find(
    (p) =>
      perSw < p.sw1Filled.Micromine ||
      perSw < p.sw1Filled.Minescape ||
      perSw < p.sw2Filled.Deswik ||
      perSw < p.sw2Filled.Vulcan
  );
  if (conflict) {
    showToast(`Gagal: Sesi #${conflict.plugNumber} (${conflict.dayKey} Sesi ${conflict.shift}) sudah memiliki pendaftar melebihi ${perSw}/software.`, 'error');
    return;
  }
  const sw1Quota = { Micromine: perSw, Minescape: perSw };
  const sw2Quota = { Deswik: perSw, Vulcan: perSw };
  const quota = perSw * 2;
  try {
    if (state.previewMode) {
      demoStore.plugs.forEach((p) => {
        p.sw1Quota = { ...sw1Quota };
        p.sw2Quota = { ...sw2Quota };
        p.quota = quota;
      });
      syncFromDemoStore();
    } else {
      const batch = writeBatch(state.db);
      state.plugs.forEach((p) => batch.update(doc(state.db, 'plugs', p.id), { sw1Quota, sw2Quota, quota }));
      await batch.commit();
    }
    showToast(`Seluruh 15 sesi diperbarui ke ${perSw}/software (${quota} total/sesi).`, 'success');
  } catch (err) {
    showToast(`Gagal mengubah kuota massal: ${err.message}`, 'error');
  }
});

document.querySelectorAll('.bulk-preset').forEach((btn) => {
  btn.addEventListener('click', () => {
    $('bulkQuotaInput').value = btn.dataset.val;
  });
});

async function handleAdminDeleteRegistration(nim) {
  if (!confirm(`Hapus/reset pilihan jadwal untuk NIM ${nim}? Kursi sesi & software akan langsung terbuka kembali secara real-time.`)) {
    return;
  }
  try {
    if (state.previewMode) {
      const reg = demoStore.registrations.get(nim);
      if (reg) {
        const dp = demoStore.plugs.find((p) => p.id === reg.plugId);
        if (dp) {
          if (dp.filled > 0) dp.filled -= 1;
          if (reg.software1 && dp.sw1Filled?.[reg.software1] > 0) dp.sw1Filled[reg.software1] -= 1;
          if (reg.software2 && dp.sw2Filled?.[reg.software2] > 0) dp.sw2Filled[reg.software2] -= 1;
        }
        demoStore.registrations.delete(nim);
      }
      syncFromDemoStore();
    } else {
      const regRef = doc(state.db, 'registrations', nim);
      await runTransaction(state.db, async (tx) => {
        const regSnap = await tx.get(regRef);
        if (!regSnap.exists()) return;
        const reg = regSnap.data();
        const plugRef = doc(state.db, 'plugs', reg.plugId);
        const plugSnap = await tx.get(plugRef);
        if (plugSnap.exists()) {
          const p = normalizePlugRecord(plugSnap.id, plugSnap.data());
          const nextSw1 = { ...p.sw1Filled };
          const nextSw2 = { ...p.sw2Filled };
          if (reg.software1) nextSw1[reg.software1] = Math.max(0, (nextSw1[reg.software1] || 0) - 1);
          if (reg.software2) nextSw2[reg.software2] = Math.max(0, (nextSw2[reg.software2] || 0) - 1);
          tx.update(plugRef, {
            filled: Math.max(0, p.filled - 1),
            sw1Filled: nextSw1,
            sw2Filled: nextSw2
          });
        }
        tx.delete(regRef);
      });
    }
    showToast(`Pilihan NIM ${nim} dihapus. Kursi terbuka kembali.`, 'success');
  } catch (err) {
    showToast(`Gagal menghapus data: ${err.message}`, 'error');
  }
}

function openMoveModal(nim) {
  const reg = state.registrationsRaw.find((r) => r.nim === nim);
  if (!reg) return;
  $('moveRegNim').value = nim;
  $('moveStudentInfo').textContent = `${reg.nim} (${reg.email}) — saat ini: ${reg.dayKey || reg.dayId} Sesi ${reg.shift}, ${reg.software1 || '-'} + ${reg.software2 || '-'} + Spry`;
  $('moveForceCheck').checked = false;
  $('moveError').classList.add('hidden');

  $('moveTargetPlug').innerHTML = state.plugs
    .map(
      (p) =>
        `<option value="${esc(p.id)}" ${p.id === reg.plugId ? 'selected' : ''}>${esc(p.dayKey || p.dayId)} Sesi ${p.shift} (${p.waktu}) [Terisi ${p.filled}/${p.quota}]</option>`
    )
    .join('');
  if (reg.software1) $('moveTargetSw1').value = reg.software1;
  if (reg.software2) $('moveTargetSw2').value = reg.software2;

  $('moveModal').classList.remove('hidden');
}

$('btnCloseMoveModal').addEventListener('click', () => $('moveModal').classList.add('hidden'));
$('btnCancelMove').addEventListener('click', () => $('moveModal').classList.add('hidden'));

$('moveForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const nim = $('moveRegNim').value;
  const targetPlugId = $('moveTargetPlug').value;
  const targetSw1 = $('moveTargetSw1').value;
  const targetSw2 = $('moveTargetSw2').value;
  const force = $('moveForceCheck').checked;
  const errBox = $('moveError');
  errBox.classList.add('hidden');

  try {
    if (state.previewMode) {
      const reg = demoStore.registrations.get(nim);
      if (!reg) throw new Error('Data tidak ditemukan.');
      const sameSession = reg.plugId === targetPlugId;
      if (sameSession && reg.software1 === targetSw1 && reg.software2 === targetSw2) {
        $('moveModal').classList.add('hidden');
        return;
      }
      const oldPlug = demoStore.plugs.find((p) => p.id === reg.plugId);
      const newPlug = demoStore.plugs.find((p) => p.id === targetPlugId);
      if (!newPlug) throw new Error('Sesi tujuan tidak ditemukan.');

      const sw1Changing = !sameSession || reg.software1 !== targetSw1;
      const sw2Changing = !sameSession || reg.software2 !== targetSw2;
      if (!force) {
        if (!sameSession && newPlug.filled >= newPlug.quota) throw new Error(`Sesi penuh (${newPlug.filled}/${newPlug.quota}).`);
        if (sw1Changing && newPlug.sw1Filled[targetSw1] >= newPlug.sw1Quota[targetSw1]) throw new Error(`Kuota ${targetSw1} penuh.`);
        if (sw2Changing && newPlug.sw2Filled[targetSw2] >= newPlug.sw2Quota[targetSw2]) throw new Error(`Kuota ${targetSw2} penuh.`);
      }
      if (oldPlug) {
        if (!sameSession && oldPlug.filled > 0) oldPlug.filled -= 1;
        if (sw1Changing && reg.software1 && oldPlug.sw1Filled[reg.software1] > 0) oldPlug.sw1Filled[reg.software1] -= 1;
        if (sw2Changing && reg.software2 && oldPlug.sw2Filled[reg.software2] > 0) oldPlug.sw2Filled[reg.software2] -= 1;
      }
      if (!sameSession) newPlug.filled += 1;
      if (sw1Changing) newPlug.sw1Filled[targetSw1] += 1;
      if (sw2Changing) newPlug.sw2Filled[targetSw2] += 1;
      if (force) {
        newPlug.sw1Quota[targetSw1] = Math.max(newPlug.sw1Quota[targetSw1], newPlug.sw1Filled[targetSw1]);
        newPlug.sw2Quota[targetSw2] = Math.max(newPlug.sw2Quota[targetSw2], newPlug.sw2Filled[targetSw2]);
        newPlug.quota = Math.max(newPlug.quota, newPlug.filled);
      }
      Object.assign(reg, {
        plugId: newPlug.id,
        plugNumber: newPlug.plugNumber,
        dayKey: newPlug.dayKey,
        dateLabel: newPlug.dateLabel,
        dayId: newPlug.dayId,
        shift: newPlug.shift,
        waktu: newPlug.waktu,
        software1: targetSw1,
        software2: targetSw2,
        mandatorySoftware: MANDATORY_SOFTWARE,
        ticketCode: generateTicketCode(newPlug.plugNumber)
      });
      syncFromDemoStore();
    } else {
      const regRef = doc(state.db, 'registrations', nim);
      const destRef = doc(state.db, 'plugs', targetPlugId);

      await runTransaction(state.db, async (tx) => {
        const regSnap = await tx.get(regRef);
        if (!regSnap.exists()) throw new Error('Data praktikan tidak ditemukan.');
        const reg = regSnap.data();
        const sameSession = reg.plugId === targetPlugId;
        if (sameSession && reg.software1 === targetSw1 && reg.software2 === targetSw2) return;

        const destSnap = await tx.get(destRef);
        if (!destSnap.exists()) throw new Error('Sesi tujuan tidak ditemukan.');
        const dest = normalizePlugRecord(destSnap.id, destSnap.data());

        const sw1Changing = !sameSession || reg.software1 !== targetSw1;
        const sw2Changing = !sameSession || reg.software2 !== targetSw2;
        if (!force) {
          if (!sameSession && dest.filled >= dest.quota) throw new Error(`Sesi sudah penuh (${dest.filled}/${dest.quota}).`);
          if (sw1Changing && dest.sw1Filled[targetSw1] >= dest.sw1Quota[targetSw1]) throw new Error(`Kuota ${targetSw1} penuh.`);
          if (sw2Changing && dest.sw2Filled[targetSw2] >= dest.sw2Quota[targetSw2]) throw new Error(`Kuota ${targetSw2} penuh.`);
        }

        const nextDestSw1 = { ...dest.sw1Filled };
        const nextDestSw2 = { ...dest.sw2Filled };
        const nextDestSw1Q = { ...dest.sw1Quota };
        const nextDestSw2Q = { ...dest.sw2Quota };
        let nextDestFilled = dest.filled;

        if (sameSession) {
          if (sw1Changing) {
            if (reg.software1) nextDestSw1[reg.software1] = Math.max(0, (nextDestSw1[reg.software1] || 0) - 1);
            nextDestSw1[targetSw1] = (nextDestSw1[targetSw1] || 0) + 1;
          }
          if (sw2Changing) {
            if (reg.software2) nextDestSw2[reg.software2] = Math.max(0, (nextDestSw2[reg.software2] || 0) - 1);
            nextDestSw2[targetSw2] = (nextDestSw2[targetSw2] || 0) + 1;
          }
        } else {
          const oldRef = doc(state.db, 'plugs', reg.plugId);
          const oldSnap = await tx.get(oldRef);
          if (oldSnap.exists()) {
            const oldP = normalizePlugRecord(oldSnap.id, oldSnap.data());
            const oSw1 = { ...oldP.sw1Filled };
            const oSw2 = { ...oldP.sw2Filled };
            if (reg.software1) oSw1[reg.software1] = Math.max(0, (oSw1[reg.software1] || 0) - 1);
            if (reg.software2) oSw2[reg.software2] = Math.max(0, (oSw2[reg.software2] || 0) - 1);
            tx.update(oldRef, {
              filled: Math.max(0, oldP.filled - 1),
              sw1Filled: oSw1,
              sw2Filled: oSw2
            });
          }
          nextDestFilled += 1;
          nextDestSw1[targetSw1] = (nextDestSw1[targetSw1] || 0) + 1;
          nextDestSw2[targetSw2] = (nextDestSw2[targetSw2] || 0) + 1;
        }

        if (force) {
          nextDestSw1Q[targetSw1] = Math.max(nextDestSw1Q[targetSw1], nextDestSw1[targetSw1]);
          nextDestSw2Q[targetSw2] = Math.max(nextDestSw2Q[targetSw2], nextDestSw2[targetSw2]);
        }
        const nextDestQuota = force ? Math.max(dest.quota, nextDestFilled) : dest.quota;

        tx.update(destRef, {
          filled: nextDestFilled,
          quota: nextDestQuota,
          sw1Filled: nextDestSw1,
          sw2Filled: nextDestSw2,
          sw1Quota: nextDestSw1Q,
          sw2Quota: nextDestSw2Q,
          lastBookedNim: nim
        });

        tx.update(regRef, {
          plugId: targetPlugId,
          plugNumber: dest.plugNumber,
          dayKey: dest.dayKey,
          dateLabel: dest.dateLabel,
          dayId: dest.dayId,
          shift: dest.shift,
          waktu: dest.waktu,
          software1: targetSw1,
          software2: targetSw2,
          mandatorySoftware: MANDATORY_SOFTWARE,
          ticketCode: generateTicketCode(dest.plugNumber),
          updatedAt: serverTimestamp()
        });
      });
    }

    $('moveModal').classList.add('hidden');
    showToast('Jadwal & software praktikan berhasil dipindahkan.', 'success');
  } catch (err) {
    errBox.textContent = err.message || 'Gagal memindahkan praktikan.';
    errBox.classList.remove('hidden');
  }
});

async function commitInChunks(ops) {
  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = writeBatch(state.db);
    ops.slice(i, i + CHUNK).forEach((fn) => fn(batch));
    await batch.commit();
  }
}

async function importWhitelistEntries(entries, replaceAll) {
  const valid = [];
  for (const item of entries) {
    const nim = normalizeNim(item.nim);
    if (!UPN_NIM_REGEX.test(nim)) continue;
    valid.push({
      nim,
      nama: normalizeText(item.nama || '').slice(0, 100),
      kelas: normalizeText(item.kelas || '').slice(0, 50)
    });
  }
  if (valid.length === 0) {
    throw new Error('Tidak ada NIM angka yang valid (6–15 digit, misal 112230073).');
  }

  if (state.previewMode) {
    if (replaceAll) demoStore.whitelist.clear();
    valid.forEach((v) => demoStore.whitelist.set(v.nim, v));
    syncFromDemoStore();
    return valid.length;
  }

  const ops = [];
  if (replaceAll) {
    const oldSnap = await getDocs(collection(state.db, 'whitelist'));
    oldSnap.docs.forEach((d) => ops.push((b) => b.delete(d.ref)));
  }
  valid.forEach((v) => {
    ops.push((b) =>
      b.set(doc(state.db, 'whitelist', v.nim), {
        nim: v.nim,
        nama: v.nama,
        kelas: v.kelas,
        createdAt: serverTimestamp()
      })
    );
  });
  await commitInChunks(ops);
  return valid.length;
}

$('whitelistPasteForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('whitelistPasteText').value.trim();
  if (!text) return;
  try {
    const parsed = parseWhitelistText(text);
    const count = await importWhitelistEntries(parsed, $('whitelistPasteReplace').checked);
    $('whitelistPasteText').value = '';
    showToast(`Berhasil mengimpor ${count} NIM ke Whitelist.`, 'success');
  } catch (err) {
    showToast(err.message || 'Gagal mengimpor whitelist.', 'error');
  }
});

$('whitelistUploadForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = $('whitelistFileInput').files[0];
  if (!file) return;
  try {
    const parsed = await parseWhitelistFile(file);
    const count = await importWhitelistEntries(parsed, $('whitelistUploadReplace').checked);
    $('whitelistFileInput').value = '';
    showToast(`Berhasil mengimpor ${count} NIM dari ${file.name}.`, 'success');
  } catch (err) {
    showToast(err.message || 'Gagal membaca file Excel/CSV.', 'error');
  }
});

$('btnClearWhitelist').addEventListener('click', async () => {
  if (!confirm('Hapus SELURUH daftar Whitelist NIM?')) return;
  try {
    if (state.previewMode) {
      demoStore.whitelist.clear();
      syncFromDemoStore();
    } else {
      const snap = await getDocs(collection(state.db, 'whitelist'));
      await commitInChunks(snap.docs.map((d) => (b) => b.delete(d.ref)));
    }
    showToast('Daftar Whitelist dikosongkan.', 'warn');
  } catch (err) {
    showToast(`Gagal mengosongkan whitelist: ${err.message}`, 'error');
  }
});

$('btnResetAllRegs').addEventListener('click', async () => {
  if (!confirm('PERINGATAN: Hapus SELURUH data pendaftar dari semua Plug? Pastikan sudah mengunduh Excel backup terlebih dahulu!')) {
    return;
  }
  const verify = prompt('Ketik RESET untuk mengonfirmasi penghapusan seluruh data pendaftar:');
  if (verify !== 'RESET') return;

  try {
    if (state.previewMode) {
      demoStore.registrations.clear();
      demoStore.plugs.forEach((p) => {
        p.filled = 0;
        p.sw1Filled = { Micromine: 0, Minescape: 0 };
        p.sw2Filled = { Deswik: 0, Vulcan: 0 };
        p.lastBookedNim = '';
      });
      syncFromDemoStore();
    } else {
      const regSnap = await getDocs(collection(state.db, 'registrations'));
      const ops = [
        ...regSnap.docs.map((d) => (b) => b.delete(d.ref)),
        ...state.plugs.map((p) => (b) =>
          b.update(doc(state.db, 'plugs', p.id), {
            filled: 0,
            sw1Filled: { Micromine: 0, Minescape: 0 },
            sw2Filled: { Deswik: 0, Vulcan: 0 },
            lastBookedNim: ''
          })
        )
      ];
      await commitInChunks(ops);
    }
    showToast('Seluruh data pendaftar telah direset ke 0.', 'warn');
  } catch (err) {
    showToast(`Gagal reset data: ${err.message}`, 'error');
  }
});

// ==================== EKSPOR SPREADSHEET ====================
$('btnExportXlsx').addEventListener('click', async () => {
  try {
    const regs = getEnrichedRegistrations();
    const unregisteredWhitelist = getEnrichedWhitelist().filter((w) => !w.registered);
    const filename = await exportFinalExcel({
      settings: state.config,
      plugs: state.plugs,
      registrations: regs,
      unregisteredWhitelist
    });
    showToast(`File ${filename} berhasil diunduh (4 sheet: Jadwal Praktikan, Data Praktikan, Ringkasan, Whitelist).`, 'success');
  } catch (err) {
    showToast(err.message || 'Gagal mengekspor Excel.', 'error');
  }
});

$('btnExportCsv').addEventListener('click', () => {
  try {
    const regs = getEnrichedRegistrations();
    const filename = exportFinalCsv(regs);
    showToast(`File ${filename} berhasil diunduh.`, 'success');
  } catch (err) {
    showToast(err.message || 'Gagal mengekspor CSV.', 'error');
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    $('moveModal').classList.add('hidden');
  }
});

// ==================== DEADLINE LIVE CLOCK ====================
let lastExpiredFlag = false;
setInterval(() => {
  if (!getCloseAtDate()) return;
  const expiredNow = isDeadlineExpired();
  renderHeaderAndKpi();
  if (expiredNow !== lastExpiredFlag) {
    lastExpiredFlag = expiredNow;
    renderStudentGateAndLockedCard();
    renderScheduleGrid();
  }
}, 1000);

// ==================== BOOTSTRAP ====================
initBackend();
