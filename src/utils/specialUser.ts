import { normalizeTR } from '@/utils/profileSearch';

// Salted 64-bit hashes so special welcome names stay private even in a public repository
const SPECIAL_NAME_HASHES = new Set<string>([
  '46a79d1a1b59ff01',
  '26b87f0f0377717c',
  '8ca619ca9109f691',
  'd08fc7cfe5914654',
  'd55d55457177f8be',
  'f09f63bf05101fa0',
]);

function hashToken64(token: string): string {
  const s1 = `mt_k1::${token}::v1`;
  const s2 = `mt_k2::${token.split('').reverse().join('')}::v1`;
  let h1 = 0x811c9dc5;
  for (let i = 0; i < s1.length; i += 1) {
    h1 ^= s1.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193) >>> 0;
  }
  let h2 = 0x811c9dc5;
  for (let i = 0; i < s2.length; i += 1) {
    h2 ^= s2.charCodeAt(i);
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

/**
 * Matches special usernames case-insensitively and Turkish/punctuation-agnostically
 * without storing any plaintext names in source code.
 */
export function isSpecialUserName(name: string | undefined | null): boolean {
  if (!name || typeof name !== 'string') return false;
  const normalized = normalizeTR(name);
  if (!normalized) return false;
  const compact = normalized.replace(/\s+/g, '');
  if (SPECIAL_NAME_HASHES.has(hashToken64(compact))) return true;

  const words = normalized.split(' ').filter(Boolean);
  if (words.some((w) => SPECIAL_NAME_HASHES.has(hashToken64(w)))) return true;
  return false;
}

export const SPECIAL_PROFILE_TITLE = 'bir tanemmm 🌸';
