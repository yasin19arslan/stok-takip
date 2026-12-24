import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text, View } from 'react-native';

import { Loading } from '@/components/ui';
import { AuthProvider, useAuth } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase';
import { colors } from '@/lib/theme';

function RootNavigator() {
  const { session, loading, isAdmin } = useAuth();
  if (loading) return <Loading />;
  const loggedIn = Boolean(session);

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text },
        contentStyle: { backgroundColor: colors.bg },
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Protected guard={!loggedIn}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="register" options={{ title: 'Hesap Oluştur' }} />
      </Stack.Protected>

      <Stack.Protected guard={loggedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="product/[id]" options={{ title: 'Ürün' }} />
        <Stack.Screen name="batch/[id]" options={{ title: 'İşlem Detayı' }} />

        {/* Sadece yönetici */}
        <Stack.Protected guard={isAdmin}>
          <Stack.Screen name="product/new" options={{ title: 'Yeni Ürün', presentation: 'modal' }} />
          <Stack.Screen name="product/import" options={{ title: "Excel'den Ürün Ekle", presentation: 'modal' }} />
          <Stack.Screen name="product/edit/[id]" options={{ title: 'Ürünü Düzenle', presentation: 'modal' }} />
          <Stack.Screen name="users" options={{ title: 'Kullanıcılar' }} />
        </Stack.Protected>
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  if (!isSupabaseConfigured) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.bg }}>
        <Text style={{ fontSize: 18, fontWeight: '700', marginBottom: 8 }}>Supabase ayarlanmamış</Text>
        <Text style={{ color: colors.muted }}>
          mobile/.env.local dosyasına EXPO_PUBLIC_SUPABASE_URL ve EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY değerlerini
          ekleyip uygulamayı yeniden başlatın.
        </Text>
      </View>
    );
  }
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <RootNavigator />
    </AuthProvider>
  );
}
