import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { Accelerometer } from "expo-sensors";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, Ride, TrackPoint } from "@/src/api";
import { SosHoldButton } from "@/src/components/SosHoldButton";
import { colors, radius, spacing } from "@/src/theme";
import { getUserId } from "@/src/user";

function haversine(a: TrackPoint, b: TrackPoint) {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.sqrt(h));
}

function fmtDur(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  return `${m}:${String(ss).padStart(2, "0")}`;
}

type GpsState = "searching" | "connected" | "weak" | "off";

export default function ActiveRide() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [ride, setRide] = useState<Ride | null>(null);
  const [track, setTrack] = useState<TrackPoint[]>([]);
  const [distance, setDistance] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(0);
  const [gps, setGps] = useState<GpsState>("searching");
  const startedAtRef = useRef<number>(0);
  const subRef = useRef<Location.LocationSubscription | null>(null);
  const tickRef = useRef<any>(null);
  const accelRef = useRef<any>(null);

  const fade = useSharedValue(0);
  const pulse = useSharedValue(0);

  useEffect(() => {
    fade.value = withTiming(1, { duration: 450, easing: Easing.out(Easing.cubic) });
    pulse.value = withRepeat(withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [fade, pulse]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const dotStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + pulse.value * 0.65,
    transform: [{ scale: 1 + pulse.value * 0.35 }],
  }));

  const start = useCallback(async () => {
    const uid = await getUserId();
    // Resume existing active ride if any, else create new
    let current: Ride | null = null;
    try {
      const list = await api.listRides(uid);
      current = list.find((r) => r.status === "active") ?? null;
    } catch {}
    if (!current) {
      current = await api.startRide(uid);
    }
    setRide(current);
    startedAtRef.current = Date.now() - new Date().getTimezoneOffset() * 0; // just use now
    // For a resumed ride, compute duration from started_at
    const startedMs = new Date(current.started_at).getTime();
    startedAtRef.current = startedMs;

    tickRef.current = setInterval(() => {
      setDuration((Date.now() - startedAtRef.current) / 1000);
    }, 500);

    subRef.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 5, timeInterval: 2000 },
      (loc) => {
        const p: TrackPoint = {
          lat: loc.coords.latitude,
          lng: loc.coords.longitude,
          speed: Math.max(0, loc.coords.speed ?? 0),
          timestamp: new Date(loc.timestamp).toISOString(),
        };
        const acc = loc.coords.accuracy ?? 999;
        setGps(acc <= 30 ? "connected" : "weak");
        setTrack((prev) => {
          const next = [...prev, p];
          if (prev.length > 0) {
            const d = haversine(prev[prev.length - 1], p);
            setDistance((old) => old + d);
          }
          return next;
        });
        setSpeed(p.speed ?? 0);
      }
    );

    // Crash detection
    Accelerometer.setUpdateInterval(200);
    accelRef.current = Accelerometer.addListener(({ x, y, z }) => {
      const mag = Math.sqrt(x * x + y * y + z * z);
      if (mag > 3.0) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        router.push({ pathname: "/sos", params: { trigger: "crash", ride_id: current!.id } });
      }
    });
  }, [router]);

  useEffect(() => {
    start();
    return () => {
      if (subRef.current) subRef.current.remove();
      if (tickRef.current) clearInterval(tickRef.current);
      if (accelRef.current) accelRef.current.remove();
    };
  }, [start]);

  const stop = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (tickRef.current) clearInterval(tickRef.current);
    if (subRef.current) subRef.current.remove();
    if (accelRef.current) accelRef.current.remove();
    subRef.current = null;
    tickRef.current = null;
    accelRef.current = null;
    if (!ride) {
      router.back();
      return;
    }
    const dur = (Date.now() - startedAtRef.current) / 1000;
    const avg = track.length > 1 && dur > 0 ? distance / dur : 0;
    const maxSp = track.reduce((m, t) => Math.max(m, t.speed ?? 0), 0);
    try {
      await api.endRide(ride.id, {
        distance_m: distance,
        duration_s: dur,
        max_speed: maxSp,
        avg_speed: avg,
        track,
      });
    } catch {}
    router.replace("/history");
  }, [ride, distance, track, router]);

  const openSos = () => {
    router.push({ pathname: "/sos", params: { trigger: "manual", ride_id: ride?.id ?? "" } });
  };

  const kmh = (speed * 3.6).toFixed(0);
  const km = (distance / 1000).toFixed(2);
  const gpsLabel = gps === "connected" ? "Connected" : gps === "weak" ? "Weak Signal" : gps === "off" ? "Off" : "Searching...";
  const gpsColor = gps === "connected" ? colors.brand : gps === "weak" ? colors.warning : colors.onSurfaceTertiary;

  return (
    <Animated.View testID="active-ride-screen" style={[styles.screen, fadeStyle]}>
      {/* Header banner */}
      <View style={[styles.headerWrap, { paddingTop: insets.top + spacing.sm }]}>
        <View testID="guardian-banner" style={styles.banner}>
          <Animated.View style={[styles.bannerDot, dotStyle]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle}>Guardian Active</Text>
            <Text style={styles.bannerSub}>Monitoring your journey</Text>
          </View>
        </View>
      </View>

      {/* Body */}
      <View style={styles.body}>
        <Text style={styles.kicker}>CURRENT SPEED</Text>
        <Text testID="speed-value" style={styles.speedBig}>{kmh}</Text>
        <Text style={styles.speedUnit}>km/h</Text>

        <View style={styles.metricsRow}>
          <Metric testID="metric-duration" label="Duration" value={fmtDur(duration)} />
          <View style={styles.metricDivider} />
          <Metric testID="metric-distance" label="Distance" value={km} unit="km" />
        </View>

        <View testID="active-gps-status" style={[styles.gpsChip, { borderColor: gpsColor }]}>
          <Ionicons name="location" size={12} color={gpsColor} />
          <Text style={[styles.gpsText, { color: gpsColor }]}>GPS: {gpsLabel}</Text>
        </View>
      </View>

      {/* Bottom actions */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <SosHoldButton testID="ride-sos-button" onActivate={openSos} />
        <Pressable
          testID="end-ride-button"
          onPress={stop}
          style={({ pressed }) => [styles.endBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] }]}
        >
          <Ionicons name="stop" size={18} color={colors.onSurface} />
          <Text style={styles.endText}>End Ride</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

