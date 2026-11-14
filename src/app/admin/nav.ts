export type NavItem = { label: string; href: string; bullet: string };

export const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Today',
    items: [
      { label: 'Home', href: '/admin', bullet: 'H' },
      { label: 'Leads', href: '/admin/leads', bullet: 'L' },
      { label: 'Appointments', href: '/admin/appointments', bullet: 'A' },
      { label: 'Ask', href: '/admin/ask', bullet: '?' },
      { label: 'Brief', href: '/admin/brief', bullet: 'W' },
    ],
  },
  {
    title: 'Cars',
    items: [
      { label: 'Cars', href: '/admin/inventory', bullet: 'C' },
      { label: 'Buy a car', href: '/admin/inventory/new', bullet: '+' },
      { label: 'VIN Extractor', href: '/admin/vin-extractor', bullet: 'V' },
      { label: 'File Cabinet', href: '/admin/file-cabinet', bullet: 'F' },
    ],
  },
  {
    title: 'Site',
    items: [
      { label: 'Sections', href: '/admin/sections', bullet: 'S' },
      { label: 'Content', href: '/admin/content', bullet: 'C' },
      { label: 'Blog', href: '/admin/blog', bullet: 'B' },
      { label: 'Reviews', href: '/admin/testimonials', bullet: 'R' },
      { label: 'AI Bot', href: '/admin/bot', bullet: 'I' },
    ],
  },
  {
    title: 'Business',
    items: [
      { label: 'Analytics', href: '/admin/analytics', bullet: 'A' },
      { label: 'Settings', href: '/admin/settings', bullet: 'S' },
      { label: 'Changelog', href: '/admin/changelog', bullet: 'U' },
    ],
  },
];

const ALL = NAV_GROUPS.flatMap((g) => g.items);

/** The nav item for a path: the longest href that matches, so /admin/inventory/new is "Buy a car", not "Cars". */
export function activeItem(pathname: string): NavItem | undefined {
  return ALL.filter((i) =>
    i.href === '/admin' ? pathname === '/admin' : pathname === i.href || pathname.startsWith(i.href + '/'),
  ).sort((a, b) => b.href.length - a.href.length)[0];
}
