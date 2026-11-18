export const WIDGET_IDS = ['sources', 'flips', 'unlisted', 'days', 'funnel', 'bar'] as const;
export type WidgetId = (typeof WIDGET_IDS)[number];

export const WIDGET_INFO: Record<WidgetId, { title: string; blurb: string }> = {
  sources: { title: 'Where cars come from', blurb: 'Profit and days to sell by source, for the period.' },
  flips: { title: 'Recent flips', blurb: 'The last cars sold: bought, sold, profit, days.' },
  unlisted: { title: 'Owned, not listed', blurb: 'Cars on the sheet that are not live on the site.' },
  days: { title: 'Days to sell', blurb: 'Average days from purchase to sale, against the period before.' },
  funnel: { title: 'Lead funnel', blurb: 'New → contacted → appointment → showed → sold, for leads that came in this period.' },
  bar: { title: 'Monthly bar', blurb: 'Ty’s profit this month against rent plus payroll (set in Settings).' },
};
