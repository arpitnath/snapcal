import { useCallback, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth-context";
import { getDailySummary, type DailySummary } from "@/lib/api";
import { COLORS } from "@/constants/config";

function CalorieRing({
  eaten,
  target,
}: {
  eaten: number;
  target: number;
}) {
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
        <View
          className="w-3 h-3 rounded-full"
          style={{ backgroundColor: color }}
        />
      </View>
      <Text className="text-xs text-secondary">{label}</Text>
      <Text className="text-base font-bold text-primary">
        {Math.round(value)}g
      </Text>
      <Text className="text-xs text-secondary">/ {target}g</Text>
    </View>
  );
}

function WeekStrip({ days }: { days?: DailySummary["meals"] }) {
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
            <Text className="text-xs text-secondary mb-1">
              {weekDays[d.getDay()]}
            </Text>
            <View
              className={`w-8 h-8 rounded-full items-center justify-center ${
                isToday ? "bg-primary" : "bg-card"
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  isToday ? "text-white" : "text-primary"
                }`}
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

function MealCard({
  meal,
}: {
  meal: DailySummary["meals"][0];
}) {
  return (
    <View className="bg-card rounded-2xl p-4 mb-3">
      <View className="flex-row justify-between items-start mb-2">
        <View className="flex-1">
          <Text className="text-base font-semibold text-primary">
            {meal.items_summary}
          </Text>
          <Text className="text-xs text-secondary mt-1">
            {meal.time} · {meal.meal_type || "Meal"}
          </Text>
        </View>
        <Text className="text-lg font-bold text-accent">
          {meal.calories} kcal
        </Text>
      </View>
      <View className="flex-row gap-3">
        <Text className="text-xs" style={{ color: COLORS.protein }}>
          P: {meal.protein}g
        </Text>
        <Text className="text-xs" style={{ color: COLORS.carbs }}>
          C: {meal.carbs}g
        </Text>
        <Text className="text-xs" style={{ color: COLORS.fat }}>
          F: {meal.fat}g
        </Text>
      </View>
    </View>
  );
}

export default function HomeScreen() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const data = await getDailySummary();
      setSummary(data);
    } catch (err) {
      console.error("Failed to load summary:", err);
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

  const totals = summary?.totals ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const targets = summary?.targets ?? { calories: 2000, protein: 150, carbs: 200, fat: 67 };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1 px-5"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Header */}
        <View className="flex-row justify-between items-center pt-2 mb-4">
          <Text className="text-2xl font-bold text-primary">SnapCal</Text>
          {user && user.streakCount > 0 && (
            <View className="flex-row items-center bg-orange-50 px-3 py-1 rounded-full">
              <Text className="text-base mr-1">&#x1F525;</Text>
              <Text className="text-accent font-bold">{user.streakCount}</Text>
            </View>
          )}
        </View>

        {/* Week Strip */}
        <WeekStrip />

        {/* Calorie Ring */}
        <CalorieRing eaten={totals.calories} target={targets.calories} />

        {/* Macro Pills */}
        <View className="flex-row gap-3 mb-6">
          <MacroPill
            label="Protein"
            value={totals.protein}
            target={targets.protein}
            color={COLORS.protein}
          />
          <MacroPill
            label="Carbs"
            value={totals.carbs}
            target={targets.carbs}
            color={COLORS.carbs}
          />
          <MacroPill
            label="Fat"
            value={totals.fat}
            target={targets.fat}
            color={COLORS.fat}
          />
        </View>

        {/* Meals */}
        <Text className="text-lg font-semibold text-primary mb-3">
          Recently logged
        </Text>
        {summary?.meals && summary.meals.length > 0 ? (
          summary.meals.map((meal) => (
            <MealCard key={meal.id} meal={meal} />
          ))
        ) : (
          <View className="bg-card rounded-2xl p-6 items-center mb-6">
            <Text className="text-secondary text-center">
              No meals logged today.{"\n"}Tap + to scan your first meal!
            </Text>
          </View>
        )}

        {/* Bottom spacing for FAB */}
        <View className="h-24" />
      </ScrollView>
    </SafeAreaView>
  );
}
