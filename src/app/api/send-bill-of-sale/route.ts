import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { createClient } from '@/lib/supabase/server';

export async function POST(req: Request) {
  try {
    // Lazy-initialize Resend inside the handler so the build doesn't crash
    // when RESEND_API_KEY isn't available during static page collection.
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'Email service not configured' }, { status: 500 });
    }
    const resend = new Resend(apiKey);
    const body = await req.json();
    const { to, buyerName, vehicleTitle, pdfUrl } = body;

    if (!to || !pdfUrl || !vehicleTitle) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Fetch settings to get dynamic templates
    const supabase = await createClient();
    const { data: settings } = await supabase.from('site_settings').select('email_template_bos_subject, email_template_bos_body').single();

    const rawSubject = settings?.email_template_bos_subject || 'Your Bill of Sale — {Vehicle}';
    const rawBody = settings?.email_template_bos_body || 'Thank you for your business!\n\nHi {BuyerName},\n\nAttached is the link to download your official Bill of Sale for the {Vehicle}.';

    const subject = rawSubject
      .replace(/{BuyerName}/gi, buyerName || 'Customer')
      .replace(/{Vehicle}/gi, vehicleTitle);

    const formattedBody = rawBody
      .replace(/{BuyerName}/gi, buyerName || 'Customer')
      .replace(/{Vehicle}/gi, `<strong>${vehicleTitle}</strong>`)
      .replace(/\n/g, '<br/>');

    // You MUST verify tyfixautosales.com in Resend to send from this address.
    // Replace this with your verified domain email.
    const senderEmail = 'sales@tyfixautosales.com';

    const data = await resend.emails.send({
      from: `TyFix Auto Sales <${senderEmail}>`,
      to,
      subject,
      html: `
        <div style="font-family: sans-serif; max-w: 600px; margin: 0 auto; color: #333;">
          ${formattedBody}
          <p style="margin: 30px 0;">
            <a href="${pdfUrl}" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Download Bill of Sale PDF
            </a>
          </p>
          <div style="margin-top: 30px; padding: 15px; background-color: #f9f9f9; border-left: 4px solid #d1d5db; border-radius: 4px; font-size: 14px;">
            <strong>Please do not reply to this email.</strong><br/>
            This is a send-only address and we will not receive your message.<br/><br/>
            If you have any questions, please contact us via phone, text, or email us directly at <strong><a href="mailto:tyfixautosales@gmail.com" style="color: #2563eb;">tyfixautosales@gmail.com</a></strong>.
          </div>
          <hr style="border: 0; border-top: 1px solid #eee; margin: 30px 0;" />
          <p style="font-size: 12px; color: #888;">
            TyFix Auto Sales<br/>
            This link is secure and unique to your purchase.
          </p>
        </div>
      `,
    });

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('Failed to send email via Resend:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
