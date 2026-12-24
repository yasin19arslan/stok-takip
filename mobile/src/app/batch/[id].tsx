import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';

import { Card, Loading, styles as ui } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import { BATCH_LABELS, formatDateTime, formatQty, type BatchType, type Unit } from '@/lib/types';

type BatchDetail = {
  id: number;
  type: BatchType;
  note: string | null;
  created_at: string;
  profiles: { full_name: string; username: string } | null;
  stock_movements: { id: number; change: number; quantity_after: number; products: { id: number; name: string; unit: Unit } | null }[];
};

export default function BatchDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [batch, setBatch] = useState<BatchDetail | null>(null);

  useEffect(() => {
    supabase
      .from('stock_batches')
      .select('id, type, note, created_at, profiles(full_name, username), stock_movements(id, change, quantity_after, products(id, name, unit))')
      .eq('id', id)
      .single()
      .then(({ data }) => setBatch(data as unknown as BatchDetail));
  }, [id]);

  if (!batch) return <Loading />;

  return (
    <FlatList
      data={batch.stock_movements}
      keyExtractor={(m) => String(m.id)}
      contentContainerStyle={{ padding: 16, gap: 8 }}
      ListHeaderComponent={
        <Card style={{ gap: 4, marginBottom: 8 }}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>{BATCH_LABELS[batch.type]}</Text>
          <Text style={{ color: colors.text }}>👤 {batch.profiles?.full_name ?? 'Bilinmiyor'}</Text>
          <Text style={{ color: colors.muted }}>🕘 {formatDateTime(batch.created_at)}</Text>
          {batch.note && <Text style={{ color: colors.muted }}>📝 {batch.note}</Text>}
        </Card>
      }
      renderItem={({ item }) => {
        const positive = Number(item.change) >= 0;
        return (
          <Pressable onPress={() => router.push({ pathname: '/product/[id]', params: { id: item.products?.id ?? 0 } })} style={[ui.card, { flexDirection: 'row', alignItems: 'center' }]}>
              <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: colors.text }}>{item.products?.name}</Text>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontWeight: '700', color: positive ? colors.success : colors.danger }}>
                  {positive ? '+' : ''}
                  {formatQty(item.change)} {item.products?.unit}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>kalan: {formatQty(item.quantity_after)}</Text>
              </View>
            </Pressable>
        );
      }}
    />
  );
}
