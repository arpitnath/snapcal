import { useCallback, useState } from "react";
import { View, Text, ScrollView, RefreshControl } from "react-native";
import { useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { getWeeklySummary } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { COLORS } from "@/constants/config";

type WeekDay = {
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  meal_count: number;
};

function BarChart({ days, target }: { days: WeekDay[]; target: number }) {
  const maxCal = Math.max(...days.map((d) => d.calories), target);
  const weekDays = ["S", "M", "T", "W", "T", "F", "S"];

  return (
    <View className="bg-card rounded-2xl p-4 mb-4">
      <Text className="text-base font-semibold text-primary mb-4">
        Weekly Calories
      </Text>
      <View className="flex-row justify-between items-end h-36">
        {days.map((day, i) => {
          const height = maxCal > 0 ? (day.calories / maxCal) * 100 : 0;
          const isOverTarget = day.calories > target;
          const d = new Date(day.date);

          return (
            <View key={day.date} className="items-center flex-1">
              <Text className="text-xs text-secondary mb-1">
                {day.calories > 0 ? Math.round(day.calories) : ""}
              </Text>
              <View
                className="w-6 rounded-t-lg"
                style={{
                  height: `${Math.max(height, 4)}%`,
                  backgroundColor: isOverTarget
                    ? COLORS.warning
                    : day.calories > 0
                    ? COLORS.accent
                    : "#E5E7EB",
                }}
              />
              <Text className="text-xs text-secondary mt-2">
                {weekDays[d.getDay()]}
              </Text>
            </View>
          );
        })}
      </View>
      {/* Target line label */}
      <View className="flex-row justify-between mt-2">
        <Text className="text-xs text-secondary">Target: {target} kcal</Text>
        <Text className="text-xs text-secondary">
          Avg:{" "}
          {Math.round(
            days.reduce((s, d) => s + d.calories, 0) /
              Math.max(days.filter((d) => d.meal_count > 0).length, 1)
          )}{" "}
          kcal
        </Text>
      </View>
    </View>
  );
}

function StreakView({ count }: { count: number }) {
  return (
    <View className="bg-card rounded-2xl p-4 mb-4">
      <Text className="text-base font-semibold text-primary mb-3">
        Streak
      </Text>
      <View className="flex-row items-center">
        <Text className="text-4xl mr-3">&#x1F525;</Text>
        <View>
          <Text className="text-3xl font-bold text-primary">
            {count} day{count !== 1 ? "s" : ""}
          </Text>
          <Text className="text-secondary text-sm">Keep it up!</Text>
        </View>
      </View>
    </View>
  );
}

export default function ProgressScreen() {
  const { user } = useAuth();
  const [days, setDays] = useState<WeekDay[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const data = await getWeeklySummary();
      setDays(data.days);
    } catch (err) {
      console.error("Failed to load weekly data:", err);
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

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1 px-5"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <Text className="text-2xl font-bold text-primary pt-2 mb-4">
          Progress
        </Text>

        <StreakView count={user?.streakCount ?? 0} />
        <BarChart
          days={days}
          target={user?.dailyCalorieTarget ?? 2000}
        />

        <View className="h-24" />
      </ScrollView>
    </SafeAreaView>
  );
}
