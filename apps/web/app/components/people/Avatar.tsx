/** A reader's photo, or their initial on the card surface when they haven't added one. */
export function Avatar({ name, url, size = 36, className = "" }: { name: string; url: string | null; size?: number; className?: string }) {
  const initial = name.trim().charAt(0).toUpperCase() || "·";
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#2e2e2e] bg-[#1b1b1b] font-semibold text-[#e8e8e8] ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      aria-hidden
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- photos come from our own storage at a small size
        <img src={url} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />
      ) : (
        initial
      )}
    </span>
  );
}
