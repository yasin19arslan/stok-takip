import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

/**
 * Ekran ilk açıldığında VE her tekrar odaklandığında `load` fonksiyonunu çalıştırır.
 * Girişten hemen sonra ekran "focus" olayı almadan açılabildiği için
 * sadece useFocusEffect'e güvenmiyoruz.
 */
export function useLoadOnShow(load: () => unknown) {
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    loadRef.current();
  }, [load]);

  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      // İlk açılışı yukarıdaki useEffect zaten yükledi
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      loadRef.current();
    }, []),
  );
}
