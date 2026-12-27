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
  type ReminderTarget,
} from '@/types/app';
import { formatCurrency, getTodayDate, toDateKey, toMonthKey } from '@/utils/dates';
import { getHabitsForDate } from '@/utils/habitVisibility';
import {
  isRecurringDueOnDate,
  isRecurringIncome,
  isRecurringPaidForPeriod,
} from '@/utils/recurring';

const SOUND_ASSETS: Partial<Record<NotificationSoundId, number>> = {
  crystal: require('../../assets/sounds/crystal.wav'),
  droplet: require('../../assets/sounds/droplet.wav'),
  zen: require('../../assets/sounds/zen.wav'),
  pulse: require('../../assets/sounds/pulse.wav'),
};

const SILENT_UPDATE_CHANNEL_ID = 'metracker_silent_update_v2';
const LEGACY_CHANNEL_IDS = [
  'metracker_rem_crystal',
  'metracker_rem_droplet',
  'metracker_rem_zen',
  'metracker_rem_pulse',
  'metracker_rem_default',
  'metracker_silent_update',
];
const HABIT_CATEGORY_ID = 'metracker_cat_habits';
const PAYMENT_CATEGORY_ID = 'metracker_cat_payments';
let legacyChannelsCleaned = false;

export const ACTION_PREFIX_HABIT = 'toggle_habit:';
export const ACTION_PREFIX_PAYMENT = 'toggle_payment:';

let activePreviewPlayer: AudioPlayer | null = null;
let previewCleanupTimer: ReturnType<typeof setTimeout> | null = null;
let audioModeConfigured = false;
let handlerConfigured = false;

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

/** Plays the selected notification sound preview when tapping a sound chip in Profile. */
export function playNotificationSoundPreview(soundId: NotificationSoundId): void {
  playSoundAsset(soundId, 0.78);
}

/** Gentle crystal chime played when completing a habit/routine or marking a recurring payment paid. */
export function playCompletionChime(): void {
  playSoundAsset('crystal', 0.42);
}

