import { Tabs, router } from 'expo-router';
import { Pressable, Text } from 'react-native';

import { useAuth } from '@/lib/auth';
import { colors } from '@/lib/theme';

function icon(emoji: string) {
  return function TabIcon({ focused }: { focused: boolean }) {
    return <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.5 }}>{emoji}</Text>;
  };
}

export default function TabsLayout() {
  const { isAdmin } = useAuth();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTitleStyle: { color: colors.text },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Ürünler',
          tabBarIcon: icon('📦'),
          headerRight: () =>
            isAdmin && (
              <Pressable onPress={() => router.push('/product/import')} hitSlop={10} style={{ marginRight: 16 }}>
                <Text style={{ color: colors.primary, fontSize: 15, fontWeight: '600' }}>📥 Excel</Text>
              </Pressable>
            ),
        }}
      />
      <Tabs.Screen name="toplu" options={{ title: 'Toplu İşlem', tabBarIcon: icon('📝') }} />
      <Tabs.Screen name="gecmis" options={{ title: 'Geçmiş', tabBarIcon: icon('🕘') }} />
      <Tabs.Screen
        name="rapor"
        options={{ title: 'Rapor', tabBarIcon: icon('📊'), href: isAdmin ? undefined : null }}
      />
      <Tabs.Screen name="profil" options={{ title: 'Profil', tabBarIcon: icon('👤') }} />
    </Tabs>
  );
}
