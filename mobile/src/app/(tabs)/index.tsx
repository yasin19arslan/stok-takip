import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';

import { Chip, Empty, Loading, styles as ui } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { shareLowStock } from '@/lib/shareLowStock';
import { colors } from '@/lib/theme';
import { formatQty, isLow } from '@/lib/types';
import { categoriesOf, matchesSearch, useProducts } from '@/lib/useProducts';

export default function ProductsScreen() {
  const { isAdmin, profile } = useAuth();
  const { products, loading, error, reload } = useProducts();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [onlyLow, setOnlyLow] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const categories = useMemo(() => categoriesOf(products), [products]);
  const lowCount = useMemo(() => products.filter(isLow).length, [products]);
  const filtered = products.filter(
    (p) => matchesSearch(p, search) && (!category || p.category === category) && (!onlyLow || isLow(p)),
  );

  if (loading) return <Loading />;

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={filtered}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 100 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await reload();
              setRefreshing(false);
            }}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 4 }}>
            <TextInput
              style={ui.input}
              placeholder="Ürün ara…"
              placeholderTextColor={colors.muted}
              value={search}
              onChangeText={setSearch}
              clearButtonMode="while-editing"
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <Chip
                label="Tümü"
                selected={!category && !onlyLow}
                onPress={() => (setCategory(null), setOnlyLow(false))}
              />
              {lowCount > 0 && (
                <Chip label={`⚠️ Azalan (${lowCount})`} selected={onlyLow} onPress={() => setOnlyLow(!onlyLow)} />
              )}
              {categories.map((c) => (
                <Chip
                  key={c}
                  label={c}
                  selected={category === c}
                  onPress={() => setCategory(category === c ? null : c)}
                />
              ))}
            </ScrollView>
            {lowCount > 0 && (
              <Pressable
                onPress={() => shareLowStock(products, profile?.full_name)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: 12,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.danger,
                  backgroundColor: colors.dangerBg,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text style={{ flex: 1, color: colors.danger, fontWeight: '600' }}>
                  ⚠️ {lowCount} ürün kritik seviyede
                </Text>
                <Text style={{ color: colors.danger, fontWeight: '700' }}>📤 Listeyi gönder</Text>
              </Pressable>
            )}
            {error && <Text style={{ color: colors.danger }}>{error}</Text>}
          </View>
        }
        ListEmptyComponent={
          <Empty
            text={
              products.length === 0
                ? isAdmin
                  ? 'Henüz ürün yok. Sağ alttaki + ile tek tek ya da sağ üstteki 📥 Excel ile toplu ekleyebilirsiniz.'
                  : 'Henüz ürün yok. Ürünleri yönetici ekleyebilir.'
                : 'Sonuç bulunamadı.'
            }
          />
        }
        renderItem={({ item }) => {
          const low = isLow(item);
          return (
            <Pressable
              onPress={() => router.push({ pathname: '/product/[id]', params: { id: item.id } })}
              style={[
                ui.card,
                { flexDirection: 'row', alignItems: 'center' },
                low && { borderColor: colors.danger, backgroundColor: colors.dangerBg },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{item.name}</Text>
                {item.category && <Text style={{ color: colors.muted, marginTop: 2 }}>{item.category}</Text>}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontSize: 18, fontWeight: '700', color: low ? colors.danger : colors.text }}>
                  {formatQty(item.quantity)}
                </Text>
                <Text style={{ color: colors.muted }}>{item.unit}</Text>
              </View>
            </Pressable>
          );
        }}
      />
      {isAdmin && (
        <Pressable
          onPress={() => router.push('/product/new')}
          style={{
            position: 'absolute',
            right: 20,
            bottom: 24,
            width: 60,
            height: 60,
            borderRadius: 30,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
            elevation: 4,
            shadowColor: '#000',
            shadowOpacity: 0.2,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 3 },
          }}
        >
          <Text style={{ color: '#fff', fontSize: 32, lineHeight: 34 }}>＋</Text>
        </Pressable>
      )}
    </View>
  );
}
