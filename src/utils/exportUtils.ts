import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

/**
 * Mengekspor array objek ke file Excel (.xls SpreadsheetML) yang kompatibel langsung dengan Microsoft Excel & Google Sheets.
 */
export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number>>
): void {
  const escapeXml = (val: string | number) =>
    String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const headerCells = headers
    .map(
      (h) =>
        `<Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`
    )
    .join('');

  const bodyRows = rows
    .map((row) => {
      const cells = row
        .map((cell) => {
          const isNum = typeof cell === 'number' && !Number.isNaN(cell);
          return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(cell)}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="HeaderStyle">
      <Font ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#0F294A" ss:Pattern="Solid"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="${escapeXml(sheetName.slice(0, 30))}">
    <Table>
      <Row>${headerCells}</Row>
      ${bodyRows}
    </Table>
  </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filename}.xls`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Mengekspor JSON Backup database ke file .json.
 */
export function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filename}.json`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Mengekspor data tabel ke file CSV (.csv) dengan UTF-8 BOM agar terbuka rapi di Excel.
 */
export function exportToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>
): void {
  const escapeCsvCell = (val: string | number): string => {
    let str = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\n\r;]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Mem-parse teks CSV (mendukung koma ',', titik koma ';', tab '\t', baris sep=..., serta baris terbungkus kutipan Excel).
 */
export function parseCsvText(rawText: string): { headers: string[]; rows: string[][] } {
  let cleaned = rawText.replace(/^\uFEFF/, '');
  let forcedDelimiter: string | null = null;

  // Tangani baris directive Excel seperti "sep=;" atau "sep=,"
  const sepMatch = cleaned.match(/^\s*sep=(.)\s*\r?\n/i);
  if (sepMatch) {
    forcedDelimiter = sepMatch[1] === '\\t' ? '\t' : sepMatch[1];
    cleaned = cleaned.slice(sepMatch[0].length);
  }

  const parseWithDelimiter = (text: string, delimiter: string): string[][] => {
    const parsedRows: string[][] = [];
    let currentRow: string[] = [];
    let currentField = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      const next = text[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          currentField += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          currentField += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell.length > 0)) parsedRows.push(currentRow);
        currentRow = [];
        currentField = '';
        i += 1;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell.length > 0)) parsedRows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }

    if (currentField.length > 0 || currentRow.length > 0) {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) parsedRows.push(currentRow);
    }

    return parsedRows;
  };

  const detectDelimiter = (sampleLine: string): string => {
    if (forcedDelimiter) return forcedDelimiter;
    let commas = 0;
    let semis = 0;
    let tabs = 0;
    let inQ = false;
    for (let i = 0; i < sampleLine.length; i += 1) {
      const c = sampleLine[i];
      if (c === '"') {
        inQ = !inQ;
      } else if (!inQ) {
        if (c === ',') commas += 1;
        else if (c === ';') semis += 1;
        else if (c === '\t') tabs += 1;
      }
    }
    if (tabs >= semis && tabs >= commas && tabs > 0) return '\t';
    if (semis > commas) return ';';
    return ',';
  };

  const firstLine = cleaned.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
  const delimiter = detectDelimiter(firstLine);
  let parsedRows = parseWithDelimiter(cleaned, delimiter);

  // Jika seluruh baris terbungkus dalam 1 kolom oleh Excel (mis. "namaLengkap,nisn,nis,...")
  if (
    parsedRows.length > 0 &&
    parsedRows[0].length === 1 &&
    /[,;\t]/.test(parsedRows[0][0])
  ) {
    const innerDelimiter = detectDelimiter(parsedRows[0][0]);
    const unwrappedText = parsedRows.map((r) => r[0] || '').join('\n');
    const reparsed = parseWithDelimiter(unwrappedText, innerDelimiter);
    if (reparsed.length > 0 && reparsed[0].length > 1) {
      parsedRows = reparsed;
    }
  }

  if (parsedRows.length === 0) {
    return { headers: [], rows: [] };
  }

  return {
    headers: parsedRows[0],
    rows: parsedRows.slice(1),
  };
}

/**
 * Memicu dialog cetak browser yang sudah dioptimalkan untuk Print-Friendly / Simpan ke PDF.
 * Mengembalikan true jika browser memicu event beforeprint, atau false jika diblokir sandbox iframe.
 */
