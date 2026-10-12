import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isRateLimited, getClientIp } from '@/lib/rate-limiter';
import { MAX_TRADE_IN_PHOTOS, TRADE_IN_PHOTO_BUCKET, photoPath } from '@/lib/trade-in-photos';

// Issues signed upload tokens for trade-in photos.
//
// The browser asks for a count and nothing else: the folder (a fresh UUID)
// and the file names are chosen here, so a visitor can never write anywhere
// but a new, empty folder. What a token holder can upload is bounded by the
// bucket itself (private, image/jpeg only, 1 MB per file). The photos reach
// a lead only when /api/trade-in lists this folder at submit time.

export async function POST(request: Request) {
  try {
    const ip = await getClientIp();
    if (isRateLimited(ip, 'trade-in-photos', 5, 15 * 60 * 1000)) {
      return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
    }

    const body = await request.json();
    const count = body?.count;
    if (!Number.isInteger(count) || count < 1 || count > MAX_TRADE_IN_PHOTOS) {
      return NextResponse.json({ error: `count must be 1 to ${MAX_TRADE_IN_PHOTOS}` }, { status: 400 });
    }

    const submissionId = crypto.randomUUID();
    const storage = createAdminClient().storage.from(TRADE_IN_PHOTO_BUCKET);
    const results = await Promise.all(
      Array.from({ length: count }, (_, n) => storage.createSignedUploadUrl(photoPath(submissionId, n)))
    );

    const failed = results.find((r) => r.error || !r.data);
    if (failed) {
      console.error('Trade-in photo token error:', failed.error?.message);
      return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }

    return NextResponse.json({
      submissionId,
      uploads: results.map((r) => ({ path: r.data!.path, token: r.data!.token })),
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
