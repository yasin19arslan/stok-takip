import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import type { Profile } from './types';
import { normalizeUsername, supabase, usernameToEmail } from './supabase';

type AuthState = {
  session: Session | null;
  profile: Profile | null;
  isAdmin: boolean;
  loading: boolean;
  reloadProfile: () => Promise<void>;
  signIn: (username: string, password: string) => Promise<void>;
  signUp: (fullName: string, username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

async function fetchProfile(userId: string): Promise<Profile | null> {
  // '*' — 002_roles.sql henüz çalıştırılmadıysa da (role sütunu yokken) profil yüklensin
  const { data } = await supabase.from('profiles').select('*').eq('id', userId).single();
  if (!data) return null;
  return { ...(data as Profile), role: (data as Profile).role ?? 'personel' };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loadedProfile, setLoadedProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    // Supabase, bu callback içinden hemen sorgu atılırsa kilitlenebiliyor.
    // Bu yüzden state güncellemesini bir sonraki tura erteliyoruz.
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setTimeout(() => setSession(newSession), 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  const reloadProfile = useCallback(async () => {
    if (!userId) return;
    const data = await fetchProfile(userId);
    if (data) setLoadedProfile(data);
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    fetchProfile(userId).then((data) => data && setLoadedProfile(data));
  }, [userId]);

  // Çıkış yapınca ya da hesap değişince eski profil görünmesin
  const profile = loadedProfile && loadedProfile.id === userId ? loadedProfile : null;

  const value: AuthState = {
    session,
    profile,
    isAdmin: profile?.role === 'yonetici',
    loading,
    reloadProfile,
    async signIn(username, password) {
      const { error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password });
      if (error) throw error;
    },
    async signUp(fullName, username, password) {
      const { data, error } = await supabase.auth.signUp({
        email: usernameToEmail(username),
        password,
        options: { data: { full_name: fullName.trim(), username: normalizeUsername(username) } },
      });
      if (error) throw error;
      if (!data.session) {
        throw new Error(
          'Hesap oluşturuldu ama oturum açılamadı. Supabase ayarlarında "Confirm email" seçeneğini kapatın.',
        );
      }
    },
    async signOut() {
      await supabase.auth.signOut();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
