import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage from '@/components/public/LegalPage';

// Carriers read this page when a text number is registered. The sentence in
// "Text messaging" saying opt-in data is not shared with third parties is the
// one they look for. Do not shorten it.

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How TyFix Auto Sales LLC collects, uses and protects your information, including text message consent.',
  alternates: { canonical: 'https://tyfixautosales.com/privacy' },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" slug="privacy" effective="September 16, 2026">
      <p>
        TyFix Auto Sales LLC (&ldquo;TyFix&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) operates tyfixautosales.com. This policy
        explains what we collect when you use the site, request a vehicle, book a test drive, ask for a trade-in
        quote or sign up for updates, how we use it, and the choices you have.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>Information you give us in a form: name, phone number, email address, Instagram handle if you share it, vehicle details, budget, and messages.</li>
        <li>The consent you give to be contacted, and when you gave it.</li>
        <li>Chat messages you send to the site assistant.</li>
        <li>Usage information such as pages visited, device type and approximate location, collected through analytics and advertising pixels.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To respond to your request, confirm appointments, prepare quotes and complete a sale.</li>
        <li>To send you inventory updates, appointment reminders and promotions by text, call and email, when you have opted in.</li>
        <li>To run and improve the site and measure whether our ads work.</li>
        <li>To meet legal obligations, including records required for vehicle sales.</li>
      </ul>

      <h2>Text messaging</h2>
      <p>
        If you opt in to text messages, we use your phone number to send you inventory updates, appointment
        confirmations and reminders, and promotions from TyFix Auto Sales. We will not share your phone number or
        your SMS opt-in consent with third parties or affiliates for their marketing purposes. Text messaging
        originator opt-in data and consent will not be shared with any third parties. Message and data rates may
        apply, and message frequency varies. Reply STOP to any message to opt out, or HELP for help. Full program
        terms are in our <Link href="/terms">Terms</Link>.
      </p>

      <h2>Who we share it with</h2>
      <p>
        We use service providers to run the site and send messages on our behalf: hosting (Vercel), database
        (Supabase), email delivery (Resend), text message delivery (SlickText), and AI providers that power the site
        assistant. They process your information only to provide those services to us. We do not sell your personal
        information.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>Text messages: reply STOP to opt out at any time.</li>
        <li>Email: use the unsubscribe link in any message, or email us.</li>
        <li>To ask what we hold about you, or to have it deleted, email <a href="mailto:support@tyfixautosales.com">support@tyfixautosales.com</a>. Records we must keep for a completed vehicle sale are retained as the law requires.</li>
      </ul>

      <h2>Children</h2>
      <p>The site is for adults. We do not knowingly collect information from anyone under 18.</p>

      <h2>Changes</h2>
      <p>We may update this policy. The effective date at the top is the date of the current version.</p>
    </LegalPage>
  );
}
