import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Image,
  Dimensions,
  Easing,
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { createAnalysisSocket } from "@/lib/websocket";
import { parseAgentResult, type ParsedItem, type ParsedResult } from "@/lib/parse-result";
import { quickLogMeal } from "@/lib/api";
import { COLORS } from "@/constants/config";

const SCREEN_WIDTH = Dimensions.get("window").width;
const PHOTO_HEIGHT = SCREEN_WIDTH * 0.85;

type ToolStatus = { name: string; status: "started" | "completed" };
type Phase = "scanning" | "streaming" | "confirm" | "hitl" | "logging" | "celebration";

// ─── Scanning overlay with sweep line ───

function ScanOverlay({ active }: { active: boolean }) {
  const scanY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanY, {
          toValue: PHOTO_HEIGHT - 4,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scanY, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [active]);

  if (!active) return null;

  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: PHOTO_HEIGHT }}>
      {/* Corner brackets */}
      {[
        { top: 16, left: 16 },
        { top: 16, right: 16 },
        { bottom: 16, left: 16 },
        { bottom: 16, right: 16 },
      ].map((pos, i) => (
        <View
          key={i}
          style={{
            position: "absolute", ...pos,
            width: 28, height: 28,
            borderColor: COLORS.accent,
            borderTopWidth: i < 2 ? 3 : 0,
            borderBottomWidth: i >= 2 ? 3 : 0,
            borderLeftWidth: i % 2 === 0 ? 3 : 0,
            borderRightWidth: i % 2 === 1 ? 3 : 0,
            borderRadius: 4,
          }}
        />
      ))}
      {/* Scan line */}
      <Animated.View
        style={{
          position: "absolute", left: 20, right: 20, height: 2,
          backgroundColor: COLORS.accent,
          shadowColor: COLORS.accent, shadowOffset: { width: 0, height: 0 },
          shadowOpacity: 0.8, shadowRadius: 8, elevation: 5,
          transform: [{ translateY: scanY }],
        }}
      />
    </View>
  );
}

// ─── Item pins on photo ───

