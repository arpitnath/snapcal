import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { api } from "../lib/api";
import type { DailySummary, WeekSummary } from "../lib/types";

export default function Dashboard() {
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [week, setWeek] = useState<WeekSummary | null>(null);

  useEffect(() => {
    api.getSummary().then(setSummary);
    api.getWeekSummary().then(setWeek);
  }, []);

  if (!summary) return <div className="p-6 text-slate-400">Loading...</div>;

  const { totals, targets, remaining } = summary;
  const progress = Math.min((totals.calories / targets.calories) * 100, 100);

  return (
    <div className="p-4 pb-24 max-w-lg mx-auto">
      {/* Calorie Summary Card */}
      <div className="bg-slate-800 rounded-xl p-5 mb-4 border border-slate-700">
        <div className="text-sm text-slate-400 mb-1">Today's Calories</div>
        <div className="flex items-baseline gap-1 mb-3">
          <span className="text-4xl font-bold text-slate-100">{Math.round(totals.calories)}</span>
          <span className="text-slate-400">/ {targets.calories} kcal</span>
        </div>
        <div className="w-full bg-slate-700 rounded-full h-3 mb-2">
          <div
            className="h-3 rounded-full transition-all"
            style={{
              width: `${progress}%`,
              backgroundColor: progress > 100 ? "#EF4444" : "#FF5A2D",
            }}
          />
        </div>
        <div className="text-sm text-slate-400">
          {remaining.calories > 0
            ? `${Math.round(remaining.calories)} kcal remaining`
            : `${Math.abs(Math.round(remaining.calories))} kcal over target`}
        </div>
      </div>

      {/* Macro Cards */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        {[
          { label: "Protein", value: totals.protein, target: targets.protein, color: "#3B82F6" },
          { label: "Carbs", value: totals.carbs, target: targets.carbs, color: "#F59E0B" },
          { label: "Fat", value: totals.fat, target: targets.fat, color: "#8B5CF6" },
        ].map((m) => (
          <div key={m.label} className="bg-slate-800 rounded-xl p-3 border border-slate-700">
            <div className="text-xs text-slate-400">{m.label}</div>
            <div className="text-lg font-semibold text-slate-100">{Math.round(m.value)}g</div>
            <div className="text-xs text-slate-500">/ {m.target}g</div>
            <div className="w-full bg-slate-700 rounded-full h-1.5 mt-1">
              <div
                className="h-1.5 rounded-full"
                style={{ width: `${Math.min((m.value / m.target) * 100, 100)}%`, backgroundColor: m.color }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Meal Log */}
      <div className="mb-4">
        <h2 className="text-sm font-medium text-slate-400 mb-2">Today's Meals</h2>
        {summary.meals.length === 0 ? (
          <div className="text-slate-500 text-sm py-4 text-center">No meals logged yet</div>
        ) : (
          summary.meals.map((meal) => (
            <Link
              key={meal.id}
              to={`/meal/${meal.id}`}
              className="block bg-slate-800 rounded-xl p-4 mb-2 border border-slate-700 no-underline"
            >
              <div className="flex justify-between items-start">
                <div>
                  <div className="text-xs text-slate-500 mb-0.5">
                    {meal.time} &middot; {meal.meal_type}
                  </div>
                  <div className="text-sm text-slate-200">{meal.items_summary}</div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-semibold text-slate-100">{meal.calories}</div>
                  <div className="text-xs text-slate-500">kcal</div>
                </div>
              </div>
            </Link>
          ))
        )}
      </div>

      {/* Week Chart */}
      {week && (
        <div className="bg-slate-800 rounded-xl p-4 border border-slate-700 mb-4">
          <h2 className="text-sm font-medium text-slate-400 mb-3">This Week</h2>
          <ResponsiveContainer width="100%" height={150}>
            <BarChart data={week.days}>
              <XAxis
                dataKey="date"
                tickFormatter={(d: string) => new Date(d + "T12:00").toLocaleDateString("en", { weekday: "short" })}
                tick={{ fontSize: 11, fill: "#94A3B8" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis hide />
              <Tooltip
                contentStyle={{ background: "#1E293B", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }}
                labelFormatter={(d) => new Date(String(d) + "T12:00").toLocaleDateString("en", { month: "short", day: "numeric" })}
                formatter={(v) => [`${v} kcal`, "Calories"]}
              />
              <Bar dataKey="calories" fill="#FF5A2D" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* FAB */}
      <Link
        to="/log"
        className="fixed bottom-6 right-6 w-14 h-14 bg-[#FF5A2D] rounded-full flex items-center justify-center shadow-lg hover:bg-[#FF7A4D] transition-colors no-underline"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
        </svg>
      </Link>
    </div>
  );
}
