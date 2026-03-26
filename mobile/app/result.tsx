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
import { COLORS } from "@/constants/config";

type ToolStatus = {
  name: string;
  status: "started" | "completed";
};

export default function ResultScreen() {
  const [streamingText, setStreamingText] = useState("");
  const [thinkingStatus, setThinkingStatus] = useState<string | null>(
    "Connecting..."
  );
  const [tools, setTools] = useState<ToolStatus[]>([]);
  const [isDone, setIsDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCelebration, setShowCelebration] = useState(false);
  const celebrationScale = useRef(new Animated.Value(0)).current;
  const socketRef = useRef<ReturnType<typeof createAnalysisSocket> | null>(
    null
  );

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
      // Small delay to ensure auth completes
      setTimeout(() => {
        socket.sendPhoto(photoBase64);
      }, 500);
    });

    return () => {
      socket.close();
      delete (global as any).__snapcal_photo;
    };
  }, []);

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
        {tools.length > 0 && (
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
                  <ActivityIndicator
                    size="small"
                    color={COLORS.accent}
                    style={{ marginRight: 6 }}
                  />
                )}
                <Text
                  className={`text-xs font-medium ${
                    tool.status === "completed"
                      ? "text-green-700"
                      : "text-orange-700"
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
            <ActivityIndicator
              size="small"
              color={COLORS.accent}
              style={{ marginRight: 8 }}
            />
            <Text className="text-secondary text-sm">{thinkingStatus}</Text>
          </View>
        )}

        {/* Streaming text */}
        {streamingText ? (
          <View className="bg-card rounded-2xl p-4 mb-4">
            <Text className="text-primary text-base leading-6">
              {streamingText}
              {!isDone && (
                <Text className="text-accent">▊</Text>
              )}
            </Text>
          </View>
        ) : null}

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

        {/* Done actions */}
        {isDone && (
          <View className="gap-3 mb-8">
            <TouchableOpacity
              className="bg-primary rounded-xl py-4 items-center"
              onPress={() => router.replace("/(tabs)")}
              activeOpacity={0.8}
            >
              <Text className="text-white font-semibold text-base">
                Done
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              className="bg-card border border-gray-200 rounded-xl py-4 items-center"
              onPress={() => {
                // TODO: HITL fix results flow
                socketRef.current?.sendMessage(
                  "Please re-analyze. Let me fix some items."
                );
                setIsDone(false);
                setStreamingText("");
                setTools([]);
              }}
              activeOpacity={0.8}
            >
              <Text className="text-primary font-semibold text-base">
                Fix Results
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <View className="h-12" />
      </ScrollView>

      {/* Celebration overlay */}
      {showCelebration && (
        <View className="absolute inset-0 items-center justify-center pointer-events-none">
          <Animated.View
            style={{ transform: [{ scale: celebrationScale }] }}
          >
            <Text className="text-6xl">&#x1F389;</Text>
          </Animated.View>
          <Animated.Text
            className="text-2xl font-bold text-success mt-2"
            style={{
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
