import { Ionicons } from "@expo/vector-icons";
import * as Battery from "expo-battery";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import * as Network from "expo-network";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, Ride } from "@/src/api";
import { SosHoldButton } from "@/src/components/SosHoldButton";
import { colors, radius, spacing } from "@/src/theme";
import { getUserId } from "@/src/user";

type GpsState = "off" | "searching" | "connected" | "weak";
type NetState = "connected" | "weak" | "offline";

export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [gps, setGps] = useState<GpsState>("off");
  const [net, setNet] = useState<NetState>("offline");
  const [battery, setBattery] = useState<number>(1);
  const [batteryState, setBatteryState] = useState<Battery.BatteryState>(
    Battery.BatteryState.UNKNOWN
  );
  const [familyCount, setFamilyCount] = useState(0);
  const [activeRide, setActiveRide] = useState<Ride | null>(null);
  const gpsSub = useRef<Location.LocationSubscription | null>(null);

  const glow = useSharedValue(0);
  const fade = useSharedValue(0);

  // Fade-in on mount
  useEffect(() => {
    fade.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) });
  }, [fade]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  // Glow when guardian is active
  useEffect(() => {
    if (activeRide) {
      glow.value = withRepeat(
        withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
        -1,
        true
      );
    } else {
      glow.value = withTiming(0, { duration: 300 });
    }
  }, [activeRide, glow]);

  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.15 + glow.value * 0.55,
    transform: [{ scale: 0.98 + glow.value * 0.04 }],
  }));

  const refreshStatuses = useCallback(async () => {
    // GPS
    const perm = await Location.getForegroundPermissionsAsync();
    if (!perm.granted) {
      setGps("off");
    } else {
      setGps((prev) => (prev === "off" ? "searching" : prev));
      try {
        const loc = await Location.getLastKnownPositionAsync({ maxAge: 15000 });
        if (loc) {
          const acc = loc.coords.accuracy ?? 999;
          setGps(acc <= 30 ? "connected" : "weak");
        } else {
          setGps("searching");
        }
      } catch {
        setGps("searching");
      }
    }

    // Network
    try {
      const n = await Network.getNetworkStateAsync();
      if (!n.isConnected || n.type === Network.NetworkStateType.NONE) {
        setNet("offline");
      } else if (n.isInternetReachable === false) {
        setNet("weak");
      } else {
        setNet("connected");
      }
    } catch {
      setNet("offline");
    }

    // Battery
    try {
      if (typeof Battery.getBatteryLevelAsync === "function") {
        setBattery(await Battery.getBatteryLevelAsync());
      }
      if (typeof Battery.getBatteryStateAsync === "function") {
        setBatteryState(await Battery.getBatteryStateAsync());
      }
    } catch {}
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const uid = await getUserId();
      const c = await api.listContacts(uid);
      setFamilyCount(c.length);
      const rides = await api.listRides(uid);
      const active = rides.find((r) => r.status === "active");
      setActiveRide(active ?? null);
    } catch {}
  }, []);

  // On focus, refresh everything (returning from active-ride etc)
  useFocusEffect(
    useCallback(() => {
      refreshStatuses();
      refreshData();
      const int = setInterval(refreshStatuses, 8000);
      return () => clearInterval(int);
    }, [refreshStatuses, refreshData])
  );

  // Subscribe to live GPS while granted to get better fix
  useEffect(() => {
    (async () => {
      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) return;
      gpsSub.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 3000, distanceInterval: 10 },
        (loc) => {
          const acc = loc.coords.accuracy ?? 999;
          setGps(acc <= 30 ? "connected" : "weak");
        }
      );
    })();
    return () => {
      if (gpsSub.current) gpsSub.current.remove();
    };
  }, []);

  // Battery listeners
  useEffect(() => {
    let l1: any, l2: any;
    try {
      if (typeof Battery.addBatteryLevelListener === "function") {
        l1 = Battery.addBatteryLevelListener(({ batteryLevel }) => setBattery(batteryLevel));
      }
      if (typeof Battery.addBatteryStateListener === "function") {
        l2 = Battery.addBatteryStateListener(({ batteryState: s }) => setBatteryState(s));
      }
    } catch {}
    return () => {
      try { l1?.remove(); } catch {}
      try { l2?.remove(); } catch {}
    };
  }, []);

  const startRide = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return;
    if (activeRide) {
      router.push("/active-ride");
      return;
    }
    router.push("/active-ride");
  }, [router, activeRide]);

  const openSos = useCallback(() => {
    router.push({ pathname: "/sos", params: { trigger: "manual" } });
  }, [router]);

  const battPct = Math.round(battery * 100);
  const battLow = battPct <= 20 && batteryState !== Battery.BatteryState.CHARGING;

  const guardianActive = !!activeRide;

  return (
    <Animated.View
      testID="home-screen"
      style={[styles.screen, { paddingTop: insets.top }, fadeStyle]}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.brand}>
          <Text style={styles.brandText}>Saarthi</Text>
        </View>
        <Pressable
          testID="header-family-button"
          onPress={() => router.push("/family")}
          style={({ pressed }) => [styles.headerPill, pressed && { opacity: 0.85 }]}
        >
          <Ionicons name="people-outline" size={14} color={colors.onSurface} />
          <Text style={styles.headerPillText}>{familyCount}</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        {/* Guardian status card */}
        <View style={styles.cardWrap}>
          {guardianActive && (
            <Animated.View style={[styles.cardGlow, glowStyle]} />
          )}
          <View
            testID="guardian-status-card"
            style={[styles.card, guardianActive ? styles.cardActive : styles.cardIdle]}
          >
            <View style={styles.cardIcon}>
              <Ionicons
                name={guardianActive ? "shield-checkmark" : "shield-outline"}
                size={28}
                color={guardianActive ? colors.brand : colors.onSurface}
              />
            </View>
            <Text style={styles.cardKicker}>STATUS</Text>
            <Text testID="guardian-status-title" style={styles.cardTitle}>
              {guardianActive ? "Guardian Active" : "Ready"}
            </Text>
            <Text style={styles.cardSub}>
              {guardianActive
                ? "Monitoring your journey"
                : "Press Start Ride to activate Guardian."}
            </Text>
          </View>
        </View>

        {/* Low battery warning */}
        {battLow && (
          <View testID="low-battery-banner" style={styles.warnBanner}>
            <Ionicons name="battery-dead" size={18} color={colors.warning} />
            <Text style={styles.warnText}>
              Low battery. Guardian protection may be interrupted.
            </Text>
          </View>
        )}

        {/* Status tiles */}
        <View style={styles.statusGrid}>
          <StatusTile
            testID="status-gps"
            icon="location"
            label="GPS"
            value={
              gps === "off"
                ? "Off"
                : gps === "searching"
                ? "Searching..."
                : gps === "connected"
                ? "Connected"
                : "Weak Signal"
            }
            tone={gps === "connected" ? "good" : gps === "weak" || gps === "searching" ? "warn" : "bad"}
          />
          <StatusTile
            testID="status-network"
            icon={net === "offline" ? "cloud-offline" : "wifi"}
            label="Network"
            value={net === "connected" ? "Connected" : net === "weak" ? "Weak" : "Offline"}
            tone={net === "connected" ? "good" : net === "weak" ? "warn" : "bad"}
          />
          <StatusTile
            testID="status-battery"
            icon={
              batteryState === Battery.BatteryState.CHARGING
                ? "battery-charging"
                : battPct > 66
                ? "battery-full"
                : battPct > 33
                ? "battery-half"
                : "battery-dead"
            }
            label="Battery"
            value={`${battPct}%`}
            tone={battLow ? "bad" : "good"}
          />
        </View>

        {/* Start Ride */}
        <Pressable
          testID="start-ride-button"
          onPress={startRide}
          style={({ pressed }) => [styles.startBtn, pressed && styles.pressed]}
        >
          <View style={styles.startIcon}>
            <Ionicons name={guardianActive ? "navigate" : "play"} size={22} color={colors.onBrandPrimary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.startTitle}>
              {guardianActive ? "Resume Ride" : "Start Ride"}
            </Text>
            <Text style={styles.startSub}>
              {guardianActive ? "Return to live tracking" : "Track GPS, speed and distance"}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={colors.onBrandPrimary} />
        </Pressable>

        {/* SOS (hold 3s) */}
        <View style={{ marginTop: spacing.md }}>
          <SosHoldButton testID="sos-hold-button" onActivate={openSos} />
        </View>

        <View style={{ height: spacing.xxl }} />
      </ScrollView>
    </Animated.View>
  );
}

