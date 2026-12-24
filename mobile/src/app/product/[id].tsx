import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';

import { Button, Card, Chip, Empty, Field, Loading, styles as ui } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { friendlyError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import {
  BATCH_LABELS,
  formatDateTime,
  formatQty,
  isLow,
  parseQty,
  type BatchType,
  type Movement,
  type Product,
} from '@/lib/types';
import { useLoadOnShow } from '@/lib/useRefresh';

const ACTIONS: { type: BatchType; label: string }[] = [
  { type: 'cikis', label: '－ Eksilt' },
  { type: 'giris', label: '＋ Ekle' },
  { type: 'duzeltme', label: 'Sayım' },
];

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isAdmin } = useAuth();
  const actions = ACTIONS.filter((a) => isAdmin || a.type !== 'duzeltme');
  const [product, setProduct] = useState<Product | null>(null);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [action, setAction] = useState<BatchType>('cikis');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [p, m] = await Promise.all([
      supabase.from('products').select('*').eq('id', id).single(),
      supabase
        .from('stock_movements')
        .select('id, change, quantity_after, created_at, stock_batches(id, type, note, profiles(full_name))')
        .eq('product_id', id)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);
    if (p.data) setProduct(p.data as Product);
    if (m.data) setMovements(m.data as unknown as Movement[]);
  }, [id]);

  useLoadOnShow(load);

  if (!product) return <Loading />;

  async function save() {
    const value = parseQty(amount);
    if (Number.isNaN(value) || value < 0 || (action !== 'duzeltme' && value === 0)) {
      return Alert.alert('Hatalı miktar', 'Geçerli bir miktar girin.');
    }
    setBusy(true);
    const { error } = await supabase.rpc('apply_stock_batch', {
      p_type: action,
      p_items: [{ product_id: product!.id, amount: value }],
      p_note: note,
    });
    setBusy(false);
    if (error) return Alert.alert('Kaydedilemedi', friendlyError(error));
    setAmount('');
    setNote('');
    load();
  }

  const low = isLow(product);

  return (
    <>
      <Stack.Screen
        options={{
          title: product.name,
          headerRight: () =>
            isAdmin && (
              <Pressable
                onPress={() => router.push({ pathname: '/product/edit/[id]', params: { id: product.id } })}
                hitSlop={10}
              >
                <Text style={{ color: colors.primary, fontSize: 16, fontWeight: '600' }}>Düzenle</Text>
              </Pressable>
            ),
        }}
      />
      <FlatList
        data={movements}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 8 }}>
            <Card
              style={[
                { alignItems: 'center', paddingVertical: 20 },
                low && { backgroundColor: colors.dangerBg, borderColor: colors.danger },
              ]}
            >
              <Text style={{ color: colors.muted }}>Mevcut stok</Text>
              <Text style={{ fontSize: 40, fontWeight: '700', color: low ? colors.danger : colors.text }}>
                {formatQty(product.quantity)} <Text style={{ fontSize: 20, fontWeight: '500' }}>{product.unit}</Text>
              </Text>
              {product.category && <Text style={{ color: colors.muted }}>{product.category}</Text>}
              {Number(product.min_quantity) > 0 && (
                <Text style={{ color: low ? colors.danger : colors.muted, marginTop: 4 }}>
                  {low ? '⚠️ ' : ''}Kritik seviye: {formatQty(product.min_quantity)} {product.unit}
                </Text>
              )}
            </Card>

            <Card style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {actions.map((a) => (
                  <Chip key={a.type} label={a.label} selected={action === a.type} onPress={() => setAction(a.type)} />
                ))}
              </View>
              <Field
                label={action === 'duzeltme' ? `Sayılan miktar (${product.unit})` : `Miktar (${product.unit})`}
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                placeholder="0"
              />
              <Field label="Not (isteğe bağlı)" value={note} onChangeText={setNote} placeholder="ör. Sabah vardiyası" />
              <Button title="Kaydet" onPress={save} loading={busy} />
            </Card>

            <Text style={[ui.label, { marginTop: 8 }]}>Son hareketler</Text>
          </View>
        }
        ListEmptyComponent={<Empty text="Bu ürün için henüz hareket yok." />}
        renderItem={({ item }) => {
          const positive = Number(item.change) >= 0;
          const b = item.stock_batches;
          return (
            <Pressable
              onPress={() => router.push({ pathname: '/batch/[id]', params: { id: b?.id ?? 0 } })}
              style={[ui.card, { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '600', color: colors.text }}>
                  {b?.profiles?.full_name ?? 'Bilinmiyor'} · {b ? BATCH_LABELS[b.type] : ''}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 13 }}>
                  {formatDateTime(item.created_at)}
                  {b?.note ? ` · ${b.note}` : ''}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontWeight: '700', color: positive ? colors.success : colors.danger }}>
                  {positive ? '+' : ''}
                  {formatQty(item.change)}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>→ {formatQty(item.quantity_after)}</Text>
              </View>
            </Pressable>
          );
        }}
      />
    </>
  );
}
