"use client";
import { useCanvasLoop } from "./objects/canvas";
import { bayer, clamp01, hash, smoothstep } from "./objects/dither";

/**
 * The hero's planet: the top cap of a huge sphere whose surface is lines of text, wrapping round it
 * and turning slowly. Square dots, ordered (Bayer) dithering, a bright rim and a blurred glow.
 * Laid out on a 1440px frame; scales down below that.
 */
const FRAME = 1440;
const SPIN = 0.025; // rad/s

export function TextGlobe({ className = "" }: { className?: string }) {
  const ref = useCanvasLoop(
    (ctx, w, t) => {
      const h = ctx.canvas.clientHeight;
      const s = w / FRAME;
      const rx = 1150 * s;
      const ry = 900 * s;
      const cx = w / 2;
      const cy = 84 * s + ry;
      const pitch = Math.max(3, 4.6 * s);
      const dot = Math.max(1.2, 1.9 * s);
      const rot = t * SPIN;
      // Light from above and slightly in front.
      const L = [0.0, 0.78, 0.62] as const;

      for (let j = 0, y = pitch / 2; y < h; j++, y += pitch) {
        const ny = (y - cy) / ry;
        for (let i = 0, x = pitch / 2; x < w; i++, x += pitch) {
          const nx = (x - cx) / rx;
          const d2 = nx * nx + ny * ny;
          if (d2 >= 1) continue;
          const nz = Math.sqrt(1 - d2);
          const lon = Math.atan2(nx, nz) + rot;

          // Text: lines that follow the rim, snapped to the dot grid so each line stays crisp,
          // with words along each line, turning with the globe.
          const rimY = cy - ry * Math.sqrt(Math.max(0, 1 - nx * nx));
          const depth = Math.floor((y - rimY) / pitch);
          const row = Math.floor(depth / 3);
          const inRow = depth % 3 !== 2;
          const u = lon * 52 + hash(row, 7) * 40;
          const word = Math.floor(u);
          const wordLen = 0.48 + 0.4 * hash(row, word);
          const isInk = depth >= 1 && inRow && u - word < wordLen && hash(word, row * 3.1) > 0.08;

          const lambert = Math.max(0, -nx * L[0] + -ny * L[1] + nz * L[2]);
          const shade = 0.18 + 0.82 * lambert;
          const limb = smoothstep(0.82, 1, Math.sqrt(d2));
          let b = isInk ? 0.25 + 0.75 * shade : limb * 0.5;
          b *= 1 - smoothstep(h * 0.5, h, y) * 0.85; // fade into the page below
          b = clamp01(b);
          if (b <= bayer(i, j)) continue;
          ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.6 * b})`;
          ctx.fillRect(x - dot / 2, y - dot / 2, dot, dot);
        }
      }

      // Atmosphere rim: a crisp line and a blurred glow.
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, Math.PI * 2);
      ctx.filter = `blur(${Math.max(4, 10 * s)}px)`;
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = Math.max(3, 7 * s);
      ctx.stroke();
      ctx.filter = "none";
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    },
    { fps: 20 },
  );
  return <canvas ref={ref} aria-hidden className={className} />;
}
