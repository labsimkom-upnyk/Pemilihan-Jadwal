import {
  ACARA_LIST,
  DAYS_ORDER,
  MANDATORY_SOFTWARE
} from './schedule-data.js';

export function formatWibTimestamp(dateOrIso) {
  if (!dateOrIso) return '';
  const d = dateOrIso instanceof Date ? dateOrIso : new Date(dateOrIso);
  if (Number.isNaN(d.getTime())) return String(dateOrIso);
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  return `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(wib.getUTCDate())} ${pad(wib.getUTCHours())}:${pad(wib.getUTCMinutes())}:${pad(wib.getUTCSeconds())}.${pad(wib.getUTCMilliseconds(), 3)} WIB`;
}

function translateWhitelistStatus(status) {
  if (status === 'verified') return 'Terdaftar di Whitelist';
  return 'Email UPN (Non-Whitelist)';
}

function applyBorder(cell, color = 'FF94A3B8', style = 'thin') {
  cell.border = {
    top: { style, color: { argb: color } },
    left: { style, color: { argb: color } },
    bottom: { style, color: { argb: color } },
    right: { style, color: { argb: color } }
  };
}

function applyThinBorders(row, colCount) {
  for (let c = 1; c <= colCount; c++) {
    applyBorder(row.getCell(c), 'FFCBD5E1', 'thin');
  }
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Ekspor Excel (.xlsx) 4 Sheet yang selaras dengan struktur "All Integrated.xlsx":
 *  1. Jadwal Praktikan      (format ACARA 1-6, Senin-Jumat Sesi 1-3 + Sesi Inhal Sabtu, langsung terisi tanpa Err:509)
 *  2. Data Praktikan        (NIM | Nama | Telp | Software 1 | Software 2 | Software Wajib | Hari | Sesi | Keterangan | ...)
 *  3. Ringkasan Kuota Sesi  (rekap kuota & sisa per sesi x per software)
 *  4. Belum Memilih (Whitelist)
 */
export async function exportFinalExcel({ settings, plugs, registrations, unregisteredWhitelist }) {
  const ExcelJS = window.ExcelJS;
  if (!ExcelJS) {
    throw new Error('Library ExcelJS belum termuat. Periksa koneksi internet lalu muat ulang halaman.');
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sistem Jadwal Praktikum Lab Simkom 2027';
  workbook.created = new Date();

  const sortedRegs = [...registrations].sort((a, b) => {
    const ta = a.createdAtDate ? a.createdAtDate.getTime() : 0;
    const tb = b.createdAtDate ? b.createdAtDate.getTime() : 0;
    return ta - tb;
  });

  // Helper untuk mengisi daftar praktikan berdasarkan dayKey, shift, dan software
  function findPraktikanFor(dayKey, shift, software) {
    return sortedRegs.filter((r) => {
      if (r.dayKey !== dayKey || Number(r.shift) !== Number(shift)) return false;
      if (software === MANDATORY_SOFTWARE) return true;
      return r.software1 === software || r.software2 === software;
    });
  }

  // ==================== SHEET 1: JADWAL PRAKTIKAN (ACARA 1-6) ====================
  const wsJadwal = workbook.addWorksheet('Jadwal Praktikan', {
    views: [{ state: 'frozen', xSplit: 2 }]
  });

  wsJadwal.columns = [
    { width: 6 },  // A: No
    { width: 13 }, // B: Software
    { width: 22 }, { width: 22 }, { width: 22 }, // C-E: Senin
    { width: 22 }, { width: 22 }, { width: 22 }, // F-H: Selasa
    { width: 22 }, { width: 22 }, { width: 22 }, // I-K: Rabu
    { width: 22 }, { width: 22 }, { width: 22 }, // L-N: Kamis
    { width: 22 }, { width: 22 }, { width: 22 }, // O-Q: Jumat
    { width: 22 }  // R: Sesi Inhal (Sabtu)
  ];

  const dayStartCols = { Senin: 3, Selasa: 6, Rabu: 9, Kamis: 12, Jumat: 15 };
  const sessionTimes = ['07.00 - 09.00', '09.30 - 11.30', '13.00 - 15.00'];

  let cursorRow = 1;
  for (const ac of ACARA_LIST) {
    // Baris 1: Judul ACARA
    wsJadwal.mergeCells(cursorRow, 1, cursorRow, 2);
    wsJadwal.getCell(cursorRow, 1).value = ac.code;
    wsJadwal.mergeCells(cursorRow, 3, cursorRow, 18);
    wsJadwal.getCell(cursorRow, 3).value = `${ac.title} | ${ac.rangeLabel}`;
    wsJadwal.getRow(cursorRow).height = 22;
    for (let c = 1; c <= 18; c++) {
      const cell = wsJadwal.getCell(cursorRow, c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCC6666' } };
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: c <= 2 ? 'center' : 'left', vertical: 'middle' };
      applyBorder(cell, 'FF64748B', 'thin');
    }

    // Baris 2: Tanggal
    const rDate = cursorRow + 1;
    wsJadwal.mergeCells(rDate, 1, rDate, 2);
    wsJadwal.getCell(rDate, 1).value = 'Tanggal';
    wsJadwal.getCell(rDate, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4CCCC' } };
    wsJadwal.getCell(rDate, 1).font = { name: 'Calibri', size: 10, bold: true };
    wsJadwal.getCell(rDate, 1).alignment = { horizontal: 'center', vertical: 'middle' };
    applyBorder(wsJadwal.getCell(rDate, 1));
    applyBorder(wsJadwal.getCell(rDate, 2));

    for (const dayKey of DAYS_ORDER) {
      const colStart = dayStartCols[dayKey];
      const info = ac.dates[dayKey];
      wsJadwal.mergeCells(rDate, colStart, rDate, colStart + 2);
      const cell = wsJadwal.getCell(rDate, colStart);
      cell.value = info.dateLabel;
      const bg = info.holiday ? 'FFD9D9D9' : 'FFF4CCCC';
      for (let c = colStart; c <= colStart + 2; c++) {
        const dc = wsJadwal.getCell(rDate, c);
        dc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        dc.font = { name: 'Calibri', size: 10, bold: true, color: { argb: info.holiday ? 'FF475569' : 'FF0F172A' } };
        dc.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        applyBorder(dc);
      }
    }
    const inhalDateCell = wsJadwal.getCell(rDate, 18);
    inhalDateCell.value = ac.inhalDateLabel;
    inhalDateCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4CCCC' } };
    inhalDateCell.font = { name: 'Calibri', size: 10, bold: true };
    inhalDateCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    applyBorder(inhalDateCell);
    wsJadwal.getRow(rDate).height = 24;

    // Baris 3: Sesi
    const rSesi = cursorRow + 2;
    wsJadwal.mergeCells(rSesi, 1, rSesi, 2);
    wsJadwal.getCell(rSesi, 1).value = 'Sesi';
    for (let c = 1; c <= 2; c++) {
      const hc = wsJadwal.getCell(rSesi, c);
      hc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4CCCC' } };
      hc.font = { name: 'Calibri', size: 10, bold: true };
      hc.alignment = { horizontal: 'center', vertical: 'middle' };
      applyBorder(hc);
    }
    for (const dayKey of DAYS_ORDER) {
      const colStart = dayStartCols[dayKey];
      const info = ac.dates[dayKey];
      const bg = info.holiday ? 'FFD9D9D9' : 'FFF4CCCC';
      for (let s = 0; s < 3; s++) {
        const sc = wsJadwal.getCell(rSesi, colStart + s);
        sc.value = s + 1;
        sc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        sc.font = { name: 'Calibri', size: 10, bold: true };
        sc.alignment = { horizontal: 'center', vertical: 'middle' };
        applyBorder(sc);
      }
    }
    const inhalSesiCell = wsJadwal.getCell(rSesi, 18);
    inhalSesiCell.value = 'Sesi Inhal';
    inhalSesiCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4CCCC' } };
    inhalSesiCell.font = { name: 'Calibri', size: 10, bold: true };
    inhalSesiCell.alignment = { horizontal: 'center', vertical: 'middle' };
    applyBorder(inhalSesiCell);

    // Baris 4: Jam
    const rJam = cursorRow + 3;
    wsJadwal.mergeCells(rJam, 1, rJam, 2);
    wsJadwal.getCell(rJam, 1).value = 'Jam';
    for (let c = 1; c <= 2; c++) {
      const hc = wsJadwal.getCell(rJam, c);
      hc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4CCCC' } };
      hc.font = { name: 'Calibri', size: 10, bold: true };
      hc.alignment = { horizontal: 'center', vertical: 'middle' };
      applyBorder(hc);
    }
    for (const dayKey of DAYS_ORDER) {
      const colStart = dayStartCols[dayKey];
      const info = ac.dates[dayKey];
      const bg = info.holiday ? 'FFD9D9D9' : 'FFF4CCCC';
      for (let s = 0; s < 3; s++) {
        const jc = wsJadwal.getCell(rJam, colStart + s);
        jc.value = sessionTimes[s];
        jc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        jc.font = { name: 'Calibri', size: 9, bold: true };
        jc.alignment = { horizontal: 'center', vertical: 'middle' };
        applyBorder(jc);
      }
    }
    const inhalJamCell = wsJadwal.getCell(rJam, 18);
    inhalJamCell.value = '09.30 - 11.30';
    inhalJamCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4CCCC' } };
    inhalJamCell.font = { name: 'Calibri', size: 9, bold: true };
    inhalJamCell.alignment = { horizontal: 'center', vertical: 'middle' };
    applyBorder(inhalJamCell);

    // Baris 5: Header kolom
    const rHead = cursorRow + 4;
    wsJadwal.getCell(rHead, 1).value = 'No';
    wsJadwal.getCell(rHead, 2).value = 'Software';
    for (let c = 1; c <= 18; c++) {
      const hc = wsJadwal.getCell(rHead, c);
      if (c >= 3) hc.value = 'Praktikan';
      const isHolidayCol = DAYS_ORDER.some((dk) => ac.dates[dk].holiday && c >= dayStartCols[dk] && c <= dayStartCols[dk] + 2);
      hc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isHolidayCol ? 'FFD9D9D9' : 'FFF4CCCC' } };
      hc.font = { name: 'Calibri', size: 10, bold: true };
      hc.alignment = { horizontal: 'center', vertical: 'middle' };
      applyBorder(hc);
    }

    // Slot 1..20 (10 software pertama + 10 software kedua)
    const rDataStart = cursorRow + 5;
    for (let slotIdx = 0; slotIdx < 20; slotIdx++) {
      const rowNum = rDataStart + slotIdx;
      const isFirstHalf = slotIdx < 10;
      const sw = isFirstHalf ? ac.slot1Software : ac.slot2Software;
      const swOffset = isFirstHalf ? slotIdx : slotIdx - 10;
      const mandatoryOffset = slotIdx;

      const noCell = wsJadwal.getCell(rowNum, 1);
      noCell.value = slotIdx + 1;
      noCell.alignment = { horizontal: 'center', vertical: 'middle' };
      noCell.font = { name: 'Calibri', size: 10 };
      applyBorder(noCell);

      const swCell = wsJadwal.getCell(rowNum, 2);
      swCell.value = sw;
      swCell.alignment = { horizontal: 'center', vertical: 'middle' };
      swCell.font = { name: 'Calibri', size: 10 };
      applyBorder(swCell);

      for (const dayKey of DAYS_ORDER) {
        const colStart = dayStartCols[dayKey];
        const info = ac.dates[dayKey];
        for (let s = 0; s < 3; s++) {
          const cell = wsJadwal.getCell(rowNum, colStart + s);
          if (info.holiday) {
            cell.value = '';
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
          } else {
            const list = findPraktikanFor(dayKey, s + 1, sw);
            const idxInList = sw === MANDATORY_SOFTWARE ? mandatoryOffset : swOffset;
            const entry = list[idxInList];
            cell.value = entry ? `${entry.resolvedNama || entry.displayName || entry.nim} (${entry.nim})` : '';
          }
          cell.font = { name: 'Calibri', size: 9.5 };
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
          applyBorder(cell);
        }
      }

      // Kolom R: Sesi Inhal (kosong untuk diisi manual/pengganti libur)
      const inhalCell = wsJadwal.getCell(rowNum, 18);
      inhalCell.value = '';
      inhalCell.font = { name: 'Calibri', size: 9.5 };
      applyBorder(inhalCell);
      wsJadwal.getRow(rowNum).height = 18;
    }

    // Baris Asisten 1-3
    for (let a = 1; a <= 3; a++) {
      const aRow = rDataStart + 20 + (a - 1);
      wsJadwal.mergeCells(aRow, 1, aRow, 2);
      wsJadwal.getCell(aRow, 1).value = `Asisten ${a}`;
      for (let c = 1; c <= 18; c++) {
        const acell = wsJadwal.getCell(aRow, c);
        if (c <= 2) {
          acell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4CCCC' } };
          acell.font = { name: 'Calibri', size: 10, bold: true };
          acell.alignment = { horizontal: 'center', vertical: 'middle' };
        }
        applyBorder(acell);
      }
      wsJadwal.getRow(aRow).height = 18;
    }

    cursorRow = rDataStart + 24;
  }

  // ==================== SHEET 2: DATA PRAKTIKAN ====================
  const wsData = workbook.addWorksheet('Data Praktikan', {
    views: [{ state: 'frozen', ySplit: 2 }]
  });

  wsData.mergeCells('A1:L1');
  const dtTitle = wsData.getCell('A1');
  dtTitle.value = (settings.practicumTitle || 'DATA PRAKTIKAN LAB SIMKOM 2027').toUpperCase();
  dtTitle.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  dtTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCD6A6A' } };
  dtTitle.alignment = { horizontal: 'center', vertical: 'middle' };
  wsData.getRow(1).height = 24;

  const dataHeaders = [
    'NIM',
    'Nama',
    'Email UPN',
    'Software 1',
    'Software 2',
    'Software Wajib',
    'Hari',
    'Sesi',
    'Keterangan',
    'Kelas (Whitelist)',
    'Kode Tiket',
    'Waktu Kunci (WIB)'
  ];
  const hrData = wsData.getRow(2);
  hrData.values = dataHeaders;
  hrData.height = 22;
  hrData.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4CCCC' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  });
  applyThinBorders(hrData, dataHeaders.length);

  wsData.columns = [
    { width: 14 }, { width: 26 }, { width: 32 }, { width: 14 }, { width: 14 },
    { width: 15 }, { width: 10 }, { width: 10 }, { width: 14 }, { width: 16 },
    { width: 16 }, { width: 26 }
  ];

  sortedRegs.forEach((r, idx) => {
    const row = wsData.getRow(idx + 3);
    row.values = [
      r.nim,
      r.resolvedNama || r.displayName || '-',
      r.email || '-',
      r.software1 || '-',
      r.software2 || '-',
      r.mandatorySoftware || MANDATORY_SOFTWARE,
      r.dayKey || r.dayId || '-',
      `Sesi ${r.shift}`,
      'Terdaftar',
      r.resolvedKelas || '-',
      r.ticketCode || '-',
      formatWibTimestamp(r.createdAtDate)
    ];
    row.height = 19;
    [1, 4, 5, 6, 7, 8, 9, 11].forEach((c) => {
      row.getCell(c).alignment = { horizontal: 'center', vertical: 'middle' };
    });
    applyThinBorders(row, dataHeaders.length);
  });

  wsData.autoFilter = {
    from: { row: 2, column: 1 },
    to: { row: Math.max(2, sortedRegs.length + 2), column: dataHeaders.length }
  };

  // ==================== SHEET 3: RINGKASAN KUOTA SESI ====================
  const wsSummary = workbook.addWorksheet('Ringkasan Kuota Sesi', {
    views: [{ state: 'frozen', ySplit: 4 }]
  });

  wsSummary.mergeCells('A1:K1');
  const titleCell = wsSummary.getCell('A1');
  titleCell.value = `RINGKASAN KUOTA SESI — ${(settings.practicumTitle || 'LAB SIMKOM 2027').toUpperCase()}`;
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  wsSummary.getRow(1).height = 24;

  wsSummary.mergeCells('A2:K2');
  const subCell = wsSummary.getCell('A2');
  subCell.value = `Diekspor: ${formatWibTimestamp(new Date())}  |  Total Terdaftar: ${sortedRegs.length} Praktikan`;
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };

  const sumHeaders = [
    'PLUG', 'HARI', 'SESI', 'WAKTU',
    'MICROMINE', 'MINESCAPE', 'DESWIK', 'VULCAN',
    'SPRY (WAJIB)', 'TERISI / KUOTA', 'SISA'
  ];
  const hrSum = wsSummary.getRow(4);
  hrSum.values = sumHeaders;
  hrSum.height = 22;
  hrSum.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  });
  applyThinBorders(hrSum, sumHeaders.length);

  wsSummary.columns = [
    { width: 8 }, { width: 10 }, { width: 8 }, { width: 18 },
    { width: 13 }, { width: 13 }, { width: 12 }, { width: 12 },
    { width: 14 }, { width: 15 }, { width: 10 }
  ];

  plugs.forEach((p, idx) => {
    const row = wsSummary.getRow(idx + 5);
    const sw1Q = p.sw1Quota || { Micromine: 10, Minescape: 10 };
    const sw2Q = p.sw2Quota || { Deswik: 10, Vulcan: 10 };
    const sw1F = p.sw1Filled || { Micromine: 0, Minescape: 0 };
    const sw2F = p.sw2Filled || { Deswik: 0, Vulcan: 0 };
    const rem = Math.max(0, p.quota - p.filled);
    row.values = [
      p.plugNumber,
      p.dayKey || p.dayId,
      p.shift,
      p.waktu,
      `${sw1F.Micromine || 0}/${sw1Q.Micromine || 10}`,
      `${sw1F.Minescape || 0}/${sw1Q.Minescape || 10}`,
      `${sw2F.Deswik || 0}/${sw2Q.Deswik || 10}`,
      `${sw2F.Vulcan || 0}/${sw2Q.Vulcan || 10}`,
      `${p.filled}/${p.quota}`,
      `${p.filled}/${p.quota}`,
      rem
    ];
    row.height = 20;
    for (let c = 1; c <= sumHeaders.length; c++) {
      row.getCell(c).alignment = { horizontal: 'center', vertical: 'middle' };
    }
    applyThinBorders(row, sumHeaders.length);
  });

  // ==================== SHEET 4: BELUM MEMILIH (WHITELIST) ====================
  const wsUnreg = workbook.addWorksheet('Belum Memilih (Whitelist)', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });
  const unregHeaders = ['NO', 'NIM', 'NAMA (WHITELIST)', 'KELAS (WHITELIST)'];
  const headerRow4 = wsUnreg.getRow(1);
  headerRow4.values = unregHeaders;
  headerRow4.height = 22;
  headerRow4.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF991B1B' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });
  applyThinBorders(headerRow4, unregHeaders.length);
  wsUnreg.columns = [{ width: 6 }, { width: 18 }, { width: 32 }, { width: 18 }];

  unregisteredWhitelist.forEach((u, idx) => {
    const row = wsUnreg.getRow(idx + 2);
    row.values = [idx + 1, u.nim, u.nama || '-', u.kelas || '-'];
    row.height = 19;
    row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
    applyThinBorders(row, unregHeaders.length);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const filename = `Jadwal-Praktikan-Simkom-2027-${stamp}.xlsx`;
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  triggerDownload(blob, filename);
  return filename;
}

function escapeCsvField(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function exportFinalCsv(registrations) {
  const headers = [
    'NIM', 'NAMA', 'EMAIL_UPN', 'SOFTWARE_1', 'SOFTWARE_2', 'SOFTWARE_WAJIB',
    'HARI', 'SESI', 'WAKTU', 'KETERANGAN', 'KELAS',
    'STATUS_WHITELIST', 'KODE_TIKET', 'WAKTU_KUNCI_WIB'
  ];

  const lines = [headers.join(',')];
  registrations.forEach((r) => {
    lines.push(
      [
        r.nim,
        r.resolvedNama || r.displayName || '',
        r.email,
        r.software1 || '',
        r.software2 || '',
        r.mandatorySoftware || MANDATORY_SOFTWARE,
        r.dayKey || r.dayId,
        `Sesi ${r.shift}`,
        r.waktu,
        'Terdaftar',
        r.resolvedKelas || '',
        translateWhitelistStatus(r.whitelistStatus),
        r.ticketCode,
        formatWibTimestamp(r.createdAtDate)
      ]
        .map(escapeCsvField)
        .join(',')
    );
  });

  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const filename = `Jadwal-Praktikan-Simkom-2027-${stamp}.csv`;
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, filename);
  return filename;
}

export function parseWhitelistText(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const entries = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const delim = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const parts = line.split(delim).map((p) => p.trim().replace(/^"|"$/g, ''));
    const first = (parts[0] || '').toUpperCase();
    if (i === 0 && (first === 'NIM' || first === 'NRP' || first === 'NO' || first === 'NPM' || first === 'EMAIL')) {
      continue;
    }
    if (!first) continue;
    entries.push({ nim: parts[0], nama: parts[1] || '', kelas: parts[2] || '' });
  }
  return entries;
}

