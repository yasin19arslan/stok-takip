import { Alert } from 'react-native';

import { buildLowStockText, buildLowStockWorkbook, lowStockFileName, lowStockItems } from './lowStockReport';
import { askShare } from './share';
import type { Product } from './types';

export function shareLowStock(products: Product[], preparedBy: string | undefined) {
  const items = lowStockItems(products);
  if (items.length === 0) {
    Alert.alert('Azalan ürün yok', 'Kritik seviyenin altında ürün bulunmuyor.');
    return;
  }
  askShare({
    title: 'Azalan ürünleri gönder',
    subtitle: `${items.length} ürün. Nasıl göndermek istersiniz?`,
    text: () => buildLowStockText(items, preparedBy),
    excel: () => buildLowStockWorkbook(items, preparedBy),
    fileName: lowStockFileName(),
  });
}
