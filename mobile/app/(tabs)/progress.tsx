import { useCallback, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TextInput,
  TouchableOpacity,
  Alert,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { getWeeklySummary, logWeight } from "@/lib/api";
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
      <Text className="text-base font-semibold text-primary mb-3">Streak</Text>
      <View className="flex-row items-center">
        <Text style={{ fontSize: 36, marginRight: 12 }}>🔥</Text>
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

function WeightLogger({
  currentWeight,
  onSave,
}: {
  currentWeight: number | null;
  onSave: (weight: number) => void;
}) {
  const [weight, setWeight] = useState(
    currentWeight ? String(currentWeight) : ""
  );
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    const val = parseFloat(weight);
    if (!val || val < 20 || val > 300) {
      Alert.alert("Invalid", "Enter a weight between 20-300 kg");
      return;
    }
    setSaving(true);
    await onSave(val);
    setSaving(false);
    Alert.alert("Saved", `Weight logged: ${val} kg`);
  }

  return (
    <View className="bg-card rounded-2xl p-4 mb-4">
      <Text className="text-base font-semibold text-primary mb-3">Weight</Text>
      <View className="flex-row items-center gap-3">
        <View className="flex-1 flex-row items-center bg-white rounded-xl px-4 py-3 border border-gray-200">
          <TextInput
            className="flex-1 text-primary text-lg font-semibold"
            value={weight}
            onChangeText={setWeight}
            keyboardType="decimal-pad"
            placeholder="0.0"
            placeholderTextColor="#9CA3AF"
          />
          <Text className="text-secondary text-base">kg</Text>
        </View>
        <TouchableOpacity
          className="bg-primary rounded-xl px-5 py-3.5"
          onPress={handleSave}
          disabled={saving}
          activeOpacity={0.8}
        >
          <Text className="text-white font-semibold">
            {saving ? "..." : "Log"}
          </Text>
        </TouchableOpacity>
      </View>
      {currentWeight && (
        <Text className="text-xs text-secondary mt-2">
          Current: {currentWeight} kg
        </Text>
      )}
    </View>
  );
}

export default function ProgressScreen() {
  const { user, refreshUser } = useAuth();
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

  async function handleLogWeight(weight: number) {
    await logWeight(weight);
    await refreshUser();
  }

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
        <WeightLogger
          currentWeight={user?.currentWeight ?? null}
          onSave={handleLogWeight}
        />
        <BarChart days={days} target={user?.dailyCalorieTarget ?? 2000} />

        <View className="h-24" />
      </ScrollView>
    </SafeAreaView>
  );
}
