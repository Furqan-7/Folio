"use client";
import { useRef } from "react";
import { Bookplate, DateStamp } from "../objects/Bookplate";
import { Wordmark } from "../objects/Wordmark";
import { ButtonLink, container } from "../ui";
import { useScrollProgress } from "../useScroll";
import { Footer } from "./Footer";

export function Closing() {
  const stage = useRef<HTMLDivElement>(null);
  const p = useScrollProgress(stage, { from: 0.95, to: 0.4 });
  const stamped = p > 0.7;
  const word = useRef<HTMLDivElement>(null);
  const wp = useScrollProgress(word, { from: 1, to: 0.55 });

  return (
    <>
      <section className={`${container} grid items-center gap-16 md:grid-cols-2`}>
        <div>
          <h2 className="text-[44px] font-medium leading-[48px] tracking-[-0.05em] md:text-[52px] md:leading-[56px]">
            <span className="block text-white">Start a book tonight.</span>
            <span className="block text-[#a9a9a9]">Finish one this month.</span>
          </h2>
          <p className="mt-6 max-w-[420px] text-[15px] leading-[23px] tracking-[-0.01em] text-[#bcbcbc]">
            Make a free account, pick a classic, and read or listen for ten minutes. Tomorrow, your streak will be waiting.
          </p>
          <div className="mt-8 flex gap-3">
            <ButtonLink href="/signup" variant="primary" className="h-[38px] text-[12px]">
              Start reading free
            </ButtonLink>
            <ButtonLink href="/signin" variant="secondary" className="h-[38px] text-[12px]">
              Sign in
            </ButtonLink>
          </div>
        </div>
        <div ref={stage} className="relative mx-auto aspect-[460/440] w-full max-w-[460px]">
          <Bookplate
            className="absolute left-[14%] top-[3%] w-[60%] transition-transform duration-500 ease-out"
            style={{ transform: `rotate(${-9 + 6 * p}deg) translateY(${(1 - p) * 24}px)` }}
          />
          <DateStamp
            className={`absolute left-[54%] top-[50%] w-[38%] transition-[opacity,scale] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${
              stamped ? "scale-100 opacity-90" : "scale-[1.6] opacity-0"
            }`}
            style={{ rotate: "-14deg" }}
          />
        </div>
      </section>
      <Footer>
        <div ref={word} className={`${container} overflow-hidden`}>
          <div className="translate-y-[9%]">
            <Wordmark word="folio" p={wp} />
          </div>
        </div>
      </Footer>
    </>
  );
}
