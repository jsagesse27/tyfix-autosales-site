// Shown the instant a tab is tapped, while the page loads on the server (Home reads the sheet, which takes seconds).
export default function AdminLoading() {
  return (
    <div role="status" aria-busy="true" className="space-y-4">
      <span className="sr-only">Loading</span>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[6px] border border-lot-hair bg-lot-hair lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-20 bg-white motion-safe:animate-pulse" />
        ))}
      </div>
      <div className="h-40 rounded-[6px] border border-lot-hair bg-white motion-safe:animate-pulse" />
      <div className="h-28 rounded-[6px] border border-lot-hair bg-white motion-safe:animate-pulse" />
    </div>
  );
}
