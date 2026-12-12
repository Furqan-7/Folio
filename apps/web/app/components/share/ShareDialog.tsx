"use client";
import { useEffect, useRef, useState } from "react";
import { btn } from "../site/ui";
import { api } from "../../lib/client";

/**
 * Image cards made on the reader's own device with a canvas: nothing is uploaded. Two sizes, for
 * stories (Instagram, WhatsApp status) and for posts (X, LinkedIn).
 */
export const SHARE_FORMATS = {
  story: { w: 1080, h: 1920, label: "Story · 1080 × 1920" },
  post: { w: 1200, h: 675, label: "Post · 1200 × 675" },
} as const;
export type ShareFormat = keyof typeof SHARE_FORMATS;

export type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number, fonts: { sans: string; serif: string; mono: string }) => void;

function fonts() {
  const css = getComputedStyle(document.body);
  return {
    sans: css.getPropertyValue("--font-sans").trim() || css.fontFamily || "system-ui, sans-serif",
    serif: 'Georgia, "Times New Roman", serif',
    mono: css.getPropertyValue("--font-mono").trim() || "ui-monospace, monospace",
  };
}

export function ShareDialog({
  title,
  draw,
  filename,
  feature,
  bookId,
  onClose,
  text,
}: {
  title: string;
  draw: Draw;
  filename: string;
  feature: "share_card" | "wrapped_share";
  bookId?: string | null;
  onClose: () => void;
  /** Text to go with the image when the device's share sheet takes it. */
  text?: string;
}) {
  const [format, setFormat] = useState<ShareFormat>("story");
  const canvas = useRef<HTMLCanvasElement>(null);
  const [canShare, setCanShare] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const { w, h } = SHARE_FORMATS[format];
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    void document.fonts.ready.then(() => draw(ctx, w, h, fonts()));
  }, [format, draw]);

  useEffect(() => {
    const probe = new File([new Blob()], "x.png", { type: "image/png" });
    setCanShare(typeof navigator.canShare === "function" && navigator.canShare({ files: [probe] }));
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const blob = () =>
    new Promise<Blob | null>((res) => {
      if (canvas.current) canvas.current.toBlob(res, "image/png");
      else res(null);
    });
  const counted = () => void api("/me/feature-events", { body: { feature, bookId: bookId ?? null } });

  async function download() {
    const b = await blob();
    if (!b) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = `${filename}-${format}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    counted();
  }

  async function share() {
    const b = await blob();
    if (!b) return;
    try {
      await navigator.share({ files: [new File([b], `${filename}-${format}.png`, { type: "image/png" })], text });
      counted();
    } catch (err) {
      if ((err as Error).name !== "AbortError") setNote("Sharing didn't work here. Download the image instead.");
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="flex max-h-full w-full max-w-[720px] flex-col gap-5 overflow-auto rounded-[14px] border border-[#2b2b2b] bg-[#141414] p-5 sm:flex-row" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-1 items-center justify-center rounded-[10px] bg-[#0b0b0b] p-3">
          <canvas ref={canvas} className={`h-auto rounded-[6px] border border-[#232323] ${format === "story" ? "max-h-[56vh] w-auto max-w-full" : "w-full"}`} style={{ aspectRatio: `${SHARE_FORMATS[format].w}/${SHARE_FORMATS[format].h}` }} />
        </div>
        <div className="flex w-full flex-col gap-4 sm:w-[220px]">
          <div>
            <p className="text-[15px] font-medium text-white">{title}</p>
            <p className="mt-1 text-[12px] leading-5 text-[#8a8a8a]">Made on this device. Nothing is posted for you.</p>
          </div>
          <fieldset className="space-y-2">
            <legend className="mb-2 font-mono text-[10.5px] text-[#666]">Size</legend>
            {(Object.keys(SHARE_FORMATS) as ShareFormat[]).map((f) => (
              <label key={f} className={`flex cursor-pointer items-center gap-2 rounded-[7px] border px-3 py-2 text-[12.5px] ${format === f ? "border-[#6a6a6a] text-white" : "border-[#2b2b2b] text-[#a9a9a9]"}`}>
                <input type="radio" name="format" value={f} checked={format === f} onChange={() => setFormat(f)} className="accent-[#e8e8e8]" />
                {SHARE_FORMATS[f].label}
              </label>
            ))}
          </fieldset>
          <div className="mt-auto flex flex-col gap-2">
            {canShare && (
              <button type="button" onClick={share} className={btn.primary}>
                Share…
              </button>
            )}
            <button type="button" onClick={download} className={canShare ? btn.secondary : btn.primary}>
              Download image
            </button>
            <button type="button" onClick={onClose} className={btn.text}>
              Close
            </button>
          </div>
          {note && <p className="font-mono text-[11px] text-[#d58a8a]">{note}</p>}
        </div>
      </div>
    </div>
  );
}

/** Splits text into lines that fit `width` at the context's current font. */
export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split(/\n+/)) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > width && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    if (line) lines.push(line);
  }
  return lines;
}

