import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from 'expo-audio';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import {
  type AppPersistedState,
  getNotificationSoundOption,
  type NotificationSoundId,
} from '@/types/app';
import { formatCurrency, getTodayDate, toDateKey, toMonthKey } from '@/utils/dates';
import { getHabitsForDate } from '@/utils/habitVisibility';
import { isRecurringDueOnDate, isRecurringPaidForPeriod } from '@/utils/recurring';

const SOUND_ASSETS: Partial<Record<NotificationSoundId, number>> = {
  crystal: require('../../assets/sounds/crystal.wav'),
  droplet: require('../../assets/sounds/droplet.wav'),
  zen: require('../../assets/sounds/zen.wav'),
  pulse: require('../../assets/sounds/pulse.wav'),
};

let activePreviewPlayer: AudioPlayer | null = null;
let previewCleanupTimer: ReturnType<typeof setTimeout> | null = null;
let audioModeConfigured = false;

function ensurePoliteAudioMode(): void {
  if (Platform.OS === 'web' || audioModeConfigured) return;
  audioModeConfigured = true;
  setAudioModeAsync({
    playsInSilentMode: false,
    interruptionMode: 'mixWithOthers',
    shouldPlayInBackground: false,
  }).catch(() => {});
}

function playSoundAsset(soundId: NotificationSoundId, volume: number): void {
  if (Platform.OS === 'web') return;
  const asset = SOUND_ASSETS[soundId];
  if (!asset) return;

  try {
    ensurePoliteAudioMode();
    if (previewCleanupTimer) {
      clearTimeout(previewCleanupTimer);
      previewCleanupTimer = null;
    }
    if (activePreviewPlayer) {
      try {
        activePreviewPlayer.pause();
        activePreviewPlayer.remove();
      } catch {
        // ignore cleanup error
      }
      activePreviewPlayer = null;
    }

    const player = createAudioPlayer(asset);
    player.volume = volume;
    activePreviewPlayer = player;
    player.play();

    previewCleanupTimer = setTimeout(() => {
      if (activePreviewPlayer === player) {
        try {
          player.remove();
        } catch {
          // ignore
        }
        activePreviewPlayer = null;
      }
    }, 2200);
  } catch {
    // ignore preview playback errors on unsupported devices
  }
}

/** Plays the selected notification sound (used when tapping "Test Gönder"). */
export function playNotificationSoundPreview(soundId: NotificationSoundId): void {
  playSoundAsset(soundId, 0.78);
}

/** Gentle crystal chime played when completing a habit/routine or marking a recurring payment paid. */
export function playCompletionChime(): void {
  playSoundAsset('crystal', 0.42);
}

let handlerConfigured = false;

