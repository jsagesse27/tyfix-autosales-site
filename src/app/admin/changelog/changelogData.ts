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
    id: 'nov-18-2026-in-repair',
    date: 'November 18, 2026',
    target: 'Executive Leadership',
    title: 'Cars in Repair Stop the Clock',
    summary: 'A car can now be marked In repair. While it is, its days on the lot stop counting, so it does not turn red on Home or trigger aging alerts.',
    sections: [
      {
        title: '1. The In Repair Status',
        items: [
          {
            action: 'Pick In repair from the status dropdown on the Cars list or on a car\'s edit page. The edit page asks when the repair started; it fills in today, and you can change it.',
            explanation: 'The car is not shown on the website while it is in repair. The Cars list has an In repair filter to find them.'
          },
          {
            action: 'Days in repair do not count toward days on the lot. Move the car back to Hidden or Active and the count picks up where it stopped.',
            explanation: 'Home\'s Lot Line, the 30/45/60-day alerts and the Monday brief all use the paused count.'
          },
          {
            action: 'Your sheet follows: In repair puts "IN REPAIR" at the front of the What\'s Needed cell, and taking the car out of repair removes it. Any note after it stays.',
            explanation: 'Mark repairs in the admin, not by typing on the sheet. Saving a car in the admin that is not marked In repair takes a hand-typed "IN REPAIR" back off.'
          }
        ]
      }
    ],
    conclusion: null
  },
  {
    id: 'nov-18-2026-prices',
    date: 'November 18, 2026',
    target: 'Executive Leadership',
    title: 'Change Prices Right From the Car List',
    summary: 'Tap any price on the Cars list to change it, give several cars different prices and save them at once, and undo a price change if you got it wrong.',
    sections: [
      {
        title: '1. Edit Prices in the List',
        items: [
          {
            action: 'Tap a price on the Cars list and type the new one. Do it on as many cars as you want, then tap Save all in the bar at the bottom.',
            explanation: 'Nothing changes on the site until you tap Save all. Review shows every car with its old and new price, and Discard throws the changes away.'
          },
          {
            action: 'The bulk Price button (select cars, Price, for example Lower by $200) now fills in the new prices instead of saving them right away.',
            explanation: 'You can still change any one of them by hand before you tap Save all.'
          },
          {
            action: 'A new price that is double, half, or $0 is marked "Check this one".',
            explanation: 'It still saves if you meant it. It is there to catch a missing or extra zero.'
          }
        ]
      },
      {
        title: '2. Undo',
        items: [
          {
            action: 'After you save, an Undo button appears next to the message. It puts every car back to its old price, on the site and on the sheet.',
            explanation: 'Buyers do not see a Price Reduced from a change you undid. A car someone changed again in the meantime is left alone and named. Undo lasts until your next save or until you leave the page.'
          }
        ]
      }
    ],
    conclusion: null
  },
  {
    id: 'nov-18-2026',
    date: 'November 18, 2026',
    target: 'Executive Leadership',
    title: 'Labels That Set Themselves',
    summary: 'Cars on the site now get their labels automatically, and a car can carry more than one. You no longer pick a label by hand.',
    sections: [
      {
        title: '1. The Five Labels',
        items: [
          {
            action: 'Just Arrived: the first 4 days after a car goes Active.',
            explanation: 'Hiding a car and listing it again does not restart the 4 days.'
          },
          {
            action: 'Price Reduced: when you lower the price of a listed car. The old price shows crossed out, and the car page gets a Price History section with this drop and the total off since the highest price.',
            explanation: 'Setting the first price before a car is listed does not count. If you raise a price, the label comes off until the next drop.'
          },
          {
            action: 'Typed a price wrong? The car\'s edit page has a Price History card. Delete both the wrong price and the fix, and buyers stop seeing them.',
            explanation: 'Otherwise a typo like $25,000 for $2,500 would show buyers a $22,500 discount that never existed.'
          },
          {
            action: 'Best Deal: priced at least 15% under what your similar cars sold for (within 2 model years and 30,000 miles, with at least 3 past sales to compare).',
            explanation: 'Buyers never see your sold prices. The site only learns which cars qualify.'
          },
          {
            action: 'Low Miles: under 10,000 miles per year of age, up to 130,000. Any car 9 years or older under 90,000 miles qualifies.',
            explanation: 'A 3-year-old car with 85,000 miles is not low miles, and a 2006 with 92,000 is.'
          },
          {
            action: 'Featured: the 3 strongest cars with at least 5 photos, ranked Best Deal first, then Low Miles, then Price Reduced, then newest year. They lead the homepage.',
            explanation: 'A car needs one of the other labels to be featured.'
          }
        ]
      },
      {
        title: '2. Fields Removed From the Car Form',
        items: [
          {
            action: 'Inspection, Featured Label and Vehicle History Report URL are gone from the car page and the edit form. The Label button is gone from bulk edit, and the Label column is gone from the car list.',
            explanation: 'Every car was saved as Pass, and no car ever had a history link, so neither told buyers anything.'
          }
        ]
      }
    ],
    conclusion: null
  },
  {
    id: 'nov-14-2026',
    date: 'November 14, 2026',
    target: 'Executive Leadership',
    title: 'An Admin That Speaks Up',
    summary: 'The admin now tells you when a car is sitting too long, a lead goes a day without a call, or a sale is missing its price, and sends a short brief every Monday morning.',
    sections: [
      {
        title: '1. Cleaner Counting',
        items: [
          {
            action: 'Makes and sources are cleaned up for counting: "chevy" and "Chevrolet" count as one make, and "Adesa li", "Adesa LI" and "Adesa" count as one source.',
            explanation: 'Your sheet is not changed. The admin reads it the same way the monthly report does, so the numbers agree.'
          }
        ]
      },
      {
        title: '2. Alerts and the Monday Brief',
        items: [
          {
            action: 'New alerts on your phone: a car passes 30, 45 or 60 days; a new lead goes a day with no call or text; a follow-up is a day overdue; an appointment is two hours past and not marked; a car is marked sold with no price; a car bought three days ago is still not listed; a car is priced too close to what you paid.',
            explanation: 'Each one comes once, not every day. Car alerts wait between 9 pm and 8 am and arrive at 8 am. Lead alerts come any time.'
          },
          {
            action: 'Every Monday at 8 am: a short brief on last week\'s sales and profit, money in stock, the oldest cars, how fast leads got a call, your best source, and how the month is doing. On the 1st, a look back at the month before.',
            explanation: 'Open Brief in the menu to read past ones and the figures each one used.'
          },
          {
            action: 'Settings has a new Business numbers card: your monthly bar (rent plus payroll) and the lowest profit you want per car.',
            explanation: 'The brief measures the month against your bar, and the price alert uses your per-car number. Add the Monthly bar widget on Home to watch it fill up during the month.'
          }
        ]
      },
      {
        title: '3. When the Sheet Is Down',
        items: [
          {
            action: 'If Google Sheets cannot be reached, Home uses the last good copy and say what time it is from.',
            explanation: 'Before, the money tiles went blank. The copy holds no buyer names or phone numbers.'
          }
        ]
      }
    ],
    conclusion: 'The brief and alerts also go to a TyFix sheet your Jason bots can read, without sources, buyers or VINs.'
  },
  {
    id: 'nov-12-2026',
    date: 'November 12, 2026',
    target: 'Executive Leadership',
    title: 'A New Home Screen, a Real Leads Inbox and Alerts on Your Phone',
    summary: 'The admin has a new look and works like an app on your phone. Home now shows how the month is going and what needs you today. Every lead has a next step and a follow-up date, and your phone tells you when a new one comes in.',
    sections: [
      {
        title: '1. The New Look and the Phone App',
        items: [
          {
            action: 'New look: The admin now uses black sign bands and round letter bullets, like the subway signs, with TyFix red for your own buttons.',
            explanation: 'On your phone there is a bar at the bottom: Home, Leads, Buy, Cars and More. Buy is the white plus in the middle, so recording a car at auction is one tap away. Everything else sits under More.'
          },
          {
            action: 'Add it to your Home Screen: On your iPhone, open the admin in Safari, tap Share, then Add to Home Screen.',
            explanation: 'It then opens full screen like an app, with its own TyFix icon. You need to do this once before alerts can reach your iPhone.'
          }
        ]
      },
      {
        title: '2. Home',
        items: [
          {
            action: 'Four numbers at the top: Money tied up in the cars you still own, cars sold, profit, and leads waiting on you.',
            explanation: 'Money and profit come straight from your intake sheet, using your profit column. Each number says what it counts and how it compares to the month before. If a sale has no profit figure on the sheet, the tile tells you instead of hiding it. Switch between your cars, Suave\'s, or both at the top.'
          },
          {
            action: 'The Lot Line: Every car you still own as a stop on a line, coloured by how long it has sat.',
            explanation: 'Green is up to 20 days, yellow is 21 to 30 (push it), red is 31 and over (cut it). Tap a car to see what you paid, what it is listed for, and to jump to its page.'
          },
          {
            action: 'Profit chart and a Today list: Profit so far this month next to last month, and a short list of what needs you today.',
            explanation: 'Today shows calls that are due or late, today\'s appointments, and cars still waiting to be listed. Tap Add widget at the bottom to add more, like where your cars come from or your recent flips.'
          }
        ]
      },
      {
        title: '3. Leads',
        items: [
          {
            action: 'Every lead has a next step: New, Contacted, Appointment, Showed, Sold, or Lost.',
            explanation: 'Moving a lead sets the next follow-up date for you: three days after you contact them, the day after their appointment, two days after they come by without buying, and a week after they buy to check in and ask for a review. If a lead is lost, the admin asks why.'
          },
          {
            action: 'Lights: Red means the follow-up is late, yellow means it is due today, green means you are on top of it.',
            explanation: 'Leads are grouped by light, so the late ones are always at the top. Leads from before this change are marked "Handled, before new system" and stay out of the way.'
          },
          {
            action: 'Call and Text open Quo: On your phone, the Call and Text buttons open Quo with the customer\'s number filled in, from the TyFix line.',
            explanation: 'Every call and text you start from a lead is logged on that lead, and you can add notes, so anyone can see what happened last.'
          }
        ]
      },
      {
        title: '4. Alerts',
        items: [
          {
            action: 'Phone alerts: Turn them on once in Settings on each phone.',
            explanation: 'Your phone buzzes when a new lead comes in, again if nobody opens it within 15 minutes, and an hour before each appointment. The alert shows only a first name and the car, because anyone can see a lock screen. If several leads come in at the same moment, you get one alert saying how many. Newsletter sign-ups do not send alerts.'
          }
        ]
      },
      {
        title: '5. Fixes',
        items: [
          {
            action: 'Rescheduling: Customers can now reschedule up until an hour before their appointment.',
            explanation: 'It was cutting them off four to five hours early because the server was reading appointment times in the wrong time zone. Booking a test drive "today" now goes by New York\'s today too.'
          },
          {
            action: 'Marking a car sold from the Cars list: If the save does not go through, it now says "Not saved".',
            explanation: 'Before, it could say the car was marked sold on your intake sheet even when nothing was saved. Now the sheet is only written after the sale is saved. Changing a car to Active or Hidden from the list works the same way.'
          }
        ]
      }
    ],
    conclusion: 'Open Home first thing each day. If something looks wrong, tell me what you saw and on which screen.'
  },
  {
    id: 'nov-9-2026',
    date: 'November 9, 2026',
    target: 'Executive Leadership',
    title: 'Faster Car Entry, Bulk Price Changes and a To List View',
    summary: 'Recording a car you just bought now asks for less, and you can change the price, status or label on a whole group of cars in one go. A new To list view shows every car you own that still needs a price or photos before it can go on the site.',
    sections: [
      {
        title: '1. Recording a Car',
        items: [
          {
            action: 'Shorter purchase card: Took Title On Hand, Title Status, What\'s Needed, Repair Estimate, Notes and Seller\'s Fee off the purchase card. Extra Fees and Seller\'s Fee are now one box called Fees.',
            explanation: 'Those six boxes were left empty on most cars, so they were slowing you down for nothing. What\'s left is whose car it is, the date, where you bought it, what you paid and the fees. Put auction fees, transport and anything else on top of the price in Fees, and Total Into Car on your sheet adds it in like before.'
          },
          {
            action: 'Nothing old was deleted: Cars that already have a title status, notes or a seller\'s fee keep them, in the system and on your sheet.',
            explanation: 'When you open one of those cars, the old details show in grey under the purchase card so you can still see them. Saving the car does not erase them.'
          }
        ]
      },
      {
        title: '2. The Inventory List',
        items: [
          {
            action: 'To list view: Added a To list option to the status filter, with a count of how many cars are in it.',
            explanation: 'It shows every hidden car that has no asking price or no photos yet. Those are the cars you bought that are still waiting to go on the site.'
          },
          {
            action: 'Bulk changes: Tick the box next to each car, or Select all, and a bar appears at the bottom with Price, Status and Label.',
            explanation: 'Price can set an exact number or raise or lower by dollars or by a percent, and it shows every car\'s old and new price before you confirm. New prices go to the Asking Price column on your sheet and to the website. Status switches cars between Active and Hidden. Sold cars are left alone and named, because each sale needs its own price.'
          }
        ]
      }
    ],
    conclusion: null
  },
  {
    id: 'sep-3-2026',
    date: 'September 3, 2026',
    target: 'Executive Leadership',
    title: 'Customer Document Security & Access Controls',
    summary: 'Closed nine findings from a full security review of the site, five of them rated critical. The most serious: buyer ID photos and signed bills of sale were stored where anyone holding a direct link could open them, with no login required. Every customer document is now private and reachable only through the dashboard.',
    sections: [
      {
        title: '1. Major Changes',
        items: [
          {
            action: 'Private Document Storage with Expiring Links: Switched the bill-of-sale storage bucket to private and replaced every public file URL with a signed link that expires after 90 days. Added a Re-send button to the File Cabinet.',
            explanation: 'Buyer driver\'s license photos and signed bills of sale used to sit at web addresses that would open for anyone who had the link. They are now sealed behind the login. Each time a document needs to go out, the system mints a fresh link that stops working after 90 days. If a past buyer says their old link is dead, open the File Cabinet and hit Re-send.'
          },
          {
            action: 'Authentication Guard on Admin Endpoints: Added a server-side auth check to the bill-of-sale email route and the VIN scanner route, both of which previously accepted requests from anyone.',
            explanation: 'Two of the tools behind the dashboard would answer any request that reached them, not just yours. Someone who found the address could have sent bills of sale from your domain or run up the VIN scanning bill on your account. Both now turn away anyone who is not logged in.'
          },
          {
            action: 'Revoked Public Database Reads: Removed the policies that let the public browser key read the appointments and site_settings tables directly.',
            explanation: 'The same key that loads the public website could also read your full appointment book, customer names and phone numbers included. That access is gone. The website now asks the server for only the pieces it needs to display.'
          }
        ]
      },
      {
        title: '2. Access & Credentials',
        items: [
          {
            action: 'Hashed Dashboard Lock PIN: Replaced the plain-text admin_pin column with a scrypt hash, written from the Settings page and never read back.',
            explanation: 'Your 4-digit lock screen PIN was sitting in the database as readable text. It is now stored as a scrambled fingerprint that cannot be turned back into the number. You will need to set a new PIN once after this update, under Admin then Settings.'
          },
          {
            action: 'Signed Appointment Links: Cancel and reschedule links in customer emails now carry a signature tied to one specific booking.',
            explanation: 'The cancel links going out to customers could be edited by hand to cancel a different customer\'s appointment. Each link is now signed for a single booking and rejects anything altered. Links already sitting in customer inboxes stop working, which clears itself within a week since bookings only run 7 days out.'
          }
        ]
      },
      {
        title: '3. What to Expect After This Update',
        items: [
          {
            action: 'One-time re-login, and a new lock PIN must be set.',
            explanation: 'Your saved dashboard session will ask for a full login once, and the lock screen needs a new PIN set in Settings before it will work again. Both are one-time and take a minute.'
          },
          {
            action: 'Bill-of-sale links emailed before today no longer open.',
            explanation: 'This is the intended result of sealing the storage, not a fault. The Re-send button in the File Cabinet issues a working replacement in one click if a buyer asks.'
          }
        ]
      }
    ],
    conclusion: 'These findings came out of a security review run on July 27. Customer identity documents are the most sensitive data the dealership holds, and they now sit behind the same login that protects the rest of the dashboard. A second pass covering seven lower-severity items is scoped and not yet scheduled.'
  },
  {
    id: 'may-24-2026',
    date: 'May 24, 2026',
    target: 'Executive Leadership',
    title: 'Custom Appointment Booking System & Operations Hardening',
    summary: 'Completely replaced the third-party Calendly widget with a native, heavily optimized 5-step appointment booking flow. The new system is designed to act as a strict buyer-intent gate, protecting sales reps from window-shoppers and drastically reducing no-shows.',
    sections: [
      {
        title: '1. Major Changes',
        items: [
          {
            action: 'Native Appointment Booking Engine: Engineered a custom 5-step React-based booking flow integrated directly with Supabase and Resend, completely removing the Calendly dependency. Includes database-level double-book prevention and a dedicated Admin dashboard for managing today\'s schedule.',
            explanation: 'Brought the booking system entirely in-house. Think of it like a strict bouncer at the door — it requires customers to agree to a strict cancellation policy and select a specific vehicle from live inventory before they can reserve a time slot, ensuring reps only drive to the lot for serious buyers.'
          },
          {
            action: 'One-Click Secure Cancellations: Deployed an encrypted token-based cancellation endpoint that allows customers to cancel their appointments directly from their confirmation email without needing an account.',
            explanation: 'Made it effortless for customers to cancel if their plans change, which frees up the time slot instantly. This respects the 2-hour notice policy and prevents reps from waiting around for no-shows.'
          }
        ]
      },
      {
        title: '2. Scheduling Upgrades',
        items: [
          {
            action: 'Secure Rescheduling Flow: Deployed a dedicated Reschedule portal allowing customers to securely move their appointment. Restricted to 1-time use and disabled within 1 hour of the original time.',
            explanation: 'Gives customers the flexibility to change their time if they are running late or plans change, without letting them abuse the system and waste the sales team\'s time.'
          },
          {
            action: '7-Day Booking Window & 30-Min Granularity: Extended the booking window to 7 days and shifted available slots to 30-minute increments, while maintaining 60-minute exclusivity logic at the database level.',
            explanation: 'Opens up twice as many specific booking options for the customer and lets them plan further ahead, while still guaranteeing they get a private, uninterrupted 60-minute showing.'
          }
        ]
      }
    ],
    conclusion: 'This custom booking infrastructure enforces the dealership\'s business rules at the software level. It ensures the "by appointment only" outdoor-lot model operates smoothly without wasting the sales team\'s time.'
  },
  {
    id: 'may-19-2026',
    date: 'May 19, 2026',
    target: 'Executive Leadership',
    title: 'Digital Sales Workflow, Feature Enhancements & System Hardening',
    summary: 'A comprehensive day of updates focusing on new digital delivery channels, UX refinements to previously deployed tools, and critical bug fixes for stability and inventory management.',
    sections: [
      {
        title: '1. Major Changes',
        items: [
          {
            action: 'Resend Transactional Email Integration & Templates: Wired the Bill of Sale generator to the Resend email platform for automated PDF delivery, and built a dynamic template management panel in the Admin Settings.',
            explanation: 'The system now automatically emails buyers a professional, branded link to their secure Bill of Sale the moment a deal is finalized. You can edit the exact wording of these emails directly from the dashboard without needing a developer.'
          },
          {
            action: 'Signature Pad Engine Upgrade: Replaced the basic canvas drawing implementation with react-signature-canvas, delivering velocity-based stroke pressure simulation and smooth, professional-grade digital signatures.',
            explanation: 'The signature box now draws like a real pen on paper instead of a mouse drag. Signatures look clean and professional on the printed Bill of Sale rather than jagged and blocky.'
          }
        ]
      },
      {
        title: '2. Minor Tweaks',
        items: [
          {
            action: 'Lead Management & ID Archival Extensions: Added a floating action bar for bulk lead deletion, expanded the lead detail modal to show the full customer profile, and added a one-tap ID photo viewer to the File Cabinet.',
            explanation: 'We refined the tools built last week: you can now delete dozens of junk leads in one click, view full customer details before calling them, and pull up a buyer\'s scanned driver\'s license instantly from past records.'
          },
          {
            action: 'Stock Number Auto-Generation Overhaul: Re-engineered the sequential stock number system to handle batch imports alongside single-vehicle saves, completely removing the manual stock number input field.',
            explanation: 'The automated stock numbering system now works flawlessly whether you save one car or a dozen at once. The system handles the counting entirely behind the scenes.'
          },
          {
            action: 'Compliance Enforcement on Bill of Sale Generation: Hardcoded the Customer ID photo capture as a mandatory prerequisite step in the Bill of Sale generation flow, updating the UI labeling and button validation logic.',
            explanation: 'Locked down the digital paperwork process so salespeople cannot accidentally skip capturing a buyer\'s ID. This guarantees every deal generated on the platform is 100% compliant with accounting and legal requirements.'
          }
        ]
      },
      {
        title: '3. Bug Fixes',
        items: [
          {
            action: 'Slug Collision Fix & API Build Protection: Resolved a database constraint error where two vehicles with the same year, make, and model would silently fail to save. Also fixed a critical build-crashing error caused by static collection evaluating the Resend API key too early.',
            explanation: 'Fixed a hidden bug where adding a second vehicle of the exact same type would fail silently. We also hardened the system\'s deployment pipeline so missing environment variables won\'t crash the entire website during updates.'
          },
          {
            action: 'Signature Pad Coordinate Mapping Offset Bug: Fixed a rendering offset bug where the user\'s drawing cursor did not align with the generated ink path due to internal canvas scaling conflicts.',
            explanation: 'Ensured the new signature pad tracks your cursor flawlessly across all screen sizes so you aren\'t drawing "blind" when signing documents.'
          },
          {
            action: 'Mobile Address Autocomplete & Touch Event Resolution: Refactored the address lookup component\'s event listeners from onMouseDown to onTouchStart, eliminated a restrictive 1-second debounce, and integrated native browser street-address fallback for cross-platform reliability.',
            explanation: 'Fixed an issue where the address search dropdown was unclickable or felt broken on mobile phones. Typing is now instantly responsive, and if the global search ever hangs, your phone\'s native saved addresses will seamlessly step in.'
          }
        ]
      }
    ],
    conclusion: 'This update pushes the dealership\'s sales closing loop fully digital end-to-end, while simultaneously polishing our existing management toolset and securing core workflows against edge-case failures.'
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
