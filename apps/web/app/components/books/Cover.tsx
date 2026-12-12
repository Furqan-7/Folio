/**
 * A book cover. When the edition has no cover image, Folio sets one in its own type: the title in
 * white and grey on the dotted stage, the author in mono. Never a stock image.
 */
export function Cover({
  title,
  author,
  coverUrl,
  size = "md",
  className = "",
}: {
  title: string;
  author: string;
  coverUrl: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const frame = `relative aspect-[2/3] overflow-hidden rounded-[6px] border border-[#2a2a2a] bg-[#141414] shadow-[0_14px_40px_-16px_rgba(0,0,0,0.9)] ${className}`;
  if (coverUrl) {
    return (
      <div className={frame}>
        {/* eslint-disable-next-line @next/next/no-img-element -- covers come from our CDN at their own size */}
        <img src={coverUrl} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
      </div>
    );
  }
  const words = title.split(" ");
  const cut = Math.ceil(words.length / 2);
  const type =
    size === "lg"
      ? { title: 22, author: "text-[10.5px]", pad: "p-5", padPx: 40 }
      : size === "sm"
        ? { title: 10.5, author: "text-[7.5px]", pad: "p-2", padPx: 16 }
        : { title: 14, author: "text-[9px]", pad: "p-3", padPx: 24 };
  // Shrink the title on narrow covers so its longest word never breaks mid-word.
  const longest = Math.max(...words.map((w) => w.length), 4);
  const titleSize = `min(${type.title}px, calc((100cqi - ${type.padPx}px) / ${(longest * 0.6).toFixed(2)}))`;
  return (
    <div
      className={`${frame} [container-type:inline-size]`}
      style={{
        backgroundImage:
          "radial-gradient(70% 60% at 50% 100%, rgba(255,255,255,0.08), rgba(255,255,255,0) 100%), radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)",
        backgroundSize: "100% 100%, 7px 7px",
      }}
      aria-hidden
    >
      <div className={`flex h-full flex-col justify-between ${type.pad}`}>
        <p className="font-medium leading-[1.15] tracking-[-0.03em]" style={{ fontSize: titleSize }}>
          <span className="text-white">{words.slice(0, cut).join(" ")}</span>{" "}
          <span className="text-[#a9a9a9]">{words.slice(cut).join(" ")}</span>
        </p>
        <p className={`font-mono uppercase tracking-[0.04em] text-[#8a8a8a] ${type.author}`}>{author}</p>
      </div>
    </div>
  );
}
