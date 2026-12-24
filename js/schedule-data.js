/**
 * Jadwal baku praktikum Lab Simkom 2027
 * Disinkronkan dari "All Integrated.xlsx" -> sheet "Jadwal Praktikan" (ACARA 1-6)
 * & sheet "Data Praktikan" (Software 1, Software 2, Software Wajib: Spry, Hari, Sesi).
 */
export const UPN_STUDENT_DOMAIN = 'student.upnyk.ac.id';
export const UPN_STUDENT_EMAIL_REGEX = /^([0-9]{6,15})@student\.upnyk\.ac\.id$/;
export const UPN_NIM_REGEX = /^[0-9]{6,15}$/;

export const SOFTWARE_1_OPTIONS = ['Micromine', 'Minescape'];
export const SOFTWARE_2_OPTIONS = ['Deswik', 'Vulcan'];
export const MANDATORY_SOFTWARE = 'Spry';

export const DEFAULT_SW_QUOTA = 10;
export const DEFAULT_SESSION_QUOTA = 20;
export const DEFAULT_TOTAL_QUOTA = 280;

export const INHAL_TIME = '09.30 - 11.30 WIB';

/**
 * 6 ACARA praktikum sesuai sheet "Jadwal Praktikan" pada All Integrated.xlsx
 */