export function attemptBrowserPrint(): Promise<boolean> {
  return new Promise((resolve) => {
    let triggered = false;
    const onBeforePrint = () => {
      triggered = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });
    try {
      window.print();
    } catch {
      // Ignored when sandboxed iframe disallows print
    }
    setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      resolve(triggered);
    }, 350);
  });
}

export function triggerPrintReport(): void {
  void attemptBrowserPrint();
}

export interface TracerPdfReportPayload {
  filename: string;
  school: {
    namaSekolah: string;
    npsn: string;
    logoUrl?: string;
    alamat: string;
    email: string;
    telepon: string;
    website: string;
    kepalaSekolah: string;
    wakaHubinmas?: string;
    kepalaBkk: string;
  };
  printedDate: string;
  filterSummary: string;
  kpis: Array<{ label: string; value: string; sub: string }>;
  linearityRows: Array<[string, number, number]>;
  companyRows: Array<[string, number]>;
  activeSectionTitle: string;
  activeTableHeaders: string[];
  activeTableRows: Array<Array<string | number>>;
}

function getLastTableY(doc: jsPDF, fallbackY: number): number {
  const withTable = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return withTable.lastAutoTable?.finalY ?? fallbackY;
}

/**
 * Merender Kop Surat resmi sekolah secara dinamis (mencegah teks bertumpuk jika panjang).
 * Mengembalikan koordinat Y aman di bawah judul & subjudul dokumen.
 */
