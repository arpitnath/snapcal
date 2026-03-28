import { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useAuth } from "@/lib/auth-context";
import { updateProfile } from "@/lib/api";
import { logout } from "@/lib/auth";

function SettingRow({
  label,
  value,
  onChangeText,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  keyboardType?: "numeric" | "default";
}) {
  return (
    <View className="flex-row justify-between items-center py-3 border-b border-gray-100">
      <Text className="text-primary text-base">{label}</Text>
      <TextInput
        className="text-right text-primary text-base min-w-[80px]"
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType || "default"}
      />
    </View>
  );
}

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const [calorieTarget, setCalorieTarget] = useState(
    String(user?.dailyCalorieTarget ?? 2000)
  );
  const [proteinPct, setProteinPct] = useState(
    String(user?.proteinTargetPct ?? 30)
  );
  const [carbsPct, setCarbsPct] = useState(
    String(user?.carbsTargetPct ?? 40)
  );
  const [fatPct, setFatPct] = useState(
    String(user?.fatTargetPct ?? 30)
  );
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      await updateProfile({
        dailyCalorieTarget: parseInt(calorieTarget) || 2000,
        proteinTargetPct: parseInt(proteinPct) || 30,
        carbsTargetPct: parseInt(carbsPct) || 40,
        fatTargetPct: parseInt(fatPct) || 30,
      });
      Alert.alert("Saved", "Your targets have been updated");
    } catch {
      Alert.alert("Error", "Failed to save changes");
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    await logout();
    await signOut();
    router.replace("/auth/login");
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView className="flex-1 px-5">
        <Text className="text-2xl font-bold text-primary pt-2 mb-6">
          Profile
        </Text>

        {/* User info */}
        <View className="bg-card rounded-2xl p-4 mb-4">
          <Text className="text-lg font-semibold text-primary">
            {user?.firstName} {user?.lastName}
          </Text>
          <Text className="text-secondary text-sm">{user?.email}</Text>
          <View className="mt-2 self-start bg-gray-200 rounded-full px-3 py-1">
            <Text className="text-xs text-primary font-medium capitalize">
              {user?.role}
            </Text>
          </View>
        </View>

        {/* Nutrition targets */}
        <View className="bg-card rounded-2xl px-4 mb-4">
          <Text className="text-base font-semibold text-primary pt-4 pb-2">
            Nutrition Targets
          </Text>
          <SettingRow
            label="Daily Calories"
            value={calorieTarget}
            onChangeText={setCalorieTarget}
            keyboardType="numeric"
          />
          <SettingRow
            label="Protein %"
            value={proteinPct}
            onChangeText={setProteinPct}
            keyboardType="numeric"
          />
          <SettingRow
            label="Carbs %"
            value={carbsPct}
            onChangeText={setCarbsPct}
            keyboardType="numeric"
          />
          <SettingRow
            label="Fat %"
            value={fatPct}
            onChangeText={setFatPct}
            keyboardType="numeric"
          />
          <TouchableOpacity
            className="bg-primary rounded-xl py-3 items-center my-4"
            onPress={handleSave}
            disabled={saving}
            activeOpacity={0.8}
          >
            <Text className="text-white font-semibold">
              {saving ? "Saving..." : "Save Changes"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Logout */}
        <TouchableOpacity
          className="bg-red-50 border border-red-200 rounded-2xl py-4 items-center mb-8"
          onPress={handleLogout}
          activeOpacity={0.8}
        >
          <Text className="text-red-600 font-semibold">Log Out</Text>
        </TouchableOpacity>

        <View className="h-24" />
      </ScrollView>
    </SafeAreaView>
  );
}
