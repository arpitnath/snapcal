import React, { forwardRef } from "react";
import { View, Text, Image, Dimensions } from "react-native";
import type { AnalysisCompleteData } from "@/lib/websocket";
import { COLORS } from "@/constants/config";

const CARD_WIDTH = Dimensions.get("window").width;
const CARD_HEIGHT = (CARD_WIDTH * 16) / 9;

interface ShareCardProps {
  photoUri: string;
  data: AnalysisCompleteData;
  streakCount: number;
  dailyCalories: number;
  dailyTarget: number;
}

const ShareCard = forwardRef<View, ShareCardProps>(
  ({ photoUri, data, streakCount, dailyCalories, dailyTarget }, ref) => {
    return (
      <View
        ref={ref}
        style={{
          width: CARD_WIDTH,
          height: CARD_HEIGHT,
          backgroundColor: "#FFFFFF",
        }}
      >
        {/* Food photo — top 55% */}
        <View style={{ height: CARD_HEIGHT * 0.55, overflow: "hidden" }}>
          <Image
            source={{ uri: photoUri }}
            style={{ width: "100%", height: "100%" }}
            resizeMode="cover"
          />
          {/* Gradient overlay at bottom of photo */}
          <View
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: 80,
              backgroundColor: "rgba(0,0,0,0.3)",
            }}
          />
        </View>

        {/* Content — bottom 45% */}
        <View
          style={{
            flex: 1,
            paddingHorizontal: 24,
            paddingTop: 20,
            paddingBottom: 16,
            justifyContent: "space-between",
          }}
        >
          {/* Meal summary */}
          <View>
            <Text
              style={{
                fontSize: 16,
                color: COLORS.secondary,
                marginBottom: 4,
              }}
              numberOfLines={2}
            >
              {data.meal_summary}
            </Text>
          </View>

          {/* Calories hero */}
          <View style={{ alignItems: "center", marginVertical: 12 }}>
            <Text
              style={{
                fontSize: 48,
                fontWeight: "800",
                color: COLORS.accent,
              }}
            >
              {data.total_calories}
            </Text>
            <Text
              style={{
                fontSize: 16,
                color: COLORS.secondary,
                marginTop: -4,
              }}
            >
              calories
            </Text>
          </View>

          {/* Macros row */}
          <View
            style={{
              flexDirection: "row",
              justifyContent: "center",
              gap: 24,
              marginBottom: 16,
            }}
          >
            <View style={{ alignItems: "center" }}>
              <Text
                style={{
                  fontSize: 20,
                  fontWeight: "700",
                  color: COLORS.protein,
                }}
              >
                {Math.round(data.total_protein_g)}g
              </Text>
              <Text style={{ fontSize: 12, color: COLORS.secondary }}>
                Protein
              </Text>
            </View>
            <View style={{ alignItems: "center" }}>
              <Text
                style={{
                  fontSize: 20,
                  fontWeight: "700",
                  color: COLORS.carbs,
                }}
              >
                {Math.round(data.total_carbs_g)}g
              </Text>
              <Text style={{ fontSize: 12, color: COLORS.secondary }}>
                Carbs
              </Text>
            </View>
            <View style={{ alignItems: "center" }}>
              <Text
                style={{
                  fontSize: 20,
                  fontWeight: "700",
                  color: COLORS.fat,
                }}
              >
                {Math.round(data.total_fat_g)}g
              </Text>
              <Text style={{ fontSize: 12, color: COLORS.secondary }}>Fat</Text>
            </View>
          </View>

          {/* Daily + streak row */}
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 12,
            }}
          >
            <Text style={{ fontSize: 14, color: COLORS.secondary }}>
              Today: {dailyCalories}/{dailyTarget} kcal
            </Text>
            {streakCount > 0 && (
              <Text style={{ fontSize: 14, color: COLORS.accent }}>
                🔥 Day {streakCount} streak
              </Text>
            )}
          </View>

          {/* Watermark */}
          <View style={{ alignItems: "center" }}>
            <Text
              style={{
                fontSize: 13,
                fontWeight: "600",
                color: COLORS.secondary,
                letterSpacing: 1,
              }}
            >
              snapcal.ai
            </Text>
          </View>
        </View>
      </View>
    );
  }
);

ShareCard.displayName = "ShareCard";

export default ShareCard;
