import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { ProductForm } from '@/components/ProductForm';
import { Button, Loading } from '@/components/ui';
import { friendlyError, supabase } from '@/lib/supabase';
import type { Product } from '@/lib/types';
import { categoriesOf, useProducts } from '@/lib/useProducts';

export default function EditProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { products } = useProducts();
  const [product, setProduct] = useState<Product | null>(null);

  useEffect(() => {
    supabase
      .from('products')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data }) => setProduct(data as Product));
  }, [id]);

  if (!product) return <Loading />;

  function confirmArchive() {
    Alert.alert(
      'Ürünü kaldır',
      `"${product!.name}" listeden kaldırılsın mı? Geçmiş kayıtları silinmez.`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Kaldır',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase.from('products').update({ is_active: false }).eq('id', product!.id);
            if (error) return Alert.alert('Hata', friendlyError(error));
            router.dismissTo('/');
          },
        },
      ],
    );
  }

  return (
    <ProductForm
      initial={{
        name: product.name,
        category: product.category ?? '',
        unit: product.unit,
        min_quantity: Number(product.min_quantity),
      }}
      categories={categoriesOf(products)}
      submitLabel="Değişiklikleri Kaydet"
      onSubmit={async (v) => {
        const { error } = await supabase
          .from('products')
          .update({ name: v.name, category: v.category || null, unit: v.unit, min_quantity: v.min_quantity })
          .eq('id', product.id);
        if (error) return Alert.alert('Kaydedilemedi', friendlyError(error));
        router.back();
      }}
      extra={<Button title="Ürünü Listeden Kaldır" variant="danger" onPress={confirmArchive} style={{ marginTop: 12 }} />}
    />
  );
}
