// ============================================================
// TyFix — Appointment Confirmation Email
// Sent to customer on successful booking via Resend.
// ============================================================

import { PHONE_DISPLAY, PHONE_DIGITS, LOT_ADDRESS } from '@/lib/constants';

interface AppointmentEmailData {
  name: string;
  email: string;
  preferredDate: string;     // e.g. "Saturday, May 25, 2026"
  preferredTime: string;     // e.g. "10:00 AM"
  vehicleInterest: string;
  appointmentId: string;
  cancelToken: string;
}

export function buildAppointmentConfirmationEmail(data: AppointmentEmailData): {
  subject: string;
  html: string;
} {
  const { name, preferredDate, preferredTime, vehicleInterest, appointmentId, cancelToken } = data;

  const cancelUrl = `https://tyfixautosales.com/api/appointments/cancel?id=${appointmentId}&token=${cancelToken}`;
  const rescheduleUrl = `https://tyfixautosales.com/reschedule?id=${appointmentId}&token=${cancelToken}`;
  const mapsUrl = 'https://maps.google.com/?q=183+Bay+53rd+St+Brooklyn+NY+11214';

  const subject = `Your TyFix Appointment — ${preferredDate} at ${preferredTime} ✅`;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:600px;margin:0 auto;padding:32px 16px;">

    <!-- Header -->
    <div style="background:#0f172a;border-radius:16px 16px 0 0;padding:32px;text-align:center;">
      <h1 style="color:#ffffff;font-size:24px;font-weight:900;margin:0;letter-spacing:-0.5px;">TyFix Auto Sales</h1>
      <p style="color:#94a3b8;font-size:12px;margin:6px 0 0;text-transform:uppercase;letter-spacing:2px;">Brooklyn, NY · Cash Cars Under $5K</p>
    </div>

    <!-- Body -->
    <div style="background:#ffffff;padding:32px;border-left:1px solid #e2e8f0;border-right:1px solid #e2e8f0;">

      <!-- Greeting -->
      <p style="color:#1e293b;font-size:18px;font-weight:700;margin:0 0 8px;">Hey ${name}, you're confirmed! 🎉</p>
      <p style="color:#64748b;font-size:15px;margin:0 0 28px;line-height:1.6;">A TyFix team member has been reserved exclusively for your visit. Here are your appointment details:</p>

      <!-- Appointment Card -->
      <div style="background:#f1f5f9;border-radius:12px;padding:24px;margin-bottom:24px;">
        <table width="100%" style="border-collapse:collapse;">
          <tr>
            <td style="padding:8px 0;border-bottom:1px solid #e2e8f0;">
              <span style="color:#64748b;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Date</span><br>
              <span style="color:#0f172a;font-size:16px;font-weight:900;">${preferredDate}</span>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 0;border-bottom:1px solid #e2e8f0;">
              <span style="color:#64748b;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Time</span><br>
              <span style="color:#0f172a;font-size:16px;font-weight:900;">${preferredTime}</span>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 0;border-bottom:1px solid #e2e8f0;">
              <span style="color:#64748b;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Vehicle of Interest</span><br>
              <span style="color:#0f172a;font-size:16px;font-weight:900;">${vehicleInterest}</span>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 0;">
              <span style="color:#64748b;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Location</span><br>
              <span style="color:#0f172a;font-size:15px;font-weight:700;">${LOT_ADDRESS}</span>
            </td>
          </tr>
        </table>
      </div>

      <!-- Directions CTA -->
      <div style="text-align:center;margin-bottom:24px;">
        <a href="${mapsUrl}" style="display:inline-block;background:#0f172a;color:#ffffff;padding:12px 28px;border-radius:8px;font-size:14px;font-weight:700;text-decoration:none;">
          📍 Get Directions on Google Maps
        </a>
      </div>

      <!-- Important Reminders -->
      <div style="border-left:4px solid #f59e0b;background:#fffbeb;border-radius:0 8px 8px 0;padding:16px;margin-bottom:24px;">
        <p style="color:#92400e;font-size:14px;font-weight:700;margin:0 0 8px;">⚠️ Before You Arrive</p>
        <ul style="color:#78350f;font-size:14px;margin:0;padding-left:20px;line-height:1.8;">
          <li><strong>This is a cash-only dealership.</strong> Please come prepared with your full payment.</li>
          <li>A team member will be at the lot specifically for your appointment — please arrive on time.</li>
          <li>Need to cancel? Cancel <strong>at least 2 hours in advance</strong> using the link below.</li>
        </ul>
      </div>

      <!-- Manage Section -->
      <div style="background:#fef2f2;border-radius:12px;padding:20px;text-align:center;margin-bottom:8px;">
        <p style="color:#991b1b;font-size:14px;font-weight:700;margin:0 0 12px;">Plans changed? Please let us know.</p>
        <p style="color:#7f1d1d;font-size:13px;margin:0 0 16px;line-height:1.5;">
          <strong>Cancellation:</strong> 2 hours notice required.<br>
          <strong>Rescheduling:</strong> 1 hour notice required (Only 1 time change allowed).<br><br>
          Anyone who no-shows without notifying us will be banned from future bookings.
        </p>
        <div>
          <a href="${rescheduleUrl}" style="display:inline-block;background:#ffffff;border:2px solid #dc2626;color:#dc2626;padding:8px 20px;border-radius:8px;font-size:13px;font-weight:700;text-decoration:none;margin:4px;">
            Reschedule Time
          </a>
          <a href="${cancelUrl}" style="display:inline-block;background:#dc2626;color:#ffffff;padding:10px 24px;border-radius:8px;font-size:14px;font-weight:700;text-decoration:none;border:2px solid #dc2626;margin:4px;">
            Cancel Appointment
          </a>
        </div>
      </div>

    </div>

    <!-- Footer -->
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-top:0;border-radius:0 0 16px 16px;padding:20px;text-align:center;">
      <p style="color:#94a3b8;font-size:12px;margin:0 0 4px;">Questions? Call or text us:</p>
      <a href="tel:+1${PHONE_DIGITS}" style="color:#0f172a;font-size:16px;font-weight:900;text-decoration:none;">${PHONE_DISPLAY}</a>
      <p style="color:#cbd5e1;font-size:11px;margin:12px 0 0;">TyFix Auto Sales · ${LOT_ADDRESS}</p>
    </div>

  </div>
</body>
</html>
  `.trim();

  return { subject, html };
}