function Metric({
  label,
  value,
  unit,
  testID,
}: {
  label: string;
  value: string;
  unit?: string;
  testID?: string;
}) {
  return (
    <View testID={testID} style={styles.metric}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 3 }}>
        <Text style={styles.metricValue}>{value}</Text>
        {unit ? <Text style={styles.metricUnit}>{unit}</Text> : null}
      </View>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  headerWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: "#07271E",
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.brandTertiary,
    padding: spacing.md,
  },
  bannerDot: { width: 12, height: 12, borderRadius: 999, backgroundColor: colors.brand },
  bannerTitle: {
    color: colors.onSurface,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  bannerSub: { color: colors.onBrandTertiary, fontSize: 12, marginTop: 2 },
  body: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  kicker: {
    color: colors.onSurfaceTertiary,
    fontSize: 11,
    letterSpacing: 3,
    fontWeight: "800",
  },
  speedBig: {
    color: colors.onSurface,
    fontSize: 156,
    fontWeight: "800",
    letterSpacing: -8,
    marginTop: spacing.xs,
  },
  speedUnit: {
    color: colors.onSurfaceTertiary,
    fontSize: 15,
    letterSpacing: 3,
    fontWeight: "700",
    marginTop: -16,
  },
  metricsRow: {
    flexDirection: "row",
    alignItems: "stretch",
    marginTop: spacing.xxl,
    width: "100%",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: spacing.md,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  metric: { alignItems: "center", flex: 1, paddingVertical: 4 },
  metricValue: { color: colors.onSurface, fontSize: 22, fontWeight: "800" },
  metricUnit: { color: colors.onSurfaceTertiary, fontSize: 11, fontWeight: "700" },
  metricLabel: {
    color: colors.onSurfaceTertiary,
    fontSize: 10,
    letterSpacing: 1.5,
    fontWeight: "700",
    marginTop: 4,
    textTransform: "uppercase",
  },
  gpsChip: {
    marginTop: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    backgroundColor: colors.surfaceSecondary,
  },
  gpsText: { fontSize: 12, fontWeight: "700", letterSpacing: 0.3 },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  endBtn: {
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  endText: { color: colors.onSurface, fontSize: 14, fontWeight: "700", letterSpacing: 1 },
});
