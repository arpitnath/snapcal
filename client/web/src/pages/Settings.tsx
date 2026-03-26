import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import type { UserProfile } from "../lib/types";

const PRESETS = {
  balanced: { protein: 30, carbs: 40, fat: 30, label: "Balanced" },
  high_protein: { protein: 40, carbs: 30, fat: 30, label: "High Protein" },
  low_carb: { protein: 35, carbs: 25, fat: 40, label: "Low Carb" },
};

const REGIONS = [
  "north_indian",
  "south_indian",
  "bengali",
  "assamese_ne",
  "maharashtrian",
  "punjabi",
  "other",
];

export default function Settings() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.getProfile().then(setProfile);
  }, []);

  if (!profile) return <div className="p-6 text-slate-400">Loading...</div>;

  const handleSave = async () => {
    await api.updateProfile(profile);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const applyPreset = (key: keyof typeof PRESETS) => {
    const p = PRESETS[key];
    setProfile({ ...profile, protein_target_pct: p.protein, carbs_target_pct: p.carbs, fat_target_pct: p.fat });
  };

  return (
    <div className="p-4 max-w-lg mx-auto">
      <button onClick={() => navigate("/")} className="text-slate-400 text-sm mb-4 hover:text-slate-200">
        &larr; Back
      </button>

      <h1 className="text-xl font-semibold text-slate-100 mb-4">Settings</h1>

      {/* Calorie Target */}
      <div className="bg-slate-800 rounded-xl p-4 border border-slate-700 mb-4">
        <label className="text-sm text-slate-400 block mb-1">Daily Calorie Target</label>
        <input
          type="number"
          value={profile.daily_calorie_target}
          onChange={(e) => setProfile({ ...profile, daily_calorie_target: Number(e.target.value) })}
          className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-lg"
        />
      </div>

      {/* Macro Split */}
      <div className="bg-slate-800 rounded-xl p-4 border border-slate-700 mb-4">
        <label className="text-sm text-slate-400 block mb-2">Macro Split</label>
        <div className="flex gap-2 mb-3">
          {Object.entries(PRESETS).map(([key, p]) => (
            <button
              key={key}
              onClick={() => applyPreset(key as keyof typeof PRESETS)}
              className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                profile.protein_target_pct === p.protein &&
                profile.carbs_target_pct === p.carbs &&
                profile.fat_target_pct === p.fat
                  ? "bg-[#FF5A2D] text-white"
                  : "bg-slate-700 text-slate-300 hover:bg-slate-600"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Protein %", key: "protein_target_pct" as const },
            { label: "Carbs %", key: "carbs_target_pct" as const },
            { label: "Fat %", key: "fat_target_pct" as const },
          ].map((m) => (
            <div key={m.key}>
              <label className="text-xs text-slate-500 block mb-1">{m.label}</label>
              <input
                type="number"
                value={profile[m.key]}
                onChange={(e) => setProfile({ ...profile, [m.key]: Number(e.target.value) })}
                className="w-full bg-slate-900 border border-slate-600 rounded-lg px-2 py-1.5 text-slate-100 text-center text-sm"
              />
            </div>
          ))}
        </div>
        <div className="text-xs text-slate-500 mt-2 text-center">
          Total: {profile.protein_target_pct + profile.carbs_target_pct + profile.fat_target_pct}%
          {profile.protein_target_pct + profile.carbs_target_pct + profile.fat_target_pct !== 100 && (
            <span className="text-amber-400 ml-1">(should be 100%)</span>
          )}
        </div>
      </div>

      {/* Region */}
      <div className="bg-slate-800 rounded-xl p-4 border border-slate-700 mb-4">
        <label className="text-sm text-slate-400 block mb-1">Regional Cuisine Preference</label>
        <select
          value={profile.region}
          onChange={(e) => setProfile({ ...profile, region: e.target.value })}
          className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-slate-100"
        >
          {REGIONS.map((r) => (
            <option key={r} value={r}>
              {r.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
            </option>
          ))}
        </select>
      </div>

      {/* Save */}
      <button
        onClick={handleSave}
        className={`w-full py-3 rounded-xl font-medium text-lg transition-colors ${
          saved ? "bg-green-600 text-white" : "bg-[#FF5A2D] text-white hover:bg-[#FF7A4D]"
        }`}
      >
        {saved ? "Saved!" : "Save Settings"}
      </button>
    </div>
  );
}
