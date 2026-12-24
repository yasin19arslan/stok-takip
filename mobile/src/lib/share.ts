import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Alert, Share } from 'react-native';

import { friendlyError } from './supabase';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** "Mesaj olarak / Excel dosyası" seçeneği sunup paylaşım menüsünü açar. */
export function askShare(opts: {
  title: string;
  subtitle: string;
  text: () => string;
  excel: () => Uint8Array;
  fileName: string;
}) {
  Alert.alert(opts.title, opts.subtitle, [
    {
      text: '💬 Mesaj olarak',
      onPress: async () => {
        try {
          await Share.share({ message: opts.text(), title: opts.title });
        } catch (e) {
          Alert.alert('Paylaşılamadı', friendlyError(e));
        }
      },
    },
    {
      text: '📄 Excel dosyası',
      onPress: async () => {
        try {
          const file = new File(Paths.cache, opts.fileName);
          if (file.exists) file.delete();
          file.create();
          file.write(opts.excel());
          await Sharing.shareAsync(file.uri, {
            mimeType: XLSX_MIME,
            UTI: 'org.openxmlformats.spreadsheetml.sheet',
            dialogTitle: opts.title,
          });
        } catch (e) {
          Alert.alert('Paylaşılamadı', friendlyError(e));
        }
      },
    },
    { text: 'Vazgeç', style: 'cancel' },
  ]);
}