function StatusTile({
  icon,
  label,
  value,
  tone,
  testID,
}: {
  icon: any;
  label: string;
  value: string;
  tone: "good" | "warn" | "bad";
  testID?: string;
}) {
  const tint =
    tone === "good" ? colors.brand : tone === "warn" ? colors.warning : colors.error;
  return (
    <View testID={testID} style={styles.tile}>
      <View style={styles.tileTop}>
        <Ionicons name={icon} size={16} color={tint} />
        <View style={[styles.dot, { backgroundColor: tint }]} />
      </View>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  brand: { flexDirection: "row", alignItems: "center" },
  brandText: {
    color: colors.onSurface,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  headerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerPillText: { color: colors.onSurface, fontSize: 12, fontWeight: "700" },
  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  cardWrap: { position: "relative" },
  cardGlow: {
    position: "absolute",
    left: -8,
    right: -8,
    top: -8,
    bottom: -8,
    borderRadius: 32,
    backgroundColor: colors.brand,
    opacity: 0,
  },
  card: {
    borderRadius: radius.lg,
    padding: spacing.xl,
    borderWidth: 1,
    alignItems: "flex-start",
    gap: 4,
  },
  cardIdle: {
    backgroundColor: colors.surfaceSecondary,
    borderColor: colors.border,
  },
  cardActive: {
    backgroundColor: "#07271E",
    borderColor: colors.brandTertiary,
  },
  cardIcon: {
    width: 52,
    height: 52,
    borderRadius: 999,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  cardKicker: {
    color: colors.onSurfaceTertiary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 2,
  },
  cardTitle: {
    color: colors.onSurface,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.4,
    marginTop: 2,
  },
  cardSub: { color: colors.onSurfaceTertiary, fontSize: 13, marginTop: 4 },
  warnBanner: {
    marginTop: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: "#2A1F04",
    borderWidth: 1,
    borderColor: "#78350F",
  },
  warnText: { color: colors.warning, fontSize: 12, flex: 1, fontWeight: "600" },
  statusGrid: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  tile: {
    flex: 1,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  tileTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  dot: { width: 6, height: 6, borderRadius: 999 },
  tileValue: {
    color: colors.onSurface,
    fontSize: 15,
    fontWeight: "800",
    marginTop: spacing.sm,
  },
  tileLabel: {
    color: colors.onSurfaceTertiary,
    fontSize: 10,
    letterSpacing: 1.5,
    fontWeight: "700",
    textTransform: "uppercase",
    marginTop: 2,
  },
  startBtn: {
    marginTop: spacing.md,
    minHeight: 92,
    borderRadius: radius.lg,
    backgroundColor: colors.brand,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    shadowColor: colors.brand,
    shadowOpacity: 0.35,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  startIcon: {
    width: 52,
    height: 52,
    borderRadius: 999,
    backgroundColor: colors.brandSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  startTitle: {
    color: colors.onBrandPrimary,
    fontSize: 21,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  startSub: {
    color: "#013026",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
    opacity: 0.9,
  },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
});
