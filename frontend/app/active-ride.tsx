import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, Ride, TrackPoint } from "@/src/api";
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

export default function ActiveRide() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [ride, setRide] = useState<Ride | null>(null);
  const [track, setTrack] = useState<TrackPoint[]>([]);
  const [distance, setDistance] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(0);
  const [maxSpeed, setMaxSpeed] = useState(0);
  const startedAtRef = useRef<number>(0);
  const subRef = useRef<Location.LocationSubscription | null>(null);
  const tickRef = useRef<any>(null);

  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.value = withRepeat(withTiming(1, { duration: 1200 }), -1, true);
  }, [pulse]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + pulse.value * 0.65,
    transform: [{ scale: 1 + pulse.value * 0.35 }],
  }));

  const start = useCallback(async () => {
    const uid = await getUserId();
    const r = await api.startRide(uid);
    setRide(r);
    startedAtRef.current = Date.now();
    tickRef.current = setInterval(() => {
      setDuration((Date.now() - startedAtRef.current) / 1000);
    }, 500);
    subRef.current = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        distanceInterval: 5,
        timeInterval: 2000,
      },
      (loc) => {
        const p: TrackPoint = {
          lat: loc.coords.latitude,
          lng: loc.coords.longitude,
          speed: Math.max(0, loc.coords.speed ?? 0),
          timestamp: new Date(loc.timestamp).toISOString(),
        };
        setTrack((prev) => {
          const next = [...prev, p];
          if (prev.length > 0) {
            const d = haversine(prev[prev.length - 1], p);
            setDistance((old) => old + d);
          }
          return next;
        });
        setSpeed(p.speed ?? 0);
        setMaxSpeed((m) => Math.max(m, p.speed ?? 0));
      }
    );
  }, []);

  useEffect(() => {
    start();
    return () => {
      if (subRef.current) subRef.current.remove();
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, [start]);

  const stop = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (tickRef.current) clearInterval(tickRef.current);
    if (subRef.current) subRef.current.remove();
    subRef.current = null;
    tickRef.current = null;
    if (!ride) {
      router.back();
      return;
    }
    const dur = (Date.now() - startedAtRef.current) / 1000;
    const avg = track.length > 1 && dur > 0 ? distance / dur : 0;
    try {
      await api.endRide(ride.id, {
        distance_m: distance,
        duration_s: dur,
        max_speed: maxSpeed,
        avg_speed: avg,
        track,
      });
    } catch {}
    router.replace("/history");
  }, [ride, distance, maxSpeed, track, router]);

  const triggerSos = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    router.push({ pathname: "/sos", params: { trigger: "manual", ride_id: ride?.id ?? "" } });
  };

  const kmh = (speed * 3.6).toFixed(0);
  const km = (distance / 1000).toFixed(2);

  return (
    <View testID="active-ride-screen" style={styles.screen}>
      {/* Guardian header - fixed at top */}
      <View style={[styles.headerWrap, { paddingTop: insets.top + spacing.sm }]}>
        <View testID="guardian-banner" style={styles.banner}>
          <Animated.View style={[styles.bannerDot, dotStyle]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle}>Guardian Active</Text>
            <Text style={styles.bannerSub}>Monitoring your journey</Text>
          </View>
          <Pressable onPress={stop} style={styles.endPill} testID="end-ride-button">
            <Ionicons name="stop" size={14} color={colors.onSurface} />
            <Text style={styles.endPillText}>End</Text>
          </Pressable>
        </View>
      </View>

      {/* Speed & metrics */}
      <View style={styles.body}>
        <Text style={styles.kicker}>CURRENT SPEED</Text>
        <Text testID="speed-value" style={styles.speedBig}>
          {kmh}
        </Text>
        <Text style={styles.speedUnit}>km/h</Text>

        <View style={styles.metricsRow}>
          <Metric testID="metric-distance" label="Distance" value={`${km}`} unit="km" />
          <Metric testID="metric-duration" label="Duration" value={fmtDur(duration)} />
          <Metric
            testID="metric-max"
            label="Max"
            value={`${(maxSpeed * 3.6).toFixed(0)}`}
            unit="km/h"
          />
        </View>

        <View style={styles.pointsRow}>
          <Ionicons name="navigate-circle-outline" size={14} color={colors.brand} />
          <Text style={styles.pointsText}>{track.length} GPS points logged</Text>
        </View>
      </View>

      {/* Fixed SOS at bottom */}
      <View style={[styles.sosDock, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <Pressable
          testID="ride-sos-button"
          onPress={triggerSos}
          style={({ pressed }) => [styles.sosBtn, pressed && { opacity: 0.9 }]}
        >
          <Ionicons name="alert-circle" size={26} color={colors.onSurface} />
          <Text style={styles.sosText}>EMERGENCY SOS</Text>
        </Pressable>
      </View>
    </View>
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
  headerWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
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
  bannerDot: {
    width: 12,
    height: 12,
    borderRadius: 999,
    backgroundColor: colors.brand,
  },
  bannerTitle: {
    color: colors.onSurface,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  bannerSub: { color: colors.onBrandTertiary, fontSize: 12, marginTop: 2 },
  endPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  endPillText: {
    color: colors.onSurface,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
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
    fontSize: 140,
    fontWeight: "800",
    letterSpacing: -6,
    marginTop: spacing.xs,
  },
  speedUnit: {
    color: colors.onSurfaceTertiary,
    fontSize: 15,
    letterSpacing: 3,
    fontWeight: "700",
    marginTop: -12,
  },
  metricsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
    marginTop: spacing.xl,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: spacing.md,
  },
  metric: { alignItems: "center", flex: 1 },
  metricValue: { color: colors.onSurface, fontSize: 20, fontWeight: "800" },
  metricUnit: { color: colors.onSurfaceTertiary, fontSize: 10, fontWeight: "700" },
  metricLabel: {
    color: colors.onSurfaceTertiary,
    fontSize: 10,
    letterSpacing: 1.5,
    fontWeight: "700",
    marginTop: 4,
    textTransform: "uppercase",
  },
  pointsRow: {
    marginTop: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pointsText: { color: colors.onSurfaceTertiary, fontSize: 12 },
  sosDock: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  sosBtn: {
    height: 76,
    borderRadius: radius.lg,
    backgroundColor: colors.error,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    shadowColor: colors.error,
    shadowOpacity: 0.4,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  sosText: {
    color: colors.onSurface,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 3,
  },
});
