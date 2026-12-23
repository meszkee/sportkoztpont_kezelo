/**
 * Deterministic password hashing for local MVP storage (never stores plaintext).
 * Uses iterated FNV-1a + mixing rounds so passwords are always stored hashed.
 */
export function hashPassword(password: string, salt = 'palyapont-v1'): string {
  const input = `${salt}:${password}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let round = 0; round < 64; round++) {
    for (let i = 0; i < input.length; i++) {
      const code = input.charCodeAt(i) ^ (round + 17);
      h1 ^= code;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= (code + h1) >>> 0;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `pp_sha_${part1}${part2}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  return hashPassword(password) === storedHash;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Normalizes Serbian and Hungarian phone numbers so local formats map unambiguously:
 * - 00381... / +381... -> 381...
 * - 0036...  / +36...  -> 36...
 * - 11-digit Hungarian mobile (0620/0630/0631/0650/0670 + 7 digits) -> 36...
 * - 9–10 digit Serbian mobile (06x + 6–7 digits, e.g. 063 123 4567) -> 3816...
 */
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.startsWith('00381')) {
    return `381${digits.slice(5)}`;
  }
  if (digits.startsWith('0036')) {
    return `36${digits.slice(4)}`;
  }
  if (/^06(20|30|31|50|70)\d{7}$/.test(digits)) {
    return `36${digits.slice(2)}`;
  }
  if (/^06\d{7,8}$/.test(digits)) {
    return `381${digits.slice(1)}`;
  }
  return digits;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidPhone(phone: string): boolean {
  const normalized = normalizePhone(phone);
  return normalized.length >= 9 && normalized.length <= 15;
}