function renderPdfLetterhead(params: {
  doc: jsPDF;
  school: {
    namaSekolah: string;
    npsn: string;
    logoUrl?: string;
    alamat: string;
    email: string;
    telepon: string;
    website: string;
  };
  title: string;
  subtitle: string;
  marginX?: number;
}): number {
  const { doc, school, title, subtitle, marginX = 14 } = params;
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - marginX * 2;

  // Render logo raster (PNG/JPEG/WEBP) di sisi kiri jika tersedia
  let hasLogo = false;
  const logoRaw = (school.logoUrl || '').trim();
  if (logoRaw.startsWith('data:image/')) {
    const mimeMatch = logoRaw.match(/^data:image\/(png|jpeg|jpg|webp);base64,/i);
    if (mimeMatch) {
      try {
        const rawFmt = mimeMatch[1].toUpperCase();
        const imgFmt = rawFmt === 'JPG' ? 'JPEG' : rawFmt;
        doc.addImage(logoRaw, imgFmt, marginX, 12, 16, 16);
        hasLogo = true;
      } catch {
        hasLogo = false;
      }
    }
  }

  const textX = hasLogo ? marginX + 20 : marginX;
  const textWidth = hasLogo ? contentWidth - 20 : contentWidth;

  let cursorY = 16;

  // Nama Sekolah
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 41, 74);
  const schoolNameText = (school.namaSekolah || 'SEKOLAH').trim().toUpperCase();
  const nameLines = doc.splitTextToSize(schoolNameText, textWidth) as string[];
  nameLines.forEach((line) => {
    doc.text(line, textX, cursorY);
    cursorY += 5.4;
  });

  // NPSN & Alamat
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const addrParts = [school.npsn ? `NPSN: ${school.npsn}` : '', (school.alamat || '').trim()].filter(Boolean);
  if (addrParts.length > 0) {
    const addrLines = doc.splitTextToSize(addrParts.join(' · '), textWidth) as string[];
    addrLines.forEach((line) => {
      doc.text(line, textX, cursorY);
      cursorY += 4.1;
    });
  }

  // Email, Telepon & Website
  const contactParts = [
    school.email ? `Email: ${school.email.trim()}` : '',
    school.telepon ? `Telp: ${school.telepon.trim()}` : '',
    school.website ? `Web: ${school.website.trim()}` : '',
  ].filter(Boolean);
  if (contactParts.length > 0) {
    const contactLines = doc.splitTextToSize(contactParts.join(' · '), textWidth) as string[];
    contactLines.forEach((line) => {
      doc.text(line, textX, cursorY);
      cursorY += 4.1;
    });
  }

  // Garis ganda pemisah kop surat tepat di bawah konten kop & logo
  const lineY = Math.max(cursorY + 1.5, hasLogo ? 30.5 : cursorY + 1.5);
  doc.setDrawColor(15, 41, 74);
  doc.setLineWidth(0.8);
  doc.line(marginX, lineY, pageWidth - marginX, lineY);
  doc.setLineWidth(0.25);
  doc.line(marginX, lineY + 1.2, pageWidth - marginX, lineY + 1.2);

  // Judul & Subjudul Dokumen
  cursorY = lineY + 7.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(title, contentWidth) as string[];
  titleLines.forEach((line) => {
    doc.text(line, pageWidth / 2, cursorY, { align: 'center' });
    cursorY += 5.2;
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const subLines = doc.splitTextToSize(subtitle, contentWidth) as string[];
  subLines.forEach((line) => {
    doc.text(line, pageWidth / 2, cursorY, { align: 'center' });
    cursorY += 4.1;
  });

  return cursorY + 2.5;
}

/**
 * Membuat dan mengunduh file PDF resmi Laporan Tracer Study & Penyaluran Lulusan.
 */
export function downloadTracerReportPdf(payload: TracerPdfReportPayload): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  let cursorY = renderPdfLetterhead({
    doc,
    school: payload.school,
    title: 'LAPORAN TRACER STUDY & PENYALURAN LULUSAN',
    subtitle: `Dicetak: ${payload.printedDate} · ${payload.filterSummary}`,
    marginX,
  });

  // 5 KPI Cards
  const cardGap = 2.5;
  const cardWidth = (contentWidth - cardGap * 4) / 5;
  const cardHeight = 18;

  payload.kpis.slice(0, 5).forEach((kpi, idx) => {
    const x = marginX + idx * (cardWidth + cardGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, cursorY, cardWidth, cardHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 2, cursorY + 4.5, { maxWidth: cardWidth - 4 });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 41, 74);
    doc.text(kpi.value, x + 2, cursorY + 10.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text(kpi.sub, x + 2, cursorY + 15.3, { maxWidth: cardWidth - 4 });
  });

  cursorY += cardHeight + 7;

  // Section 1: Linieritas Jurusan dengan Pekerjaan
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 41, 74);
  doc.text('1. Linieritas Jurusan dengan Pekerjaan', marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2,
    margin: { left: marginX, right: marginX },
    head: [['Kompetensi Keahlian', 'Sesuai', 'Tidak Sesuai']],
    body: payload.linearityRows.length > 0 ? payload.linearityRows : [['Belum ada data', 0, 0]],
    styles: { fontSize: 8, cellPadding: 2.2, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 41, 74], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
    },
  });

  cursorY = getLastTableY(doc, cursorY + 20) + 7;

  // Section 2: Top 10 Perusahaan / DUDI Penyerap Alumni
  if (cursorY > pageHeight - 55) {
    doc.addPage();
    cursorY = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 41, 74);
  doc.text('2. Top 10 Perusahaan / DUDI Penyerap Alumni', marginX, cursorY);

  const topCompanies = payload.companyRows.slice(0, 10);
  const totalPartnerWorking = topCompanies.reduce((sum, r) => sum + r[1], 0);
  autoTable(doc, {
    startY: cursorY + 2,
    margin: { left: marginX, right: marginX },
    head: [['Perusahaan / DUDI', 'Alumni Bekerja', 'Persentase']],
    body:
      topCompanies.length > 0
        ? topCompanies.map(([name, count]) => [
            name,
            count,
            totalPartnerWorking > 0 ? `${((count / totalPartnerWorking) * 100).toFixed(1)}%` : '0%',
          ])
        : [['Belum ada data perusahaan / DUDI penyerap alumni', 0, '0%']],
    styles: { fontSize: 8, cellPadding: 2.2, textColor: [15, 23, 42] },
    headStyles: { fillColor: [21, 128, 61], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
    },
  });

  cursorY = getLastTableY(doc, cursorY + 20) + 7;

  // Section 3: Active Tab Table
  if (cursorY > pageHeight - 55) {
    doc.addPage();
    cursorY = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 41, 74);
  doc.text(`3. ${payload.activeSectionTitle}`, marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2,
    margin: { left: marginX, right: marginX },
    head: [payload.activeTableHeaders],
    body:
      payload.activeTableRows.length > 0
        ? payload.activeTableRows
        : [payload.activeTableHeaders.map((_, idx) => (idx === 0 ? 'Belum ada data' : '-'))],
    styles: { fontSize: 8, cellPadding: 2.2, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 41, 74], textColor: 255, fontStyle: 'bold' },
  });

  cursorY = getLastTableY(doc, cursorY + 20) + 12;

  // 3-Column Signature Block: Kepala Sekolah | Waka Hubinmas | Kepala BKK
  if (cursorY > pageHeight - 45) {
    doc.addPage();
    cursorY = 22;
  }

  const colWidth = contentWidth / 3;
  const signatures = [
    {
      prefix: 'Mengetahui,',
      role: 'Kepala Sekolah',
      name: payload.school.kepalaSekolah || '.................................',
    },
    {
      prefix: 'Disetujui,',
      role: 'Waka Hubinmas',
      name: payload.school.wakaHubinmas?.trim() || '.................................',
    },
    {
      prefix: 'Disusun oleh,',
      role: 'Kepala BKK',
      name: payload.school.kepalaBkk || '.................................',
    },
  ];

  signatures.forEach((sig, index) => {
    const x = marginX + index * colWidth;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(sig.prefix, x, cursorY);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(sig.role, x, cursorY + 4.5);

    doc.text(sig.name, x, cursorY + 23, { maxWidth: colWidth - 4 });
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.2);
    doc.line(x, cursorY + 24.5, x + Math.min(colWidth - 8, 52), cursorY + 24.5);
  });

  // Page Numbers Footer
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `${payload.school.namaSekolah} — Halaman ${i} dari ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  doc.save(`${payload.filename}.pdf`);
}

/**
 * Mengunduh dokumen Majalah Digital / ringkasan galeri dalam format PDF.
 */
export function downloadMagazinePdf(params: {
  filename: string;
  schoolName: string;
  title: string;
  edition?: string;
  dateLabel: string;
  description: string;
}): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const marginX = 16;
  const maxWidth = doc.internal.pageSize.getWidth() - marginX * 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 41, 74);
  doc.text(params.schoolName.toUpperCase(), marginX, 20);

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(params.title, marginX, 30, { maxWidth });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Edisi: ${params.edition || '-'} · Tanggal Terbit: ${params.dateLabel}`, marginX, 40);

  doc.setDrawColor(203, 213, 225);
  doc.line(marginX, 44, marginX + maxWidth, 44);

  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(params.description, marginX, 52, { maxWidth, lineHeightFactor: 1.5 });

  doc.save(`${params.filename}.pdf`);
}

