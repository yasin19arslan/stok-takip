import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';

import { Button, Field } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { friendlyError, normalizeUsername } from '@/lib/supabase';
import { colors } from '@/lib/theme';

export default function RegisterScreen() {
  const { signUp } = useAuth();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit() {
    if (fullName.trim().length < 2) return Alert.alert('Eksik bilgi', 'Adınızı ve soyadınızı girin.');
    if (normalizeUsername(username).length < 3)
      return Alert.alert('Kullanıcı adı', 'Kullanıcı adı en az 3 harf/rakam olmalı.');
    if (password.length < 6) return Alert.alert('Şifre', 'Şifre en az 6 karakter olmalı.');
    if (password !== password2) return Alert.alert('Şifre', 'Şifreler aynı değil.');

    setBusy(true);
    try {
      await signUp(fullName, username, password);
    } catch (e) {
      Alert.alert('Hesap oluşturulamadı', friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  const preview = normalizeUsername(username);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Field label="Ad Soyad" value={fullName} onChangeText={setFullName} placeholder="ör. Ahmet Yılmaz" />
        <Field
          label="Kullanıcı adı"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="ör. ahmet"
        />
        {username !== '' && preview !== username && (
          <Text style={{ color: colors.muted, marginTop: -8 }}>Giriş yaparken kullanacağınız ad: {preview}</Text>
        )}
        <Field label="Şifre" value={password} onChangeText={setPassword} secureTextEntry placeholder="En az 6 karakter" />
        <Field label="Şifre (tekrar)" value={password2} onChangeText={setPassword2} secureTextEntry />
        <Button title="Hesap Oluştur" onPress={onSubmit} loading={busy} style={{ marginTop: 8 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
