import { router } from 'expo-router';
import { Alert } from 'react-native';

import { ProductForm } from '@/components/ProductForm';
import { friendlyError, supabase } from '@/lib/supabase';
import { categoriesOf, useProducts } from '@/lib/useProducts';

export default function NewProductScreen() {
  const { products } = useProducts();

  return (
    <ProductForm
      showInitialQuantity
      categories={categoriesOf(products)}
      submitLabel="Ürünü Kaydet"
      onSubmit={async (v) => {
        const { data, error } = await supabase
          .from('products')
          .insert({ name: v.name, category: v.category || null, unit: v.unit, min_quantity: v.min_quantity })
          .select('id')
          .single();
        if (error) return Alert.alert('Kaydedilemedi', friendlyError(error));

        if (v.initial_quantity && v.initial_quantity > 0) {
          const { error: rpcError } = await supabase.rpc('apply_stock_batch', {
            p_type: 'giris',
            p_items: [{ product_id: data.id, amount: v.initial_quantity }],
            p_note: 'Başlangıç stoğu',
          });
          if (rpcError) Alert.alert('Ürün eklendi ama miktar kaydedilemedi', friendlyError(rpcError));
        }
        router.back();
      }}
    />
  );
}