export async function parseWhitelistFile(file) {
  const lower = String(file.name || '').toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    const text = await file.text();
    return parseWhitelistText(text);
  }

  const ExcelJS = window.ExcelJS;
  if (!ExcelJS) {
    throw new Error('Library ExcelJS belum termuat untuk membaca file .xlsx.');
  }
  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const rows = [];
  sheet.eachRow((row) => {
    const vals = [];
    for (let c = 1; c <= Math.min(row.cellCount, 8); c++) {
      const cell = row.getCell(c);
      const v = cell.text || String(cell.value ?? '');
      vals.push(v.trim());
    }
    if (vals.some(Boolean)) rows.push(vals);
  });

  if (rows.length === 0) return [];
  const headerLower = rows[0].map((v) => v.toLowerCase());
  const nimIdx = headerLower.findIndex((h) => h.includes('nim') || h.includes('nrp') || h.includes('npm') || h.includes('email'));
  const namaIdx = headerLower.findIndex((h) => h.includes('nama') || h.includes('name'));
  const kelasIdx = headerLower.findIndex((h) => h.includes('kelas') || h.includes('kelompok') || h.includes('class'));

  const hasHeader = nimIdx !== -1 || namaIdx !== -1;
  const start = hasHeader ? 1 : 0;
  const colNim = nimIdx !== -1 ? nimIdx : 0;
  const colNama = namaIdx !== -1 ? namaIdx : 1;
  const colKelas = kelasIdx !== -1 ? kelasIdx : 2;

  const entries = [];
  for (let i = start; i < rows.length; i++) {
    const r = rows[i];
    const nim = r[colNim] || '';
    if (!nim) continue;
    entries.push({
      nim,
      nama: colNama >= 0 ? r[colNama] || '' : '',
      kelas: colKelas >= 0 ? r[colKelas] || '' : ''
    });
  }
  return entries;
}
