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
  const todayKey = toDateKey(getTodayDate());
  const fileName = `metracker-yedek-${todayKey}.json`;
  const payload: MeTrackerBackupFile = {
    app: 'MeTracker',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    state,
  };
  const jsonText = JSON.stringify(payload, null, 2);

  if (Platform.OS === 'web') {
    try {
      if (typeof document === 'undefined' || typeof URL === 'undefined') {
        return { ok: false, error: 'Tarayıcı dosya indirmeyi desteklemiyor.' };
      }
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      // Release object URL promptly so zero memory lingers
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Yedek dosyası indirilemedi.' };
    }
  }
  try {
    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      return { ok: false, error: 'Bu cihazda dosya paylaşımı kullanılamıyor.' };
    }

    const file = new File(Paths.cache, fileName);
    file.write(jsonText);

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

function parseBackupText(raw: string): PickBackupResult {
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
}

export async function pickAndParseBackupJson(): Promise<PickBackupResult> {
  if (Platform.OS === 'web') {
    if (typeof document === 'undefined') {
      return { ok: false, error: 'Tarayıcı dosya yüklemeyi desteklemiyor.' };
    }
    return new Promise<PickBackupResult>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json,text/plain';
      input.style.display = 'none';
      let settled = false;
      const cleanup = () => {
        if (input.parentNode) input.parentNode.removeChild(input);
      };
      const done = (res: PickBackupResult) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(res);
      };
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) {
          done({ ok: false, canceled: true });
          return;
        }
        try {
          const text = await file.text();
          done(parseBackupText(text));
        } catch {
          done({
            ok: false,
            error: 'Yedek dosyası okunamadı. Lütfen geçerli bir .json yedeği seç.',
          });
        }
      };
      input.oncancel = () => done({ ok: false, canceled: true });
      document.body.appendChild(input);
      input.click();
    });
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
    return parseBackupText(raw);
  } catch {
    return {
      ok: false,
      error: 'Yedek dosyası okunamadı. Lütfen geçerli bir .json yedeği seç.',
    };
  }
}
