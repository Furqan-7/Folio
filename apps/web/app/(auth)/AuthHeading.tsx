import type { ReactNode } from "react";

/** The landing page's two-tone heading, at form size. */
export function AuthHeading({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="text-[28px] font-medium leading-[34px] tracking-[-0.045em]">
        <span className="block text-white">{title}</span>
        {sub && <span className="block text-[#a9a9a9]">{sub}</span>}
      </h1>
      {children && <div className="mt-4 text-[13.5px] leading-[21px] tracking-[-0.01em] text-[#a8a8a8]">{children}</div>}
    </div>
  );
}
