import type {
  AppPersistedState,
  NotificationSoundId,
  ReminderTarget,
} from '@/types/app';

/**
 * Web/PWA lightweight stub for notifications:
 * Excludes native expo-audio, expo-notifications, and 258KB of .wav files from the Web bundle
 * so the PWA stays minimal in RAM, storage, and CPU with zero idle background work.
 */

export const ACTION_PREFIX_HABIT = 'toggle_habit:';
export const ACTION_PREFIX_PAYMENT = 'toggle_payment:';

export type PermissionResult = 'granted' | 'denied' | 'blocked';

export interface InteractiveNotificationPayload {
  title: string;
  body: string;
  categoryId: string;
  actions: unknown[];
}

export function playNotificationSoundPreview(_soundId: NotificationSoundId): void {
  // Native-only sound previews
}

export function playCompletionChime(): void {
  // Native-only completion chime
}

export function configureForegroundNotificationHandler(): void {
  // Native-only notification handler
}

export function buildInteractiveNotificationPayload(
  _state: AppPersistedState,
  _target: ReminderTarget,
  _reminderLabel?: string
): InteractiveNotificationPayload {
  return {
    title: '',
    body: '',
    categoryId: '',
    actions: [],
  };
}

export async function ensureNotificationPermissions(
  _soundId?: NotificationSoundId
): Promise<PermissionResult> {
  return 'denied';
}

export async function syncScheduledReminders(
  _state: AppPersistedState
): Promise<boolean> {
  return false;
}

export async function updateInteractiveNotificationInPlace(
  _notificationId: string,
  _target: ReminderTarget,
  _state: AppPersistedState,
  _label?: string
): Promise<void> {
  // Native-only
}

export async function sendTestReminderNotification(
  _state: AppPersistedState,
  _target: ReminderTarget = 'habits'
): Promise<{ ok: boolean; permission: PermissionResult }> {
  return { ok: false, permission: 'denied' };
}
