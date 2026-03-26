import { useState, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ActivityIndicator,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
export default function CameraScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [photo, setPhoto] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const cameraRef = useRef<CameraView>(null);

  if (!permission) {
    return <View className="flex-1 bg-black" />;
  }

  if (!permission.granted) {
    return (
      <SafeAreaView className="flex-1 bg-black items-center justify-center">
        <Text className="text-white text-center text-lg mb-4 px-8">
          SnapCal needs camera access to photograph your meals
        </Text>
        <TouchableOpacity
          className="bg-accent rounded-xl px-8 py-3"
          onPress={requestPermission}
        >
          <Text className="text-white font-semibold">Grant Permission</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  async function takePhoto() {
    if (!cameraRef.current) return;
    const result = await cameraRef.current.takePictureAsync({
      quality: 0.7,
      base64: true,
    });
    if (result?.base64) {
      setPhoto(result.uri);
      navigateToResult(result.base64);
    }
  }

  async function pickFromGallery() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.7,
      base64: true,
    });
    if (!result.canceled && result.assets[0]?.base64) {
      setPhoto(result.assets[0].uri);
      navigateToResult(result.assets[0].base64);
    }
  }

  function navigateToResult(base64: string) {
    setSending(true);
    // Pass photo via global state to avoid URL length limits
    (global as any).__snapcal_photo = base64;
    router.push("/result");
  }

  if (photo && sending) {
    return (
      <View className="flex-1 bg-black items-center justify-center">
        <Image
          source={{ uri: photo }}
          className="absolute w-full h-full opacity-50"
          resizeMode="cover"
        />
        <ActivityIndicator size="large" color="#FF5A2D" />
        <Text className="text-white text-lg mt-4">Analyzing meal...</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-black">
      <CameraView
        ref={cameraRef}
        className="flex-1"
        facing="back"
      >
        {/* Close button */}
        <SafeAreaView>
          <TouchableOpacity
            className="ml-4 mt-2 w-10 h-10 rounded-full bg-black/40 items-center justify-center"
            onPress={() => router.back()}
          >
            <Text className="text-white text-xl font-light">✕</Text>
          </TouchableOpacity>
        </SafeAreaView>

        {/* Bottom controls */}
        <View className="absolute bottom-0 left-0 right-0 pb-12">
          {/* Mode tabs */}
          <View className="flex-row justify-center mb-6">
            <View className="bg-white/20 rounded-full px-4 py-2">
              <Text className="text-white font-medium">Scan Food</Text>
            </View>
          </View>

          {/* Capture + Gallery */}
          <View className="flex-row items-center justify-center gap-8">
            <TouchableOpacity
              className="w-12 h-12 rounded-xl bg-white/20 items-center justify-center"
              onPress={pickFromGallery}
            >
              <Text className="text-white text-lg">&#x1F5BC;</Text>
            </TouchableOpacity>

            <TouchableOpacity
              className="w-20 h-20 rounded-full border-4 border-white items-center justify-center"
              onPress={takePhoto}
              activeOpacity={0.7}
            >
              <View className="w-16 h-16 rounded-full bg-white" />
            </TouchableOpacity>

            <View className="w-12 h-12" />
          </View>
        </View>
      </CameraView>
    </View>
  );
}
