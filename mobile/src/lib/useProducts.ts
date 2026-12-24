import { useCallback, useState } from 'react';

import { friendlyError, supabase } from './supabase';
import type { Product } from './types';
import { useLoadOnShow } from './useRefresh';

/** Aktif ürünleri getirir; ekran her açıldığında yeniler. */
export function useProducts() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('id, name, category, unit, quantity, min_quantity, is_active, updated_at')
        .eq('is_active', true)
        .order('name');
      if (error) setError(friendlyError(error));
      else {
        setError(null);
        setProducts((data ?? []) as Product[]);
      }
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useLoadOnShow(reload);

  return { products, loading, error, reload };
}

export function categoriesOf(products: Product[]) {
  return Array.from(new Set(products.map((p) => p.category).filter((c): c is string => !!c))).sort((a, b) =>
    a.localeCompare(b, 'tr'),
  );
}

export function matchesSearch(p: Product, search: string) {
  const q = search.trim().toLocaleLowerCase('tr-TR');
  if (!q) return true;
  return (
    p.name.toLocaleLowerCase('tr-TR').includes(q) || (p.category ?? '').toLocaleLowerCase('tr-TR').includes(q)
  );
}
