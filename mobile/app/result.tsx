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
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import {
  createAnalysisSocket,
  type IdentifiedItem,
  type AnalysisCompleteData,
  type EnrichedItem,
} from "@/lib/websocket";
import { quickLogMeal } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import ShareCard from "@/components/ShareCard";
import { COLORS } from "@/constants/config";

const SCREEN_WIDTH = Dimensions.get("window").width;
const PHOTO_HEIGHT = SCREEN_WIDTH * 0.85;

type Phase = "scanning" | "identified" | "enriched" | "done";

// ─── Scan overlay ───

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
    <View
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: PHOTO_HEIGHT,
      }}
    >
      <Animated.View
        style={{
          position: "absolute",
          left: 20,
          right: 20,
          height: 2,
          backgroundColor: COLORS.accent,
          shadowColor: COLORS.accent,
          shadowOpacity: 0.8,
          shadowRadius: 8,
          transform: [{ translateY: scanY }],
        }}
      />
    </View>
  );
}

// ─── Positioned label on photo ───

function FoodPin({
  item,
  containerWidth,
  containerHeight,
  imageWidth,
  imageHeight,
}: {
  item: IdentifiedItem;
  containerWidth: number;
  containerHeight: number;
  imageWidth: number;
  imageHeight: number;
}) {
  const bbox = item.bounding_box;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!bbox || bbox.length < 4) return;
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.8,
          duration: 1000,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  if (!bbox || bbox.length < 4 || !imageWidth || !imageHeight) return null;

  // resizeMode="cover" transformation:
  // image scales to fill container, excess is cropped from center
  const scale = Math.max(
    containerWidth / imageWidth,
    containerHeight / imageHeight,
  );
  const displayedW = imageWidth * scale;
  const displayedH = imageHeight * scale;
  const offsetX = (displayedW - containerWidth) / 2;
  const offsetY = (displayedH - containerHeight) / 2;

  // Gemini bbox: [y_min, x_min, y_max, x_max] normalized 0-1000
  const normX = (bbox[1] + bbox[3]) / 2 / 1000;
  const normY = (bbox[0] + bbox[2]) / 2 / 1000;
  const centerX = normX * displayedW - offsetX;
  const centerY = normY * displayedH - offsetY;

  // Clamp pin to stay within container with padding for label
  const PIN_RADIUS = 12;
  const clampedX = Math.max(PIN_RADIUS, Math.min(centerX, containerWidth - PIN_RADIUS));
  const clampedY = Math.max(PIN_RADIUS, Math.min(centerY, containerHeight - PIN_RADIUS));

  // Determine if label should go left or right of pin to avoid clipping
  const labelOnLeft = clampedX > containerWidth * 0.6;

  return (
    <View
      style={{
        position: "absolute",
        left: clampedX - PIN_RADIUS,
        top: clampedY - PIN_RADIUS,
        alignItems: labelOnLeft ? "flex-end" : "flex-start",
      }}
    >
      {/* Glow ring */}
      <Animated.View
        style={{
          position: "absolute",
          width: 24,
          height: 24,
          borderRadius: 12,
          backgroundColor: COLORS.accent,
          opacity: 0.3,
          transform: [{ scale: pulseAnim }],
        }}
      />
      {/* Pin dot */}
      <View
        style={{
          width: 12,
          height: 12,
          borderRadius: 6,
          backgroundColor: COLORS.accent,
          borderWidth: 2,
          borderColor: "#fff",
          marginTop: 6,
          marginLeft: 6,
          shadowColor: COLORS.accent,
          shadowOpacity: 0.6,
          shadowRadius: 6,
          shadowOffset: { width: 0, height: 0 },
          elevation: 4,
        }}
      />
      {/* Label */}
      <View
        style={{
          backgroundColor: "rgba(255,255,255,0.95)",
          borderRadius: 8,
          paddingHorizontal: 10,
          paddingVertical: 5,
          marginTop: 4,
          maxWidth: containerWidth * 0.55,
          shadowColor: "#000",
          shadowOpacity: 0.2,
          shadowRadius: 6,
          shadowOffset: { width: 0, height: 2 },
          elevation: 4,
        }}
      >
        <Text
          numberOfLines={1}
          style={{ color: "#1A1A1A", fontSize: 12, fontWeight: "700" }}
        >
          {item.name}
          {item.quantity && item.quantity > 1 ? ` ×${item.quantity}` : ""}
        </Text>
      </View>
    </View>
  );
}

// ─── Item card ───

