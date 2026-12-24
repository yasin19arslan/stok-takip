import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Field } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/supabase';
import { colors } from '@/lib/theme';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit() {
    if (!username.trim() || !password) {
      Alert.alert('Eksik bilgi', 'Kullanıcı adı ve şifre girin.');
      return;
    }
    setBusy(true);
    try {
      await signIn(username, password);
    } catch (e) {
      Alert.alert('Giriş yapılamadı', friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 16 }}>
          <View style={{ alignItems: 'center', marginBottom: 24 }}>
            <Text style={{ fontSize: 56 }}>☕</Text>
            <Text style={{ fontSize: 28, fontWeight: '700', color: colors.text }}>Stok Takip</Text>
            <Text style={{ color: colors.muted, marginTop: 4 }}>Hesabınızla giriş yapın</Text>
          </View>

          <Field
            label="Kullanıcı adı"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="ör. ahmet"
            textContentType="username"
          />
          <Field
            label="Şifre"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••"
            textContentType="password"
            onSubmitEditing={onSubmit}
          />

          <Button title="Giriş Yap" onPress={onSubmit} loading={busy} style={{ marginTop: 8 }} />

          <Text onPress={() => router.push('/register')} style={{ textAlign: 'center', color: colors.primary, fontWeight: '600', padding: 12 }}>
              Hesabın yok mu? Hesap oluştur
            </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
