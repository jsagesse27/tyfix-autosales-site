import Navbar from '@/components/public/Navbar';
import Footer from '@/components/public/Footer';
import Breadcrumbs from '@/components/public/Breadcrumbs';
import { getCachedSettings, getCachedContent } from '@/lib/cache';

// Shared shell for /privacy and /terms: same Navbar, Footer and lot address as
// every other public page. Body text is passed in as children.
export default async function LegalPage({ title, slug, effective, children }: {
  title: string; slug: string; effective: string; children: React.ReactNode;
}) {
  const [settings, content] = await Promise.all([getCachedSettings(), getCachedContent()]);
  const address = settings?.lot_address || '183 Bay 53rd St, Brooklyn, NY 11214';
  return (
    <div className="min-h-screen">
      <Navbar settings={settings} />
      <section className="pt-28 pb-20 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <Breadcrumbs items={[{ label: title, href: `/${slug}` }]} />
          <h1 className="text-4xl md:text-5xl font-black text-gray-900 mb-2">{title}</h1>
          <p className="text-sm text-gray-500 mb-10">Effective {effective}</p>
          <div className="text-gray-700 leading-relaxed space-y-4 [&_h2]:text-2xl [&_h2]:font-black [&_h2]:text-gray-900 [&_h2]:mt-10 [&_h2]:mb-3 [&_a]:text-primary [&_a]:underline [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1">
            {children}
            <h2>Contact</h2>
            <p>
              TyFix Auto Sales LLC<br />
              {address}<br />
              <a href="mailto:support@tyfixautosales.com">support@tyfixautosales.com</a>
              {settings?.phone_number && (<><br /><a href={`tel:${settings.phone_number.replace(/\D/g, '')}`}>{settings.phone_number}</a></>)}
            </p>
          </div>
        </div>
      </section>
      <Footer settings={settings} content={content} />
    </div>
  );
}
