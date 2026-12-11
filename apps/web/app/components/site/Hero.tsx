import Link from "next/link";
import { TextGlobe } from "./TextGlobe";
import { btn } from "./ui";

export function Hero() {
  return (
    <section className="relative -mt-[62px] pt-[clamp(140px,18.6vw,268px)]">
      <div className="relative z-10 mx-auto flex max-w-[1144px] flex-col items-center px-6 text-center lg:px-0">
        <h1 className="text-[clamp(32px,3.2vw,46px)] font-medium leading-[1.04] tracking-[-0.045em]">
          <span className="block text-white">Read the classics.</span>
          <span className="block text-[#a9a9a9]">Or have them read to you.</span>
        </h1>
        <p className="mt-[22px] text-[15px] leading-[23px] tracking-[-0.01em] text-[#bcbcbc]">
          A library of public domain books with a calm reader, a natural voice
          <br className="hidden sm:block" /> and short summaries. A daily streak keeps you coming back.
        </p>
        <Link href="/signup" className={`${btn.primary} mt-[31px] text-[11px]`}>
          Start reading free
        </Link>
      </div>
      <TextGlobe className="relative z-0 -mt-[min(89px,6.18vw)] block h-[min(346px,24.03vw)] w-full" />
    </section>
  );
}
