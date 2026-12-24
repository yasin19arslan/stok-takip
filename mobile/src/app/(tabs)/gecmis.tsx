import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { Chip, Empty, Loading, styles as ui } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import { BATCH_LABELS, formatDateTime, type Batch, type BatchType } from '@/lib/types';
import { useLoadOnShow } from '@/lib/useRefresh';

type Filter = 'all' | 'mine' | BatchType;

const TYPE_COLOR: Record<BatchType, string> = { cikis: colors.danger, giris: colors.success, duzeltme: colors.primary };

export default function HistoryScreen() {
  const { session } = useAuth();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    let q = supabase
      .from('stock_batches')
      .select('id, type, note, created_at, profiles(full_name), stock_movements(count)')
      .order('created_at', { ascending: false })
      .limit(100);
    if (filter === 'mine') q = q.eq('user_id', session!.user.id);
    else if (filter !== 'all') q = q.eq('type', filter);
    try {
      const { data } = await q;
      if (data) setBatches(data as unknown as Batch[]);
    } finally {
      setLoading(false);
    }
  }, [filter, session]);

  useLoadOnShow(load);

  if (loading) return <Loading />;

  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'Tümü' },
    { key: 'mine', label: 'Benim' },
    { key: 'cikis', label: 'Depodan alım' },
    { key: 'giris', label: 'Giriş' },
    { key: 'duzeltme', label: 'Sayım' },
  ];

  return (
    <FlatList
      data={batches}
      keyExtractor={(b) => String(b.id)}
      contentContainerStyle={{ padding: 16, gap: 10 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
      ListHeaderComponent={
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 4 }}>
          {filters.map((f) => (
            <Chip key={f.key} label={f.label} selected={filter === f.key} onPress={() => setFilter(f.key)} />
          ))}
        </ScrollView>
      }
      ListEmptyComponent={<Empty text="Henüz kayıt yok." />}
      renderItem={({ item }) => (
        <Pressable onPress={() => router.push({ pathname: '/batch/[id]', params: { id: item.id } })} style={[ui.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
            <View style={{ width: 6, alignSelf: 'stretch', borderRadius: 3, backgroundColor: TYPE_COLOR[item.type] }} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{item.profiles?.full_name ?? 'Bilinmiyor'}</Text>
              <Text style={{ color: TYPE_COLOR[item.type], fontWeight: '500' }}>
                {BATCH_LABELS[item.type]} · {item.stock_movements[0]?.count ?? 0} ürün
              </Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                {formatDateTime(item.created_at)}
                {item.note ? ` · ${item.note}` : ''}
              </Text>
            </View>
            <Text style={{ color: colors.muted, fontSize: 20 }}>›</Text>
          </Pressable>
      )}
    />
  );
}
