import { Ionicons } from "@expo/vector-icons";
import * as Battery from "expo-battery";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import * as Network from "expo-network";
import { Accelerometer } from "expo-sensors";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { colors, radius, spacing } from "@/src/theme";
import { getUserId } from "@/src/user";

type NetType = "wifi" | "cellular" | "none" | "unknown";

export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [guardianOn, setGuardianOn] = useState(false);
  const [gpsOk, setGpsOk] = useState<boolean | null>(null);
  const [netType, setNetType] = useState<NetType>("unknown");
  const [netOnline, setNetOnline] = useState<boolean>(true);
  const [battery, setBattery] = useState<number>(1);
  const [batteryState, setBatteryState] = useState<Battery.BatteryState>(
    Battery.BatteryState.UNKNOWN
  );
  const [familyCount, setFamilyCount] = useState(0);
  const accelSub = useRef<any>(null);

  const pulse = useSharedValue(0);

  useEffect(() => {
    if (guardianOn) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 900, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 200 });
    }
  }, [guardianOn, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + pulse.value * 0.65,
    transform: [{ scale: 0.9 + pulse.value * 0.25 }],
  }));

  // Load initial data
  const refresh = useCallback(async () => {
    const perm = await Location.getForegroundPermissionsAsync();
    setGpsOk(perm.granted);
    try {
      const net = await Network.getNetworkStateAsync();
      setNetOnline(!!net.isConnected && !!net.isInternetReachable);
      const t = net.type as any;
      if (t === Network.NetworkStateType.WIFI) setNetType("wifi");
      else if (t === Network.NetworkStateType.CELLULAR) setNetType("cellular");
      else if (t === Network.NetworkStateType.NONE) setNetType("none");
      else setNetType("unknown");
    } catch {}
    try {
      if (typeof Battery.getBatteryLevelAsync === "function") {
        const b = await Battery.getBatteryLevelAsync();
        setBattery(b);
      }
      if (typeof Battery.getBatteryStateAsync === "function") {
        const s = await Battery.getBatteryStateAsync();
        setBatteryState(s);
      }
    } catch {}
    try {
      const uid = await getUserId();
      const c = await api.listContacts(uid);
      setFamilyCount(c.length);
    } catch {}
  }, []);

  useEffect(() => {
    refresh();
    let battSub: any = null;
    let battStateSub: any = null;
    try {
      if (typeof Battery.addBatteryLevelListener === "function") {
        battSub = Battery.addBatteryLevelListener(({ batteryLevel }) => setBattery(batteryLevel));
      }
      if (typeof Battery.addBatteryStateListener === "function") {
        battStateSub = Battery.addBatteryStateListener(({ batteryState: s }) => setBatteryState(s));
      }
    } catch {}
    const t = setInterval(refresh, 15000);
    return () => {
      try { battSub?.remove(); } catch {}
      try { battStateSub?.remove(); } catch {}
      clearInterval(t);
    };
  }, [refresh]);

  // Crash detection when Guardian is on
  useEffect(() => {
    if (!guardianOn) {
      if (accelSub.current) {
        accelSub.current.remove();
        accelSub.current = null;
      }
      return;
    }
    Accelerometer.setUpdateInterval(200);
    accelSub.current = Accelerometer.addListener(({ x, y, z }) => {
      const mag = Math.sqrt(x * x + y * y + z * z);
      if (mag > 3.0) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        router.push({ pathname: "/sos", params: { trigger: "crash" } });
      }
    });
    return () => {
      if (accelSub.current) {
        accelSub.current.remove();
        accelSub.current = null;
      }
    };
  }, [guardianOn, router]);

  const toggleGuardian = useCallback(
    async (val: boolean) => {
      Haptics.impactAsync(val ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium).catch(
        () => {}
      );
      if (val) {
        const perm = await Location.requestForegroundPermissionsAsync();
        setGpsOk(perm.granted);
        if (!perm.granted) return;
        setGuardianOn(true);
      } else {
        setGuardianOn(false);
      }
    },
    []
  );

  const startRide = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return;
    router.push("/active-ride");
  }, [router]);

  const triggerSos = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    router.push({ pathname: "/sos", params: { trigger: "manual" } });
  }, [router]);

  const battPct = Math.round(battery * 100);
  const battLow = battPct <= 20 && batteryState !== Battery.BatteryState.CHARGING;
  const batteryIcon =
    batteryState === Battery.BatteryState.CHARGING
      ? "battery-charging"
      : battPct > 66
      ? "battery-full"
      : battPct > 33
      ? "battery-half"
      : "battery-dead";

  const netIcon =
    !netOnline || netType === "none"
      ? "cloud-offline"
      : netType === "wifi"
      ? "wifi"
      : netType === "cellular"
      ? "cellular"
      : "globe";
  const netLabel =
    !netOnline || netType === "none"
      ? "Offline"
      : netType === "wifi"
      ? "Wi-Fi"
      : netType === "cellular"
      ? "Cellular"
      : "Online";

  return (
    <View testID="home-screen" style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Sticky header */}
      <View style={styles.header}>
        <View style={styles.brand}>
          <View style={styles.brandDot} />
          <Text style={styles.brandText}>SAARTHI</Text>
        </View>
        <Pressable
          testID="header-family-button"
          onPress={() => router.push("/family")}
          style={styles.headerPill}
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
        <View
          testID="guardian-status-card"
          style={[styles.card, guardianOn ? styles.cardActive : styles.cardIdle]}
        >
          <View style={styles.cardTopRow}>
            <View style={styles.cardIconWrap}>
              <Animated.View style={[styles.pulseRing, guardianOn && styles.pulseRingActive, pulseStyle]} />
              <View style={[styles.cardIcon, guardianOn && styles.cardIconActive]}>
                <Ionicons
                  name={guardianOn ? "shield-checkmark" : "shield-outline"}
                  size={26}
                  color={guardianOn ? colors.onBrandPrimary : colors.onSurface}
                />
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardKicker}>GUARDIAN</Text>
              <Text testID="guardian-status-label" style={styles.cardTitle}>
                {guardianOn ? "Active" : "Inactive"}
              </Text>
              <Text style={styles.cardSub}>
                {guardianOn ? "Crash detection & SOS armed" : "Turn on to enable safety alerts"}
              </Text>
            </View>
            <Switch
              testID="guardian-switch"
              value={guardianOn}
              onValueChange={toggleGuardian}
              thumbColor={guardianOn ? colors.brand : "#666"}
              trackColor={{ true: colors.brandTertiary, false: colors.surfaceTertiary }}
            />
          </View>
        </View>

        {/* Status tiles */}
        <View style={styles.statusGrid}>
          <StatusTile
            testID="status-gps"
            icon="location"
            label="GPS"
            value={gpsOk === null ? "…" : gpsOk ? "Ready" : "Off"}
            good={gpsOk === true}
            bad={gpsOk === false}
          />
          <StatusTile
            testID="status-network"
            icon={netIcon as any}
            label="Network"
            value={netLabel}
            good={netOnline && netType !== "none"}
            bad={!netOnline || netType === "none"}
          />
          <StatusTile
            testID="status-battery"
            icon={batteryIcon as any}
            label="Battery"
            value={`${battPct}%`}
            good={!battLow}
            bad={battLow}
          />
        </View>

        {/* Start Ride primary */}
        <Pressable
          testID="start-ride-button"
          onPress={startRide}
          style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}
        >
          <View style={styles.primaryIcon}>
            <Ionicons name="play" size={22} color={colors.onBrandPrimary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.primaryTitle}>Start Ride</Text>
            <Text style={styles.primarySub}>Track GPS, speed and distance</Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={colors.onBrandPrimary} />
        </Pressable>

        {/* SOS secondary */}
        <Pressable
          testID="sos-button"
          onPress={triggerSos}
          style={({ pressed }) => [styles.sosBtn, pressed && { opacity: 0.9 }]}
        >
          <View style={styles.sosIcon}>
            <Ionicons name="alert" size={22} color={colors.onSurface} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.sosTitle}>Emergency SOS</Text>
            <Text style={styles.sosSub}>Alert your family instantly</Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={colors.error} />
        </Pressable>

        {/* Info footer */}
        <View style={styles.infoRow}>
          <Ionicons name="information-circle-outline" size={14} color={colors.onSurfaceTertiary} />
          <Text style={styles.infoText}>
            Long-press SOS in an active ride to trigger a silent alert.
          </Text>
        </View>

        <View style={{ height: spacing.xxl }} />
      </ScrollView>
    </View>
  );
}

