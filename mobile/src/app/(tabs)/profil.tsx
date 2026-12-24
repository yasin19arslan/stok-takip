import { router } from 'expo-router';
import { Alert, Text, View } from 'react-native';

import { Button, Card } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors } from '@/lib/theme';
import { ROLE_LABELS } from '@/lib/types';

export default function ProfileScreen() {
  const { profile, isAdmin, signOut } = useAuth();

  return (
    <View style={{ padding: 16, gap: 16 }}>
      <Card style={{ alignItems: 'center', paddingVertical: 24, gap: 4 }}>
        <Text style={{ fontSize: 48 }}>{isAdmin ? '⭐' : '👤'}</Text>
        <Text style={{ fontSize: 20, fontWeight: '700', color: colors.text }}>{profile?.full_name ?? '…'}</Text>
        <Text style={{ color: colors.muted }}>@{profile?.username}</Text>
        {profile && (
          <Text style={{ color: isAdmin ? colors.primary : colors.muted, fontWeight: '600', marginTop: 4 }}>
            {ROLE_LABELS[profile.role]}
          </Text>
        )}
      </Card>
      {isAdmin && <Button title="👥 Kullanıcılar ve Roller" variant="secondary" onPress={() => router.push('/users')} />}
      <Button
        title="Çıkış Yap"
        variant="secondary"
        onPress={() =>
          Alert.alert('Çıkış', 'Hesabınızdan çıkış yapılsın mı?', [
            { text: 'Vazgeç', style: 'cancel' },
            { text: 'Çıkış Yap', style: 'destructive', onPress: signOut },
          ])
        }
      />
    </View>
  );
}
