import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage from '@/components/public/LegalPage';

// Public terms, including the SMS program terms carriers check for: program
// description, "consent is not a condition of purchase", rates, frequency,
// STOP, HELP, and a support contact.

export const metadata: Metadata = {
  title: 'Terms',
  description: 'Terms of use for tyfixautosales.com and the TyFix Auto Sales text message program.',
  alternates: { canonical: 'https://tyfixautosales.com/terms' },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms" slug="terms" effective="September 16, 2026">
      <p>These terms cover your use of tyfixautosales.com and the TyFix Auto Sales text message program.</p>

      <h2>Text message program</h2>
      <p>
        TyFix Auto Sales LLC sends inventory updates, appointment confirmations and reminders, and promotions by
        text message to people who opt in.
      </p>
      <ul>
        <li>
          By checking the consent box on one of our forms and providing your phone number, you agree to receive
          recurring automated marketing and informational text messages from TyFix Auto Sales at that number.
        </li>
        <li>Consent is not a condition of purchase.</li>
        <li>Message frequency varies.</li>
        <li>Message and data rates may apply.</li>
        <li>Reply STOP to any message to cancel. You will receive one confirmation message and then no more texts.</li>
        <li>Reply HELP to any message for help, or email <a href="mailto:support@tyfixautosales.com">support@tyfixautosales.com</a>.</li>
        <li>Carriers are not liable for delayed or undelivered messages.</li>
        <li>How we handle your information is described in our <Link href="/privacy">Privacy Policy</Link>.</li>
      </ul>

      <h2>Vehicles and pricing</h2>
      <p>
        Listings are for information and may change or sell without notice. Prices exclude tax, title, registration
        and any fees stated at the time of sale. Every vehicle is sold as described in its bill of sale, which is the
        agreement that governs the purchase. Quotes from the trade-in and cash calculators are estimates, not offers.
      </p>

      <h2>Appointments</h2>
      <p>
        Test drives are by appointment. A booking holds a time, not a vehicle; cars can sell before an appointment.
        Use the link in your confirmation to reschedule or cancel.
      </p>

      <h2>Use of the site</h2>
      <p>
        You agree not to misuse the site, submit false information, or interfere with its operation. Content on
        the site belongs to TyFix Auto Sales LLC and may not be copied for commercial use without permission.
      </p>

      <h2>Changes</h2>
      <p>We may update these terms. The effective date at the top is the date of the current version.</p>
    </LegalPage>
  );
}