export function configureForegroundNotificationHandler(): void {
  if (Platform.OS === 'web' || handlerConfigured) return;
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const isSilentUpdate = Boolean(notification.request.content.data?.liveUpdated);
      return {
        shouldShowBanner: !isSilentUpdate,
        shouldShowList: true,
        shouldPlaySound: !isSilentUpdate,
        shouldSetBadge: false,
      };
    },
  });
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1))}…`;
}

/** Renders crisp Unicode strikethrough inside native Android/iOS notification text. */
function strikeText(text: string): string {
  return Array.from(text)
    .map((ch) => (ch === ' ' ? ' ' : `${ch}\u0336`))
    .join('');
}

function buildProgressBar(done: number, total: number): string {
  if (total <= 0) return '▱▱▱▱▱  %0';
  const pct = Math.min(100, Math.round((done / total) * 100));
  const filled = Math.round((done / total) * 5);
  return `${'▰'.repeat(filled)}${'▱'.repeat(5 - filled)}  %${pct}`;
}

export interface InteractiveNotificationPayload {
  title: string;
  body: string;
  categoryId: string;
  actions: Notifications.NotificationAction[];
}

/**
 * Builds a rich, interactive notification for EITHER 'habits' (Rutinler) OR 'payments' (Ödemeler):
 * - Visual progress bar (▰▰▱▱▱ %40)
 * - Completed items stay visible with ✓ + strikethrough so users can review & undo right in the shade
 * - Up to 3 interactive action buttons (`✓ Item` to complete, `↩ Item` to undo) with opensAppToForeground: false
 */
export function buildInteractiveNotificationPayload(
  state: AppPersistedState,
  target: ReminderTarget,
  reminderLabel?: string
): InteractiveNotificationPayload {
  const today = getTodayDate();
  const todayKey = toDateKey(today);
  const monthKey = toMonthKey(today.getFullYear(), today.getMonth());

  if (target === 'payments') {
    const dueToday = state.recurringPayments.filter((r) =>
      isRecurringDueOnDate(r, today)
    );
    const unpaid = dueToday.filter(
      (r) => !isRecurringPaidForPeriod(r, monthKey, todayKey)
    );
    const paid = dueToday.filter((r) =>
      isRecurringPaidForPeriod(r, monthKey, todayKey)
    );
    const total = dueToday.length;

    if (total === 0) {
      return {
        title: `✨ ${reminderLabel?.trim() || 'Cüzdan'} · Bugün planlı işlem yok`,
        body: 'Bugün için vadesi gelen düzenli ödeme veya gelir bulunmuyor.',
        categoryId: PAYMENT_CATEGORY_ID,
        actions: [],
      };
    }

    const hasIncome = dueToday.some((r) => isRecurringIncome(r));
    const hasExpense = dueToday.some((r) => !isRecurringIncome(r));
    const itemWord =
      hasIncome && !hasExpense ? 'gelirin' : hasIncome ? 'işlemin' : 'ödemen';
    const doneWord =
      hasIncome && !hasExpense ? 'alındı' : hasIncome ? 'tamamlandı' : 'ödendi';

    const title =
      unpaid.length === 0
        ? `✨ Bugünün tüm işlemleri tamam (${paid.length}/${total})`
        : paid.length === 0
        ? `✨ Bugün seni bekleyen ${unpaid.length} ${itemWord} var`
        : `✨ Cüzdan · ${paid.length}/${total} ${doneWord}`;

    const ordered = [...unpaid, ...paid];
    const lines: string[] = [buildProgressBar(paid.length, total)];
    for (const rec of ordered.slice(0, 6)) {
      const isPaid = isRecurringPaidForPeriod(rec, monthKey, todayKey);
      const isInc = isRecurringIncome(rec);
      const amt = `${isInc ? '+' : ''}${formatCurrency(rec.amount, state.currency)}`;
      const name = truncateText(rec.title, 22);
      lines.push(isPaid ? `☑ ${strikeText(name)} · ${amt}` : `☐ ${name} · ${amt}`);
    }
    if (ordered.length > 6) {
      lines.push(`+${ordered.length - 6} işlem daha`);
    }

    // Up to 3 interactive action buttons (matching ☐ / ☑ checkboxes)
    const actionItems = ordered.slice(0, 3);
    const actions: Notifications.NotificationAction[] = actionItems.map((rec) => {
      const isPaid = isRecurringPaidForPeriod(rec, monthKey, todayKey);
      return {
        identifier: `${ACTION_PREFIX_PAYMENT}${rec.id}`,
        buttonTitle: `${isPaid ? '☑' : '☐'} ${truncateText(rec.title, 12)}`,
        options: { opensAppToForeground: false },
      };
    });

    return {
      title,
      body: lines.join('\n'),
      categoryId: PAYMENT_CATEGORY_ID,
      actions,
    };
  }

  // Default: target === 'habits' (Rutinler & Alışkanlıklar)
  const { todoHabits, doneHabits } = getHabitsForDate(
    todayKey,
    state.habits,
    state.completions
  );
  const total = todoHabits.length + doneHabits.length;

  if (total === 0) {
    return {
      title: '✨ Kendine zaman ayırmayı unutmuyor musun?',
      body: 'Henüz bugün için tanımlı bir rutinin yok. + butonuyla ilk halkayı ekleyebilirsin.',
      categoryId: HABIT_CATEGORY_ID,
      actions: [],
    };
  }

  const title =
    todoHabits.length === 0
      ? `✨ Harikasın! Tüm rutinler tamamlandı (${doneHabits.length}/${total})`
      : doneHabits.length === 0
      ? '✨ Kendine zaman ayırmayı unutmuyor musun?'
      : `✨ Rutinlerin · ${doneHabits.length}/${total} tamamlandı`;

  const ordered = [...todoHabits, ...doneHabits];
  const lines: string[] = [buildProgressBar(doneHabits.length, total)];
  for (const h of ordered.slice(0, 6)) {
    const isDone = doneHabits.some((d) => d.id === h.id);
    const name = truncateText(h.title, 28);
    lines.push(isDone ? `☑ ${strikeText(name)}` : `☐ ${name}`);
  }
  if (ordered.length > 6) {
    lines.push(`+${ordered.length - 6} rutin daha`);
  }

  // Up to 3 interactive action buttons (matching ☐ / ☑ checkboxes)
  const actionItems = ordered.slice(0, 3);
  const actions: Notifications.NotificationAction[] = actionItems.map((h) => {
    const isDone = doneHabits.some((d) => d.id === h.id);
    return {
      identifier: `${ACTION_PREFIX_HABIT}${h.id}`,
      buttonTitle: `${isDone ? '☑' : '☐'} ${truncateText(h.title, 12)}`,
      options: { opensAppToForeground: false },
    };
  });

  return {
    title,
    body: lines.join('\n'),
    categoryId: HABIT_CATEGORY_ID,
    actions,
  };
}

async function cleanupLegacyChannels(): Promise<void> {
  if (Platform.OS !== 'android' || legacyChannelsCleaned) return;
  legacyChannelsCleaned = true;
  for (const oldId of LEGACY_CHANNEL_IDS) {
    try {
      await Notifications.deleteNotificationChannelAsync(oldId);
    } catch {
      // ignore if channel doesn't exist
    }
  }
}

async function ensureSoundChannel(soundId?: NotificationSoundId): Promise<{
  channelId: string;
  soundFile: string | null;
}> {
  const opt = getNotificationSoundOption(soundId);
  if (Platform.OS === 'android') {
    await cleanupLegacyChannels();
    try {
      await Notifications.setNotificationChannelAsync(opt.channelId, {
        name: `MeTracker Hatırlatıcı (${opt.label})`,
        importance: AndroidImportance.HIGH,
        sound: opt.file ?? 'default',
        enableVibrate: true,
        vibrationPattern: [0, 180, 120, 180],
        lightColor: '#0B63E5',
      });
      return { channelId: opt.channelId, soundFile: opt.file };
    } catch {
      try {
        await Notifications.setNotificationChannelAsync('metracker_rem_default_v2', {
          name: 'MeTracker Hatırlatıcı',
          importance: AndroidImportance.HIGH,
          sound: 'default',
          enableVibrate: true,
          vibrationPattern: [0, 180, 120, 180],
          lightColor: '#0B63E5',
        });
      } catch {
        // ignore
      }
      return { channelId: 'metracker_rem_default_v2', soundFile: null };
    }
  }
  return { channelId: opt.channelId, soundFile: opt.file };
}

async function ensureSilentUpdateChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await cleanupLegacyChannels();
  try {
    await Notifications.setNotificationChannelAsync(SILENT_UPDATE_CHANNEL_ID, {
      name: 'MeTracker Sessiz Liste Güncelleme',
      importance: AndroidImportance.LOW,
      sound: null,
      enableVibrate: false,
      lightColor: '#0B63E5',
    });
  } catch {
    // ignore
  }
}

async function registerCategoryActions(
  categoryId: string,
  actions: Notifications.NotificationAction[]
): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.setNotificationCategoryAsync(categoryId, actions);
  } catch {
    // ignore on unsupported environments
  }
}

export type PermissionResult = 'granted' | 'denied' | 'blocked';

export async function ensureNotificationPermissions(
  soundId?: NotificationSoundId
): Promise<PermissionResult> {
  if (Platform.OS === 'web') return 'denied';
  try {
    // Android 13+: create channel BEFORE requesting permission so the OS dialog appears cleanly
    await ensureSoundChannel(soundId);
    await ensureSilentUpdateChannel();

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
 * Syncs all enabled reminders (Rutinler & Ödemeler separately) to native OS daily scheduled notifications
 * with interactive check/undo action buttons and the selected custom sound.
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

    const habitSound = state.notificationSound;
    const paymentSound = state.paymentNotificationSound ?? state.notificationSound;
    const habitChannel = await ensureSoundChannel(habitSound);
    const paymentChannel = await ensureSoundChannel(paymentSound);
    await ensureSilentUpdateChannel();
    const perm = await ensureNotificationPermissions(habitSound);
    if (perm !== 'granted') return false;

    const habitsPayload = buildInteractiveNotificationPayload(state, 'habits');
    const paymentsPayload = buildInteractiveNotificationPayload(state, 'payments');
    await registerCategoryActions(HABIT_CATEGORY_ID, habitsPayload.actions);
    await registerCategoryActions(PAYMENT_CATEGORY_ID, paymentsPayload.actions);

    for (const rem of enabledReminders) {
      const target: ReminderTarget = rem.target === 'payments' ? 'payments' : 'habits';
      const targetChannel = target === 'payments' ? paymentChannel : habitChannel;
      const payload = buildInteractiveNotificationPayload(state, target, rem.label);
      const [hStr, mStr] = rem.time.split(':');
      const parsedH = hStr !== undefined && hStr.trim() !== '' ? Number(hStr) : NaN;
      const parsedM = mStr !== undefined && mStr.trim() !== '' ? Number(mStr) : NaN;
      const hour = Number.isFinite(parsedH) ? Math.min(23, Math.max(0, Math.floor(parsedH))) : 9;
      const minute = Number.isFinite(parsedM) ? Math.min(59, Math.max(0, Math.floor(parsedM))) : 0;

      await Notifications.scheduleNotificationAsync({
        identifier: `rem_${rem.id}`,
        content: {
          title: payload.title,
          body: payload.body,
          sound: targetChannel.soundFile ?? 'default',
          autoDismiss: false,
          categoryIdentifier: payload.categoryId,
          data: { reminderId: rem.id, target, label: rem.label },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
          ...(Platform.OS === 'android' ? { channelId: targetChannel.channelId } : {}),
        },
      });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Silently updates an existing notification IN-PLACE (same identifier, autoDismiss: false, no sound/buzz)
 * after the user taps a ✓ / ↩ action button right in the notification shade!
 * The notification stays visible until the user swipes it away or clears it.
 */
export async function updateInteractiveNotificationInPlace(
  notificationId: string,
  target: ReminderTarget,
  state: AppPersistedState,
  label?: string
): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await ensureSilentUpdateChannel();
    const payload = buildInteractiveNotificationPayload(state, target, label);
    await registerCategoryActions(payload.categoryId, payload.actions);

    await Notifications.scheduleNotificationAsync({
      identifier: notificationId,
      content: {
        title: payload.title,
        body: payload.body,
        sound: false,
        autoDismiss: false,
        categoryIdentifier: payload.categoryId,
        data: { target, label, liveUpdated: true },
      },
      trigger:
        Platform.OS === 'android'
          ? { channelId: SILENT_UPDATE_CHANNEL_ID }
          : null,
    });
  } catch {
    // ignore silent update failure
  }
}

/**
 * Fires an immediate interactive test notification for either 'habits' (Rutin) or 'payments' (Ödeme)
 * so the user can test ✓ check / ↩ undo right inside the notification shade!
 */
export async function sendTestReminderNotification(
  state: AppPersistedState,
  target: ReminderTarget = 'habits'
): Promise<{ ok: boolean; permission: PermissionResult }> {
  if (Platform.OS === 'web') return { ok: false, permission: 'denied' };
  configureForegroundNotificationHandler();

  const selectedSoundId =
    target === 'payments'
      ? state.paymentNotificationSound ?? state.notificationSound
      : state.notificationSound;
  const { channelId, soundFile } = await ensureSoundChannel(selectedSoundId);
  await ensureSilentUpdateChannel();
  const permission = await ensureNotificationPermissions(selectedSoundId);
  if (permission !== 'granted') {
    return { ok: false, permission };
  }

  try {
    const payload = buildInteractiveNotificationPayload(
      state,
      target,
      target === 'payments' ? 'Ödemeler' : 'Rutinler'
    );
    await registerCategoryActions(payload.categoryId, payload.actions);

    await Notifications.scheduleNotificationAsync({
      identifier: `live_${target}`,
      content: {
        title: payload.title,
        body: payload.body,
        sound: soundFile ?? 'default',
        autoDismiss: false,
        categoryIdentifier: payload.categoryId,
        data: { test: true, target },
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
