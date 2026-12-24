import * as XLSX from 'xlsx';

import { formatDateTime, formatQty, isLow, type Product } from './types';

type LowItem = Pick<Product, 'name' | 'unit' | 'quantity' | 'min_quantity'>;

/** Kritik seviyedeki ürünleri isme göre sıralar. */
export function lowStockItems<T extends LowItem>(products: T[]): T[] {
  return products.filter(isLow).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

/** WhatsApp vb. için fiş görünümünde metin. */
export function buildLowStockText(items: LowItem[], preparedBy: string | undefined, now = new Date()) {
  const line = '------------------------------';
  const out: string[] = ['☕ *AZALAN ÜRÜNLER*', `📅 ${formatDateTime(now.toISOString())}`];
  if (preparedBy) out.push(`👤 Hazırlayan: ${preparedBy}`);
  out.push(line, '');

  for (const p of items) {
    out.push(`• ${p.name}: ${formatQty(p.quantity)} ${p.unit} kaldı`);
  }

  out.push('', line, `Toplam *${items.length}* ürün kritik seviyede.`);
  return out.join('\n');
}

/** Aynı liste için .xlsx dosyası (baytlar). */
export function buildLowStockWorkbook(items: LowItem[], preparedBy: string | undefined, now = new Date()) {
  const rows: (string | number)[][] = [
    ['Azalan Ürünler'],
    [`Tarih: ${formatDateTime(now.toISOString())}`],
    [preparedBy ? `Hazırlayan: ${preparedBy}` : ''],
    [],
    ['Ürün Adı', 'Kalan', 'Birim'],
    ...items.map((p) => [p.name, Number(p.quantity), p.unit]),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!cols'] = [{ wch: 26 }, { wch: 10 }, { wch: 8 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Azalan Ürünler');
  return new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

export function lowStockFileName(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `azalan-urunler-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.xlsx`;
}