export interface AlumniListPdfPayload {
  filename: string;
  school: {
    namaSekolah: string;
    npsn: string;
    logoUrl?: string;
    alamat: string;
    email: string;
    telepon: string;
    website: string;
    kepalaSekolah: string;
    wakaHubinmas?: string;
    kepalaBkk: string;
  };
  printedDate: string;
  filterSummary: string;
  rows: Array<[number, string, string, string, string, string, string]>;
}

/**
 * Mengunduh Daftar Data Alumni Terpadu (Integrasi BKK & Tracer) dalam format PDF A4 Landscape.
 */
export function downloadAlumniListPdf(payload: AlumniListPdfPayload): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  const tableStartY = renderPdfLetterhead({
    doc,
    school: payload.school,
    title: 'DAFTAR DATA ALUMNI TERPADU (INTEGRASI BKK & TRACER)',
    subtitle: `Dicetak: ${payload.printedDate} · ${payload.filterSummary} · Total: ${payload.rows.length} alumni`,
    marginX,
  });

  autoTable(doc, {
    startY: tableStartY,
    margin: { left: marginX, right: marginX },
    head: [
      [
        'No',
        'NISN / NIS',
        'Nama Lengkap',
        'Angkatan & Jurusan',
        'Verifikasi',
        'Status Pekerjaan',
        'Perusahaan / Instansi',
      ],
    ],
    body:
      payload.rows.length > 0
        ? payload.rows
        : [[1, '-', 'Tidak ada data alumni yang sesuai filter', '-', '-', '-', '-']],
    styles: { fontSize: 8, cellPadding: 2.2, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 41, 74], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 11 },
      1: { cellWidth: 36 },
      4: { cellWidth: 26 },
    },
  });

  let cursorY = getLastTableY(doc, 70) + 12;
  if (cursorY > pageHeight - 42) {
    doc.addPage();
    cursorY = 20;
  }

  const colWidth = contentWidth / 3;
  const signatures = [
    {
      prefix: 'Mengetahui,',
      role: 'Kepala Sekolah',
      name: payload.school.kepalaSekolah || '.................................',
    },
    {
      prefix: 'Disetujui,',
      role: 'Waka Hubinmas',
      name: payload.school.wakaHubinmas?.trim() || '.................................',
    },
    {
      prefix: 'Disusun oleh,',
      role: 'Kepala BKK & Alumni',
      name: payload.school.kepalaBkk || '.................................',
    },
  ];

  signatures.forEach((sig, index) => {
    const x = marginX + index * colWidth;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(sig.prefix, x, cursorY);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(sig.role, x, cursorY + 4.5);

    doc.text(sig.name, x, cursorY + 23, { maxWidth: colWidth - 6 });
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.2);
    doc.line(x, cursorY + 24.5, x + Math.min(colWidth - 10, 56), cursorY + 24.5);
  });

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `${payload.school.namaSekolah} — Halaman ${i} dari ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  doc.save(`${payload.filename}.pdf`);
}

export interface TracerListPdfPayload {
  filename: string;
  school: {
    namaSekolah: string;
    npsn: string;
    logoUrl?: string;
    alamat: string;
    email: string;
    telepon: string;
    website: string;
    kepalaSekolah: string;
    wakaHubinmas?: string;
    kepalaBkk: string;
  };
  printedDate: string;
  filterSummary: string;
  rows: Array<[number, string, string, string, string, string, string, string]>;
}

/**
 * Mengunduh Daftar Manajemen Tracer Study dalam format PDF A4 Landscape.
 */
export function downloadTracerListPdf(payload: TracerListPdfPayload): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  const tableStartY = renderPdfLetterhead({
    doc,
    school: payload.school,
    title: 'DAFTAR DATA TRACER STUDY LULUSAN',
    subtitle: `Dicetak: ${payload.printedDate} · ${payload.filterSummary} · Total: ${payload.rows.length} data`,
    marginX,
  });

  autoTable(doc, {
    startY: tableStartY,
    margin: { left: marginX, right: marginX },
    head: [
      [
        'No',
        'Nama Alumni',
        'Tahun & Jurusan',
        'Periode',
        'Status Lulus',
        'Perusahaan / Kampus / Usaha',
        'Kesesuaian Jurusan',
        'Waktu Pengisian',
      ],
    ],
    body:
      payload.rows.length > 0
        ? payload.rows
        : [[1, 'Tidak ada data tracer study yang sesuai filter', '-', '-', '-', '-', '-', '-']],
    styles: { fontSize: 7.8, cellPadding: 2, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 41, 74], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      3: { cellWidth: 34 },
      4: { cellWidth: 28 },
      7: { cellWidth: 28 },
    },
  });

  let cursorY = getLastTableY(doc, 70) + 12;
  if (cursorY > pageHeight - 42) {
    doc.addPage();
    cursorY = 20;
  }

  const colWidth = contentWidth / 3;
  const signatures = [
    {
      prefix: 'Mengetahui,',
      role: 'Kepala Sekolah',
      name: payload.school.kepalaSekolah || '.................................',
    },
    {
      prefix: 'Disetujui,',
      role: 'Waka Hubinmas',
      name: payload.school.wakaHubinmas?.trim() || '.................................',
    },
    {
      prefix: 'Disusun oleh,',
      role: 'Kepala BKK & Alumni',
      name: payload.school.kepalaBkk || '.................................',
    },
  ];

  signatures.forEach((sig, index) => {
    const x = marginX + index * colWidth;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(sig.prefix, x, cursorY);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(sig.role, x, cursorY + 4.5);

    doc.text(sig.name, x, cursorY + 23, { maxWidth: colWidth - 6 });
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.2);
    doc.line(x, cursorY + 24.5, x + Math.min(colWidth - 10, 56), cursorY + 24.5);
  });

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `${payload.school.namaSekolah} — Halaman ${i} dari ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  doc.save(`${payload.filename}.pdf`);
}
