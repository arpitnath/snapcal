import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { createAnalysisSocket } from "@/lib/websocket";
import { parseAgentResult, type ParsedItem, type ParsedResult } from "@/lib/parse-result";
import { COLORS } from "@/constants/config";

type ToolStatus = { name: string; status: "started" | "completed" };

// --- Components ---

function HealthScoreBar({ score }: { score: number }) {
  const color = score >= 70 ? COLORS.success : score >= 40 ? COLORS.carbs : COLORS.warning;
  return (
    <View className="bg-card rounded-2xl p-4 mb-4">
      <View className="flex-row justify-between items-center mb-2">
        <Text className="text-sm font-semibold text-primary">Health Score</Text>
        <Text className="text-lg font-bold" style={{ color }}>{score}</Text>
      </View>
      <View className="h-2 bg-gray-100 rounded-full overflow-hidden">
        <View
          className="h-2 rounded-full"
          style={{ width: `${score}%`, backgroundColor: color }}
        />
      </View>
      <Text className="text-xs text-secondary mt-1">
        {score >= 70 ? "Great macro balance!" : score >= 40 ? "Decent — could use more protein" : "Consider balancing your macros"}
      </Text>
    </View>
  );
}

function ItemCard({
  item,
  onServingsChange,
}: {
  item: ParsedItem;
  onServingsChange: (delta: number) => void;
}) {
  const adjCal = Math.round(item.calories * item.servings);
  const adjP = Math.round(item.protein * item.servings * 10) / 10;
  const adjC = Math.round(item.carbs * item.servings * 10) / 10;
  const adjF = Math.round(item.fat * item.servings * 10) / 10;

  return (
    <View className="bg-card rounded-2xl p-4 mb-3">
      <View className="flex-row justify-between items-start mb-2">
        <View className="flex-1 mr-3">
          <Text className="text-base font-semibold text-primary">{item.name}</Text>
          {item.quantity_grams > 0 && (
            <Text className="text-xs text-secondary">{item.quantity_grams}g</Text>
          )}
        </View>
        <Text className="text-lg font-bold text-accent">{adjCal} kcal</Text>
      </View>

      {/* Macro pills */}
      <View className="flex-row gap-3 mb-3">
        <Text className="text-xs" style={{ color: COLORS.protein }}>P: {adjP}g</Text>
        <Text className="text-xs" style={{ color: COLORS.carbs }}>C: {adjC}g</Text>
        <Text className="text-xs" style={{ color: COLORS.fat }}>F: {adjF}g</Text>
      </View>

      {/* Serving adjuster */}
      <View className="flex-row items-center justify-between bg-white rounded-xl px-3 py-2">
        <Text className="text-xs text-secondary">Servings</Text>
        <View className="flex-row items-center gap-4">
          <TouchableOpacity
            className="w-8 h-8 rounded-full bg-gray-100 items-center justify-center"
            onPress={() => onServingsChange(-1)}
            disabled={item.servings <= 0.5}
          >
            <Text className="text-primary text-lg font-bold">−</Text>
          </TouchableOpacity>
          <Text className="text-base font-semibold text-primary w-8 text-center">
            {item.servings}
          </Text>
          <TouchableOpacity
            className="w-8 h-8 rounded-full bg-gray-100 items-center justify-center"
            onPress={() => onServingsChange(1)}
          >
            <Text className="text-primary text-lg font-bold">+</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

function MealTotals({ items }: { items: ParsedItem[] }) {
  const totals = items.reduce(
    (acc, item) => ({
      calories: acc.calories + item.calories * item.servings,
      protein: acc.protein + item.protein * item.servings,
      carbs: acc.carbs + item.carbs * item.servings,
      fat: acc.fat + item.fat * item.servings,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  return (
    <View className="bg-primary rounded-2xl p-4 mb-4">
      <Text className="text-white text-sm font-medium mb-2">Meal Total</Text>
      <Text className="text-white text-3xl font-bold mb-2">
        {Math.round(totals.calories)} kcal
      </Text>
      <View className="flex-row gap-4">
        <Text className="text-white/70 text-sm">P: {Math.round(totals.protein)}g</Text>
        <Text className="text-white/70 text-sm">C: {Math.round(totals.carbs)}g</Text>
        <Text className="text-white/70 text-sm">F: {Math.round(totals.fat)}g</Text>
      </View>
    </View>
  );
}

function HITLButtons({
  onSelect,
}: {
  onSelect: (question: string, answer: string) => void;
}) {
  const questions = [
    {
      q: "Was this homemade or restaurant?",
      options: ["Homemade", "Restaurant", "Street Food"],
    },
    {
      q: "How much oil/ghee was used?",
      options: ["Light", "Medium", "Heavy"],
    },
  ];

  return (
    <View className="mb-4">
      <Text className="text-base font-semibold text-primary mb-3">Fix Results</Text>
      {questions.map((item) => (
        <View key={item.q} className="mb-3">
          <Text className="text-sm text-secondary mb-2">{item.q}</Text>
          <View className="flex-row gap-2">
            {item.options.map((opt) => (
              <TouchableOpacity
                key={opt}
                className="bg-card border border-gray-200 rounded-xl px-4 py-2.5"
                onPress={() => onSelect(item.q, opt)}
                activeOpacity={0.7}
              >
                <Text className="text-sm text-primary font-medium">{opt}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

// --- Main Screen ---

export default function ResultScreen() {
  const [streamingText, setStreamingText] = useState("");
  const [thinkingStatus, setThinkingStatus] = useState<string | null>("Connecting...");
  const [tools, setTools] = useState<ToolStatus[]>([]);
  const [isDone, setIsDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCelebration, setShowCelebration] = useState(false);
  const [parsedResult, setParsedResult] = useState<ParsedResult | null>(null);
  const [showHITL, setShowHITL] = useState(false);
  const celebrationScale = useRef(new Animated.Value(0)).current;
  const socketRef = useRef<ReturnType<typeof createAnalysisSocket> | null>(null);

  useEffect(() => {
    const photoBase64 = (global as any).__snapcal_photo;
    if (!photoBase64) {
      setError("No photo to analyze");
      return;
    }

    const socket = createAnalysisSocket({
      onThinking: (status) => setThinkingStatus(status),
      onTextDelta: (text) => {
        setThinkingStatus(null);
        setStreamingText((prev) => prev + text);
      },
      onToolUse: (name, status) => {
        setTools((prev) => {
          const existing = prev.findIndex((t) => t.name === name);
          if (existing >= 0) {
            const updated = [...prev];
            updated[existing] = { name, status };
            return updated;
          }
          return [...prev, { name, status }];
        });
      },
      onDone: (fullText) => {
        setStreamingText(fullText);
        setIsDone(true);
        setThinkingStatus(null);

        // Parse the result into structured data
        const parsed = parseAgentResult(fullText);
        setParsedResult(parsed);

        // Celebration
        setShowCelebration(true);
        Animated.spring(celebrationScale, {
          toValue: 1,
          tension: 50,
          friction: 3,
          useNativeDriver: true,
        }).start(() => {
          setTimeout(() => setShowCelebration(false), 2000);
        });
      },
      onError: (message) => {
        setError(message);
        setThinkingStatus(null);
      },
    });

    socketRef.current = socket;
    socket.connect().then(() => {
      setTimeout(() => socket.sendPhoto(photoBase64), 500);
    });

    return () => {
      socket.close();
      delete (global as any).__snapcal_photo;
    };
  }, []);

  function updateServings(index: number, delta: number) {
    if (!parsedResult) return;
    const updated = { ...parsedResult };
    const newItems = [...updated.items];
    const newServings = Math.max(0.5, newItems[index].servings + delta * 0.5);
    newItems[index] = { ...newItems[index], servings: newServings };
    updated.items = newItems;
    updated.healthScore =
      newItems.reduce((s, i) => s + i.calories * i.servings, 0) > 0
        ? parsedResult.healthScore
        : 50;
    setParsedResult(updated);
  }

  function handleHITLSelect(question: string, answer: string) {
    socketRef.current?.sendMessage(
      `Correction: ${question} Answer: ${answer}. Please re-analyze with this info.`
    );
    setShowHITL(false);
    setIsDone(false);
    setParsedResult(null);
    setStreamingText("");
    setTools([]);
  }

  const toolDisplayName = (name: string) => {
    const names: Record<string, string> = {
      nutrition_lookup: "Looking up nutrition",
      log_meal: "Logging meal",
      daily_summary: "Getting daily totals",
      my_meals: "Checking meal memory",
    };
    return names[name] || name;
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 py-3 border-b border-gray-100">
        <TouchableOpacity onPress={() => router.back()}>
          <Text className="text-primary text-base">← Back</Text>
        </TouchableOpacity>
        <Text className="text-lg font-semibold text-primary">Nutrition</Text>
        <View className="w-12" />
      </View>

      <ScrollView className="flex-1 px-5 pt-4">
        {/* Tool Status Pills */}
        {tools.length > 0 && !isDone && (
          <View className="flex-row flex-wrap gap-2 mb-4">
            {tools.map((tool) => (
              <View
                key={tool.name}
                className={`flex-row items-center rounded-full px-3 py-1.5 ${
                  tool.status === "completed"
                    ? "bg-green-50 border border-green-200"
                    : "bg-orange-50 border border-orange-200"
                }`}
              >
                {tool.status === "started" && (
                  <ActivityIndicator size="small" color={COLORS.accent} style={{ marginRight: 6 }} />
                )}
                <Text
                  className={`text-xs font-medium ${
                    tool.status === "completed" ? "text-green-700" : "text-orange-700"
                  }`}
                >
                  {tool.status === "completed" ? "✓ " : ""}
                  {toolDisplayName(tool.name)}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Thinking indicator */}
        {thinkingStatus && (
          <View className="flex-row items-center mb-4">
            <ActivityIndicator size="small" color={COLORS.accent} style={{ marginRight: 8 }} />
            <Text className="text-secondary text-sm">{thinkingStatus}</Text>
          </View>
        )}

        {/* Streaming text (during analysis) */}
        {streamingText && !isDone ? (
          <View className="bg-card rounded-2xl p-4 mb-4">
            <Text className="text-primary text-base leading-6">
              {streamingText}
              <Text className="text-accent">▊</Text>
            </Text>
          </View>
        ) : null}

        {/* === Parsed Result (after done) === */}
        {isDone && parsedResult && (
          <>
            {/* Meal type + time */}
            <View className="flex-row items-center mb-3">
              <Text className="text-sm text-secondary capitalize">
                {parsedResult.mealType} · {new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </Text>
            </View>

            {/* Meal totals card */}
            <MealTotals items={parsedResult.items} />

            {/* Health score */}
            <HealthScoreBar score={parsedResult.healthScore} />

            {/* Individual items with serving adjusters */}
            {parsedResult.items.length > 0 ? (
              <>
                <Text className="text-base font-semibold text-primary mb-3">
                  Items ({parsedResult.items.length})
                </Text>
                {parsedResult.items.map((item, i) => (
                  <ItemCard
                    key={`${item.name}-${i}`}
                    item={item}
                    onServingsChange={(delta) => updateServings(i, delta)}
                  />
                ))}
              </>
            ) : (
              /* Fallback: show raw text if parsing failed */
              <View className="bg-card rounded-2xl p-4 mb-4">
                <Text className="text-primary text-base leading-6">{streamingText}</Text>
              </View>
            )}

            {/* HITL Buttons */}
            {showHITL ? (
              <HITLButtons onSelect={handleHITLSelect} />
            ) : null}

            {/* Action buttons */}
            <View className="gap-3 mb-8">
              <TouchableOpacity
                className="bg-primary rounded-xl py-4 items-center"
                onPress={() => router.replace("/(tabs)")}
                activeOpacity={0.8}
              >
                <Text className="text-white font-semibold text-base">Done</Text>
              </TouchableOpacity>

              {!showHITL && (
                <TouchableOpacity
                  className="bg-card border border-gray-200 rounded-xl py-4 items-center"
                  onPress={() => setShowHITL(true)}
                  activeOpacity={0.8}
                >
                  <Text className="text-primary font-semibold text-base">Fix Results</Text>
                </TouchableOpacity>
              )}
            </View>
          </>
        )}

        {/* Error */}
        {error && (
          <View className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-4">
            <Text className="text-red-600">{error}</Text>
            <TouchableOpacity
              className="mt-3 bg-primary rounded-xl py-2 items-center"
              onPress={() => router.back()}
            >
              <Text className="text-white font-semibold">Try Again</Text>
            </TouchableOpacity>
          </View>
        )}

        <View className="h-12" />
      </ScrollView>

      {/* Celebration overlay */}
      {showCelebration && (
        <View
          className="absolute inset-0 items-center justify-center"
          pointerEvents="none"
        >
          <Animated.View style={{ transform: [{ scale: celebrationScale }] }}>
            <Text style={{ fontSize: 64 }}>🎉</Text>
          </Animated.View>
          <Animated.Text
            style={{
              fontSize: 24,
              fontWeight: "bold",
              color: COLORS.success,
              marginTop: 8,
              opacity: celebrationScale,
              transform: [{ scale: celebrationScale }],
            }}
          >
            Meal Logged!
          </Animated.Text>
        </View>
      )}
    </SafeAreaView>
  );
}
