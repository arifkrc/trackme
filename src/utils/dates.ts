import { type CurrencyCode, getCurrencyOption } from '@/types/app';

export const MONTHS_TR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
] as const;

export const MONTHS_SHORT_TR = [
  'OCA',
  'ŞUB',
  'MAR',
  'NİS',
  'MAY',
  'HAZ',
  'TEM',
  'AĞU',
  'EYL',
  'EKİ',
  'KAS',
  'ARA',
] as const;

export const DAYS_SHORT_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'] as const;

export const DAYS_FULL_TR = [
  'Pazar',
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
] as const;

export const WEEKDAYS_CAL_TR = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const;

export function getTodayDate(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toMonthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(date: Date, offset: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
}

export function diffDays(a: Date, b: Date): number {
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcA - utcB) / 86400000);
}

/** Allow digits, dot, and comma while typing a money value. */
export function sanitizeMoneyInput(raw: string): string {
  return raw.replace(/[^0-9.,]/g, '');
}

/**
 * Turkish & international smart money parser:
 * - "6824,12" / "6824.14" -> 6824.12 / 6824.14 (kuruş preserved!)
 * - "6.824,12" / "6,824.14" -> 6824.12 / 6824.14 (thousands + decimal)
 * - "6.824" / "15.000" / "1.250.000" -> 6824 / 15000 / 1250000 (thousands separator)
 * - "0,75" / "0.500" -> 0.75 / 0.5
 */
export function parseMoneyInput(raw: string): number {
  if (!raw || typeof raw !== 'string') return 0;
  const cleaned = raw.replace(/[^0-9.,]/g, '');
  if (!cleaned) return 0;

  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');
  let val = 0;

  if (hasDot && hasComma) {
    const lastDot = cleaned.lastIndexOf('.');
    const lastComma = cleaned.lastIndexOf(',');
    const decIdx = Math.max(lastDot, lastComma);
    const intStr = cleaned.slice(0, decIdx).replace(/[.,]/g, '');
    const fracStr = cleaned.slice(decIdx + 1).replace(/[.,]/g, '');
    val = Number(`${intStr || '0'}.${fracStr}`);
  } else if (hasDot || hasComma) {
    const sep = hasComma ? ',' : '.';
    const parts = cleaned.split(sep);
    if (parts.length > 2) {
      const allTailThree = parts.slice(1).every((p) => p.length === 3);
      if (allTailThree) {
        val = Number(parts.join(''));
      } else {
        const intStr = parts.slice(0, -1).join('');
        const fracStr = parts[parts.length - 1];
        val = Number(`${intStr || '0'}.${fracStr}`);
      }
    } else {
      const [intPart, fracPart] = parts;
      const isThousands =
        fracPart.length === 3 &&
        intPart.length >= 1 &&
        intPart.length <= 3 &&
        !/^0+$/.test(intPart);
      if (isThousands) {
        val = Number(`${intPart}${fracPart}`);
      } else {
        val = Number(`${intPart || '0'}.${fracPart}`);
      }
    }
  } else {
    val = Number(cleaned);
  }

const MAX_SAFE_MONEY = 999_999_999_999.99;

  if (!Number.isFinite(val) || val < 0) return 0;
  const clamped = Math.min(val, MAX_SAFE_MONEY);
  return Math.round(clamped * 100) / 100;
}

/** Formats a stored numeric amount for editing inside a TextInput (uses Turkish comma for kuruş). */
export function formatMoneyEditable(value: number): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  const totalCents = Math.round(num * 100);
  if (totalCents === 0) return '';
  if (totalCents % 100 === 0) return String(Math.round(totalCents / 100));
  return (totalCents / 100).toFixed(2).replace('.', ',');
}

export function formatCurrency(value: number, currency: CurrencyCode = 'TRY'): string {
  const raw = Number(value);
  const num = Number.isFinite(raw) ? raw : 0;
  const totalCents = Math.round(num * 100);
  const sign = totalCents < 0 ? '-' : '';
  const absCents = Math.abs(totalCents);
  const whole = Math.floor(absCents / 100);
  const cents = absCents % 100;
  const wholeFormatted = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const absFormatted =
    cents === 0 ? wholeFormatted : `${wholeFormatted},${String(cents).padStart(2, '0')}`;
  const opt = getCurrencyOption(currency);
  // Use suffix for 3-letter ISO labels (AED, SAR, CHF) and prefix for compact symbols (₺, $, €, £, E£)
  if (opt.symbol.length >= 3) {
    return `${sign}${absFormatted} ${opt.symbol}`;
  }
  return `${sign}${opt.symbol}${absFormatted}`;
}

export function formatCurrencyTRY(value: number): string {
  return formatCurrency(value, 'TRY');
}

export function formatDayMonthTR(date: Date): string {
  return `${date.getDate()} ${MONTHS_TR[date.getMonth()]}`;
}

/** ISO 8601 week number of the year (Monday-based, 1..53). */
export function getWeekOfYear(date: Date): number {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}
