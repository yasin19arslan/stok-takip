import * as XLSX from 'xlsx';
import * as cptable from 'xlsx/dist/cpexcel.full';

import { UNITS, type Unit } from './types';

// Karakter tablolarını yükle: CSV'deki Türkçe karakterler doğru okunsun
XLSX.set_cptable(cptable);

/** Excel'den okunan ve kontrol edilen tek bir satır. */
export type ImportRow = {
  row: number; // Excel'deki satır numarası (kullanıcıya göstermek için)
  name: string;
  unit: Unit | null;
  quantity: number;
  category: string | null;
  min_quantity: number;
  status: 'new' | 'exists' | 'duplicate' | 'error';
  message?: string;
};

type Field = 'name' | 'unit' | 'quantity' | 'category' | 'min_quantity';

/** Türkçe karakterleri sadeleştirip küçük harfe çevirir: "Ürün Adı" -> "urunadi" */
export function simplify(value: unknown) {
  return String(value ?? '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]/g, '');
}

const HEADER_ALIASES: Record<Field, string[]> = {
  name: ['urunadi', 'urun', 'ad', 'adi', 'isim', 'malzeme', 'malzemeadi', 'name', 'urunismi'],
  unit: ['birim', 'olcu', 'olcubirimi', 'cins', 'unit'],
  quantity: ['miktar', 'stok', 'adet', 'mevcut', 'mevcutmiktar', 'stokmiktari', 'quantity', 'sayi'],
  category: ['kategori', 'grup', 'tur', 'cesit', 'category'],
  min_quantity: ['kritikseviye', 'kritik', 'minimum', 'min', 'minstok', 'kritikstok', 'uyariseviyesi'],
};

const UNIT_ALIASES: Record<string, Unit> = {
  adet: 'adet', ad: 'adet', tane: 'adet', pcs: 'adet', pc: 'adet',
  gram: 'gram', gr: 'gram', g: 'gram',
  kg: 'kg', kilo: 'kg', kilogram: 'kg',
  ml: 'ml', mililitre: 'ml',
  litre: 'litre', lt: 'litre', l: 'litre', ltr: 'litre',
  kutu: 'kutu', kt: 'kutu',
  paket: 'paket', pk: 'paket', pkt: 'paket',
  koli: 'koli',
  sise: 'şişe',
};

export function toUnit(value: unknown): Unit | null {
  const key = simplify(value);
  if (!key) return null;
  return UNIT_ALIASES[key] ?? UNITS.find((u) => simplify(u) === key) ?? null;
}

function toNumber(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return value;
  const cleaned = String(value).trim().replace(/\s/g, '');
  // "1.250,5" veya "2,5" gibi Türkçe yazımlar
  let normalized = cleaned;
  if (cleaned.includes(',')) normalized = cleaned.replace(/\./g, '').replace(',', '.'); // 1.250,5 -> 1250.5
  else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) normalized = cleaned.replace(/\./g, ''); // 1.250 -> 1250
  return normalized === '' ? 0 : Number(normalized);
}

/** İlk satırlarda başlık arar; bulamazsa sütun sırasını A=Ad, B=Birim, C=Miktar, D=Kategori, E=Kritik kabul eder. */
function detectColumns(rows: unknown[][]): { map: Partial<Record<Field, number>>; headerIndex: number } {
  for (let i = 0; i < Math.min(rows.length, 5); i++) {
    const map: Partial<Record<Field, number>> = {};
    rows[i].forEach((cell, col) => {
      const key = simplify(cell);
      for (const field of Object.keys(HEADER_ALIASES) as Field[]) {
        if (map[field] === undefined && HEADER_ALIASES[field].includes(key)) {
          map[field] = col;
          break;
        }
      }
    });
    // Tek bir hücrenin tesadüfen eşleşmesini başlık sanmamak için en az 2 başlık ya da ilk satır şartı
    if (map.name !== undefined && (Object.keys(map).length >= 2 || i === 0)) return { map, headerIndex: i };
  }
  return { map: { name: 0, unit: 1, quantity: 2, category: 3, min_quantity: 4 }, headerIndex: -1 };
}

