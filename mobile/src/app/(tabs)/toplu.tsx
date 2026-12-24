import { useMemo, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';

import { Button, Chip, Empty, Loading, styles as ui } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { friendlyError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import { formatQty, parseQty, type Product } from '@/lib/types';
import { matchesSearch, useProducts } from '@/lib/useProducts';

type Mode = 'cikis' | 'giris';

const MODE_INFO: Record<Mode, { title: string; hint: string; verb: string }> = {
  cikis: { title: '－ Depodan Al', hint: 'Depodan alınan listeyi girin; miktarlar stoktan düşülür.', verb: 'düşülecek' },
  giris: { title: '＋ Mal Geldi', hint: 'Gelen ürünleri girin; miktarlar stoğa eklenir.', verb: 'eklenecek' },
};

export default function BulkScreen() {
  const { profile } = useAuth();
  const { products, loading, reload } = useProducts();
  const [mode, setMode] = useState<Mode>('cikis');
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const [search, setSearch] = useState('');
  const [onlySelected, setOnlySelected] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const selected = useMemo(
    () =>
      products
        .map((p) => ({ product: p, amount: parseQty(amounts[p.id] ?? '') }))
        .filter((x) => !Number.isNaN(x.amount) && x.amount > 0),
    [products, amounts],
  );

  const insufficient = mode === 'cikis' ? selected.filter((x) => x.amount > Number(x.product.quantity)) : [];
  const visible = products.filter(
    (p) => matchesSearch(p, search) && (!onlySelected || selected.some((s) => s.product.id === p.id)),
  );

  function setAmount(id: number, text: string) {
    setAmounts((prev) => ({ ...prev, [id]: text.replace(/[^0-9.,]/g, '') }));
  }

  function step(p: Product, delta: number) {
    const current = parseQty(amounts[p.id] ?? '');
    const next = Math.max(0, (Number.isNaN(current) ? 0 : current) + delta);
    setAmount(p.id, next === 0 ? '' : String(next).replace('.', ','));
  }

  function clearAll() {
    setAmounts({});
    setNote('');
    setOnlySelected(false);
  }

  function confirm() {
    if (selected.length === 0) return;
    if (insufficient.length > 0) {
      return Alert.alert(
        'Yetersiz stok',
        insufficient.map((x) => `• ${x.product.name}: stokta ${formatQty(x.product.quantity)} ${x.product.unit}`).join('\n'),
      );
    }
    const lines = selected
      .slice(0, 15)
      .map((x) => `• ${x.product.name}: ${formatQty(x.amount)} ${x.product.unit}`)
      .join('\n');
    const more = selected.length > 15 ? `\n… ve ${selected.length - 15} ürün daha` : '';
    Alert.alert(`${selected.length} ürün ${MODE_INFO[mode].verb}`, `${lines}${more}\n\nKaydeden: ${profile?.full_name ?? ''}`, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Onayla', onPress: submit },
    ]);
  }

  async function submit() {
    setBusy(true);
    const { error } = await supabase.rpc('apply_stock_batch', {
      p_type: mode,
      p_items: selected.map((x) => ({ product_id: x.product.id, amount: x.amount })),
      p_note: note,
    });
    setBusy(false);
    if (error) return Alert.alert('Kaydedilemedi', friendlyError(error));
    Alert.alert('Kaydedildi ✅', `${selected.length} ürün ${mode === 'cikis' ? 'stoktan düşüldü' : 'stoğa eklendi'}.`);
    clearAll();
    reload();
  }

  if (loading) return <Loading />;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <View style={{ padding: 16, paddingBottom: 8, gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(Object.keys(MODE_INFO) as Mode[]).map((m) => (
            <Pressable
              key={m}
              onPress={() => setMode(m)}
              style={[
                ui.card,
                { flex: 1, alignItems: 'center', paddingVertical: 12 },
                mode === m && {
                  backgroundColor: m === 'cikis' ? colors.dangerBg : colors.successBg,
                  borderColor: m === 'cikis' ? colors.danger : colors.success,
                },
              ]}
            >
              <Text style={{ fontWeight: '700', color: mode === m ? (m === 'cikis' ? colors.danger : colors.success) : colors.muted }}>
                {MODE_INFO[m].title}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={{ color: colors.muted, fontSize: 13 }}>{MODE_INFO[mode].hint}</Text>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <TextInput
            style={[ui.input, { flex: 1, paddingVertical: 10 }]}
            placeholder="Ürün ara…"
            placeholderTextColor={colors.muted}
            value={search}
            onChangeText={setSearch}
          />
          <Chip label={`Seçilenler (${selected.length})`} selected={onlySelected} onPress={() => setOnlySelected(!onlySelected)} />
        </View>
      </View>

      <FlatList
        data={visible}
        extraData={amounts}
        keyExtractor={(p) => String(p.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 8 }}
        ListEmptyComponent={<Empty text={products.length === 0 ? 'Önce Ürünler sekmesinden ürün ekleyin.' : 'Ürün bulunamadı.'} />}
        renderItem={({ item }) => {
          const value = amounts[item.id] ?? '';
          const n = parseQty(value);
          const isSelected = !Number.isNaN(n) && n > 0;
          const tooMuch = mode === 'cikis' && isSelected && n > Number(item.quantity);
          return (
            <View
              style={[
                ui.card,
                { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 },
                isSelected && { borderColor: colors.primary, backgroundColor: colors.warningBg },
                tooMuch && { borderColor: colors.danger, backgroundColor: colors.dangerBg },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{item.name}</Text>
                <Text style={{ color: tooMuch ? colors.danger : colors.muted, fontSize: 13 }}>
                  Stok: {formatQty(item.quantity)} {item.unit}
                  {isSelected && !tooMuch &&
                    ` → ${formatQty(mode === 'cikis' ? Number(item.quantity) - n : Number(item.quantity) + n)}`}
                  {tooMuch && ' · yetersiz!'}
                </Text>
              </View>
              <StepButton label="－" onPress={() => step(item, -1)} />
              <TextInput
                value={value}
                onChangeText={(t) => setAmount(item.id, t)}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={colors.muted}
                selectTextOnFocus
                style={[ui.input, { width: 64, textAlign: 'center', paddingHorizontal: 4, paddingVertical: 8 }]}
              />
              <StepButton label="＋" onPress={() => step(item, 1)} />
              <Text style={{ width: 38, color: colors.muted, fontSize: 12 }}>{item.unit}</Text>
            </View>
          );
        }}
      />

      {selected.length > 0 && (
        <View style={{ padding: 12, gap: 8, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
          <TextInput
            style={[ui.input, { paddingVertical: 10 }]}
            placeholder="Not (isteğe bağlı) — ör. Sabah depo listesi"
            placeholderTextColor={colors.muted}
            value={note}
            onChangeText={setNote}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Temizle" variant="secondary" onPress={clearAll} style={{ flex: 1 }} />
            <Button
              title={`${selected.length} ürünü kaydet`}
              variant={mode === 'cikis' ? 'danger' : 'primary'}
              onPress={confirm}
              loading={busy}
              style={{ flex: 2 }}
            />
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

function StepButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: pressed ? colors.border : colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
      })}
    >
      <Text style={{ fontSize: 18, color: colors.primary, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}
