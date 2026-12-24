import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

export const supabase = createClient(supabaseUrl ?? 'http://localhost', supabaseKey ?? 'missing-key', {
  auth: {
    storage: localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

/**
 * Personel e-posta yerine kullanıcı adıyla giriş yapar.
 * Supabase e-posta istediği için kullanıcı adını sahte bir e-postaya çeviriyoruz.
 * (Supabase'de "Confirm email" kapalı olmalı — README'ye bakın.)
 */
export const USERNAME_EMAIL_DOMAIN = 'stoktakip.app';

export function normalizeUsername(raw: string) {
  return raw
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9._-]/g, '');
}

export function usernameToEmail(username: string) {
  return `${normalizeUsername(username)}@${USERNAME_EMAIL_DOMAIN}`;
}

/** Supabase / Postgres hata mesajlarını Türkçe ve okunur hale getirir. */
export function friendlyError(error: unknown): string {
  const message = (error as { message?: string })?.message ?? String(error);
  if (message.includes('Invalid login credentials')) return 'Kullanıcı adı veya şifre hatalı.';
  if (message.includes('User already registered')) return 'Bu kullanıcı adı zaten alınmış.';
  if (message.includes('Password should be at least')) return 'Şifre en az 6 karakter olmalı.';
  if (message.includes('products_name_unique')) return 'Bu isimde bir ürün zaten var.';
  if (message.includes('row-level security') && message.includes('products'))
    return 'Ürün eklemek ve düzenlemek için yönetici olmanız gerekiyor.';
  if (message.includes('Network request failed') || message.includes('Failed to fetch'))
    return 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.';
  return message;
}
