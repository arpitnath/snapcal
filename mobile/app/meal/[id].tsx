import { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { getMeal, deleteMeal, type Meal, type MealItem } from "@/lib/api";
import { COLORS } from "@/constants/config";

function ItemRow({ item }: { item: MealItem }) {
  return (
    <View className="py-3 border-b border-gray-100">
      <View className="flex-row justify-between items-start mb-1">
        <View className="flex-1 mr-3">
          <Text className="text-base font-semibold text-primary">
            {item.name}
          </Text>
          {item.quantity_grams > 0 && (
            <Text className="text-xs text-secondary">
              {item.quantity_grams}g
            </Text>
          )}
        </View>
        <Text className="text-base font-bold text-accent">
          {Math.round(item.calories)} kcal
        </Text>
      </View>
      <View className="flex-row gap-3">
        <Text className="text-xs" style={{ color: COLORS.protein }}>
          P: {item.protein}g
        </Text>
        <Text className="text-xs" style={{ color: COLORS.carbs }}>
          C: {item.carbs}g
        </Text>
        <Text className="text-xs" style={{ color: COLORS.fat }}>
          F: {item.fat}g
        </Text>
      </View>
    </View>
  );
}

export default function MealDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [meal, setMeal] = useState<Meal | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    getMeal(id)
      .then(setMeal)
      .catch(() => setMeal(null))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleDelete() {
    if (!id) return;
    Alert.alert("Delete Meal", "Are you sure you want to delete this meal?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await deleteMeal(id);
          router.back();
        },
      },
    ]);
  }

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center">
        <ActivityIndicator size="large" color={COLORS.accent} />
      </SafeAreaView>
    );
  }

  if (!meal) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center">
        <Text className="text-secondary text-lg">Meal not found</Text>
        <TouchableOpacity
          className="mt-4 bg-primary rounded-xl px-6 py-3"
          onPress={() => router.back()}
        >
          <Text className="text-white font-semibold">Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const items = meal.items || [];

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 py-3 border-b border-gray-100">
        <TouchableOpacity onPress={() => router.back()}>
          <Text className="text-primary text-base">← Back</Text>
        </TouchableOpacity>
        <Text className="text-lg font-semibold text-primary">Meal Details</Text>
        <TouchableOpacity onPress={handleDelete}>
          <Text className="text-red-500 text-sm font-medium">Delete</Text>
        </TouchableOpacity>
      </View>

      <ScrollView className="flex-1 px-5 pt-4">
        {/* Meal type + time */}
        <View className="flex-row items-center mb-2">
          <Text className="text-sm text-secondary capitalize">
            {meal.mealType || "Meal"} · {meal.time} · {meal.date}
          </Text>
        </View>

        {/* Totals card */}
        <View className="bg-primary rounded-2xl p-4 mb-4">
          <Text className="text-white text-3xl font-bold">
            {Math.round(Number(meal.totalCalories))} kcal
          </Text>
          <View className="flex-row gap-4 mt-2">
            <Text className="text-white/70 text-sm">
              P: {Math.round(Number(meal.totalProtein))}g
            </Text>
            <Text className="text-white/70 text-sm">
              C: {Math.round(Number(meal.totalCarbs))}g
            </Text>
            <Text className="text-white/70 text-sm">
              F: {Math.round(Number(meal.totalFat))}g
            </Text>
          </View>
        </View>

        {/* Items */}
        <Text className="text-base font-semibold text-primary mb-2">
          Items ({items.length})
        </Text>
        <View className="bg-card rounded-2xl px-4 mb-6">
          {items.map((item, i) => (
            <ItemRow key={`${item.name}-${i}`} item={item} />
          ))}
        </View>

        <View className="h-8" />
      </ScrollView>
    </SafeAreaView>
  );
}