function PhotoWithPins({
  uri,
  items,
  showPins,
}: {
  uri: string | null;
  items: ParsedItem[];
  showPins: boolean;
}) {
  if (!uri) return null;
  return (
    <View style={{ width: SCREEN_WIDTH, height: PHOTO_HEIGHT, backgroundColor: "#000" }}>
      <Image source={{ uri }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
      {showPins && items.length > 0 && (
        <View style={{
          position: "absolute", bottom: 12, left: 12, right: 12,
          flexDirection: "row", flexWrap: "wrap", gap: 6,
        }}>
          {items.map((item, i) => (
            <View key={i} style={{
              backgroundColor: "rgba(0,0,0,0.75)", borderRadius: 10,
              paddingHorizontal: 10, paddingVertical: 6,
              flexDirection: "row", alignItems: "center",
            }}>
              <View style={{
                width: 6, height: 6, borderRadius: 3,
                backgroundColor: COLORS.accent, marginRight: 6,
              }} />
              <Text style={{ color: "#fff", fontSize: 13, fontWeight: "600" }}>
                {item.name}
                <Text style={{ color: COLORS.accent }}> {Math.round(item.calories * item.servings)}</Text>
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// ─── Health Score ───

function HealthScoreBar({ score }: { score: number }) {
  const color = score >= 70 ? COLORS.success : score >= 40 ? COLORS.carbs : COLORS.warning;
  return (
    <View className="mb-4">
      <View className="flex-row justify-between items-center mb-1">
        <Text className="text-sm text-secondary">Health Score</Text>
        <Text className="text-sm font-bold" style={{ color }}>{score}/100</Text>
      </View>
      <View className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
        <View className="h-2.5 rounded-full" style={{ width: `${score}%`, backgroundColor: color }} />
      </View>
    </View>
  );
}

// ─── Ingredient row with serving adjuster ───

function IngredientRow({
  item,
  onServingsChange,
}: {
  item: ParsedItem;
  onServingsChange: (delta: number) => void;
}) {
  return (
    <View className="flex-row items-center justify-between py-3 border-b border-gray-100">
      <View className="flex-1">
        <Text className="text-sm font-medium text-primary">{item.name}</Text>
        <Text className="text-xs text-secondary">
          P:{Math.round(item.protein * item.servings)}g  C:{Math.round(item.carbs * item.servings)}g  F:{Math.round(item.fat * item.servings)}g
        </Text>
      </View>
      <Text className="text-sm font-semibold text-accent mr-3">
        {Math.round(item.calories * item.servings)} kcal
      </Text>
      <View className="flex-row items-center gap-2">
        <TouchableOpacity
          className="w-7 h-7 rounded-full bg-gray-100 items-center justify-center"
          onPress={() => onServingsChange(-1)}
          disabled={item.servings <= 0.5}
        >
          <Text className="text-primary text-sm font-bold">−</Text>
        </TouchableOpacity>
        <Text className="text-sm font-semibold text-primary w-5 text-center">{item.servings}</Text>
        <TouchableOpacity
          className="w-7 h-7 rounded-full bg-gray-100 items-center justify-center"
          onPress={() => onServingsChange(1)}
        >
          <Text className="text-primary text-sm font-bold">+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── HITL ───

function HITLSection({ onSelect }: { onSelect: (correction: string) => void }) {
  const questions = [
    { q: "Is this mutton or chicken?", options: ["Mutton", "Chicken", "Paneer"] },
    { q: "How many rotis?", options: ["1", "2", "3", "4"] },
    { q: "Homemade or restaurant?", options: ["Homemade", "Restaurant", "Street Food"] },
    { q: "How much oil/ghee?", options: ["Light", "Medium", "Heavy"] },
  ];
  return (
    <View className="bg-card rounded-2xl p-4 mb-4">
      <Text className="text-base font-semibold text-primary mb-3">Fix Results</Text>
      {questions.map((item) => (
        <View key={item.q} className="mb-4">
          <Text className="text-sm text-secondary mb-2">{item.q}</Text>
          <View className="flex-row flex-wrap gap-2">
            {item.options.map((opt) => (
              <TouchableOpacity
                key={opt}
                className="bg-white border border-gray-200 rounded-xl px-4 py-2.5"
                onPress={() => onSelect(`${item.q} ${opt}`)}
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

// ─── Celebration ───

function CelebrationOverlay({
  visible, totalCalories, onDone,
}: {
  visible: boolean;
  totalCalories: number;
  onDone: () => void;
}) {
  const scale = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) {
      Animated.spring(scale, { toValue: 1, tension: 50, friction: 3, useNativeDriver: true }).start();
    } else {
      scale.setValue(0);
    }
  }, [visible]);
  if (!visible) return null;

  return (
    <View style={{
      position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: "rgba(255,255,255,0.96)", alignItems: "center",
      justifyContent: "center", zIndex: 50,
    }}>
      <Animated.View style={{ transform: [{ scale }], alignItems: "center" }}>
        <Text style={{ fontSize: 64 }}>🎉</Text>
        <Text style={{ fontSize: 28, fontWeight: "bold", color: COLORS.primary, marginTop: 12 }}>
          Logged! {Math.round(totalCalories)} kcal
        </Text>
        <TouchableOpacity
          style={{
            backgroundColor: COLORS.primary, borderRadius: 12,
            paddingHorizontal: 40, paddingVertical: 14, marginTop: 32,
          }}
          onPress={onDone}
        >
          <Text style={{ color: "#fff", fontWeight: "600", fontSize: 16 }}>Home</Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

// ─── Main Screen ───

export default function ResultScreen() {
  const [streamingText, setStreamingText] = useState("");
  const [thinkingStatus, setThinkingStatus] = useState<string | null>(null);
  const [tools, setTools] = useState<ToolStatus[]>([]);
  const [phase, setPhase] = useState<Phase>("scanning");
  const [error, setError] = useState<string | null>(null);
  const [parsedResult, setParsedResult] = useState<ParsedResult | null>(null);
  const [photoUri] = useState<string | null>(() => (global as any).__snapcal_photo_uri || null);
  const socketRef = useRef<ReturnType<typeof createAnalysisSocket> | null>(null);

  useEffect(() => {
    const photoBase64 = (global as any).__snapcal_photo;
    if (!photoBase64) {
      setError("No photo to analyze");
      return;
    }

    const socket = createAnalysisSocket({
      onThinking: (status) => {
        setThinkingStatus(status);
        // Once thinking starts, move from scanning to streaming
        if (phase === "scanning") setPhase("streaming");
      },
      onTextDelta: (text) => {
        setThinkingStatus(null);
        if (phase === "scanning") setPhase("streaming");
        setStreamingText((prev) => prev + text);
      },
      onToolUse: (name, status) => {
        if (phase === "scanning") setPhase("streaming");
        setTools((prev) => {
          const idx = prev.findIndex((t) => t.name === name);
          if (idx >= 0) {
            const updated = [...prev];
            updated[idx] = { name, status };
            return updated;
          }
          return [...prev, { name, status }];
        });
      },
      onDone: (fullText) => {
        setStreamingText(fullText);
        setThinkingStatus(null);

        // Check if agent logged the meal (it shouldn't with new prompt, but handle both)
        const hasLogMeal = tools.some((t) => t.name === "log_meal" && t.status === "completed");

        const parsed = parseAgentResult(fullText);
        setParsedResult(parsed);

        if (hasLogMeal) {
          // Agent already logged (legacy behavior) — go to celebration
          setPhase("celebration");
        } else {
          // New flow — agent analyzed but didn't log, user must confirm
          setPhase("confirm");
        }
      },
      onError: (msg) => {
        setError(msg);
        setThinkingStatus(null);
      },
    });

    socketRef.current = socket;

    // Start scanning phase with a brief delay then send photo
    setThinkingStatus("Scanning your meal...");
    socket.connect().then(() => {
      setTimeout(() => socket.sendPhoto(photoBase64), 800);
    });

    return () => {
      socket.close();
      delete (global as any).__snapcal_photo;
      delete (global as any).__snapcal_photo_uri;
    };
  }, []);

  function updateServings(index: number, delta: number) {
    if (!parsedResult) return;
    const newItems = [...parsedResult.items];
    newItems[index] = {
      ...newItems[index],
      servings: Math.max(0.5, newItems[index].servings + delta * 0.5),
    };
    setParsedResult({ ...parsedResult, items: newItems });
  }

  function handleHITLCorrection(correction: string) {
    socketRef.current?.sendMessage(
      `Correction: ${correction}. Please re-analyze with this information. Do NOT log the meal yet.`
    );
    setPhase("streaming");
    setParsedResult(null);
    setStreamingText("");
    setTools([]);
    setThinkingStatus("Re-analyzing with your corrections...");
  }

  async function handleConfirmLog() {
    if (!parsedResult) return;
    setPhase("logging");

    try {
      const items = parsedResult.items.map((item) => ({
        name: item.name,
        quantity_grams: item.quantity_grams,
        calories: Math.round(item.calories * item.servings),
        protein: Math.round(item.protein * item.servings * 10) / 10,
        carbs: Math.round(item.carbs * item.servings * 10) / 10,
        fat: Math.round(item.fat * item.servings * 10) / 10,
      }));

      await quickLogMeal({
        items,
        mealType: parsedResult.mealType || "meal",
      });

      setPhase("celebration");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log meal");
      setPhase("confirm");
    }
  }

  const toolDisplayName = (name: string) => {
    const map: Record<string, string> = {
      nutrition_lookup: "Looking up nutrition",
      log_meal: "Logging meal",
      daily_summary: "Getting daily totals",
      my_meals: "Checking meal memory",
    };
    return map[name] || name;
  };

  const mealTotals = parsedResult?.items.reduce(
    (acc, item) => ({
      calories: acc.calories + item.calories * item.servings,
      protein: acc.protein + item.protein * item.servings,
      carbs: acc.carbs + item.carbs * item.servings,
      fat: acc.fat + item.fat * item.servings,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  ) ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };

  const isAnalyzing = phase === "scanning" || phase === "streaming" || phase === "logging";

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 py-3">
        <TouchableOpacity onPress={() => router.back()}>
          <Text className="text-primary text-base">← Back</Text>
        </TouchableOpacity>
        <Text className="text-lg font-semibold text-primary">
          {phase === "scanning" ? "Scanning" : phase === "confirm" ? "Nutrition" : phase === "hitl" ? "Fix Results" : "Analysis"}
        </Text>
        <View className="w-12" />
      </View>

      <ScrollView className="flex-1" bounces={false}>
        {/* Photo with scan overlay or item pins */}
        <View>
          <PhotoWithPins
            uri={photoUri}
            items={parsedResult?.items ?? []}
            showPins={phase === "confirm" || phase === "hitl"}
          />
          <ScanOverlay active={isAnalyzing} />
        </View>

        <View className="px-5 pt-4">

          {/* ── SCANNING / STREAMING / LOGGING ── */}
          {isAnalyzing && (
            <>
              {/* Tool pills */}
              {tools.length > 0 && (
                <View className="flex-row flex-wrap gap-2 mb-3">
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
                      <Text className={`text-xs font-medium ${
                        tool.status === "completed" ? "text-green-700" : "text-orange-700"
                      }`}>
                        {tool.status === "completed" ? "✓ " : ""}
                        {toolDisplayName(tool.name)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Thinking */}
              {thinkingStatus && (
                <View className="flex-row items-center mb-3">
                  <ActivityIndicator size="small" color={COLORS.accent} style={{ marginRight: 8 }} />
                  <Text className="text-secondary text-sm">{thinkingStatus}</Text>
                </View>
              )}

              {/* Streaming conversation */}
              {streamingText ? (
                <View className="bg-card rounded-2xl p-4 mb-4">
                  <Text className="text-primary text-base leading-6">
                    {streamingText}
                    <Text className="text-accent">▊</Text>
                  </Text>
                </View>
              ) : null}
            </>
          )}

          {/* ── CONFIRM PHASE ── */}
          {phase === "confirm" && parsedResult && (
            <>
              {/* Time + meal type */}
              <View className="flex-row items-center mb-2">
                <Text className="text-sm text-secondary capitalize">
                  {new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}  ·  {parsedResult.mealType}
                </Text>
              </View>

              {/* Hero calorie */}
              <View className="items-center py-4 mb-2">
                <Text style={{ fontSize: 14, color: COLORS.secondary }}>Calories</Text>
                <Text style={{ fontSize: 48, fontWeight: "bold", color: COLORS.accent }}>
                  {Math.round(mealTotals.calories)}
                </Text>
              </View>

              {/* Macro pills */}
              <View className="flex-row justify-around mb-4">
                <View className="items-center">
                  <Text className="text-xs text-secondary">Protein</Text>
                  <Text className="text-lg font-bold" style={{ color: COLORS.protein }}>{Math.round(mealTotals.protein)}g</Text>
                </View>
                <View className="items-center">
                  <Text className="text-xs text-secondary">Carbs</Text>
                  <Text className="text-lg font-bold" style={{ color: COLORS.carbs }}>{Math.round(mealTotals.carbs)}g</Text>
                </View>
                <View className="items-center">
                  <Text className="text-xs text-secondary">Fat</Text>
                  <Text className="text-lg font-bold" style={{ color: COLORS.fat }}>{Math.round(mealTotals.fat)}g</Text>
                </View>
              </View>

              {/* Health score */}
              <HealthScoreBar score={parsedResult.healthScore} />

              {/* Ingredients */}
              <View className="mb-4">
                <Text className="text-base font-semibold text-primary mb-2">Ingredients</Text>
                {parsedResult.items.map((item, i) => (
                  <IngredientRow key={`${item.name}-${i}`} item={item} onServingsChange={(d) => updateServings(i, d)} />
                ))}
              </View>

              {/* Agent analysis (collapsed) */}
              {streamingText && (
                <TouchableOpacity className="bg-card rounded-2xl p-4 mb-4" activeOpacity={0.8}>
                  <Text className="text-xs text-secondary mb-1">AI Analysis</Text>
                  <Text className="text-sm text-primary leading-5" numberOfLines={3}>{streamingText}</Text>
                </TouchableOpacity>
              )}

              {/* Action buttons */}
              <View className="flex-row gap-3 mb-8">
                <TouchableOpacity
                  className="flex-1 bg-card border border-gray-200 rounded-xl py-4 items-center"
                  onPress={() => setPhase("hitl")}
                  activeOpacity={0.8}
                >
                  <Text className="text-primary font-semibold">Fix Results</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  className="flex-1 bg-accent rounded-xl py-4 items-center"
                  onPress={handleConfirmLog}
                  activeOpacity={0.8}
                >
                  <Text className="text-white font-semibold">Confirm & Log</Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          {/* ── HITL PHASE ── */}
          {phase === "hitl" && (
            <>
              <HITLSection onSelect={handleHITLCorrection} />
              <TouchableOpacity
                className="bg-gray-100 rounded-xl py-3 items-center mb-8"
                onPress={() => setPhase("confirm")}
              >
                <Text className="text-secondary font-medium">Cancel</Text>
              </TouchableOpacity>
            </>
          )}

          {/* Error */}
          {error && (
            <View className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-4">
              <Text className="text-red-600">{error}</Text>
              <TouchableOpacity className="mt-3 bg-primary rounded-xl py-2 items-center" onPress={() => router.back()}>
                <Text className="text-white font-semibold">Try Again</Text>
              </TouchableOpacity>
            </View>
          )}

          <View className="h-8" />
        </View>
      </ScrollView>

      {/* Celebration */}
      <CelebrationOverlay
        visible={phase === "celebration"}
        totalCalories={mealTotals.calories}
        onDone={() => router.replace("/(tabs)")}
      />
    </SafeAreaView>
  );
}
