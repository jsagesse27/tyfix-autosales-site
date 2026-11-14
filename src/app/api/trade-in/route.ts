import { createAdminClient } from '@/lib/supabase/admin';
import { TRADE_IN_PHOTO_BUCKET, isSubmissionId, photoPathsFrom } from '@/lib/trade-in-photos';
import { tradeInMessage, tradeInSubject, validateTradeIn } from '@/lib/trade-in';
import { NextResponse } from 'next/server';
import { isRateLimited, getClientIp, isBotHoneypot, cap } from '@/lib/rate-limiter';

export async function POST(request: Request) {
  try {
    const ip = await getClientIp();
    if (isRateLimited(ip, 'trade-in', 5, 15 * 60 * 1000)) {
      return NextResponse.json({ error: 'Too many submissions.' }, { status: 429 });
    }

    const body = await request.json();

    // Honeypot
    if (isBotHoneypot(body)) {
      return NextResponse.json({ success: true });
    }

    const name = cap(body.name, 100);
    const phone = cap(body.phone, 20);
    const email = cap(body.email, 150);

    if (!name || !phone) {
      return NextResponse.json({ error: 'Name and phone required' }, { status: 400 });
    }
    if (body.consent !== true) {
      return NextResponse.json({ error: 'Consent to be contacted is required' }, { status: 400 });
    }

    // Every car and seller answer goes through the shared rules; the form is
    // not the trust boundary. The error text is written for the seller.
    const v = validateTradeIn(body);
    if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
    const d = v.data;

    // Photos: the browser sends only the submission id it was issued by
    // /api/trade-in/photos. The folder is listed here and only files that are
    // actually present get saved. A listing error never costs the lead.
    let photos: string[] = [];
    if (isSubmissionId(body.photoSubmissionId)) {
      const { data } = await createAdminClient().storage
        .from(TRADE_IN_PHOTO_BUCKET)
        .list(body.photoSubmissionId, { limit: 100 });
      photos = photoPathsFrom(body.photoSubmissionId, (data ?? []).map((f) => f.name));
    }
    const photoFields = photos.length ? { photo_submission: body.photoSubmissionId as string, photos } : {};

    // Service role: the public insert policy on leads is gone (20261113_01); this route is the gate.
    const supabase = createAdminClient();

    const { error } = await supabase.from('leads').insert({
      name, phone, email: email || '',
      message: tradeInMessage(d, photos.length),
      vehicle_of_interest: tradeInSubject(d),
      lead_type: 'trade-in',
      // The consent guard above already rejected anything else.
      contact_consent: true,
      status: 'new',
      extra_data: { ...d, ...photoFields },
    });

    if (error) {
      console.error('Trade-in insert error:', error);
      return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
