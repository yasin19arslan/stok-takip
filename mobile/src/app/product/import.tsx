import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as LegacyFileSystem from 'expo-file-system/legacy';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useMemo, useState } from 'react';
import { Alert, FlatList, Platform, Text, View } from 'react-native';

import { Button, Card, Empty, styles as ui } from '@/components/ui';
import { buildTemplate, parseRows, readSheet, type ImportRow } from '@/lib/excelImport';
import { friendlyError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import { formatQty } from '@/lib/types';
import { useProducts } from '@/lib/useProducts';

const STATUS_STYLE: Record<ImportRow['status'], { color: string; bg: string; label: string }> = {
  new: { color: colors.success, bg: colors.successBg, label: 'Eklenecek' },
  exists: { color: colors.muted, bg: colors.bg, label: 'Zaten var' },
  duplicate: { color: colors.muted, bg: colors.bg, label: 'Tekrar' },
  error: { color: colors.danger, bg: colors.dangerBg, label: 'Hatalı' },
};

export default function ImportScreen() {
  const { products } = useProducts();
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [busy, setBusy] = useState(false);

  const toAdd = useMemo(() => rows.filter((r) => r.status === 'new'), [rows]);
  const skipped = rows.filter((r) => r.status === 'exists' || r.status === 'duplicate').length;
  const errors = rows.filter((r) => r.status === 'error').length;

  async function shareTemplate() {
    try {
      const file = new File(Paths.cache, 'stok-sablonu.xlsx');
      if (file.exists) file.delete();
      file.create();
      file.write(buildTemplate());
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        UTI: 'org.openxmlformats.spreadsheetml.sheet',
        dialogTitle: 'Örnek şablon',
      });
    } catch (e) {
      Alert.alert('Şablon oluşturulamadı', friendlyError(e));
    }
  }

  async function pickFile() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        // Android'de kopyalanan dosya Expo Go'nun proje alanı dışında kalıp okunamıyor;
        // kopyalamadan, Android'in verdiği content:// erişimiyle okuyoruz.
        copyToCacheDirectory: Platform.OS !== 'android',
        type: [
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-excel',
          'text/csv',
          'text/comma-separated-values',
          'public.comma-separated-values-text',
        ],
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const data = await readPickedFile(asset.uri);
      const parsed = parseRows(
        readSheet(data),
        products.map((p) => p.name),
      );
      setFileName(asset.name);
      setRows(parsed);
      if (parsed.length === 0) Alert.alert('Boş dosya', 'Dosyada okunabilecek ürün satırı bulunamadı.');
    } catch (e) {
      Alert.alert('Dosya okunamadı', `Dosyanın Excel (.xlsx, .xls) veya CSV olduğundan emin olun.\n\n${friendlyError(e)}`);
    }
  }

  async function runImport() {
    setBusy(true);
    try {
      // 1) Ürünleri ekle (büyük listeler için parça parça)
      const created: { id: number; name: string }[] = [];
      for (let i = 0; i < toAdd.length; i += 200) {
        const chunk = toAdd.slice(i, i + 200);
        const { data, error } = await supabase
          .from('products')
          .insert(chunk.map((r) => ({ name: r.name, unit: r.unit, category: r.category, min_quantity: r.min_quantity })))
          .select('id, name');
        if (error) throw error;
        created.push(...(data ?? []));
      }

      // 2) Başlangıç miktarlarını tek bir "giriş" işlemi olarak kaydet
      const qtyByName = new Map(toAdd.map((r) => [r.name.toLocaleLowerCase('tr-TR'), r.quantity]));
      const items = created
        .map((p) => ({ product_id: p.id, amount: qtyByName.get(p.name.toLocaleLowerCase('tr-TR')) ?? 0 }))
        .filter((x) => x.amount > 0);
      if (items.length > 0) {
        const { error } = await supabase.rpc('apply_stock_batch', {
          p_type: 'giris',
          p_items: items,
          p_note: `Excel'den içe aktarma${fileName ? ` (${fileName})` : ''}`,
        });
        if (error) {
          Alert.alert(
            'Ürünler eklendi, miktarlar kaydedilemedi',
            `${created.length} ürün eklendi ama başlangıç miktarları kaydedilemedi. Miktarları Toplu İşlem > Mal Geldi ile girebilirsiniz.\n\n${friendlyError(error)}`,
          );
          router.back();
          return;
        }
      }

      Alert.alert('İçe aktarma tamamlandı ✅', `${created.length} ürün eklendi.`);
      router.back();
    } catch (e) {
      Alert.alert('İçe aktarılamadı', friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FlatList
      data={rows}
      keyExtractor={(r) => String(r.row)}
      contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }}
      ListHeaderComponent={
        <View style={{ gap: 12, marginBottom: 8 }}>
          <Card style={{ gap: 8 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>Excel dosyası nasıl olmalı?</Text>
            <Text style={{ color: colors.muted, lineHeight: 20 }}>
              İlk satır başlık olsun:{' '}
              <Text style={{ fontWeight: '600', color: colors.text }}>Ürün Adı, Birim, Miktar, Kategori, Kritik Seviye</Text>
              {'\n'}Sadece “Ürün Adı” zorunlu. Birim boşsa “adet” kabul edilir.{'\n'}Birimler: adet, gram (gr), kg, ml,
              litre (lt), kutu, paket, koli, şişe.{'\n'}Sistemde zaten olan ürünler atlanır.
            </Text>
            <Button title="📄 Örnek şablonu paylaş / kaydet" variant="secondary" onPress={shareTemplate} />
          </Card>

          <Button title={fileName ? '📂 Başka dosya seç' : '📂 Excel dosyası seç'} onPress={pickFile} />

          {rows.length > 0 && (
            <>
              <Text style={{ color: colors.muted }}>📄 {fileName}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Summary label="Eklenecek" value={toAdd.length} color={colors.success} />
                <Summary label="Atlanacak" value={skipped} color={colors.muted} />
                <Summary label="Hatalı" value={errors} color={colors.danger} />
              </View>
              <Button
                title={toAdd.length > 0 ? `${toAdd.length} ürünü ekle` : 'Eklenecek ürün yok'}
                onPress={runImport}
                loading={busy}
                disabled={toAdd.length === 0}
              />
              {errors > 0 && (
                <Text style={{ color: colors.danger, fontSize: 13 }}>
                  Hatalı satırlar eklenmez. Excel’de düzeltip dosyayı tekrar seçebilirsiniz.
                </Text>
              )}
            </>
          )}
        </View>
      }
      ListEmptyComponent={fileName ? <Empty text="Dosyada ürün bulunamadı." /> : undefined}
      renderItem={({ item }) => {
        const st = STATUS_STYLE[item.status];
        return (
          <View style={[ui.card, { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: st.bg, paddingVertical: 10 }]}>
            <Text style={{ color: colors.muted, width: 28, fontSize: 12 }}>{item.row}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '600', color: colors.text }}>{item.name || '(adsız)'}</Text>
              <Text style={{ color: item.status === 'error' ? colors.danger : colors.muted, fontSize: 13 }}>
                {item.message ??
                  [item.category, item.unit && `${formatQty(item.quantity)} ${item.unit}`].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Text style={{ color: st.color, fontWeight: '600', fontSize: 12 }}>{st.label}</Text>
          </View>
        );
      }}
    />
  );
}

/**
 * Seçilen dosyayı okur. Platforma ve Expo Go'nun dosya izinlerine göre bazı yollar
 * çalışmayabildiği için sırayla üç yöntem denenir.
 */
async function readPickedFile(uri: string): Promise<Uint8Array | string> {
  const errors: string[] = [];
  try {
    return await new File(uri).bytes();
  } catch (e) {
    errors.push(`File: ${(e as Error).message}`);
  }
  try {
    return await LegacyFileSystem.readAsStringAsync(uri, { encoding: LegacyFileSystem.EncodingType.Base64 });
  } catch (e) {
    errors.push(`Legacy: ${(e as Error).message}`);
  }
  try {
    const response = await fetch(uri);
    return new Uint8Array(await response.arrayBuffer());
  } catch (e) {
    errors.push(`Fetch: ${(e as Error).message}`);
  }
  throw new Error(errors.join('\n'));
}

function Summary({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <Card style={{ flex: 1, alignItems: 'center', paddingVertical: 10 }}>
      <Text style={{ fontSize: 22, fontWeight: '700', color }}>{value}</Text>
      <Text style={{ color: colors.muted, fontSize: 12 }}>{label}</Text>
    </Card>
  );
}
