import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { colors, radius, spacing } from "@/src/theme";

type Props = {
  onActivate: () => void;
  label?: string;
  hint?: string;
  compact?: boolean;
  testID?: string;
};

const HOLD_MS = 3000;

export function SosHoldButton({
  onActivate,
  label = "EMERGENCY SOS",
  hint = "Hold 3 seconds to activate",
  compact,
  testID,
}: Props) {
  const [holding, setHolding] = useState(false);
  const progress = useSharedValue(0);
  const scale = useSharedValue(1);
  const firedRef = useRef(false);

  const startHold = () => {
    firedRef.current = false;
    setHolding(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    scale.value = withTiming(0.97, { duration: 120, easing: Easing.out(Easing.quad) });
    progress.value = 0;
    progress.value = withTiming(1, { duration: HOLD_MS, easing: Easing.linear }, (finished) => {
      if (finished && !firedRef.current) {
        firedRef.current = true;
        runOnJS(fire)();
      }
    });
  };

  const fire = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    onActivate();
    setHolding(false);
    cancelAnimation(progress);
    progress.value = 0;
    scale.value = withTiming(1, { duration: 200 });
  };

  const cancelHold = () => {
    if (firedRef.current) return;
    cancelAnimation(progress);
    progress.value = withTiming(0, { duration: 220 });
    scale.value = withTiming(1, { duration: 220 });
    setHolding(false);
  };

  const barStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));
  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={containerStyle}>
      <Pressable
        testID={testID}
        onPressIn={startHold}
        onPressOut={cancelHold}
        style={({ pressed }) => [
          styles.btn,
          compact && styles.btnCompact,
          pressed && { opacity: 0.95 },
        ]}
      >
        <View style={styles.btnRow}>
          <Ionicons name="alert-circle" size={compact ? 22 : 26} color={colors.onSurface} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, compact && { fontSize: 15 }]}>{label}</Text>
            <Text style={styles.hint}>{holding ? "Keep holding..." : hint}</Text>
          </View>
        </View>
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressBar, barStyle]} />
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  btn: {
    backgroundColor: colors.error,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: 76,
    justifyContent: "center",
    shadowColor: colors.error,
    shadowOpacity: 0.4,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
    overflow: "hidden",
  },
  btnCompact: {
    minHeight: 64,
    paddingVertical: spacing.sm,
  },
  btnRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  label: {
    color: colors.onSurface,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: 2,
  },
  hint: {
    color: colors.onSurface,
    opacity: 0.8,
    fontSize: 11,
    fontWeight: "600",
    marginTop: 2,
    letterSpacing: 0.5,
  },
  progressTrack: {
    height: 3,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 999,
    marginTop: spacing.sm,
    overflow: "hidden",
  },
  progressBar: {
    height: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
  },
});
