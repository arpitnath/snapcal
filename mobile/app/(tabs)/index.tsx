import { useCallback, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from "react-native";
import { useFocusEffect, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth-context";
import { getDailySummary, getMeals, quickLogMeal, type DailySummary, type Meal } from "@/lib/api";
import { COLORS } from "@/constants/config";

function CalorieRing({ eaten, target }: { eaten: number; target: number }) {
  const pct = Math.min(eaten / target, 1);
  const remaining = Math.max(target - eaten, 0);
  const isOver = eaten > target;

  return (
    <View className="items-center py-6">
      <View className="w-44 h-44 rounded-full border-[10px] border-gray-100 items-center justify-center">
        <View
          className="absolute w-44 h-44 rounded-full border-[10px] border-transparent"
          style={{
            borderTopColor: isOver ? COLORS.warning : COLORS.accent,
            borderRightColor:
              pct > 0.25 ? (isOver ? COLORS.warning : COLORS.accent) : "transparent",
            borderBottomColor:
              pct > 0.5 ? (isOver ? COLORS.warning : COLORS.accent) : "transparent",
            borderLeftColor:
              pct > 0.75 ? (isOver ? COLORS.warning : COLORS.accent) : "transparent",
            transform: [{ rotate: "-90deg" }],
          }}
        />
        <Text className="text-3xl font-bold text-primary">{Math.round(eaten)}</Text>
        <Text className="text-secondary text-sm">/ {target} kcal</Text>
      </View>
      <Text className="text-secondary text-sm mt-2">
        {isOver
          ? `${Math.round(eaten - target)} over`
          : `${Math.round(remaining)} remaining`}
      </Text>
    </View>
  );
}

function MacroPill({
  label,
  value,
  target,
  color,
}: {
  label: string;
  value: number;
  target: number;
  color: string;
}) {
  return (
    <View className="flex-1 bg-card rounded-2xl p-3 items-center">
      <View
        className="w-8 h-8 rounded-full items-center justify-center mb-1"
        style={{ backgroundColor: color + "20" }}
      >
        <View className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
      </View>
      <Text className="text-xs text-secondary">{label}</Text>
      <Text className="text-base font-bold text-primary">{Math.round(value)}g</Text>
      <Text className="text-xs text-secondary">/ {target}g</Text>
    </View>
  );
}

function WeekStrip() {
  const today = new Date();
  const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <View className="flex-row justify-between px-2 mb-4">
      {Array.from({ length: 7 }).map((_, i) => {
        const d = new Date();
        d.setDate(today.getDate() - (6 - i));
        const isToday = i === 6;

        return (
          <View key={i} className="items-center">
            <Text className="text-xs text-secondary mb-1">{weekDays[d.getDay()]}</Text>
            <View
              className={`w-8 h-8 rounded-full items-center justify-center ${
                isToday ? "bg-primary" : "bg-card"
              }`}
            >
              <Text
                className={`text-xs font-semibold ${isToday ? "text-white" : "text-primary"}`}
              >
                {d.getDate()}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function detectMealType(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 15) return "lunch";
  if (hour >= 15 && hour < 18) return "snack";
  return "dinner";
}

function MealCard({
  meal,
  onQuickLog,
}: {
  meal: DailySummary["meals"][0];
  onQuickLog: () => void;
}) {
  return (
    <TouchableOpacity
      className="bg-card rounded-2xl p-4 mb-3"
      onPress={() => router.push(`/meal/${meal.id}`)}
      activeOpacity={0.7}
    >
      <View className="flex-row justify-between items-start mb-2">
        <View className="flex-1">
          <Text className="text-base font-semibold text-primary">
            {meal.items_summary}
          </Text>
          <Text className="text-xs text-secondary mt-1">
            {meal.time} · {meal.meal_type || "Meal"}
          </Text>
        </View>
        <Text className="text-lg font-bold text-accent">{meal.calories} kcal</Text>
      </View>
      <View className="flex-row justify-between items-center">
        <View className="flex-row gap-3">
          <Text className="text-xs" style={{ color: COLORS.protein }}>P: {meal.protein}g</Text>
          <Text className="text-xs" style={{ color: COLORS.carbs }}>C: {meal.carbs}g</Text>
          <Text className="text-xs" style={{ color: COLORS.fat }}>F: {meal.fat}g</Text>
        </View>
        <TouchableOpacity
          className="bg-white border border-gray-200 rounded-lg px-3 py-1.5"
          onPress={onQuickLog}
          activeOpacity={0.7}
        >
          <Text className="text-xs font-medium text-primary">Log Again</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

export default function HomeScreen() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [summaryData, mealsData] = await Promise.all([
        getDailySummary(),
        getMeals(),
      ]);
      setSummary(summaryData);
      setMeals(mealsData);
    } catch (err) {
      console.error("Failed to load data:", err);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  async function handleQuickLog(meal: Meal) {
    const mealType = detectMealType();
    try {
      await quickLogMeal({
        items: meal.items,
        mealType,
      });
      Alert.alert("Logged!", `${mealType} logged again`);
      await loadData();
    } catch {
      Alert.alert("Error", "Failed to quick-log meal");
    }
  }

  const totals = summary?.totals ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const targets = summary?.targets ?? { calories: 2000, protein: 150, carbs: 200, fat: 67 };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1 px-5"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Header */}
        <View className="flex-row justify-between items-center pt-2 mb-4">
          <Text className="text-2xl font-bold text-primary">SnapCal</Text>
          {user && user.streakCount > 0 && (
            <View className="flex-row items-center bg-orange-50 px-3 py-1 rounded-full">
              <Text style={{ fontSize: 16, marginRight: 4 }}>🔥</Text>
              <Text className="text-accent font-bold">{user.streakCount}</Text>
            </View>
          )}
        </View>

        <WeekStrip />
        <CalorieRing eaten={totals.calories} target={targets.calories} />

        {/* Macro Pills */}
        <View className="flex-row gap-3 mb-6">
          <MacroPill label="Protein" value={totals.protein} target={targets.protein} color={COLORS.protein} />
          <MacroPill label="Carbs" value={totals.carbs} target={targets.carbs} color={COLORS.carbs} />
          <MacroPill label="Fat" value={totals.fat} target={targets.fat} color={COLORS.fat} />
        </View>

        {/* Meals */}
        <Text className="text-lg font-semibold text-primary mb-3">Recently logged</Text>
        {summary?.meals && summary.meals.length > 0 ? (
          summary.meals.map((summaryMeal) => {
            const fullMeal = meals.find((m) => m.id === summaryMeal.id);
            return (
              <MealCard
                key={summaryMeal.id}
                meal={summaryMeal}
                onQuickLog={() => fullMeal && handleQuickLog(fullMeal)}
              />
            );
          })
        ) : (
          <View className="bg-card rounded-2xl p-6 items-center mb-6">
            <Text className="text-secondary text-center">
              No meals logged today.{"\n"}Tap + to scan your first meal!
            </Text>
          </View>
        )}

        <View className="h-24" />
      </ScrollView>
    </SafeAreaView>
  );
}
