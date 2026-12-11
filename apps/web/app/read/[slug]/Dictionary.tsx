"use client";

import { useEffect, useState } from "react";
import { api } from "../../lib/client";
import type { Theme } from "./Reader";

interface Entry {
  word: string;
  phonetic: string | null;
  meanings: { partOfSpeech: string; definitions: { definition: string; example: string | null }[] }[];
  source: { name: string; url: string; license: string; licenseUrl: string };
}

export function Dictionary({ word, theme, onClose }: { word: string; theme: Theme; onClose: () => void }) {
  const [state, setState] = useState<{ entry?: Entry; error?: string }>({});
  useEffect(() => {
    let live = true;
    api<{ entry: Entry }>(`/dictionary/${encodeURIComponent(word.toLowerCase())}`, { method: "GET" }).then((r) => {
      if (live) setState(r.ok ? { entry: r.data.entry } : { error: r.error });
    });
    return () => {
      live = false;
    };
  }, [word]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label={`Dictionary: ${word}`}
        className="max-h-[70vh] w-full max-w-[440px] overflow-y-auto rounded-[12px] border p-5 shadow-2xl"
        style={{ background: theme.panel, borderColor: theme.rule, color: theme.fg, fontFamily: "var(--font-sans)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[22px] font-medium tracking-[-0.03em]">{state.entry?.word ?? word}</p>
            {state.entry?.phonetic && (
              <p className="font-mono text-[12px]" style={{ color: theme.muted }}>
                {state.entry.phonetic}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} className="text-[20px] leading-none" style={{ color: theme.muted }} aria-label="Close">
            ×
          </button>
        </div>
        {!state.entry && !state.error && (
          <p className="mt-4 text-[13px]" style={{ color: theme.muted }}>
            Looking it up…
          </p>
        )}
        {state.error && <p className="mt-4 text-[13px]" style={{ color: theme.muted }}>{state.error}</p>}
        {state.entry && (
          <>
            <div className="mt-4 space-y-4">
              {state.entry.meanings.map((m, i) => (
                <div key={i}>
                  <p className="font-mono text-[10.5px] italic" style={{ color: theme.muted }}>
                    {m.partOfSpeech}
                  </p>
                  <ol className="mt-1.5 list-decimal space-y-1.5 pl-5 text-[13.5px] leading-5">
                    {m.definitions.map((d, j) => (
                      <li key={j}>
                        {d.definition}
                        {d.example && (
                          <span className="mt-0.5 block text-[12.5px] italic" style={{ color: theme.muted }}>
                            “{d.example}”
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
            <p className="mt-5 border-t pt-3 text-[10.5px] leading-4" style={{ borderColor: theme.rule, color: theme.muted }}>
              From{" "}
              <a href={state.entry.source.url} target="_blank" rel="noreferrer" className="underline">
                {state.entry.source.name}
              </a>
              , shared under{" "}
              <a href={state.entry.source.licenseUrl} target="_blank" rel="noreferrer" className="underline">
                {state.entry.source.license}
              </a>
              .
            </p>
          </>
        )}
      </div>
    </div>
  );
}
