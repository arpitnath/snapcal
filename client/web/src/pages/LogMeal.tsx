import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import type { AnalysisResult, HITLQuestion, MealItem } from "../lib/types";

type Step = "upload" | "analyzing" | "review" | "confirm";

export default function LogMeal() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("upload");
  const [photo, setPhoto] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [hitlAnswers, setHitlAnswers] = useState<Record<string, string>>({});
  const [items, setItems] = useState<MealItem[]>([]);

  const handlePhoto = useCallback(async (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result as string).split(",")[1];
      setPhoto(reader.result as string);
      setStep("analyzing");

      const result = await api.analyze(base64);
      setAnalysis(result);
      setItems(result.items);
      setStep(result.hitl_questions?.length ? "review" : "confirm");
    };
    reader.readAsDataURL(file);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file?.type.startsWith("image/")) handlePhoto(file);
    },
    [handlePhoto],
  );

  const answerQuestion = (qId: string, answer: string) => {
    const next = { ...hitlAnswers, [qId]: answer };
    setHitlAnswers(next);
    const questions = analysis?.hitl_questions || [];
    const allAnswered = questions.every((q) => next[q.id]);
    if (allAnswered) setStep("confirm");
  };

  const handleConfirm = async () => {
    await api.confirmMeal(items, "meal", hitlAnswers);
    navigate("/");
  };

  return (
    <div className="p-4 max-w-lg mx-auto">
      <button onClick={() => navigate("/")} className="text-slate-400 text-sm mb-4 hover:text-slate-200">
        &larr; Back
      </button>

      {/* Upload */}
      {step === "upload" && (
        <div
          onDrop={handleDrop}
          onDragOver={(e) => e.preventDefault()}
          className="border-2 border-dashed border-slate-600 rounded-xl p-8 text-center cursor-pointer hover:border-[#FF5A2D] transition-colors"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mx-auto mb-3 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <p className="text-slate-300 mb-2">Take a photo or drag & drop</p>
          <p className="text-slate-500 text-sm mb-4">Snap your meal for instant analysis</p>
          <label className="inline-block bg-[#FF5A2D] text-white px-6 py-2.5 rounded-lg cursor-pointer font-medium hover:bg-[#FF7A4D] transition-colors">
            Choose Photo
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handlePhoto(e.target.files[0])}
            />
          </label>
        </div>
      )}

      {/* Analyzing */}
      {step === "analyzing" && (
        <div className="text-center py-12">
          {photo && <img src={photo} alt="Meal" className="w-full max-h-64 object-cover rounded-xl mb-4" />}
          <div className="animate-pulse text-slate-300">Analyzing your meal...</div>
        </div>
      )}

      {/* Review — HITL Questions */}
      {step === "review" && analysis && (
        <div>
          {photo && <img src={photo} alt="Meal" className="w-full max-h-48 object-cover rounded-xl mb-4" />}

          {/* Items detected */}
          <div className="bg-slate-800 rounded-xl p-4 border border-slate-700 mb-4">
            <h3 className="text-sm font-medium text-slate-400 mb-2">Items detected</h3>
            {items.map((item, i) => (
              <div key={i} className="flex justify-between py-1.5 border-b border-slate-700 last:border-0">
                <span className="text-slate-200">{item.name}</span>
                <span className="text-slate-400">{Math.round(item.calories)} kcal</span>
              </div>
            ))}
          </div>

          {/* Questions */}
          <div className="space-y-3">
            {analysis.hitl_questions
              ?.filter((q) => !hitlAnswers[q.id])
              .map((q) => (
                <QuestionCard key={q.id} question={q} onAnswer={(a) => answerQuestion(q.id, a)} />
              ))}
          </div>

          {/* Answered */}
          {Object.keys(hitlAnswers).length > 0 && (
            <div className="mt-3 space-y-1">
              {Object.entries(hitlAnswers).map(([qId, answer]) => (
                <div key={qId} className="text-sm text-slate-500">
                  Answered: <span className="text-slate-300">{answer}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Confirm */}
      {step === "confirm" && items.length > 0 && (
        <div>
          {photo && <img src={photo} alt="Meal" className="w-full max-h-48 object-cover rounded-xl mb-4" />}

          <div className="bg-slate-800 rounded-xl p-4 border border-slate-700 mb-4">
            <h3 className="text-sm font-medium text-slate-400 mb-3">Meal Breakdown</h3>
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
                {items.map((item, i) => (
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
            </table>
          </div>

          <div className="bg-slate-800 rounded-xl p-4 border border-[#FF5A2D] mb-4">
            <div className="text-center">
              <div className="text-3xl font-bold text-slate-100">
                {Math.round(items.reduce((a, i) => a + i.calories, 0))}
              </div>
              <div className="text-slate-400 text-sm">total kcal</div>
            </div>
          </div>

          <button
            onClick={handleConfirm}
            className="w-full bg-[#FF5A2D] text-white py-3 rounded-xl font-medium text-lg hover:bg-[#FF7A4D] transition-colors"
          >
            Confirm & Log
          </button>
        </div>
      )}
    </div>
  );
}

function QuestionCard({ question, onAnswer }: { question: HITLQuestion; onAnswer: (a: string) => void }) {
  return (
    <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
      <p className="text-slate-200 mb-3">{question.question}</p>
      <div className="flex flex-wrap gap-2">
        {question.options?.map((opt) => (
          <button
            key={opt}
            onClick={() => onAnswer(opt)}
            className="px-4 py-2 rounded-lg bg-slate-700 text-slate-200 hover:bg-[#FF5A2D] hover:text-white transition-colors text-sm"
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}
