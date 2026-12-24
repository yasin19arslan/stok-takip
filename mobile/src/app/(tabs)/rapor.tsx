import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { Chip, Empty, Loading, styles as ui } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  PERIODS,
  REPORT_LABELS,
  aggregate,
  buildReportText,
  buildReportWorkbook,
  peopleOf,
  periodRange,
  periodText,
  reportFileName,
  type PeriodKey,
  type ReportMovement,
  type ReportType,
} from '@/lib/reports';
import { askShare } from '@/lib/share';
import { friendlyError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import { formatQty } from '@/lib/types';
import { useLoadOnShow } from '@/lib/useRefresh';

const PAGE = 1000;

export default function ReportScreen() {
  const { profile } = useAuth();
  const [type, setType] = useState<ReportType>('cikis');
  const [period, setPeriod] = useState<PeriodKey>('week');
  const [person, setPerson] = useState<string | null>(null);
  const [movements, setMovements] = useState<ReportMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { from, to } = periodRange(period);
    try {
      // Supabase tek seferde en fazla 1000 satır döndürür; sayfa sayfa çekiyoruz.
      const all: ReportMovement[] = [];
      for (let page = 0; ; page++) {
        const { data, error: err } = await supabase
          .from('stock_movements')
          .select('change, product_id, products(name, unit), stock_batches!inner(type, user_id, profiles(full_name))')
          .eq('stock_batches.type', type)
          .gte('created_at', from.toISOString())
          .lt('created_at', to.toISOString())
          .order('id')
          .range(page * PAGE, page * PAGE + PAGE - 1);
        if (err) throw err;
        all.push(...((data ?? []) as unknown as ReportMovement[]));
        if (!data || data.length < PAGE) break;
      }
      setMovements(all);
      setError(null);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }, [period, type]);

  useLoadOnShow(load);

  const people = useMemo(() => peopleOf(movements), [movements]);
  const activePerson = people.find((p) => p.id === person) ?? null;
  const rows = useMemo(() => aggregate(movements, activePerson?.id ?? null), [movements, activePerson]);
  const { from, to } = periodRange(period);
  const label = REPORT_LABELS[type];

  function share() {
    if (rows.length === 0) return Alert.alert('Rapor boş', 'Bu dönemde gönderilecek kayıt yok.');
    const info = { type, from, to, person: activePerson?.name, preparedBy: profile?.full_name };
    askShare({
      title: `${label.title} raporunu gönder`,
      subtitle: `${periodText(from, to)} · ${rows.length} ürün`,
      text: () => buildReportText(rows, info),
      excel: () => buildReportWorkbook(rows, info),
      fileName: reportFileName(info),
    });
  }

  if (loading) return <Loading />;

  return (
    <FlatList
      data={rows}
      keyExtractor={(r) => String(r.product_id)}
      contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }}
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
        <View style={{ gap: 10, marginBottom: 6 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(Object.keys(REPORT_LABELS) as ReportType[]).map((t) => {
              const active = type === t;
              const tint = t === 'cikis' ? colors.danger : colors.success;
              return (
                <Pressable
                  key={t}
                  onPress={() => {
                    setType(t);
                    setPerson(null);
                  }}
                  style={[
                    ui.card,
                    { flex: 1, alignItems: 'center', paddingVertical: 12 },
                    active && { borderColor: tint, backgroundColor: t === 'cikis' ? colors.dangerBg : colors.successBg },
                  ]}
                >
                  <Text style={{ fontWeight: '700', color: active ? tint : colors.muted }}>
                    {t === 'cikis' ? '－ ' : '＋ '}
                    {REPORT_LABELS[t].title}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {PERIODS.map((p) => (
              <Chip
                key={p.key}
                label={p.label}
                selected={period === p.key}
                onPress={() => {
                  setPeriod(p.key);
                  setPerson(null);
                }}
              />
            ))}
          </ScrollView>

          {people.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <Chip label="👥 Herkes" selected={!activePerson} onPress={() => setPerson(null)} />
              {people.map((p) => (
                <Chip key={p.id} label={p.name} selected={activePerson?.id === p.id} onPress={() => setPerson(p.id)} />
              ))}
            </ScrollView>
          )}

          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ flex: 1, color: colors.muted }}>
              📅 {periodText(from, to)} · {rows.length} ürün
            </Text>
            <Pressable onPress={share} hitSlop={8}>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>📤 Gönder</Text>
            </Pressable>
          </View>

          {error && <Text style={{ color: colors.danger }}>{error}</Text>}
        </View>
      }
      ListEmptyComponent={
        <Empty text={type === 'cikis' ? 'Bu dönemde depodan alım yapılmamış.' : 'Bu dönemde mal girişi yapılmamış.'} />
      }
      renderItem={({ item }) => (
        <Pressable
          onPress={() => router.push({ pathname: '/product/[id]', params: { id: item.product_id } })}
          style={[ui.card, { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{item.name}</Text>
            <Text style={{ color: colors.muted, fontSize: 13 }}>{item.count} işlem</Text>
          </View>
          <Text style={{ fontSize: 17, fontWeight: '700', color: type === 'cikis' ? colors.danger : colors.success }}>
            {formatQty(item.total)} {item.unit}
          </Text>
        </Pressable>
      )}
    />
  );
}
