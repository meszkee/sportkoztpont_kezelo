import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import * as Location from 'expo-location';
import { Platform } from 'react-native';

const GUEST_KEY_STORAGE = '@palyapont_guest_key_v1';

export type GpsReadResult =
  | {
      ok: true;
      latitude: number;
      longitude: number;
      accuracyMeters: number | null;
    }
  | {
      ok: false;
      code: 'permission_denied' | 'unavailable' | 'timeout';
      error: string;
    };

/**
 * Reads the device GPS position only on explicit user button press (US-05 / AGI-37).
 * Coordinates are returned in memory for Haversine verification and never persisted.
 */
export async function requestCurrentGpsPosition(): Promise<GpsReadResult> {
  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 12000,
            maximumAge: 10000,
          });
        });
        return {
          ok: true,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: Number.isFinite(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy)
            : null,
        };
      } catch (err) {
        const geoErr = err as GeolocationPositionError | undefined;
        if (geoErr?.code === 1) {
          return {
            ok: false,
            code: 'permission_denied',
            error:
              'A böngészőben megtagadtad a helyhozzáférést. Engedélyezd a helyadatokat, vagy kérd a recepciós kézi bejelentkeztetését.',
          };
        }
        if (geoErr?.code === 3) {
          return {
            ok: false,
            code: 'timeout',
            error:
              'A GPS-pozíció lekérése időtúllépés miatt sikertelen. Próbáld újra vagy kérd a recepciós kézi check-int.',
          };
        }
        return {
          ok: false,
          code: 'unavailable',
          error:
            'A helymeghatározás nem érhető el ezen az eszközön. Próbáld újra vagy kérd a recepciós kézi bejelentkeztetését.',
        };
      }
    }
  }

  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return {
        ok: false,
        code: 'permission_denied',
        error:
          'A helyhozzáférés nincs engedélyezve. Kapcsold be a jogosultságot, vagy kérd a recepciós kézi check-injét.',
      };
    }

    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });

    return {
      ok: true,
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracyMeters:
        typeof pos.coords.accuracy === 'number' ? Math.round(pos.coords.accuracy) : null,
    };
  } catch {
    return {
      ok: false,
      code: 'unavailable',
      error:
        'Nem sikerült pontos GPS-jelet fogni. Lépj közelebb a bejárathoz és próbáld újra, vagy kérd a recepció segítségét.',
    };
  }
}

export async function getOrCreateGuestKey(): Promise<string> {
  try {
    const existing = await AsyncStorage.getItem(GUEST_KEY_STORAGE);
    if (existing) return existing;
    const generated = `guest-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    await AsyncStorage.setItem(GUEST_KEY_STORAGE, generated);
    return generated;
  } catch {
    return `guest-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }
}

export function buildInviteShareUrl(inviteToken: string): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/invite/${inviteToken}`;
  }
  const baseUrl = (process.env.EXPO_PUBLIC_WEB_URL?.trim() || 'https://palyapont.hu').replace(/\/+$/, '');
  return `${baseUrl}/invite/${inviteToken}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fall back to execCommand below for non-HTTPS origins
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) return true;
    } catch {
      // Fall back to expo-clipboard
    }
  }

  try {
    await Clipboard.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}
