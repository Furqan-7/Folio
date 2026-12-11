"use client";

import type { ReaderSettings, Theme } from "./Reader";

/** Reader themes. Dark matches the rest of Folio; light and sepia are for daylight and long sessions. */
export const THEMES = {
  dark: { label: "Dark", bg: "#0f0f0f", fg: "#d9d9d9", muted: "#7a7a7a", rule: "#242424", bar: "rgba(15,15,15,0.88)", panel: "#161616", hlAlpha: "0.32" },
  sepia: { label: "Sepia", bg: "#f3ead8", fg: "#3d3124", muted: "#8a7a66", rule: "#e0d3ba", bar: "rgba(243,234,216,0.9)", panel: "#f8f1e3", hlAlpha: "0.45" },
  light: { label: "Light", bg: "#fbfbfa", fg: "#1c1c1c", muted: "#7c7c7c", rule: "#e6e6e3", bar: "rgba(251,251,250,0.9)", panel: "#ffffff", hlAlpha: "0.4" },
} as const;

const FONTS: { value: ReaderSettings["font"]; label: string; stack: string }[] = [
  { value: "serif", label: "Serif", stack: "Georgia, serif" },
  { value: "sans", label: "Sans", stack: "var(--font-sans)" },
  { value: "mono", label: "Mono", stack: "var(--font-mono)" },
];
const SPACING = [
  { value: 1.5, label: "Tight" },
  { value: 1.7, label: "Normal" },
  { value: 1.95, label: "Loose" },
];
const WIDTHS = [
  { value: 54, label: "Narrow" },
  { value: 66, label: "Medium" },
  { value: 80, label: "Wide" },
];

export function SettingsPanel({
  settings,
  onChange,
  onClose,
  theme,
}: {
  settings: ReaderSettings;
  onChange: (s: ReaderSettings) => void;
  onClose: () => void;
  theme: Theme;
}) {
  const set = <K extends keyof ReaderSettings>(k: K, v: ReaderSettings[K]) => onChange({ ...settings, [k]: v });
  const seg = (on: boolean) => ({
    background: on ? theme.fg : "transparent",
    color: on ? theme.bg : theme.fg,
    borderColor: theme.rule,
  });
  return (
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Reading settings"
        className="absolute right-3 top-[62px] w-[min(94vw,320px)] rounded-[12px] border p-4 shadow-2xl sm:right-6"
        style={{ background: theme.panel, borderColor: theme.rule, color: theme.fg, fontFamily: "var(--font-sans)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <Row label="Theme" theme={theme}>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(THEMES) as (keyof typeof THEMES)[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => set("theme", k)}
                aria-pressed={settings.theme === k}
                className="flex h-[40px] items-center justify-center rounded-[8px] border text-[12px] font-medium"
                style={{ background: THEMES[k].bg, color: THEMES[k].fg, borderColor: settings.theme === k ? theme.fg : THEMES[k].rule, borderWidth: settings.theme === k ? 2 : 1 }}
              >
                {THEMES[k].label}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Font" theme={theme}>
          <div className="grid grid-cols-3 overflow-hidden rounded-[8px] border" style={{ borderColor: theme.rule }}>
            {FONTS.map((f) => (
              <button key={f.value} type="button" onClick={() => set("font", f.value)} aria-pressed={settings.font === f.value} className="h-[34px] text-[13px]" style={{ ...seg(settings.font === f.value), fontFamily: f.stack }}>
                {f.label}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Size" theme={theme}>
          <div className="flex items-center justify-between rounded-[8px] border" style={{ borderColor: theme.rule }}>
            <button type="button" onClick={() => set("fontSize", Math.max(14, settings.fontSize - 1))} disabled={settings.fontSize <= 14} className="h-[34px] w-[56px] text-[13px] disabled:opacity-30" aria-label="Smaller text">
              A−
            </button>
            <span className="font-mono text-[11px]" style={{ color: theme.muted }}>
              {settings.fontSize}px
            </span>
            <button type="button" onClick={() => set("fontSize", Math.min(30, settings.fontSize + 1))} disabled={settings.fontSize >= 30} className="h-[34px] w-[56px] text-[16px] disabled:opacity-30" aria-label="Larger text">
              A+
            </button>
          </div>
        </Row>
        <Row label="Line spacing" theme={theme}>
          <div className="grid grid-cols-3 overflow-hidden rounded-[8px] border" style={{ borderColor: theme.rule }}>
            {SPACING.map((s) => (
              <button key={s.value} type="button" onClick={() => set("lineHeight", s.value)} aria-pressed={settings.lineHeight === s.value} className="h-[34px] text-[12px]" style={seg(settings.lineHeight === s.value)}>
                {s.label}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Width" theme={theme} last>
          <div className="grid grid-cols-3 overflow-hidden rounded-[8px] border" style={{ borderColor: theme.rule }}>
            {WIDTHS.map((w) => (
              <button key={w.value} type="button" onClick={() => set("width", w.value)} aria-pressed={settings.width === w.value} className="h-[34px] text-[12px]" style={seg(settings.width === w.value)}>
                {w.label}
              </button>
            ))}
          </div>
        </Row>
        <p className="mt-3 text-[11px]" style={{ color: theme.muted }}>
          Saved to your account, so every device opens the same way.
        </p>
      </div>
    </div>
  );
}

function Row({ label, theme, children, last = false }: { label: string; theme: Theme; children: React.ReactNode; last?: boolean }) {
  return (
    <div className={last ? "" : "mb-4"}>
      <p className="mb-2 font-mono text-[10.5px]" style={{ color: theme.muted }}>
        {label}
      </p>
      {children}
    </div>
  );
}