function StatusTile({
  icon,
  label,
  value,
  good,
  bad,
  testID,
}: {
  icon: any;
  label: string;
  value: string;
  good?: boolean;
  bad?: boolean;
  testID?: string;
}) {
  const tint = bad ? colors.error : good ? colors.brand : colors.onSurfaceTertiary;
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
  brand: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  brandDot: { width: 8, height: 8, backgroundColor: colors.brand, borderRadius: 999 },
  brandText: { color: colors.onSurface, fontSize: 14, letterSpacing: 3, fontWeight: "800" },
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
  body: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  card: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
  },
  cardIdle: {
    backgroundColor: colors.surfaceSecondary,
    borderColor: colors.border,
  },
  cardActive: {
    backgroundColor: "#07271E",
    borderColor: colors.brandTertiary,
  },
  cardTopRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  cardIconWrap: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
  },
  pulseRing: {
    position: "absolute",
    width: 56,
    height: 56,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    opacity: 0,
  },
  pulseRingActive: { borderColor: colors.brand },
  cardIcon: {
    width: 46,
    height: 46,
    borderRadius: 999,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  cardIconActive: { backgroundColor: colors.brand },
  cardKicker: {
    color: colors.onSurfaceTertiary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 2,
  },
  cardTitle: { color: colors.onSurface, fontSize: 22, fontWeight: "800", marginTop: 2 },
  cardSub: { color: colors.onSurfaceTertiary, fontSize: 12, marginTop: 2 },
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
    gap: 2,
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
  primaryBtn: {
    marginTop: spacing.md,
    minHeight: 88,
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
  primaryIcon: {
    width: 52,
    height: 52,
    borderRadius: 999,
    backgroundColor: colors.brandSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryTitle: {
    color: colors.onBrandPrimary,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  primarySub: {
    color: "#013026",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
    opacity: 0.85,
  },
  sosBtn: {
    marginTop: spacing.md,
    minHeight: 76,
    borderRadius: radius.lg,
    backgroundColor: "#1A0808",
    borderWidth: 1,
    borderColor: "#7F1D1D",
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  sosIcon: {
    width: 46,
    height: 46,
    borderRadius: 999,
    backgroundColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
  },
  sosTitle: {
    color: colors.onSurface,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  sosSub: { color: colors.onSurfaceTertiary, fontSize: 12, marginTop: 2 },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.sm,
  },
  infoText: { color: colors.onSurfaceTertiary, fontSize: 12, flex: 1 },
});
