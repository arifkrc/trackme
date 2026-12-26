import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import type { AppPersistedState } from '@/types/app';
import { getTodayDate, toDateKey } from '@/utils/dates';

export interface MeTrackerBackupFile {
  app: 'MeTracker';
  schemaVersion: 1;
  exportedAt: string;
  state: AppPersistedState;
}

export async function exportBackupJson(
  state: AppPersistedState
): Promise<{ ok: boolean; error?: string }> {
  if (Platform.OS === 'web') {
    return { ok: false, error: 'Web tarayıcıda dosya paylaşımı desteklenmiyor.' };
  }
  try {
    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      return { ok: false, error: 'Bu cihazda dosya paylaşımı kullanılamıyor.' };
    }

    const todayKey = toDateKey(getTodayDate());
    const fileName = `metracker-yedek-${todayKey}.json`;
    const payload: MeTrackerBackupFile = {
      app: 'MeTracker',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      state,
    };

    const file = new File(Paths.cache, fileName);
    file.write(JSON.stringify(payload, null, 2));

    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'MeTracker Yedeğini Kaydet / Paylaş',
      UTI: 'public.json',
    });

    return { ok: true };
  } catch {
    return { ok: false, error: 'Yedek dosyası oluşturulamadı.' };
  }
}

export type PickBackupResult =
  | {
      ok: true;
      state: Partial<AppPersistedState>;
      summary: string;
    }
  | {
      ok: false;
      canceled?: boolean;
      error?: string;
    };

export async function pickAndParseBackupJson(): Promise<PickBackupResult> {
  if (Platform.OS === 'web') {
    return { ok: false, error: 'Web tarayıcıda dosya geri yükleme desteklenmiyor.' };
  }

  try {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/json', 'text/plain', '*/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });

    if (res.canceled || !res.assets || res.assets.length === 0) {
      return { ok: false, canceled: true };
    }

    const asset = res.assets[0];
    const file = new File(asset.uri);
    const raw = await file.text();
    const parsed = JSON.parse(raw) as Partial<MeTrackerBackupFile> &
      Partial<AppPersistedState>;

    // Support both wrapped MeTrackerBackupFile and raw AppPersistedState JSON
    const candidate: Partial<AppPersistedState> | null =
      parsed && typeof parsed === 'object' && parsed.state && typeof parsed.state === 'object'
        ? parsed.state
        : parsed && typeof parsed === 'object' && Array.isArray(parsed.habits)
        ? parsed
        : null;

    if (!candidate || !Array.isArray(candidate.habits) || !Array.isArray(candidate.expenses)) {
      return {
        ok: false,
        error: 'Seçilen dosya geçerli bir MeTracker yedeği değil.',
      };
    }

    const habitCount = candidate.habits.length;
    const expenseCount = candidate.expenses.length;
    const savingsCount = Array.isArray(candidate.savingsGoals)
      ? candidate.savingsGoals.length
      : 0;
    const nameLabel = candidate.userName?.trim() || 'MeTracker';

    const summary = `${nameLabel} · ${habitCount} alışkanlık, ${expenseCount} harcama${
      savingsCount > 0 ? `, ${savingsCount} kumbara` : ''
    }`;

    return { ok: true, state: candidate, summary };
  } catch {
    return {
      ok: false,
      error: 'Yedek dosyası okunamadı. Lütfen geçerli bir .json yedeği seç.',
    };
  }
}