export const ACARA_LIST = [
  {
    number: 1,
    code: 'ACARA 1',
    title: 'Pengenalan Umum: Micromine, Minescape, Deswik, Spry, Vulcan',
    rangeLabel: '26 Apr - 2 Mei 2027',
    slot1Software: 'Micromine',
    slot2Software: 'Minescape',
    slot1Count: 10,
    slot2Count: 10,
    inhalDateLabel: 'Saturday, 1 May 2027',
    inhalDateId: 'Sabtu, 1 Mei 2027',
    inhalTime: INHAL_TIME,
    dates: {
      Senin: { dateIso: '2027-04-26', dateLabel: 'Monday, 26 Apr 2027', dayId: 'Senin, 26 Apr 2027', holiday: false },
      Selasa: { dateIso: '2027-04-27', dateLabel: 'Tuesday, 27 Apr 2027', dayId: 'Selasa, 27 Apr 2027', holiday: false },
      Rabu: { dateIso: '2027-04-28', dateLabel: 'Wednesday, 28 Apr 2027', dayId: 'Rabu, 28 Apr 2027', holiday: false },
      Kamis: { dateIso: '2027-04-29', dateLabel: 'Thursday, 29 Apr 2027', dayId: 'Kamis, 29 Apr 2027', holiday: false },
      Jumat: { dateIso: '2027-04-30', dateLabel: 'Friday, 30 Apr 2027', dayId: 'Jumat, 30 Apr 2027', holiday: false }
    }
  },
  {
    number: 2,
    code: 'ACARA 2',
    title: 'Micromine: Pit Optimization and Mine Design | Minescape: Resource Estimation',
    rangeLabel: '3 - 9 Mei 2027',
    slot1Software: 'Micromine',
    slot2Software: 'Minescape',
    slot1Count: 10,
    slot2Count: 10,
    inhalDateLabel: 'Saturday, 8 May 2027',
    inhalDateId: 'Sabtu, 8 Mei 2027',
    inhalTime: INHAL_TIME,
    dates: {
      Senin: { dateIso: '2027-05-03', dateLabel: 'Monday, 3 May 2027', dayId: 'Senin, 3 Mei 2027', holiday: false },
      Selasa: { dateIso: '2027-05-04', dateLabel: 'Tuesday, 4 May 2027', dayId: 'Selasa, 4 Mei 2027', holiday: false },
      Rabu: { dateIso: '2027-05-05', dateLabel: 'Wednesday, 5 May 2027', dayId: 'Rabu, 5 Mei 2027', holiday: false },
      Kamis: {
        dateIso: '2027-05-06',
        dateLabel: 'Kamis, 6 Mei 2027 (LIBUR, ikut sesi inhal)',
        dayId: 'Kamis, 6 Mei 2027',
        holiday: true,
        holidayNote: 'LIBUR, ikut sesi inhal'
      },
      Jumat: { dateIso: '2027-05-07', dateLabel: 'Friday, 7 May 2027', dayId: 'Jumat, 7 Mei 2027', holiday: false }
    }
  },
  {
    number: 3,
    code: 'ACARA 3',
    title: 'Micromine: Stope Optimization and Underground Design | Minescape: Pit Optimization and Mine Design',
    rangeLabel: '10 - 16 Mei 2027',
    slot1Software: 'Micromine',
    slot2Software: 'Minescape',
    slot1Count: 10,
    slot2Count: 10,
    inhalDateLabel: 'Saturday, 15 May 2027',
    inhalDateId: 'Sabtu, 15 Mei 2027',
    inhalTime: INHAL_TIME,
    dates: {
      Senin: { dateIso: '2027-05-10', dateLabel: 'Monday, 10 May 2027', dayId: 'Senin, 10 Mei 2027', holiday: false },
      Selasa: { dateIso: '2027-05-11', dateLabel: 'Tuesday, 11 May 2027', dayId: 'Selasa, 11 Mei 2027', holiday: false },
      Rabu: { dateIso: '2027-05-12', dateLabel: 'Wednesday, 12 May 2027', dayId: 'Rabu, 12 Mei 2027', holiday: false },
      Kamis: { dateIso: '2027-05-13', dateLabel: 'Thursday, 13 May 2027', dayId: 'Kamis, 13 Mei 2027', holiday: false },
      Jumat: { dateIso: '2027-05-14', dateLabel: 'Friday, 14 May 2027', dayId: 'Jumat, 14 Mei 2027', holiday: false }
    }
  },
  {
    number: 4,
    code: 'ACARA 4',
    title: 'Spry: Mine Scheduling',
    rangeLabel: '24 - 30 Mei 2027',
    slot1Software: 'Spry',
    slot2Software: 'Spry',
    slot1Count: 10,
    slot2Count: 10,
    inhalDateLabel: 'Saturday, 29 May 2027',
    inhalDateId: 'Sabtu, 29 Mei 2027',
    inhalTime: INHAL_TIME,
    dates: {
      Senin: { dateIso: '2027-05-24', dateLabel: 'Monday, 24 May 2027', dayId: 'Senin, 24 Mei 2027', holiday: false },
      Selasa: { dateIso: '2027-05-25', dateLabel: 'Tuesday, 25 May 2027', dayId: 'Selasa, 25 Mei 2027', holiday: false },
      Rabu: { dateIso: '2027-05-26', dateLabel: 'Wednesday, 26 May 2027', dayId: 'Rabu, 26 Mei 2027', holiday: false },
      Kamis: { dateIso: '2027-05-27', dateLabel: 'Thursday, 27 May 2027', dayId: 'Kamis, 27 Mei 2027', holiday: false },
      Jumat: { dateIso: '2027-05-28', dateLabel: 'Friday, 28 May 2027', dayId: 'Jumat, 28 Mei 2027', holiday: false }
    }
  },
  {
    number: 5,
    code: 'ACARA 5',
    title: 'Deswik: Pit Optimization and Mine Design | Vulcan: Resource Estimation',
    rangeLabel: '31 Mei - 6 Jun 2027',
    slot1Software: 'Deswik',
    slot2Software: 'Vulcan',
    slot1Count: 10,
    slot2Count: 10,
    inhalDateLabel: 'Saturday, 5 Jun 2027',
    inhalDateId: 'Sabtu, 5 Jun 2027',
    inhalTime: INHAL_TIME,
    dates: {
      Senin: { dateIso: '2027-05-31', dateLabel: 'Monday, 31 May 2027', dayId: 'Senin, 31 Mei 2027', holiday: false },
      Selasa: {
        dateIso: '2027-06-01',
        dateLabel: 'Selasa, 1 Jun 2027 (LIBUR, ikut sesi inhal)',
        dayId: 'Selasa, 1 Jun 2027',
        holiday: true,
        holidayNote: 'LIBUR, ikut sesi inhal'
      },
      Rabu: { dateIso: '2027-06-02', dateLabel: 'Wednesday, 2 Jun 2027', dayId: 'Rabu, 2 Jun 2027', holiday: false },
      Kamis: { dateIso: '2027-06-03', dateLabel: 'Thursday, 3 Jun 2027', dayId: 'Kamis, 3 Jun 2027', holiday: false },
      Jumat: { dateIso: '2027-06-04', dateLabel: 'Friday, 4 Jun 2027', dayId: 'Jumat, 4 Jun 2027', holiday: false }
    }
  },
  {
    number: 6,
    code: 'ACARA 6',
    title: 'Deswik: Stope Optimization and Underground Design | Vulcan: Pit Optimization and Mine Design',
    rangeLabel: '7 - 13 Jun 2027',
    slot1Software: 'Deswik',
    slot2Software: 'Vulcan',
    slot1Count: 10,
    slot2Count: 10,
    inhalDateLabel: 'Saturday, 12 Jun 2027',
    inhalDateId: 'Sabtu, 12 Jun 2027',
    inhalTime: INHAL_TIME,
    dates: {
      Senin: { dateIso: '2027-06-07', dateLabel: 'Monday, 7 Jun 2027', dayId: 'Senin, 7 Jun 2027', holiday: false },
      Selasa: { dateIso: '2027-06-08', dateLabel: 'Tuesday, 8 Jun 2027', dayId: 'Selasa, 8 Jun 2027', holiday: false },
      Rabu: { dateIso: '2027-06-09', dateLabel: 'Wednesday, 9 Jun 2027', dayId: 'Rabu, 9 Jun 2027', holiday: false },
      Kamis: { dateIso: '2027-06-10', dateLabel: 'Thursday, 10 Jun 2027', dayId: 'Kamis, 10 Jun 2027', holiday: false },
      Jumat: { dateIso: '2027-06-11', dateLabel: 'Friday, 11 Jun 2027', dayId: 'Jumat, 11 Jun 2027', holiday: false }
    }
  }
];

