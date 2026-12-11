// Plain values live here, not in the "use client" Fields file, so server components can import them.
/**
 * Inputs in the landing page's language: the secondary button's surface (#141414 on a #2b2b2b
 * hairline, 7px radius), 40px tall, mono captions for help and errors.
 */
export const inputBase =
  "block rounded-[7px] border border-[#2b2b2b] bg-[#141414] px-3 text-[13.5px] tracking-[-0.01em] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] outline-none transition-colors placeholder:text-[#555] hover:border-[#363636] focus:border-[#6a6a6a] focus:bg-[#171717] aria-[invalid=true]:border-[#8a4a4a] disabled:opacity-60";
export const inputClass = `h-[40px] w-full ${inputBase}`;
