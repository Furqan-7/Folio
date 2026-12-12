"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "../../../lib/client";
import { btn } from "../../../components/site/ui";

export function Withdraw({ id }: { id: string }) {
  const router = useRouter();
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    const res = await api(`/me/submissions/${id}`, { method: "DELETE" });
    if (!res.ok) return setError(res.error);
    router.push("/submissions");
    router.refresh();
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      {sure ? (
        <>
          <span className="text-[12.5px] text-[#8a8a8a]">Withdraw it and delete the file?</span>
          <button type="button" onClick={go} className={btn.secondary}>
            Withdraw
          </button>
          <button type="button" onClick={() => setSure(false)} className={btn.text}>
            Keep it
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setSure(true)} className={`${btn.text} text-[#8a8a8a]`}>
          Withdraw this submission
        </button>
      )}
      {error && <span className="text-[12px] text-[#e3a9a9]">{error}</span>}
    </div>
  );
}
