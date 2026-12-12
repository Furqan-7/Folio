import type { Metadata } from "next";
import type { Genre } from "../../lib/library";
import { apiGet, requireMe } from "../../lib/server";
import { Onboarding } from "./Onboarding";

export const metadata: Metadata = { title: "Welcome", robots: { index: false } };

export default async function WelcomePage() {
  const me = await requireMe("/welcome");
  const { data } = await apiGet<{ genres: Genre[] }>("/genres");
  const genres = (data?.genres ?? []).filter((g) => (g.bookCount ?? 0) > 0);
  return (
    <div className="mx-auto max-w-[640px]">
      <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
        <span className="block text-white">Welcome, {me.name.split(" ")[0]}.</span>
        <span className="block text-[#a9a9a9]">Three questions, then the library.</span>
      </h1>
      <Onboarding genres={genres} />
    </div>
  );
}