/** Tablo satırlarını (dizi dizisi) kontrol edilmiş ürün satırlarına çevirir. */
export function parseRows(rows: unknown[][], existingNames: string[]): ImportRow[] {
  const { map, headerIndex } = detectColumns(rows);
  const existing = new Set(existingNames.map((n) => n.trim().toLocaleLowerCase('tr-TR')));
  const seen = new Set<string>();
  const result: ImportRow[] = [];

  const cell = (r: unknown[], f: Field) => (map[f] === undefined ? '' : r[map[f]!]);

  rows.forEach((r, index) => {
    if (index <= headerIndex) return;
    const name = String(cell(r, 'name') ?? '').trim();
    const rawUnit = cell(r, 'unit');
    const rawCategory = String(cell(r, 'category') ?? '').trim();
    const isBlank = !name && r.every((c) => String(c ?? '').trim() === '');
    if (isBlank) return;

    const item: ImportRow = {
      row: index + 1,
      name,
      unit: String(rawUnit ?? '').trim() === '' ? 'adet' : toUnit(rawUnit),
      quantity: toNumber(cell(r, 'quantity')),
      category: rawCategory || null,
      min_quantity: toNumber(cell(r, 'min_quantity')),
      status: 'new',
    };

    const key = name.toLocaleLowerCase('tr-TR');
    if (!name) {
      item.status = 'error';
      item.message = 'Ürün adı boş';
    } else if (!item.unit) {
      item.status = 'error';
      item.message = `Bilinmeyen birim: "${String(rawUnit)}"`;
    } else if (Number.isNaN(item.quantity) || item.quantity < 0) {
      item.status = 'error';
      item.message = 'Miktar geçerli bir sayı değil';
    } else if (Number.isNaN(item.min_quantity) || item.min_quantity < 0) {
      item.status = 'error';
      item.message = 'Kritik seviye geçerli bir sayı değil';
    } else if (existing.has(key)) {
      item.status = 'exists';
      item.message = 'Zaten kayıtlı, atlanacak';
    } else if (seen.has(key)) {
      item.status = 'duplicate';
      item.message = 'Dosyada iki kez var, atlanacak';
    }
    if (name) seen.add(key);
    result.push(item);
  });

  return result;
}

/** .xlsx / .xls / .csv dosyasının ilk sayfasını satırlara çevirir. Baytlar ya da base64 metin alır. */
export function readSheet(data: Uint8Array | string): unknown[][] {
  // 65001 = UTF-8: CSV dosyalarındaki Türkçe karakterler bozulmasın (xlsx/xls'i etkilemez)
  // raw: CSV değerlerini metin olarak bırak ("2,5" -> 25 olmasın); sayıya toNumber çevirir. xlsx'i etkilemez.
  const workbook = XLSX.read(data, { type: typeof data === 'string' ? 'base64' : 'array', codepage: 65001, raw: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '' });
}

/** Kullanıcının doldurması için örnek Excel şablonu (.xlsx baytları). */
export function buildTemplate(): Uint8Array {
  const rows = [
    ['Ürün Adı', 'Birim', 'Miktar', 'Kategori', 'Kritik Seviye'],
    ['Tam yağlı süt', 'litre', 24, 'Süt ürünleri', 6],
    ['Espresso çekirdeği', 'kg', 5, 'Kahve', 2],
    ['Karton bardak 8oz', 'adet', 1000, 'Ambalaj', 200],
    ['Çikolata sosu', 'şişe', 3, 'Soslar', 1],
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!cols'] = [{ wch: 24 }, { wch: 10 }, { wch: 10 }, { wch: 16 }, { wch: 14 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Ürünler');
  return new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}
