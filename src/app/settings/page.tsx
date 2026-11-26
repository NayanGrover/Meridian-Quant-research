"use client";

import { useEffect, useState } from "react";
import { Settings as SettingsIcon, Check } from "lucide-react";
import { Card, DisclaimerBanner } from "@/components/ui";

const THEMES = [
  { key: "professional-light", label: "Professional Light" },
  { key: "professional-dark", label: "Professional Dark" },
  { key: "graphite", label: "Graphite" },
  { key: "midnight", label: "Midnight Blue" },
];

interface Settings {
  theme: string;
  layoutMode: string;
  userLevel: string;
  defaultHorizon: number;
  defaultConfidence: number;
  defaultModelMode: string;
  arimaMaxP: number;
  arimaMaxD: number;
  arimaMaxQ: number;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((json) => {
        if (json.settings) setSettings(json.settings);
        const theme = json.settings?.theme ?? "professional-light";
        document.documentElement.setAttribute("data-theme", theme);
      });
  }, []);

  async function save(patch: Partial<Settings>) {
    const next = { ...settings, ...patch } as Settings;
    setSettings(next);
    if (patch.theme) document.documentElement.setAttribute("data-theme", patch.theme);
    await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  if (!settings) return <div className="max-w-3xl mx-auto px-6 py-10"><Card><p className="text-sm" style={{ color: "var(--text-muted)" }}>Loading settings…</p></Card></div>;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold flex items-center gap-2" style={{ color: "var(--text)" }}>
          <SettingsIcon size={20} style={{ color: "var(--accent)" }} /> Settings
        </h1>
        {saved && <span className="text-xs flex items-center gap-1" style={{ color: "var(--positive)" }}><Check size={13} /> Saved</span>}
      </div>

      <Card>
        <p className="text-sm font-semibold mb-3">Theme</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {THEMES.map((t) => (
            <button
              key={t.key}
              onClick={() => save({ theme: t.key })}
              className="px-3 py-2.5 rounded-lg text-xs font-medium border"
              style={{
                borderColor: settings.theme === t.key ? "var(--accent)" : "var(--border)",
                background: settings.theme === t.key ? "var(--accent-soft)" : "transparent",
                color: settings.theme === t.key ? "var(--accent-strong)" : "var(--text)",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <p className="text-sm font-semibold mb-3">Analysis Preferences</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs block mb-1.5" style={{ color: "var(--text-muted)" }}>Default Forecast Horizon (trading days)</label>
            <select
              value={settings.defaultHorizon}
              onChange={(e) => save({ defaultHorizon: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg text-sm border"
              style={{ borderColor: "var(--border)", background: "var(--surface)" }}
            >
              {[5, 10, 30, 60, 90, 180, 365].map((h) => (
                <option key={h} value={h}>{h} days</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs block mb-1.5" style={{ color: "var(--text-muted)" }}>Model Mode</label>
            <select
              value={settings.defaultModelMode}
              onChange={(e) => save({ defaultModelMode: e.target.value })}
              className="w-full px-3 py-2 rounded-lg text-sm border"
              style={{ borderColor: "var(--border)", background: "var(--surface)" }}
            >
              <option value="automatic">Automatic</option>
              <option value="manual">Manual</option>
            </select>
          </div>
          <div>
            <label className="text-xs block mb-1.5" style={{ color: "var(--text-muted)" }}>Experience Level</label>
            <select
              value={settings.userLevel}
              onChange={(e) => save({ userLevel: e.target.value })}
              className="w-full px-3 py-2 rounded-lg text-sm border"
              style={{ borderColor: "var(--border)", background: "var(--surface)" }}
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>
          <div>
            <label className="text-xs block mb-1.5" style={{ color: "var(--text-muted)" }}>Default View</label>
            <select
              value={settings.layoutMode}
              onChange={(e) => save({ layoutMode: e.target.value })}
              className="w-full px-3 py-2 rounded-lg text-sm border"
              style={{ borderColor: "var(--border)", background: "var(--surface)" }}
            >
              <option value="guided">Guided Phase Mode</option>
              <option value="dashboard">Professional Dashboard Mode</option>
            </select>
          </div>
        </div>
      </Card>

      <Card>
        <p className="text-sm font-semibold mb-3">Model Search Ranges (Advanced)</p>
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="text-xs block mb-1.5" style={{ color: "var(--text-muted)" }}>Max AR (p)</label>
            <input type="number" min={0} max={5} value={settings.arimaMaxP} onChange={(e) => save({ arimaMaxP: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg text-sm border" style={{ borderColor: "var(--border)", background: "var(--surface)" }} />
          </div>
          <div>
            <label className="text-xs block mb-1.5" style={{ color: "var(--text-muted)" }}>Max Diff (d)</label>
            <input type="number" min={0} max={2} value={settings.arimaMaxD} onChange={(e) => save({ arimaMaxD: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg text-sm border" style={{ borderColor: "var(--border)", background: "var(--surface)" }} />
          </div>
          <div>
            <label className="text-xs block mb-1.5" style={{ color: "var(--text-muted)" }}>Max MA (q)</label>
            <input type="number" min={0} max={5} value={settings.arimaMaxQ} onChange={(e) => save({ arimaMaxQ: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg text-sm border" style={{ borderColor: "var(--border)", background: "var(--surface)" }} />
          </div>
        </div>
      </Card>

      <DisclaimerBanner />
    </div>
  );
}