function ItemCard({ item }: { item: EnrichedItem }) {
  return (
    <View className="bg-card rounded-2xl p-4 mb-3">
      <View className="flex-row justify-between items-start mb-2">
        <View className="flex-1 mr-3">
          <Text className="text-base font-semibold text-primary">
            {item.name}
            {item.quantity && item.quantity > 1 ? ` ×${item.quantity}` : ""}
          </Text>
          <Text className="text-xs text-secondary">
            {item.estimated_weight_g}g · {item.source}
            {item.matched_to ? ` · ${item.matched_to}` : ""}
          </Text>
        </View>
        <Text className="text-lg font-bold text-accent">
          {item.calories} kcal
        </Text>
      </View>
      <View className="flex-row gap-3">
        <Text className="text-xs" style={{ color: COLORS.protein }}>
          P: {item.protein_g}g
        </Text>
        <Text className="text-xs" style={{ color: COLORS.carbs }}>
          C: {item.carbs_g}g
        </Text>
        <Text className="text-xs" style={{ color: COLORS.fat }}>
          F: {item.fat_g}g
        </Text>
      </View>
    </View>
  );
}

// ─── Main ───

export default function ResultScreen() {
  const { user } = useAuth();
  const [phase, setPhase] = useState<Phase>("scanning");
  const [thinkingStatus, setThinkingStatus] = useState<string | null>(null);
  const [identifiedItems, setIdentifiedItems] = useState<IdentifiedItem[]>([]);
  const [analysisData, setAnalysisData] = useState<AnalysisCompleteData | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [photoUri] = useState<string | null>(
    () => (global as any).__snapcal_photo_uri || null
  );
  const [imageDims, setImageDims] = useState<{
    w: number;
    h: number;
  } | null>(null);
  const [showSharePreview, setShowSharePreview] = useState(false);
  const celebrationScale = useRef(new Animated.Value(0)).current;
  const shareCardRef = useRef<View>(null);

  // Get original image dimensions for accurate pin positioning
  useEffect(() => {
    if (!photoUri) return;
    Image.getSize(
      photoUri,
      (w, h) => setImageDims({ w, h }),
      () => {},
    );
  }, [photoUri]);

  useEffect(() => {
    const photoBase64 = (global as any).__snapcal_photo;
    if (!photoBase64) {
      setError("No photo to analyze");
      return;
    }

    const socket = createAnalysisSocket({
      onThinking: (status) => setThinkingStatus(status),
      onItemsIdentified: (items) => {
        setIdentifiedItems(items);
        setPhase("identified");
        setThinkingStatus("Looking up nutrition...");
      },
      onAnalysisComplete: (data) => {
        setAnalysisData(data);
        setPhase("enriched");
        setThinkingStatus(null);
      },
      onDone: () => {
        setPhase("enriched");
        setThinkingStatus(null);
      },
      onError: (msg) => {
        setError(msg);
        setThinkingStatus(null);
      },
    });

    socket.connect().then(() => {
      setTimeout(() => socket.sendPhoto(photoBase64), 500);
    });

    return () => {
      socket.close();
      delete (global as any).__snapcal_photo;
      delete (global as any).__snapcal_photo_uri;
    };
  }, []);

  async function handleConfirmLog() {
    if (!analysisData) return;

    try {
      await quickLogMeal({
        items: analysisData.items.map((item) => ({
          name: item.name,
          quantity_grams: item.estimated_weight_g,
          calories: item.calories,
          protein: item.protein_g,
          carbs: item.carbs_g,
          fat: item.fat_g,
        })),
        mealType: detectMealType(),
      });

      setPhase("done");
      Animated.spring(celebrationScale, {
        toValue: 1,
        tension: 50,
        friction: 3,
        useNativeDriver: true,
      }).start();
    } catch {
      setError("Failed to log meal");
    }
  }

  function handleShare() {
    // Show the inline preview, then capture after render
    setShowSharePreview(true);
  }

  // Capture when preview becomes visible
  useEffect(() => {
    if (!showSharePreview || !shareCardRef.current) return;
    const timeout = setTimeout(async () => {
      if (!shareCardRef.current) return;
      try {
        const uri = await captureRef(shareCardRef, {
          format: "png",
          quality: 1,
        });
        await Sharing.shareAsync(uri);
      } catch {
        // Share cancelled or failed
      }
    }, 500);
    return () => clearTimeout(timeout);
  }, [showSharePreview]);

  function detectMealType(): string {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 11) return "breakfast";
    if (hour >= 11 && hour < 15) return "lunch";
    if (hour >= 15 && hour < 18) return "snack";
    return "dinner";
  }

  // Use enriched items for labels if available, otherwise identified
  const labelItems =
    phase === "enriched" && analysisData
      ? analysisData.items
      : identifiedItems;

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 py-3">
        <TouchableOpacity onPress={() => router.back()}>
          <Text className="text-primary text-base">← Back</Text>
        </TouchableOpacity>
        <Text className="text-lg font-semibold text-primary">
          {phase === "scanning" ? "Scanning" : "Nutrition"}
        </Text>
        <View className="w-12" />
      </View>

      <ScrollView className="flex-1" bounces={false}>
        {/* Photo with positioned labels */}
        {photoUri && (
          <View
            style={{
              width: SCREEN_WIDTH,
              height: PHOTO_HEIGHT,
              backgroundColor: "#000",
            }}
          >
            <Image
              source={{ uri: photoUri }}
              style={{ width: "100%", height: "100%" }}
              resizeMode="cover"
            />
            <ScanOverlay active={phase === "scanning"} />

            {/* Positioned food pins */}
            {(phase === "identified" || phase === "enriched") &&
              imageDims &&
              labelItems.map((item, i) => (
                <FoodPin
                  key={i}
                  item={item}
                  containerWidth={SCREEN_WIDTH}
                  containerHeight={PHOTO_HEIGHT}
                  imageWidth={imageDims.w}
                  imageHeight={imageDims.h}
                />
              ))}

            {/* Fallback: bottom labels if no bounding boxes */}
            {(phase === "identified" || phase === "enriched") &&
              labelItems.length > 0 &&
              !labelItems.some((item) => item.bounding_box?.length) && (
                <View
                  style={{
                    position: "absolute",
                    bottom: 12,
                    left: 12,
                    right: 12,
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 6,
                  }}
                >
                  {labelItems.map((item, i) => (
                    <View
                      key={i}
                      style={{
                        backgroundColor: "rgba(0,0,0,0.75)",
                        borderRadius: 10,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        flexDirection: "row",
                        alignItems: "center",
                      }}
                    >
                      <View
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: 3,
                          backgroundColor: COLORS.accent,
                          marginRight: 6,
                        }}
                      />
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 13,
                          fontWeight: "600",
                        }}
                      >
                        {item.name}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
          </View>
        )}

        <View className="px-5 pt-4">
          {/* Thinking */}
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

          {/* Enriched result */}
          {phase === "enriched" && analysisData && (
            <>
              <Text className="text-sm text-secondary mb-3">
                {analysisData.meal_summary}
              </Text>

              {/* Totals */}
              <View className="bg-primary rounded-2xl p-4 mb-4">
                <Text className="text-white text-3xl font-bold">
                  {analysisData.total_calories} kcal
                </Text>
                <View className="flex-row gap-4 mt-2">
                  <Text className="text-white/70 text-sm">
                    P: {Math.round(analysisData.total_protein_g)}g
                  </Text>
                  <Text className="text-white/70 text-sm">
                    C: {Math.round(analysisData.total_carbs_g)}g
                  </Text>
                  <Text className="text-white/70 text-sm">
                    F: {Math.round(analysisData.total_fat_g)}g
                  </Text>
                </View>
              </View>

              {/* Items */}
              {analysisData.items.map((item, i) => (
                <ItemCard key={`${item.name}-${i}`} item={item} />
              ))}

              {/* Actions */}
              <View className="flex-row gap-3 mb-3">
                <TouchableOpacity
                  className="flex-1 bg-accent rounded-xl py-4 items-center"
                  onPress={handleConfirmLog}
                  activeOpacity={0.8}
                >
                  <Text className="text-white font-semibold text-base">
                    Confirm & Log
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  className="bg-card border border-gray-200 rounded-xl py-4 px-5 items-center"
                  onPress={handleShare}
                  activeOpacity={0.8}
                >
                  <Text className="text-primary font-semibold text-base">
                    Share
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                className="bg-card border border-gray-200 rounded-xl py-3 items-center"
                onPress={() => router.back()}
                activeOpacity={0.8}
              >
                <Text className="text-secondary font-medium text-sm">
                  Retake Photo
                </Text>
              </TouchableOpacity>


              {showSharePreview && analysisData && photoUri && (
                <View
                  ref={shareCardRef}
                  collapsable={false}
                  className="mb-8 rounded-2xl overflow-hidden border border-gray-200"
                >
                  <ShareCard
                    photoUri={photoUri}
                    data={analysisData}
                    streakCount={user?.streakCount ?? 0}
                    dailyCalories={analysisData.total_calories}
                    dailyTarget={user?.dailyCalorieTarget ?? 2000}
                  />
                </View>
              )}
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

          <View className="h-8" />
        </View>
      </ScrollView>

      {/* Celebration */}
      {phase === "done" && (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(255,255,255,0.96)",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 50,
          }}
        >
          <Animated.View
            style={{
              transform: [{ scale: celebrationScale }],
              alignItems: "center",
            }}
          >
            <Text style={{ fontSize: 64 }}>🎉</Text>
            <Text
              style={{
                fontSize: 28,
                fontWeight: "bold",
                color: COLORS.primary,
                marginTop: 12,
              }}
            >
              Logged! {analysisData?.total_calories} kcal
            </Text>
            <TouchableOpacity
              style={{
                backgroundColor: COLORS.primary,
                borderRadius: 12,
                paddingHorizontal: 40,
                paddingVertical: 14,
                marginTop: 32,
              }}
              onPress={() => router.replace("/(tabs)")}
            >
              <Text style={{ color: "#fff", fontWeight: "600", fontSize: 16 }}>
                Home
              </Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      )}
    </SafeAreaView>
  );
}
