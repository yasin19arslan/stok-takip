import * as XLSX from 'xlsx';

import { formatQty, type Unit } from './types';

export type ReportType = 'cikis' | 'giris';

export const REPORT_LABELS: Record<ReportType, { title: string; heading: string; verb: string }> = {
  cikis: { title: 'Tüketim', heading: 'TÜKETİM RAPORU', verb: 'kullanıldı' },
  giris: { title: 'Gelen', heading: 'GELEN MAL RAPORU', verb: 'geldi' },
};

export type PeriodKey = 'today' | 'week' | 'month' | 'lastMonth';

export const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: 'today', label: 'Bugün' },
  { key: 'week', label: 'Son 7 gün' },
  { key: 'month', label: 'Bu ay' },
  { key: 'lastMonth', label: 'Geçen ay' },
];

/** Dönemin başlangıcı (dahil) ve bitişi (hariç). */
export function periodRange(key: PeriodKey, now = new Date()): { from: Date; to: Date } {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(startOfToday.getFullYear(), startOfToday.getMonth(), startOfToday.getDate() + 1);
  switch (key) {
    case 'today':
      return { from: startOfToday, to: tomorrow };
    case 'week':
      return { from: new Date(startOfToday.getFullYear(), startOfToday.getMonth(), startOfToday.getDate() - 6), to: tomorrow };
    case 'month':
      return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: tomorrow };
    case 'lastMonth':
      return { from: new Date(now.getFullYear(), now.getMonth() - 1, 1), to: new Date(now.getFullYear(), now.getMonth(), 1) };
  }
}

const dateFmt = (d: Date) => d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** "01.12.2026 – 24.12.2026" ya da tek gün için "24.12.2026" */
export function periodText(from: Date, to: Date) {
  const lastDay = new Date(to.getTime() - 1);
  const a = dateFmt(from);
  const b = dateFmt(lastDay);
  return a === b ? a : `${a} – ${b}`;
}

/** Veritabanından gelen tek bir hareket satırı. */
export type ReportMovement = {
  change: number | string;
  product_id: number;
  products: { name: string; unit: Unit } | null;
  stock_batches: { user_id: string; profiles: { full_name: string } | null } | null;
};

export type ReportRow = { product_id: number; name: string; unit: Unit; total: number; count: number };

/** Hareketleri ürün bazında toplar (birimler farklı olduğu için isme göre sıralı). */
export function aggregate(movements: ReportMovement[], userId: string | null = null): ReportRow[] {
  const byProduct = new Map<number, ReportRow>();
  for (const m of movements) {
    if (userId && m.stock_batches?.user_id !== userId) continue;
    const row = byProduct.get(m.product_id) ?? {
      product_id: m.product_id,
      name: m.products?.name ?? `#${m.product_id}`,
      unit: m.products?.unit ?? 'adet',
      total: 0,
      count: 0,
    };
    row.total += Math.abs(Number(m.change));
    row.count += 1;
    byProduct.set(m.product_id, row);
  }
  return [...byProduct.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

/** Raporda geçen kişiler (süzgeç için). */
export function peopleOf(movements: ReportMovement[]) {
  const map = new Map<string, string>();
  for (const m of movements) {
    if (m.stock_batches) map.set(m.stock_batches.user_id, m.stock_batches.profiles?.full_name ?? 'Bilinmiyor');
  }
  return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

type ExportInfo = { type: ReportType; from: Date; to: Date; person?: string; preparedBy?: string };

export function buildReportText(rows: ReportRow[], info: ExportInfo) {
  const line = '------------------------------';
  const out = [`📊 *${REPORT_LABELS[info.type].heading}*`, `📅 ${periodText(info.from, info.to)}`];
  if (info.person) out.push(`🧑 Kişi: ${info.person}`);
  if (info.preparedBy) out.push(`👤 Hazırlayan: ${info.preparedBy}`);
  out.push(line, '');
  for (const r of rows) out.push(`• ${r.name}: ${formatQty(r.total)} ${r.unit}`);
  if (rows.length === 0) out.push('Bu dönemde kayıt yok.');
  out.push('', line, `Toplam *${rows.length}* ürün.`);
  return out.join('\n');
}

export function buildReportWorkbook(rows: ReportRow[], info: ExportInfo) {
  const sheetRows: (string | number)[][] = [
    [REPORT_LABELS[info.type].heading.toLocaleLowerCase('tr-TR').replace(/^./, (c) => c.toLocaleUpperCase('tr-TR'))],
    [`Dönem: ${periodText(info.from, info.to)}`],
    ...(info.person ? [[`Kişi: ${info.person}`]] : []),
    ...(info.preparedBy ? [[`Hazırlayan: ${info.preparedBy}`]] : []),
    [],
    ['Ürün Adı', info.type === 'cikis' ? 'Kullanılan' : 'Gelen', 'Birim', 'İşlem Sayısı'],
    ...rows.map((r) => [r.name, r.total, r.unit, r.count]),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(sheetRows);
  sheet['!cols'] = [{ wch: 26 }, { wch: 12 }, { wch: 8 }, { wch: 12 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, REPORT_LABELS[info.type].title);
  return new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

export function reportFileName(info: ExportInfo) {
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const prefix = info.type === 'cikis' ? 'tuketim' : 'gelen-mal';
  return `${prefix}-${iso(info.from)}_${iso(new Date(info.to.getTime() - 1))}.xlsx`;
}
