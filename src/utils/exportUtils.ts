import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import Papa from 'papaparse';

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
 * Mem-parse teks CSV di browser menggunakan PapaParse (mendukung koma ',', titik koma ';', tab '\t',
 * baris directive Excel sep=..., serta baris terbungkus kutipan Excel).
 */
export function parseCsvText(rawText: string): { headers: string[]; rows: string[][] } {
  let cleaned = rawText.replace(/^\uFEFF/, '');
  let forcedDelimiter: string | undefined;

  // Tangani baris directive Excel seperti "sep=;" atau "sep=,"
  const sepMatch = cleaned.match(/^\s*sep=(.)\s*\r?\n/i);
  if (sepMatch) {
    forcedDelimiter = sepMatch[1] === '\\t' ? '\t' : sepMatch[1];
    cleaned = cleaned.slice(sepMatch[0].length);
  }

  const runPapaParse = (input: string, delimiter?: string): string[][] => {
    const result = Papa.parse<string[]>(input, {
      delimiter: delimiter || '',
      delimitersToGuess: [',', ';', '\t', '|'],
      skipEmptyLines: 'greedy',
      header: false,
    });
    return (result.data || [])
      .map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? '').trim()) : []))
      .filter((row) => row.some((cell) => cell.length > 0));
  };

  let parsedRows = runPapaParse(cleaned, forcedDelimiter);

  // Jika seluruh baris terbungkus dalam 1 kolom oleh Excel (mis. "namaLengkap,nisn,nis,...")
  if (
    parsedRows.length > 0 &&
    parsedRows[0].length === 1 &&
    /[,;\t]/.test(parsedRows[0][0])
  ) {
    const unwrappedText = parsedRows.map((r) => r[0] || '').join('\n');
    const reparsed = runPapaParse(unwrappedText);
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
 * Membaca dan mem-parse berkas File CSV langsung di browser menggunakan PapaParse.
 */
export async function parseCsvFile(file: File): Promise<{ headers: string[]; rows: string[][] }> {
  const text = await file.text();
  return parseCsvText(text);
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
 * Mengonversi URL gambar (data URL atau https) ke PNG Data URL agar bisa dirender di PDF tanpa gagal CORS/WebP.
 */
async function preloadImageAsPngDataUrl(rawUrl?: string): Promise<string> {
  const src = (rawUrl || '').trim();
  if (!src) return '';
  if (typeof window === 'undefined' || typeof document === 'undefined') return '';

  // Jika sudah PNG/JPEG base64, langsung gunakan (lebih cepat dan andal)
  if (/^data:image\/(png|jpeg|jpg);base64,/i.test(src)) {
    return src;
  }

  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (result: string) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const timer = window.setTimeout(() => finish(''), 2500);

    img.crossOrigin = 'anonymous';
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish('');
          return;
        }
        const scale = Math.min(size / Math.max(1, img.width), size / Math.max(1, img.height));
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const offsetX = (size - drawW) / 2;
        const offsetY = (size - drawH) / 2;
        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
        finish(canvas.toDataURL('image/png'));
      } catch {
        finish('');
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish('');
    };
    img.src = src;
  });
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

  // Render logo raster (PNG/JPEG) di sisi kiri jika tersedia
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
  const schoolNameText = (school.namaSekolah || 'SEKOLAH').trim();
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
    school.website ? `Website: ${school.website.trim()}` : '',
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
 * Membuat dan mengunduh file PDF resmi Laporan Tracer Study & Penyaluran Lulusan
 * dengan tata letak A4 Portrait yang identik dengan Pratinjau Dokumen Cetak.
 */
