export const UNITS = ['adet', 'gram', 'kg', 'ml', 'litre', 'kutu', 'paket', 'koli', 'şişe'] as const;
export type Unit = (typeof UNITS)[number];


export type Product = {
  id: number;
  name: string;
  category: string | null;
  unit: Unit;
  quantity: number;
  min_quantity: number;
  is_active: boolean;
  updated_at: string;
};

export type BatchType = 'giris' | 'cikis' | 'duzeltme';

export const BATCH_LABELS: Record<BatchType, string> = {
  giris: 'Stok girişi',
  cikis: 'Depodan alım',
  duzeltme: 'Sayım düzeltmesi',
};

export type Role = 'yonetici' | 'personel';

export const ROLE_LABELS: Record<Role, string> = { yonetici: 'Yönetici', personel: 'Personel' };

export type Profile = {
  id: string;
  full_name: string;
  username: string;
  role: Role;
  created_at?: string;
};

export type Batch = {
  id: number;
  type: BatchType;
  note: string | null;
  created_at: string;
  profiles: { full_name: string } | null;
  stock_movements: { count: number }[];
};

export type Movement = {
  id: number;
  change: number;
  quantity_after: number;
  created_at: string;
  products: { id: number; name: string; unit: Unit } | null;
  stock_batches: { id: number; type: BatchType; note: string | null; profiles: { full_name: string } | null } | null;
};

export function formatQty(value: number | string) {
  const n = Number(value);
  return n.toLocaleString('tr-TR', { maximumFractionDigits: 3 });
}

/** "2,5" gibi virgüllü girişi sayıya çevirir. Geçersizse NaN. */
export function parseQty(text: string) {
  const cleaned = text.replace(/\s/g, '').replace(',', '.');
  if (cleaned === '') return NaN;
  return Number(cleaned);
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isLow(p: Pick<Product, 'quantity' | 'min_quantity'>) {
  return Number(p.min_quantity) > 0 && Number(p.quantity) <= Number(p.min_quantity);
}
