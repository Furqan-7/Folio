"use client";
import { useMemo, useState } from "react";
import { drawBrand, wrap, ShareDialog, type Draw } from "../../../../components/share/ShareDialog";
import { btn } from "../../../../components/site/ui";
import { hoursAndMinutes } from "../../../../lib/habit";
import type { Wrapped } from "./types";

function wrappedCard(w: Wrapped): Draw {
  return (ctx, width, height, f) => {
    ctx.fillStyle = "#0f0f0f";
    ctx.fillRect(0, 0, width, height);
    const story = height > width;
    const pad = story ? 110 : 72;
    const s = story ? 1 : 0.62;
    ctx.textBaseline = "top";

    ctx.font = `500 ${Math.round(88 * s)}px ${f.sans}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`${w.year}`, pad, pad);
    ctx.fillStyle = "#a9a9a9";
    ctx.fillText(w.complete ? "in books." : "so far.", pad, pad + 96 * s);

    const stats: [string, string][] = [
      [hoursAndMinutes(w.totals.minutes), "with books"],
      [`${w.totals.booksFinished}`, w.totals.booksFinished === 1 ? "book finished" : "books finished"],
      [`${w.totals.daysRead}`, w.totals.daysRead === 1 ? "day reading" : "days reading"],
      [`${w.longestStreak.days}`, w.longestStreak.days === 1 ? "day, longest streak" : "days, longest streak"],
    ];
    const cols = story ? 1 : 2;
    const top = pad + (story ? 320 : 230 * s + 20);
    const rowH = story ? 210 : 120;
    stats.forEach(([n, label], i) => {
      const x = pad + (i % cols) * ((width - pad * 2) / cols);
      const y = top + Math.floor(i / cols) * rowH;
      ctx.font = `500 ${Math.round(story ? 92 : 64)}px ${f.sans}`;
      ctx.fillStyle = "#ffffff";
      ctx.fillText(n, x, y);
      ctx.font = `${Math.round(story ? 30 : 22)}px ${f.sans}`;
      ctx.fillStyle = "#8a8a8a";
      ctx.fillText(label, x, y + (story ? 104 : 72));
    });

    if (story && w.topBooks[0]) {
      const y = top + rowH * 4 + 40;
      ctx.font = `${26}px ${f.mono}`;
      ctx.fillStyle = "#666";
      ctx.fillText("MOST TIME WITH", pad, y);
      ctx.font = `500 ${50}px ${f.sans}`;
      ctx.fillStyle = "#ffffff";
      const lines = wrap(ctx, w.topBooks[0].title, width - pad * 2).slice(0, 2);
      lines.forEach((l, i) => ctx.fillText(l, pad, y + 50 + i * 62));
      ctx.font = `${30}px ${f.sans}`;
      ctx.fillStyle = "#a9a9a9";
      ctx.fillText(w.topBooks[0].author, pad, y + 66 + lines.length * 62);
    }

    ctx.fillStyle = "#2b2b2b";
    ctx.fillRect(pad, height - pad - (story ? 70 : 50), width - pad * 2, 1);
    drawBrand(ctx, pad, height - pad, story ? 1.3 : 0.95, f.sans);
  };
}

export function ShareWrapped({ w }: { w: Wrapped }) {
  const [open, setOpen] = useState(false);
  const draw = useMemo(() => wrappedCard(w), [w]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btn.primary}>
        Share your year
      </button>
      {open && <ShareDialog title={`Your ${w.year} in books`} draw={draw} filename={`folio-wrapped-${w.year}`} feature="wrapped_share" text={`My ${w.year} in books, on Folio`} onClose={() => setOpen(false)} />}
    </>
  );
}