export async function downloadTracerReportPdf(payload: TracerPdfReportPayload): Promise<void> {
  const preloadedLogo = await preloadImageAsPngDataUrl(payload.school.logoUrl);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  let cursorY = renderPdfLetterhead({
    doc,
    school: {
      ...payload.school,
      logoUrl: preloadedLogo || payload.school.logoUrl,
    },
    title: 'LAPORAN TRACER STUDY & PENYALURAN LULUSAN',
    subtitle: `Dicetak pada: ${payload.printedDate} · ${payload.filterSummary}`,
    marginX,
  });

  // 5 KPI Cards (samakan warna aksen angka & subteks dengan Pratinjau Cetak)
  const cardGap = 2.5;
  const cardWidth = (contentWidth - cardGap * 4) / 5;
  const cardHeight = 18;
  const kpiValueColors: Array<[number, number, number]> = [
    [15, 23, 42],    // Total Alumni
    [15, 23, 42],    // Mengisi Tracer
    [21, 128, 61],   // Alumni Bekerja (#15803D)
    [37, 99, 235],   // Kuliah & Wirausaha (#2563EB)
    [234, 88, 12],   // Mencari / Belum (#EA580C)
  ];
  const kpiSubColors: Array<[number, number, number]> = [
    [100, 116, 139],
    [29, 78, 216],   // Response rate (#1D4ED8)
    [21, 128, 61],   // Employment rate (#15803D)
    [100, 116, 139],
    [100, 116, 139],
  ];

  payload.kpis.slice(0, 5).forEach((kpi, idx) => {
    const x = marginX + idx * (cardWidth + cardGap);
    doc.setFillColor(248, 250, 252); // bg-slate-50
    doc.setDrawColor(203, 213, 225); // border-slate-300
    doc.setLineWidth(0.25);
    doc.roundedRect(x, cursorY, cardWidth, cardHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 2.2, cursorY + 4.5, { maxWidth: cardWidth - 4.4 });

    const valRgb = kpiValueColors[idx] || [15, 23, 42];
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(valRgb[0], valRgb[1], valRgb[2]);
    doc.text(kpi.value, x + 2.2, cursorY + 10.8);

    const subRgb = kpiSubColors[idx] || [100, 116, 139];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(subRgb[0], subRgb[1], subRgb[2]);
    doc.text(kpi.sub, x + 2.2, cursorY + 15.2, { maxWidth: cardWidth - 4.4 });
  });

  cursorY += cardHeight + 7;

  // Bagian 2 Kolom Sejajar: Kiri = Linieritas Jurusan, Kanan = Top 10 Perusahaan (Progress Bars)
  const twoColGap = 8;
  const colW = (contentWidth - twoColGap) / 2;
  const leftX = marginX;
  const rightX = marginX + colW + twoColGap;
  const sectionTopY = cursorY;

  // Kolom Kiri: Linieritas Jurusan dengan Pekerjaan
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 41, 74);
  doc.text('LINIERITAS JURUSAN DENGAN PEKERJAAN', leftX, sectionTopY);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(leftX, sectionTopY + 1.5, leftX + colW, sectionTopY + 1.5);

  autoTable(doc, {
    startY: sectionTopY + 3.5,
    margin: { left: leftX, right: pageWidth - (leftX + colW) },
    tableWidth: colW,
    theme: 'grid',
    head: [['Jurusan', 'Sesuai', 'Tidak Sesuai']],
    body: payload.linearityRows.length > 0 ? payload.linearityRows : [['Belum ada data', 0, 0]],
    styles: {
      fontSize: 7.5,
      cellPadding: 1.8,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [241, 245, 249], // bg-slate-100
      textColor: [51, 65, 85],    // text-slate-700
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: colW - 33 },
      1: { halign: 'right', cellWidth: 14 },
      2: { halign: 'right', cellWidth: 19 },
    },
  });
  const leftEndY = getLastTableY(doc, sectionTopY + 25);

  // Kolom Kanan: Top 10 Perusahaan / DUDI Penyerap Alumni (Progress Bars seperti Pratinjau Cetak)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 41, 74);
  doc.text('TOP 10 PERUSAHAAN / DUDI PENYERAP ALUMNI', rightX, sectionTopY);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(rightX, sectionTopY + 1.5, rightX + colW, sectionTopY + 1.5);

  let rightY = sectionTopY + 6;
  const topCompanies = payload.companyRows.slice(0, 10);
  if (topCompanies.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Belum ada data perusahaan / DUDI penyerap alumni.', rightX, rightY);
    rightY += 6;
  } else {
    const maxVal = Math.max(1, ...topCompanies.map((item) => Number(item[1]) || 0));
    topCompanies.forEach(([name, count]) => {
      const countText = `${count} alumni`;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(30, 41, 59);
      const truncatedName = doc.splitTextToSize(String(name || '-'), colW - 22)[0] || '-';
      doc.text(truncatedName, rightX, rightY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(21, 128, 61);
      doc.text(countText, rightX + colW, rightY, { align: 'right' });

      // Track progress bar (#E2E8F0) & fill (#15803D)
      const barY = rightY + 1.4;
      const barH = 2;
      const pct = Math.max(0.04, Math.min(1, (Number(count) || 0) / maxVal));
      doc.setFillColor(226, 232, 240);
      doc.roundedRect(rightX, barY, colW, barH, 0.8, 0.8, 'F');
      doc.setFillColor(21, 128, 61);
      doc.roundedRect(rightX, barY, colW * pct, barH, 0.8, 0.8, 'F');

      rightY += 6.2;
    });
  }

  cursorY = Math.max(leftEndY, rightY) + 7;

  // Bagian Bawah: Tabel Rekapitulasi Aktif (style grid bg-slate-100 sama persis dengan Pratinjau)
  if (cursorY > pageHeight - 55) {
    doc.addPage();
    cursorY = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 41, 74);
  doc.text(payload.activeSectionTitle.toUpperCase(), marginX, cursorY);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(marginX, cursorY + 1.5, pageWidth - marginX, cursorY + 1.5);

  const numericColumnStyles: Record<number, { halign: 'right' | 'left' }> = {};
  payload.activeTableHeaders.forEach((hdr, colIdx) => {
    const lower = hdr.toLowerCase();
    const isNumCol =
      lower === 'bekerja' ||
      lower === 'kuliah' ||
      lower === 'wirausaha' ||
      lower === 'mencari kerja' ||
      lower === 'total' ||
      lower === 'belum terlacak' ||
      lower === 'alumni bekerja';
    if (isNumCol) {
      numericColumnStyles[colIdx] = { halign: 'right' };
    }
  });

  autoTable(doc, {
    startY: cursorY + 3.5,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    head: [payload.activeTableHeaders],
    body:
      payload.activeTableRows.length > 0
        ? payload.activeTableRows
        : [payload.activeTableHeaders.map((_, idx) => (idx === 0 ? 'Belum ada data' : '-'))],
    styles: {
      fontSize: 7.8,
      cellPadding: 2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [51, 65, 85],
      fontStyle: 'bold',
    },
    columnStyles: numericColumnStyles,
  });

  cursorY = getLastTableY(doc, cursorY + 20) + 12;

  // 3-Column Signature Block: Kepala Sekolah | Waka Hubinmas | Kepala BKK
  if (cursorY > pageHeight - 42) {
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
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.25);
    const nameW = Math.min(colWidth - 6, doc.getTextWidth(sig.name));
    doc.line(x, cursorY + 24.2, x + Math.max(28, nameW), cursorY + 24.2);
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
