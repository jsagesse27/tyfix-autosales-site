import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth-guard';
import { signBillPath, storagePathFromUrl } from '@/lib/bill-of-sale-urls';

/**
 * POST /api/send-bill-of-sale  { billId: string }
 *
 * Admin only. Everything that ends up in the email (recipient, vehicle,
 * download link) is read from the bill_of_sales row, never from the request
 * body — otherwise this is an open relay sending from a verified domain.
 */
export async function POST(req: Request) {
  try {
    const user = await requireAdmin();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Lazy-initialize Resend inside the handler so the build doesn't crash
    // when RESEND_API_KEY isn't available during static page collection.
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'Email service not configured' }, { status: 500 });
    }
    const resend = new Resend(apiKey);

    const { billId } = await req.json();
    if (!billId) {
      return NextResponse.json({ error: 'Missing billId' }, { status: 400 });
    }

    const supabase = createAdminClient();

    const { data: bill, error: billError } = await supabase
      .from('bill_of_sales')
      .select('buyer_name, buyer_email, vehicle_year, vehicle_make, vehicle_model, pdf_storage_path, pdf_public_url')
      .eq('id', billId)
      .single();

    if (billError || !bill) {
      return NextResponse.json({ error: 'Bill of sale not found' }, { status: 404 });
    }

    if (!bill.buyer_email) {
      return NextResponse.json(
        { error: 'No buyer email on file for this bill of sale.' },
        { status: 400 }
      );
    }

    // Sign a fresh download link. Rows written before the bucket went private
    // hold a full public URL, so fall back to recovering the path from it.
    const storagePath = bill.pdf_storage_path || storagePathFromUrl(bill.pdf_public_url);
    const pdfUrl = await signBillPath(supabase, storagePath);

    if (!pdfUrl) {
      return NextResponse.json(
        { error: 'Could not generate a download link for this document.' },
        { status: 500 }
      );
    }

    const vehicleTitle = `${bill.vehicle_year} ${bill.vehicle_make} ${bill.vehicle_model}`.trim();
    const buyerName = bill.buyer_name || 'Customer';

    const { data: settings } = await supabase
      .from('site_settings')
      .select('email_template_bos_subject, email_template_bos_body')
      .single();

    const rawSubject = settings?.email_template_bos_subject || 'Your Bill of Sale — {Vehicle}';
    const rawBody = settings?.email_template_bos_body || 'Thank you for your business!\n\nHi {BuyerName},\n\nAttached is the link to download your official Bill of Sale for the {Vehicle}.';

    const subject = rawSubject
      .replace(/{BuyerName}/gi, buyerName)
      .replace(/{Vehicle}/gi, vehicleTitle);

    const formattedBody = rawBody
      .replace(/{BuyerName}/gi, buyerName)
      .replace(/{Vehicle}/gi, `<strong>${vehicleTitle}</strong>`)
      .replace(/\n/g, '<br/>');

    // You MUST verify tyfixautosales.com in Resend to send from this address.
    const senderEmail = 'sales@tyfixautosales.com';

    const data = await resend.emails.send({
      from: `TyFix Auto Sales <${senderEmail}>`,
      to: bill.buyer_email,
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
            This download link expires in 90 days. Contact us for a fresh copy any time.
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
