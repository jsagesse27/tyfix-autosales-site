import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';

/**
 * Derives a consistent 32-byte key from the service role key 
 * to ensure we always have exactly 32 bytes for AES-256.
 */
function getDerivedKey(): Buffer {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) {
    throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY for encryption');
  }
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptPayload(text: string): string {
  const iv = crypto.randomBytes(16);
  const key = getDerivedKey();
  
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  const authTag = cipher.getAuthTag();
  
  // Format: iv:authTag:encrypted
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

// ============================================================
// Admin lock-screen PIN
// ============================================================

/**
 * Hash a PIN for storage in site_settings.admin_pin_hash.
 *
 * The PIN used to be stored in plain text on a table the public could read.
 * Format is `salt:hash`, both hex. scrypt is deliberately slow, which is what
 * makes a 4-digit PIN worth anything at all against offline guessing.
 */
export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(pin, salt, 32);
  return `${salt.toString('hex')}:${derived.toString('hex')}`;
}

/** Constant-time PIN check against a stored `salt:hash` value. */
export function verifyPin(pin: string, stored: string | null | undefined): boolean {
  if (!stored) return false;

  const parts = stored.split(':');
  if (parts.length !== 2) return false;

  const [saltHex, hashHex] = parts;
  try {
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    const derived = crypto.scryptSync(pin, salt, expected.length);
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function decryptPayload(encryptedText: string): string {
  const parts = encryptedText.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format');
  }
  
  const [ivHex, authTagHex, encryptedHash] = parts;
  
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const key = getDerivedKey();
  
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  
  let decrypted = decipher.update(encryptedHash, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
}