/** The Folio mark (an F on a 5×5 dot screen, as in Marks.tsx) and name; `y` is the baseline. */
export function drawBrand(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, sans: string) {
  const size = 44 * scale;
  const u = size / 64;
  const top = y - size + 6 * scale;
  ctx.fillStyle = "#161616";
  ctx.strokeStyle = "#2c2c2c";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, top, size, size, 15 * u);
  ctx.fill();
  ctx.stroke();
  ["11111", "10000", "11110", "10000", "10000"].forEach((row, j) =>
    [...row].forEach((bit, i) => {
      ctx.fillStyle = bit === "1" ? "#ededed" : "#3a3a3a";
      ctx.beginPath();
      ctx.arc(x + (14 + i * 9) * u, top + (14 + j * 9) * u, (bit === "1" ? 2.6 + j * 0.45 : 1.1) * u, 0, Math.PI * 2);
      ctx.fill();
    }),
  );
  ctx.fillStyle = "#ffffff";
  ctx.font = `450 ${34 * scale}px ${sans}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillText("folio", x + size + 14 * scale, y - 4 * scale);
}

/** A highlight: the quote large in serif, the book and author under it. */
export function quoteCard(quote: string, book: string, author: string): Draw {
  return (ctx, w, h, f) => {
    ctx.fillStyle = "#0f0f0f";
    ctx.fillRect(0, 0, w, h);
    const story = h > w;
    const pad = story ? 110 : 80;
    const maxW = w - pad * 2;
    const maxH = h - pad * 2 - (story ? 360 : 170);
    let size = story ? 64 : 46;
    let lines: string[] = [];
    // Shrink until the quote fits the space; very long quotes are cut with an ellipsis.
    for (; size >= 26; size -= 2) {
      ctx.font = `${size}px ${f.serif}`;
      lines = wrap(ctx, `“${quote.trim()}”`, maxW);
      if (lines.length * size * 1.36 <= maxH) break;
    }
    const maxLines = Math.floor(maxH / (size * 1.36));
    if (lines.length > maxLines) lines = [...lines.slice(0, maxLines - 1), `${lines[maxLines - 1]!.replace(/\W*\s+\S*$/, "")}…”`];
    const lh = size * 1.36;
    const top = story ? (h - lines.length * lh) / 2 - 80 : pad + 10;
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "top";
    lines.forEach((l, i) => ctx.fillText(l, pad, top + i * lh));

    const metaY = top + lines.length * lh + (story ? 56 : 30);
    ctx.font = `500 ${story ? 34 : 24}px ${f.sans}`;
    ctx.fillStyle = "#e8e8e8";
    ctx.fillText(book, pad, metaY, maxW);
    ctx.font = `${story ? 30 : 21}px ${f.sans}`;
    ctx.fillStyle = "#a9a9a9";
    ctx.fillText(author, pad, metaY + (story ? 48 : 32), maxW);

    ctx.fillStyle = "#2b2b2b";
    ctx.fillRect(pad, h - pad - (story ? 70 : 50), maxW, 1);
    drawBrand(ctx, pad, h - pad, story ? 1.3 : 0.95, f.sans);
    ctx.font = `${story ? 22 : 16}px ${f.mono}`;
    ctx.fillStyle = "#666";
    ctx.textAlign = "right";
    ctx.fillText("Public domain, read free on Folio", w - pad, h - pad - (story ? 22 : 16));
    ctx.textAlign = "left";
  };
}
