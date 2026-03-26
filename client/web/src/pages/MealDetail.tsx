import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../lib/api";
import type { Meal } from "../lib/types";

export default function MealDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [meal, setMeal] = useState<Meal | null>(null);

  useEffect(() => {
    if (id) api.getMeal(id).then(setMeal);
  }, [id]);

  if (!meal) return <div className="p-6 text-slate-400">Loading...</div>;

  const handleDelete = async () => {
    if (id) {
      await api.deleteMeal(id);
      navigate("/");
    }
  };

  return (
    <div className="p-4 max-w-lg mx-auto">
      <button onClick={() => navigate("/")} className="text-slate-400 text-sm mb-4 hover:text-slate-200">
        &larr; Back
      </button>

      <div className="bg-slate-800 rounded-xl p-4 border border-slate-700 mb-4">
        <div className="flex justify-between items-center mb-3">
          <div>
            <div className="text-xs text-slate-500">{meal.time} &middot; {meal.meal_type}</div>
            <div className="text-lg font-semibold text-slate-100">{meal.date}</div>
          </div>
          <div className="text-2xl font-bold text-[#FF5A2D]">{Math.round(meal.total_calories)} kcal</div>
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr className="text-slate-500 text-xs">
              <th className="text-left pb-2">Item</th>
              <th className="text-right pb-2">Qty</th>
              <th className="text-right pb-2">Kcal</th>
              <th className="text-right pb-2">P</th>
              <th className="text-right pb-2">C</th>
              <th className="text-right pb-2">F</th>
            </tr>
          </thead>
          <tbody>
            {meal.items.map((item, i) => (
              <tr key={i} className="border-t border-slate-700">
                <td className="py-2 text-slate-200">{item.name}</td>
                <td className="text-right text-slate-400">{item.quantity_grams}g</td>
                <td className="text-right text-slate-200">{Math.round(item.calories)}</td>
                <td className="text-right text-slate-400">{Math.round(item.protein)}</td>
                <td className="text-right text-slate-400">{Math.round(item.carbs)}</td>
                <td className="text-right text-slate-400">{Math.round(item.fat)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-600 font-semibold">
              <td className="py-2 text-slate-100">Total</td>
              <td></td>
              <td className="text-right text-slate-100">{Math.round(meal.total_calories)}</td>
              <td className="text-right text-slate-300">{Math.round(meal.total_protein)}</td>
              <td className="text-right text-slate-300">{Math.round(meal.total_carbs)}</td>
              <td className="text-right text-slate-300">{Math.round(meal.total_fat)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="flex gap-3">
        <button
          onClick={handleDelete}
          className="flex-1 py-2.5 rounded-xl border border-red-500/30 text-red-400 hover:bg-red-500/10 transition-colors text-sm"
        >
          Delete Meal
        </button>
      </div>
    </div>
  );
}
