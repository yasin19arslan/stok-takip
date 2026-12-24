import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import { Button, Chip, Field, styles as ui } from '@/components/ui';
import { colors } from '@/lib/theme';
import { UNITS, parseQty, type Unit } from '@/lib/types';

export type ProductFormValues = {
  name: string;
  category: string;
  unit: Unit;
  min_quantity: number;
  initial_quantity?: number;
};

type Props = {
  initial?: Partial<ProductFormValues>;
  showInitialQuantity?: boolean;
  categories: string[];
  submitLabel: string;
  onSubmit: (values: ProductFormValues) => Promise<void>;
  extra?: React.ReactNode;
};

export function ProductForm({ initial, showInitialQuantity, categories, submitLabel, onSubmit, extra }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState(initial?.category ?? '');
  const [unit, setUnit] = useState<Unit>(initial?.unit ?? 'adet');
  const [minQty, setMinQty] = useState(initial?.min_quantity ? String(initial.min_quantity) : '');
  const [initialQty, setInitialQty] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!name.trim()) return Alert.alert('Eksik bilgi', 'Ürün adını girin.');
    const min = minQty.trim() === '' ? 0 : parseQty(minQty);
    if (Number.isNaN(min) || min < 0) return Alert.alert('Hatalı değer', 'Kritik seviye geçerli bir sayı olmalı.');
    const init = initialQty.trim() === '' ? 0 : parseQty(initialQty);
    if (Number.isNaN(init) || init < 0) return Alert.alert('Hatalı değer', 'Başlangıç miktarı geçerli bir sayı olmalı.');

    setBusy(true);
    try {
      await onSubmit({ name: name.trim(), category: category.trim(), unit, min_quantity: min, initial_quantity: init });
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }} keyboardShouldPersistTaps="handled">
      <Field label="Ürün adı" value={name} onChangeText={setName} placeholder="ör. Tam yağlı süt" />

      <View style={{ gap: 8 }}>
        <Field label="Kategori (isteğe bağlı)" value={category} onChangeText={setCategory} placeholder="ör. Süt ürünleri" />
        {categories.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {categories.map((c) => (
              <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
            ))}
          </View>
        )}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={ui.label}>Birim</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {UNITS.map((u) => (
            <Chip key={u} label={u} selected={unit === u} onPress={() => setUnit(u)} />
          ))}
        </View>
      </View>

      {showInitialQuantity && (
        <Field
          label={`Şu anki miktar (${unit})`}
          value={initialQty}
          onChangeText={setInitialQty}
          keyboardType="decimal-pad"
          placeholder="0"
        />
      )}

      <View style={{ gap: 6 }}>
        <Field
          label={`Kritik seviye (${unit})`}
          value={minQty}
          onChangeText={setMinQty}
          keyboardType="decimal-pad"
          placeholder="0"
        />
        <Text style={{ color: colors.muted, fontSize: 13 }}>
          Stok bu miktara veya altına düşünce ürün listede kırmızı görünür. 0 = uyarı yok.
        </Text>
      </View>

      <Button title={submitLabel} onPress={submit} loading={busy} />
      {extra}
    </ScrollView>
  );
}
