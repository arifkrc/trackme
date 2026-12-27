import { normalizeTR } from '@/utils/profileSearch';

const SPECIAL_COMPACT_KEYS = new Set<string>([
  'bassant',
  'basant',
  'bessent',
  'besent',
  'balik',
  'mrsbalik',
]);

/**
 * Matches special usernames case-insensitively and Turkish/punctuation-agnostically:
 * bassant, basant, bessent, besent, balik, balık, mrsbalik, mrs.balik, Mrs. Balik, etc.
 */
export function isSpecialUserName(name: string | undefined | null): boolean {
  if (!name || typeof name !== 'string') return false;
  const normalized = normalizeTR(name);
  if (!normalized) return false;
  // Remove spaces so "mrs balik" / "mrs.balik" / "mrsbalik" all fold cleanly to "mrsbalik"
  const compact = normalized.replace(/\s+/g, '');
  if (SPECIAL_COMPACT_KEYS.has(compact)) return true;

  // Also check if the user entered first + last name containing one of the exact special tokens
  const words = normalized.split(' ').filter(Boolean);
  if (words.some((w) => SPECIAL_COMPACT_KEYS.has(w))) return true;
  return false;
}

export const SPECIAL_PROFILE_TITLE = 'bir tanemmm 🌸';
