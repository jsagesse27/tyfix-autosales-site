import { NextResponse } from 'next/server';
import { encryptPayload } from '@/lib/encryption';
import { cookies } from 'next/headers';
import { requireAdmin } from '@/lib/auth-guard';

export async function POST(req: Request) {
  try {
    // Only an authenticated admin can vault a session. Without this the route
    // encrypts and stores whatever anyone hands it.
    const user = await requireAdmin();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { sessionData } = await req.json();

    if (!sessionData) {
      return NextResponse.json({ error: 'No session data provided' }, { status: 400 });
    }

    // Encrypt the raw session JSON using AES-256
    const encrypted = encryptPayload(JSON.stringify(sessionData));

    // Store the encrypted payload in a secure HTTP-Only cookie
    const cookieStore = await cookies();
    cookieStore.set('_secure_admin_vault', encrypted, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60, // 7 days vault life
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('[Vault Error]:', err);
    return NextResponse.json({ error: 'Failed to vault session' }, { status: 500 });
  }
}
