import { createAdminClient } from '@/lib/supabase/admin';
import { NextResponse } from 'next/server';
import { createHash } from 'crypto';

/** Regenerate the cancel token to validate it matches */
function generateCancelToken(id: string, createdAt: string): string {
  return createHash('sha256')
    .update(`${id}:${createdAt}:tyfix-cancel-secret`)
    .digest('hex')
    .slice(0, 32);
}

const successHtml = (name: string) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Appointment Cancelled — TyFix Auto Sales</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 16px; }
    .card { background: white; border-radius: 20px; padding: 48px 40px; max-width: 480px; width: 100%; text-align: center; box-shadow: 0 4px 32px rgba(0,0,0,0.08); }
    .icon { font-size: 56px; margin-bottom: 24px; }
    h1 { color: #0f172a; font-size: 24px; font-weight: 900; margin-bottom: 12px; }
    p { color: #64748b; font-size: 15px; line-height: 1.6; margin-bottom: 16px; }
    .back { display: inline-block; margin-top: 24px; background: #0f172a; color: white; padding: 12px 28px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">✅</div>
    <h1>Appointment Cancelled</h1>
    <p>Hi ${name}, your appointment has been cancelled successfully.</p>
    <p>The time slot is now available for others. When you're ready to book again, visit us at <strong>tyfixautosales.com</strong>.</p>
    <a href="https://tyfixautosales.com" class="back">Back to TyFix Auto Sales</a>
  </div>
</body>
</html>`;

const errorHtml = (message: string) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Error — TyFix Auto Sales</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 16px; }
    .card { background: white; border-radius: 20px; padding: 48px 40px; max-width: 480px; width: 100%; text-align: center; box-shadow: 0 4px 32px rgba(0,0,0,0.08); }
    .icon { font-size: 56px; margin-bottom: 24px; }
    h1 { color: #0f172a; font-size: 24px; font-weight: 900; margin-bottom: 12px; }
    p { color: #64748b; font-size: 15px; line-height: 1.6; }
    .back { display: inline-block; margin-top: 24px; background: #0f172a; color: white; padding: 12px 28px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">❌</div>
    <h1>Something Went Wrong</h1>
    <p>${message}</p>
    <a href="https://tyfixautosales.com" class="back">Back to TyFix Auto Sales</a>
  </div>
</body>
</html>`;

/**
 * GET /api/appointments/cancel?id=...&token=...
 * Cancels an appointment via a secure token from the confirmation email.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  const token = searchParams.get('token');

  if (!id || !token) {
    return new NextResponse(errorHtml('Invalid cancellation link.'), {
      status: 400,
      headers: { 'Content-Type': 'text/html' },
    });
  }

  try {
    const supabase = createAdminClient();

    // Fetch the appointment to validate token
    const { data: appt, error } = await supabase
      .from('appointments')
      .select('id, name, status, created_at')
      .eq('id', id)
      .single();

    if (error || !appt) {
      return new NextResponse(errorHtml('Appointment not found. It may have already been cancelled.'), {
        status: 404,
        headers: { 'Content-Type': 'text/html' },
      });
    }

    // Already cancelled
    if (appt.status === 'cancelled') {
      return new NextResponse(successHtml(appt.name), {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      });
    }

    // Validate token
    const expectedToken = generateCancelToken(appt.id, appt.created_at);
    if (token !== expectedToken) {
      return new NextResponse(errorHtml('Invalid or expired cancellation link.'), {
        status: 403,
        headers: { 'Content-Type': 'text/html' },
      });
    }

    // Cancel the appointment
    await supabase
      .from('appointments')
      .update({ status: 'cancelled' })
      .eq('id', id);

    return new NextResponse(successHtml(appt.name), {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });
  } catch {
    return new NextResponse(errorHtml('An unexpected error occurred.'), {
      status: 500,
      headers: { 'Content-Type': 'text/html' },
    });
  }
}