export const DAYS_ORDER = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];

export function getHolidaysForDay(dayKey) {
  const notices = [];
  for (const ac of ACARA_LIST) {
    const d = ac.dates[dayKey];
    if (d && d.holiday) {
      notices.push({
        acaraNumber: ac.number,
        acaraCode: ac.code,
        dateId: d.dayId,
        note: d.holidayNote || 'LIBUR, ikut sesi inhal',
        inhalDateId: ac.inhalDateId,
        inhalTime: ac.inhalTime
      });
    }
  }
  return notices;
}

/**
 * 15 Slot Reguler (Senin-Jumat x Sesi 1-3) berlaku untuk ACARA 1-6.
 * Kuota per sesi: 20 total = 10 Micromine + 10 Minescape (Acara 1-3),
 * 20 Spry wajib (Acara 4), 10 Deswik + 10 Vulcan (Acara 5-6).
 */
export const DEFAULT_PLUGS = [
  { id: 'plug-01', plugNumber: 1,  dayKey: 'Senin',  dateIso: '2027-04-26', dateLabel: 'Monday, 26 Apr 2027',    dayId: 'Senin',  shift: 1, waktu: '07.00 - 09.00 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE },
  { id: 'plug-02', plugNumber: 2,  dayKey: 'Senin',  dateIso: '2027-04-26', dateLabel: 'Monday, 26 Apr 2027',    dayId: 'Senin',  shift: 2, waktu: '09.30 - 11.30 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE },
  { id: 'plug-03', plugNumber: 3,  dayKey: 'Senin',  dateIso: '2027-04-26', dateLabel: 'Monday, 26 Apr 2027',    dayId: 'Senin',  shift: 3, waktu: '13.00 - 15.00 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE },
  { id: 'plug-04', plugNumber: 4,  dayKey: 'Selasa', dateIso: '2027-04-27', dateLabel: 'Tuesday, 27 Apr 2027',   dayId: 'Selasa', shift: 1, waktu: '07.00 - 09.00 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE },
  { id: 'plug-05', plugNumber: 5,  dayKey: 'Selasa', dateIso: '2027-04-27', dateLabel: 'Tuesday, 27 Apr 2027',   dayId: 'Selasa', shift: 2, waktu: '09.30 - 11.30 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE },
  { id: 'plug-06', plugNumber: 6,  dayKey: 'Selasa', dateIso: '2027-04-27', dateLabel: 'Tuesday, 27 Apr 2027',   dayId: 'Selasa', shift: 3, waktu: '13.00 - 15.00 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE },
  { id: 'plug-07', plugNumber: 7,  dayKey: 'Rabu',   dateIso: '2027-04-28', dateLabel: 'Wednesday, 28 Apr 2027', dayId: 'Rabu',   shift: 1, waktu: '07.00 - 09.00 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE },
  { id: 'plug-08', plugNumber: 8,  dayKey: 'Rabu',   dateIso: '2027-04-28', dateLabel: 'Wednesday, 28 Apr 2027', dayId: 'Rabu',   shift: 2, waktu: '09.30 - 11.30 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE },
  { id: 'plug-09', plugNumber: 9,  dayKey: 'Rabu',   dateIso: '2027-04-28', dateLabel: 'Wednesday, 28 Apr 2027', dayId: 'Rabu',   shift: 3, waktu: '13.00 - 15.00 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE },
  { id: 'plug-10', plugNumber: 10, dayKey: 'Kamis',  dateIso: '2027-04-29', dateLabel: 'Thursday, 29 Apr 2027',  dayId: 'Kamis',  shift: 1, waktu: '07.00 - 09.00 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE },
  { id: 'plug-11', plugNumber: 11, dayKey: 'Kamis',  dateIso: '2027-04-29', dateLabel: 'Thursday, 29 Apr 2027',  dayId: 'Kamis',  shift: 2, waktu: '09.30 - 11.30 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE },
  { id: 'plug-12', plugNumber: 12, dayKey: 'Kamis',  dateIso: '2027-04-29', dateLabel: 'Thursday, 29 Apr 2027',  dayId: 'Kamis',  shift: 3, waktu: '13.00 - 15.00 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE },
  { id: 'plug-13', plugNumber: 13, dayKey: 'Jumat',  dateIso: '2027-04-30', dateLabel: 'Friday, 30 Apr 2027',    dayId: 'Jumat',  shift: 1, waktu: '07.00 - 09.00 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE },
  { id: 'plug-14', plugNumber: 14, dayKey: 'Jumat',  dateIso: '2027-04-30', dateLabel: 'Friday, 30 Apr 2027',    dayId: 'Jumat',  shift: 2, waktu: '09.30 - 11.30 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE },
  { id: 'plug-15', plugNumber: 15, dayKey: 'Jumat',  dateIso: '2027-04-30', dateLabel: 'Friday, 30 Apr 2027',    dayId: 'Jumat',  shift: 3, waktu: '13.00 - 15.00 WIB', quota: DEFAULT_SESSION_QUOTA, sw1Quota: { Micromine: DEFAULT_SW_QUOTA, Minescape: DEFAULT_SW_QUOTA }, sw2Quota: { Deswik: DEFAULT_SW_QUOTA, Vulcan: DEFAULT_SW_QUOTA }, mandatorySoftware: MANDATORY_SOFTWARE }
];

export const DEFAULT_CONFIG = {
  practicumTitle: 'Pemilihan Jadwal Praktikum Lab Simkom 2027',
  announcement: '',
  registrationOpen: true,
  whitelistEnabled: false,
  closeAt: null
};

export function extractNimFromUpnEmail(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  const match = email.match(UPN_STUDENT_EMAIL_REGEX);
  return match ? match[1] : null;
}

export function normalizeNim(raw) {
  const str = String(raw || '').trim().toLowerCase();
  if (str.includes('@')) {
    const extracted = extractNimFromUpnEmail(str);
    if (extracted) return extracted;
  }
  return str.replace(/\s+/g, '');
}

export function normalizeText(raw) {
  return String(raw || '').trim().replace(/\s+/g, ' ');
}

export function generateTicketCode(plugNumber) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let rand = '';
  for (let i = 0; i < 6; i++) {
    rand += alphabet[bytes[i] % alphabet.length];
  }
  return `PLG${String(plugNumber).padStart(2, '0')}-${rand}`;
}
