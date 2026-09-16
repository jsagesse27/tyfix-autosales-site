// The SMS + email consent disclosure, in one place. Every form that collects
// a phone number renders this exact string through <ConsentCheckbox>, and the
// terms page describes the same program. Never inline the wording at a call
// site: carriers read this text when the number is registered, and a form
// that drifts from it is a form whose leads cannot be texted.

export const CONSENT_TEXT =
  'By checking this box, I agree to receive text messages, calls, and emails from ' +
  'TyFix Auto Sales LLC at the phone number and email address I provided, including ' +
  'messages sent using automated technology, about inventory, appointments, and ' +
  'promotions. Consent is not a condition of purchase. Message and data rates may ' +
  'apply. Message frequency varies. Reply STOP to opt out of texts, or HELP for help.';
