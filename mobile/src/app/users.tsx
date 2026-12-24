import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';

import { Card, Empty, Loading, styles as ui } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { friendlyError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import { ROLE_LABELS, formatDateTime, type Profile, type Role } from '@/lib/types';
import { useLoadOnShow } from '@/lib/useRefresh';

export default function UsersScreen() {
  const { profile: me, reloadProfile } = useAuth();
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data, error } = await supabase.from('profiles').select('*').order('created_at');
      if (error) Alert.alert('Kullanıcılar yüklenemedi', friendlyError(error));
      else setUsers((data ?? []) as Profile[]);
    } finally {
      setLoading(false);
    }
  }, []);

  useLoadOnShow(load);

  function changeRole(user: Profile) {
    const next: Role = user.role === 'yonetici' ? 'personel' : 'yonetici';
    const isMe = user.id === me?.id;
    const message =
      next === 'yonetici'
        ? `${user.full_name} yönetici yapılsın mı? Ürün ekleyip silebilecek, sayım yapabilecek ve kullanıcı rollerini değiştirebilecek.`
        : isMe
          ? 'Kendi yönetici yetkinizi kaldırmak üzeresiniz. Bu ekrana bir daha giremezsiniz. Emin misiniz?'
          : `${user.full_name} için yönetici yetkisi kaldırılsın mı?`;

    Alert.alert('Rol değiştir', message, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: next === 'yonetici' ? 'Yönetici yap' : 'Yetkiyi kaldır',
        style: next === 'personel' ? 'destructive' : 'default',
        onPress: async () => {
          setBusyId(user.id);
          const { error } = await supabase.rpc('set_user_role', { p_user_id: user.id, p_role: next });
          setBusyId(null);
          if (error) return Alert.alert('Rol değiştirilemedi', friendlyError(error));
          if (isMe) await reloadProfile(); // kendi yetkisini kaldırdıysa ekran kapanır
          else load();
        },
      },
    ]);
  }

  if (loading) return <Loading />;

  const adminCount = users.filter((u) => u.role === 'yonetici').length;

  return (
    <FlatList
      data={users}
      keyExtractor={(u) => u.id}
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
        <Card style={{ marginBottom: 4, gap: 4 }}>
          <Text style={{ fontWeight: '700', color: colors.text }}>
            {users.length} kullanıcı · {adminCount} yönetici
          </Text>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }}>
            Yönetici: ürün ekler, düzenler, Excel’den aktarır, sayım yapar, rolleri değiştirir.{'\n'}
            Personel: depodan alım ve mal girişi yapar.
          </Text>
        </Card>
      }
      ListEmptyComponent={<Empty text="Kullanıcı yok." />}
      renderItem={({ item }) => {
        const admin = item.role === 'yonetici';
        const isMe = item.id === me?.id;
        return (
          <View style={[ui.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>
                {item.full_name}
                {isMe ? ' (siz)' : ''}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                @{item.username}
                {item.created_at ? ` · ${formatDateTime(item.created_at)}` : ''}
              </Text>
              <Text style={{ color: admin ? colors.primary : colors.muted, fontWeight: '600', marginTop: 2 }}>
                {admin ? '⭐ ' : ''}
                {ROLE_LABELS[item.role] ?? item.role}
              </Text>
            </View>
            <Pressable
              onPress={() => changeRole(item)}
              disabled={busyId === item.id}
              style={({ pressed }) => ({
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: admin ? colors.border : colors.primary,
                opacity: pressed || busyId === item.id ? 0.5 : 1,
              })}
            >
              <Text style={{ color: admin ? colors.muted : colors.primary, fontWeight: '600', fontSize: 13 }}>
                {admin ? 'Yetkiyi kaldır' : 'Yönetici yap'}
              </Text>
            </Pressable>
          </View>
        );
      }}
    />
  );
}