export function configureForegroundNotificationHandler(): void {
  if (Platform.OS === 'web' || handlerConfigured) return;
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

function truncateCell(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1))}…`;
}

function padRight(text: string, width: number): string {
  if (text.length >= width) return text;
  return text + ' '.repeat(width - text.length);
}

/**
 * Builds a compact-when-collapsed, cleanly expandable notification payload:
 * - Shows ONLY uncompleted habits & ONLY unpaid due recurring payments for today.
 * - When both exist: splits the expanded view down the middle (Left: Alışkanlıklar │ Right: Ödemeler).
 * - When NO unpaid payments are due today: omits the payment column and shows full-width habits only.
 */
export function buildReminderNotificationPayload(
  state: AppPersistedState,
  reminderLabel: string
): { title: string; body: string } {
  const today = getTodayDate();
  const todayKey = toDateKey(today);
  const monthKey = toMonthKey(today.getFullYear(), today.getMonth());

  const { todoHabits } = getHabitsForDate(todayKey, state.habits, state.completions);
  const unpaidPayments = state.recurringPayments.filter(
    (r) =>
      isRecurringDueOnDate(r, today) &&
      !isRecurringPaidForPeriod(r, monthKey, todayKey)
  );

  const label = reminderLabel.trim() || 'Hatırlatıcı';
  const habitCount = todoHabits.length;
  const payCount = unpaidPayments.length;

  // Case 1: Both uncompleted habits & unpaid payments due today -> 2-column split (Left: Habits │ Right: Payments)
  if (habitCount > 0 && payCount > 0) {
    const title = `${label} · ${habitCount} alışkanlık · ${payCount} ödeme`;
    const leftColWidth = 17;
    const maxRows = Math.min(5, Math.max(habitCount, payCount));
    const lines: string[] = [
      `${padRight('Alışkanlık', leftColWidth)} │ Ödeme`,
    ];

    for (let i = 0; i < maxRows; i += 1) {
      const h = todoHabits[i];
      const p = unpaidPayments[i];
      const leftText = h ? `• ${truncateCell(h.title, leftColWidth - 2)}` : '';
      const rightText = p
        ? `• ${truncateCell(p.title, 12)} (${formatCurrency(p.amount, state.currency)})`
        : '';
      lines.push(`${padRight(leftText, leftColWidth)} │ ${rightText}`.trimEnd());
    }

    const extraH = habitCount > maxRows ? habitCount - maxRows : 0;
    const extraP = payCount > maxRows ? payCount - maxRows : 0;
    if (extraH > 0 || extraP > 0) {
      const leftExtra = extraH > 0 ? `+${extraH} daha` : '';
      const rightExtra = extraP > 0 ? `+${extraP} daha` : '';
      lines.push(`${padRight(leftExtra, leftColWidth)} │ ${rightExtra}`.trimEnd());
    }

    return { title, body: lines.join('\n') };
  }

  // Case 2: Only uncompleted habits (no unpaid payments today) -> full-width habits only!
  if (habitCount > 0) {
    const title = `${label} · ${habitCount} bekleyen alışkanlık`;
    const maxRows = 6;
    const lines = todoHabits
      .slice(0, maxRows)
      .map((h) => `• ${truncateCell(h.title, 34)}`);
    if (habitCount > maxRows) {
      lines.push(`+${habitCount - maxRows} alışkanlık daha`);
    }
    return { title, body: lines.join('\n') };
  }

  // Case 3: All habits done, only unpaid payments remaining today
  if (payCount > 0) {
    const title = `${label} · ${payCount} bekleyen ödeme`;
    const maxRows = 5;
    const lines = unpaidPayments
      .slice(0, maxRows)
      .map(
        (p) =>
          `• ${truncateCell(p.title, 22)} (${formatCurrency(p.amount, state.currency)})`
      );
    if (payCount > maxRows) {
      lines.push(`+${payCount - maxRows} ödeme daha`);
    }
    return { title, body: lines.join('\n') };
  }

  // Case 4: Everything completed today
  return {
    title: `${label} · Bugün tamamlandı`,
    body: 'Harika! Bugünün bekleyen alışkanlığı ve ödemesi kalmadı.',
  };
}

async function ensureSoundChannel(soundId?: NotificationSoundId): Promise<{
  channelId: string;
  soundFile: string | null;
}> {
  const opt = getNotificationSoundOption(soundId);
  if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync(opt.channelId, {
        name: `MeTracker Hatırlatıcı (${opt.label})`,
        importance: AndroidImportance.HIGH,
        sound: opt.file ?? 'default',
        vibrationPattern: [0, 180, 120, 180],
        lightColor: '#0B63E5',
      });
      return { channelId: opt.channelId, soundFile: opt.file };
    } catch {
      // Fallback for Expo Go where custom res/raw/*.wav files are not bundled in the host APK
      try {
        await Notifications.setNotificationChannelAsync('metracker_rem_default', {
          name: 'MeTracker Hatırlatıcı',
          importance: AndroidImportance.HIGH,
          sound: 'default',
          vibrationPattern: [0, 180, 120, 180],
          lightColor: '#0B63E5',
        });
      } catch {
        // ignore
      }
      return { channelId: 'metracker_rem_default', soundFile: null };
    }
  }
  return { channelId: opt.channelId, soundFile: opt.file };
}

export type PermissionResult = 'granted' | 'denied' | 'blocked';

export async function ensureNotificationPermissions(
  soundId?: NotificationSoundId
): Promise<PermissionResult> {
  if (Platform.OS === 'web') return 'denied';
  try {
    // CRITICAL Android 13+ (API 33+) requirement:
    // At least one NotificationChannel MUST be created BEFORE calling requestPermissionsAsync(),
    // otherwise Android silently returns denied without showing the system permission dialog!
    await ensureSoundChannel(soundId);

    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return 'granted';
    if (!current.canAskAgain) return 'blocked';

    const asked = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: true },
    });
    if (asked.granted) return 'granted';
    return asked.canAskAgain ? 'denied' : 'blocked';
  } catch {
    return 'denied';
  }
}

/**
 * Syncs all enabled reminders to native OS daily scheduled notifications with the selected sound
 * and up-to-date uncompleted habit/payment summary.
 */
export async function syncScheduledReminders(
  state: AppPersistedState
): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  configureForegroundNotificationHandler();

  const enabledReminders = state.reminders.filter((r) => r.enabled);
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (enabledReminders.length === 0) return true;

    const { channelId, soundFile } = await ensureSoundChannel(state.notificationSound);
    const perm = await ensureNotificationPermissions(state.notificationSound);
    if (perm !== 'granted') return false;

    for (const rem of enabledReminders) {
      const [hStr, mStr] = rem.time.split(':');
      const hour = Math.min(23, Math.max(0, Number(hStr) || 9));
      const minute = Math.min(59, Math.max(0, Number(mStr) || 0));
      const { title, body } = buildReminderNotificationPayload(state, rem.label);

      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          sound: soundFile ?? 'default',
          data: { reminderId: rem.id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
          ...(Platform.OS === 'android' ? { channelId } : {}),
        },
      });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Fires an immediate test notification with the user's selected sound and current 2-column content
 * so they can preview both the custom sound and the expandable panel right away.
 */
export async function sendTestReminderNotification(
  state: AppPersistedState
): Promise<{ ok: boolean; permission: PermissionResult }> {
  if (Platform.OS === 'web') return { ok: false, permission: 'denied' };
  configureForegroundNotificationHandler();

  const { channelId, soundFile } = await ensureSoundChannel(state.notificationSound);
  const permission = await ensureNotificationPermissions(state.notificationSound);
  if (permission !== 'granted') {
    return { ok: false, permission };
  }

  try {
    const { title, body } = buildReminderNotificationPayload(state, 'MeTracker');

    // Play the chosen custom sound preview on Test press (works in both Expo Go & APK)
    playNotificationSoundPreview(state.notificationSound ?? 'crystal');

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: soundFile ?? 'default',
        data: { test: true },
      },
      trigger:
        Platform.OS === 'android'
          ? { channelId }
          : null,
    });
    return { ok: true, permission: 'granted' };
  } catch {
    return { ok: false, permission: 'granted' };
  }
}
