export type ChangelogItem = {
  id: string;
  date: string;
  target: string;
  title: string;
  summary: string;
  sections: {
    title: string;
    items: {
      action: string;
      explanation: string;
    }[];
  }[];
  conclusion: string | null;
};

export const changelogs: ChangelogItem[] = [
  {
    id: 'may-19-2026',
    date: 'May 19, 2026',
    target: 'Executive Leadership',
    title: 'Full-Circle Digital Sales Workflow, Lead Tools & Inventory Reliability',
    summary: 'A comprehensive day of platform hardening covering six distinct areas: automated Bill of Sale email delivery, dynamic email templates, a professional-grade signature upgrade, a full lead management overhaul with bulk delete, bulletproof inventory saving, and a compliance-ready ID photo viewer in the File Cabinet.',
    sections: [
      {
        title: '1. Digital Delivery & Customer Communications',
        items: [
          {
            action: 'Resend Transactional Email Integration: Wired the Bill of Sale generator to the Resend email platform, enabling one-click PDF delivery from a verified sales@tyfixautosales.com address immediately upon document generation.',
            explanation: 'The moment a sale is finalized and the PDF is created, the system automatically sends the buyer a professional email with a secure download link — the same way an airline sends you a boarding pass after booking. No staff action needed.'
          },
          {
            action: 'Send-Only Footer & Reply Redirect: Engineered a branded "do not reply" warning footer into every outbound email, directing buyers to the real contact email (tyfixautosales@gmail.com) for follow-up questions.',
            explanation: 'Prevents buyer confusion — the automated address is a one-way pipe only. If a customer hits "reply," they are clearly instructed to reach out the right way. Keeps inboxes clean and prevents missed conversations.'
          }
        ]
      },
      {
        title: '2. Admin Template Management',
        items: [
          {
            action: 'Dynamic Email Template System: Added a full "Email Templates" panel to the Admin Settings dashboard with editable Subject and Body fields for the Bill of Sale notification, supporting merge variables {BuyerName} and {Vehicle}.',
            explanation: 'Like a mail-merge in Microsoft Word — you write the template once with placeholders, and the system automatically fills in the buyer\'s name and the car details for every email that goes out. Change the wording anytime, zero developer cost.'
          }
        ]
      },
      {
        title: '3. Signature & Document UX',
        items: [
          {
            action: 'Signature Pad Engine Upgrade: Replaced the basic canvas drawing implementation with react-signature-canvas, delivering velocity-based stroke pressure simulation and smooth, professional-grade digital signatures.',
            explanation: 'The signature box now draws like a real pen on paper instead of a mouse drag. Signatures look clean and professional on the printed Bill of Sale rather than jagged and blocky. Increases buyer confidence in the document.'
          },
          {
            action: 'Full Customer Profile in Bill of Sale Workflow: Surfaced address, email, and full contact details in the buyer information step of the document generation process.',
            explanation: 'All the buyer\'s info — address, email, phone — is now captured in one consolidated screen during the paperwork process. Nothing gets missed or has to be looked up separately.'
          }
        ]
      },
      {
        title: '4. Lead Management Overhaul',
        items: [
          {
            action: 'Bulk Lead Delete with Floating Action Bar: Implemented multi-select checkboxes across the Leads table with a floating confirmation toolbar for one-action bulk deletion of multiple records.',
            explanation: 'You can now check off a dozen junk or old leads and delete them all in one click — instead of going row by row. Keeps the follow-up list clean in seconds rather than minutes.'
          },
          {
            action: 'Expanded Lead Detail Modal: Rebuilt the lead detail view to display the full customer profile including buy timeline, contact consent flag, and all extra submission fields in a structured card grid.',
            explanation: 'Clicking into a lead now shows everything — when they want to buy, whether they consented to contact, and every question they answered on the form. No more missing context before making a call.'
          }
        ]
      },
      {
        title: '5. Inventory Reliability & Automation',
        items: [
          {
            action: 'Stock Number Auto-Generation Overhaul: Re-engineered the sequential stock number system to handle both single-vehicle saves and batch imports, automatically finding the highest existing number and continuing the sequence — with full removal of the manual stock number input field.',
            explanation: 'Stock numbers are now completely hands-off. Whether you save one car or a dozen at a time, the system counts up from the last number automatically. No more asking "what number are we on?" or accidentally duplicating one.'
          },
          {
            action: 'Slug Collision Fix & Silent Failure Prevention: Resolved a database constraint error where two vehicles with the same year, make, and model would silently fail to save. Added a random suffix to prevent URL conflicts and surfaced error alerts on both single-add and batch-save screens.',
            explanation: 'Fixed a hidden bug where adding a second vehicle of the same type (e.g., two 2020 Toyota Camrys) would fail silently — the car appeared added but was never saved. Now the system handles it automatically and shows a clear message if anything goes wrong.'
          },
          {
            action: 'File Cabinet ID Photo Viewer: Added a one-tap button to the File Cabinet to open a buyer\'s archived ID photo directly from any Bill of Sale record.',
            explanation: 'Every closed sale now has a visible button to pull up the buyer\'s scanned ID photo on demand — like opening the folder and flipping to the photocopy. Useful for compliance checks without digging through storage.'
          }
        ]
      },
      {
        title: '6. Database & Compliance',
        items: [
          {
            action: 'buyer_id_photo_url Schema Migration: Extended the bill_of_sales database table with a dedicated column to permanently store a reference link to each buyer\'s captured ID photo.',
            explanation: 'Every sale record in the digital filing cabinet now has a permanent slot to hold a link to the buyer\'s ID photo. Keeps compliance records airtight and auditable — same as stapling a photocopy of the license to the paper folder.'
          }
        ]
      }
    ],
    conclusion: 'The dealership\'s sales closing loop is now fully digital end-to-end. A deal can be signed, documented, filed, and emailed to the buyer without anyone touching a printer or manually forwarding a file. This significantly reduces post-sale administrative time and creates a more professional, technology-forward impression with buyers.'
  },
  {
    id: 'may-13-2026',
    date: 'May 13, 2026',
    target: 'Executive Leadership',
    title: 'Admin Operations & Dealer Workflow Optimization',
    summary: 'This update delivers a suite of targeted enhancements to the dealership\'s core operating platform. We have focused on digitizing customer identification workflows, streamlining inventory intake via AI-to-Batch importing, and improving mobile accessibility for lot operations.',
    sections: [
      {
        title: '1. Digital Sales & Compliance',
        items: [
          {
            action: 'Secure Customer ID Capture: Integrated ID photo capture directly into the Bill of Sale workflow.',
            explanation: 'Like a digital photocopier — you can now snap a photo of a buyer\'s driver\'s license directly from the paperwork screen. It\'s automatically compressed for speed and safely filed in the cabinet for your records.'
          },
          {
            action: 'Smart Address Autocomplete: Integrated global mapping data into buyer information forms.',
            explanation: 'Address fields now fill themselves in as you type. Stops typos on legal documents and saves the sales team from manual data entry.'
          }
        ]
      },
      {
        title: '2. Mobile Inventory Management',
        items: [
          {
            action: 'Touch-Optimized Photo Sort & Visual Controls: Re-engineered the photo grid for mobile devices.',
            explanation: 'Built for use "on the lot." You can now drag and drop car photos using your thumb on a phone screen to reorder them, with one-tap delete buttons that are actually visible in the sun.'
          },
          {
            action: 'Sequential Stock Number Automation: Deployed an automated stock identifier system.',
            explanation: 'No more manual stock tracking or "what number are we on?" the system now stamps each new vehicle with a sequential ID (TF-001, TF-002) automatically upon saving.'
          }
        ]
      },
      {
        title: '3. High-Velocity Intake Workflows',
        items: [
          {
            action: 'AI VIN-to-Batch Import Pipeline: Connected the AI scanner directly to the batch upload tool.',
            explanation: 'Connected the AI scanner directly to the batch upload tool. You can scan a dozen cars in a row with your camera and "dump" them all into the bulk editor at once to finalize pricing.'
          },
          {
            action: 'Admin Dashboard Lead Management Overhaul: Converted the dashboard to a live command center.',
            explanation: 'Cleaned up the dashboard\'s command center. You can now clear out old or junk leads with a single click directly from the main summary page, keeping your follow-up list focused and actionable.'
          }
        ]
      },
      {
        title: '4. Technical Refinement',
        items: [
          {
            action: 'Global Model Autocomplete: Unlocked NHTSA model suggestions for all inventory.',
            explanation: 'Fixed a limitation where the system only suggested car models for brand-new arrivals. Now, the federal database suggestions work for every vehicle in your fleet, regardless of when it was added.'
          }
        ]
      }
    ],
    conclusion: 'The platform\'s operational efficiency has been significantly hardened. By reducing "clicks-to-inventory" and digitizing compliance paperwork, the admin interface is now a true high-velocity management engine.'
  },
  {
    id: 'apr-24-2026',
    date: 'April 24, 2026',
    target: 'Executive Leadership',
    title: 'Cloudflare Edge Worker & Network Routing Resolution',
    summary: 'Successfully resolved a deep network routing conflict where serverless domain overlapping caused edge image traffic to bypass our custom CDN. We engineered a standalone Cloudflare Worker to act as a dedicated proxy, guaranteeing that all media assets load instantly from the correct Supabase origin with full caching benefits.',
    sections: [
      {
        title: '1. Network Architecture Refinement',
        items: [
          {
            action: 'Cloudflare Edge Worker Deployment: Engineered and deployed a custom Cloudflare Worker to forcefully route cdn.tyfixautosales.com traffic directly to the Supabase storage bucket, bypassing Vercel\'s wildcard domain interception.',
            explanation: 'Fixed a complex issue where Vercel was accidentally "stealing" our image traffic. The new Worker acts as a dedicated traffic cop, ensuring all vehicle photos load instantly and securely.'
          }
        ]
      }
    ],
    conclusion: 'The CDN architecture is now fully isolated from external platform conflicts. This guarantees maximum performance for public visitors while maintaining zero egress costs.'
  },
  {
    id: 'apr-23-2026',
    date: 'April 23, 2026',
    target: 'Executive Leadership',
    title: 'TyFix Auto Sales Infrastructure & Application Upgrade',
    summary: 'Since the previous status report on April 9th, the engineering environment has undergone major architectural leaps. Our core focus over the last two weeks has targeted DevOps cost reduction, platform security hardening, and the deployment of new AI-enhanced commercial tooling to drastically speed up inventory workflows.\n\nWe have successfully engineered out major systemic cost-centers (Supabase Database/Storage) while simultaneously increasing the public platform\'s performance and security posture.',
    sections: [
      {
        title: '1. Cost Architecture & Infrastructure Optimization',
        items: [
          {
            action: 'Cloudflare CDN Integration: Routed 100% of public vehicle image traffic through a dedicated Cloudflare edge proxy (cdn.tyfixautosales.com), eliminating Supabase Storage Egress fees permanently.',
            explanation: 'Think of it like Costco buying in bulk — instead of paying every time a shopper looks at a car photo, Cloudflare stores copies for free and serves them. Stops the meter from running on image traffic.'
          },
          {
            action: 'On-Demand Next.js Cache Revalidation: Re-engineered deployment caching to operate "On-Demand" via webhooks, so the Admin Dashboard updates the public site in real-time without forcing expensive re-renders.',
            explanation: 'Before, the website rebuilt itself constantly "just in case" something changed. Now it only rebuilds when you actually change something — lower cost, and inventory updates go live instantly.'
          },
          {
            action: 'Database I/O Throttling: Restructured the VIN Extractor to use localStorage, eliminating 50+ redundant database calls per minute during active scanning.',
            explanation: 'Instead of running to the filing cabinet for every single VIN you scan, the tool now collects them on a clipboard and files them all at once. Same result, a fraction of the database charges.'
          }
        ]
      },
      {
        title: '2. Platform Security & Defense Hardening',
        items: [
          {
            action: 'Advanced Bot Mitigation: Outfitted all public intake forms with hidden Honeypot fields and Cloudflare Turnstile CAPTCHA to block spam/malicious inquiries before they hit lead trackers.',
            explanation: 'Two layers of protection — an invisible trap only bots fall into, plus a quick check to confirm real humans. Your sales team stops wasting time calling fake leads.'
          },
          {
            action: 'Next-Gen PIN Vault System: Created an encrypted session-lock inside the Admin Dashboard. Sensitive areas (File Cabinet, document generation) now require a PIN with automatic idle timeout.',
            explanation: 'Like a safe inside your office — even if someone walks up to an unlocked computer, they can\'t access customer documents or paperwork without the code. Auto-locks when left alone.'
          },
          {
            action: 'Global Rate Limiting & Header Security: Deployed a strict Content Security Policy (CSP) with HTTP routing headers to insulate the server from brute-forcing, XSS, and malicious iframe embedding.',
            explanation: 'Added a bouncer at the website\'s front door that turns away known attack patterns automatically. Protects the site from the common ways dealership sites get hacked or defaced.'
          }
        ]
      },
      {
        title: '3. AI-Powered Workflow Features',
        items: [
          {
            action: 'AI Computer Vision VIN Extractor: Integrated a "Groq Vision" AI model that uses the phone/desktop camera to scan Vehicle Door Stickers and instantly decodes them.',
            explanation: 'Point your phone at the door sticker and the AI reads every field automatically — VIN, trim, options, weight, everything. Replaces 5 minutes of typing per vehicle with 5 seconds.'
          },
          {
            action: 'Multi-Surface Extraction Deployment: Embedded the AI scanner into the bulk Admin context, single Vehicle Edit views, and the public-facing Trade-In Calculator.',
            explanation: 'The scanner works everywhere it\'s needed — adding a new car, editing an existing one, or letting customers scan their own trade-in from home. One tool, three use cases.'
          },
          {
            action: 'Automated Document Packaging: Completed the PDF Bill of Sale generation system inside the Admin dashboard.',
            explanation: 'Closed the last gap between the website and the paperwork. Click a button and the Bill of Sale prints out filled in — no retyping customer info or VIN from one system to another.'
          }
        ]
      },
      {
        title: '4. SEO & Content Marketing Controls',
        items: [
          {
            action: 'Internal Routing SEO Boost: Engineered programmatic SEO cross-linking between Blog, Inventory, Trade-in, and Vehicle Detail Pages to capture higher retention from Google crawlers.',
            explanation: 'Built a web of internal links so Google sees TyFix as a "full ecosystem" instead of scattered pages. Translation: better search rankings, more free traffic from buyers actively searching.'
          },
          {
            action: 'Marketing Administration Adjusters: Re-mapped the Admin Settings panel to dynamically control site-wide CTA popups.',
            explanation: 'You can now turn promotional popups (financing offers, holiday sales, etc.) on and off across the entire site from one toggle — no developer needed to run a campaign.'
          },
          {
            action: 'Secure Testimonial Extraction: Hardened how third-party review widgets (EmbedSocial) load, preventing client hydration crashes.',
            explanation: 'Fixed an issue where the Google/Facebook reviews section could crash the page on slow connections. Reviews now load smoothly, which matters because they\'re one of the top trust signals for buyers.'
          }
        ]
      }
    ],
    conclusion: 'The architecture has successfully transitioned from an early MVP build into a scalable, enterprise-hardened auto sales engine. Ongoing priorities involve monitoring Cloudflare caching rules against physical cost metrics at month-end, but no blockers remain for day-to-day commercial use.'
  },
  {
    id: 'apr-09-2026',
    date: 'April 9, 2026',
    target: 'Executive Leadership',
    title: 'Platform Foundation, SEO, & Lead Generation',
    summary: 'From April 7th to April 9th, engineering focused on establishing foundational SEO architecture, integrating the federal NHTSA API for automated data decoding, and implementing the Bill of Sale generator for internal workflow automation.',
    sections: [
      {
        title: '1. Foundation SEO & Technical Remediation',
        items: [
          {
            action: 'Dynamic OpenGraph & Canonical Tags: Implemented structural meta tags across all Vehicle Detail Pages and custom dynamic sitemap generation.',
            explanation: 'We gave Google the exact roadmap giving them clear, prioritized access to your inventory. This stops Google from getting confused and unilaterally dropping your car pages from search results.'
          }
        ]
      },
      {
        title: '2. Workflow Automation',
        items: [
          {
            action: 'Bill of Sale Generator MVP: Built a programmatic PDF rendering engine (jsPDF) directly into the Admin Dashboard with digital signature support.',
            explanation: 'You can now generate initial legal paperwork for a sale in 2 clicks. It automatically pulls the car and customer details without you having to retype anything.'
          }
        ]
      },
      {
        title: '3. Data Enrichment',
        items: [
          {
            action: 'NHTSA API Integration: Spliced the federal vehicle database automatically into the inventory creation form and leads form via direct API link.',
            explanation: 'Instead of manually typing "Toyota" and "Camry", the platform now auto-fills perfect, mistake-free specifications instantly based purely on the VIN.'
          }
        ]
      }
    ],
    conclusion: null
  }
];
