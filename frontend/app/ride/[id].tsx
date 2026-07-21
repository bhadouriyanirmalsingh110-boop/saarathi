import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, Ride } from "@/src/api";
import { colors, radius, spacing } from "@/src/theme";

function fmtDur(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  return `${m}:${String(ss).padStart(2, "0")}`;
}

function fmtDateFull(iso: string) {
  const d = new Date(iso);
  return (
    d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) +
    " · " +
    d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
  );
}

export default function RideDetail() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [ride, setRide] = useState<Ride | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const r = await api.getRide(String(id));
        setRide(r);
      } catch {}
    })();
  }, [id]);

  const outcome = ride?.outcome ?? "safe";
  const badge =
    outcome === "crash"
      ? { label: "CRASH DETECTED", bg: "#3B0A0A", fg: colors.error, border: "#7F1D1D" }
      : outcome === "sos"
      ? { label: "SOS TRIGGERED", bg: "#3B2A0A", fg: colors.warning, border: "#78350F" }
      : { label: "SAFE RIDE", bg: "#07271E", fg: colors.brand, border: colors.brandTertiary };

  return (
    <View testID="ride-detail-screen" style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} testID="ride-back-button">
          <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.headerTitle}>Ride details</Text>
        <View style={{ width: 40 }} />
      </View>

      {!ride ? (
        <View style={styles.center}>
          <Text style={styles.loading}>Loading…</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}>
          <View style={[styles.statusBadge, { backgroundColor: badge.bg, borderColor: badge.border }]}>
            <Text style={[styles.statusText, { color: badge.fg }]}>{badge.label}</Text>
          </View>
          <Text style={styles.date}>{fmtDateFull(ride.started_at)}</Text>

          <View style={styles.hero}>
            <RouteMini points={ride.track.map((p) => ({ x: p.lng, y: p.lat }))} />
          </View>

          <View style={styles.metricsGrid}>
            <MetricBox
              icon="navigate"
              label="Distance"
              value={(ride.distance_m / 1000).toFixed(2)}
              unit="km"
            />
            <MetricBox icon="time" label="Duration" value={fmtDur(ride.duration_s)} />
            <MetricBox
              icon="speedometer"
              label="Max speed"
              value={(ride.max_speed * 3.6).toFixed(0)}
              unit="km/h"
            />
            <MetricBox
              icon="trending-up"
              label="Avg speed"
              value={(ride.avg_speed * 3.6).toFixed(0)}
              unit="km/h"
            />
          </View>

          <View style={styles.infoCard}>
            <Ionicons name="navigate-circle-outline" size={16} color={colors.brand} />
            <Text style={styles.infoText}>{ride.track.length} GPS points logged</Text>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

function MetricBox({
  icon,
  label,
  value,
  unit,
}: {
  icon: any;
  label: string;
  value: string;
  unit?: string;
}) {
  return (
    <View style={styles.metricBox}>
      <Ionicons name={icon} size={16} color={colors.brand} />
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4, marginTop: 6 }}>
        <Text style={styles.metricValue}>{value}</Text>
        {unit ? <Text style={styles.metricUnit}>{unit}</Text> : null}
      </View>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function RouteMini({ points }: { points: { x: number; y: number }[] }) {
  const W = 320;
  const H = 200;
  const P = 20;
  if (points.length < 2) {
    return (
      <View style={styles.emptyMap}>
        <Ionicons name="map-outline" size={40} color={colors.onSurfaceTertiary} />
        <Text style={styles.emptyMapText}>Route unavailable</Text>
      </View>
    );
  }
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = maxX - minX || 1e-6;
  const spanY = maxY - minY || 1e-6;
  const scale = Math.min((W - 2 * P) / spanX, (H - 2 * P) / spanY);
  const project = (p: { x: number; y: number }) => {
    const px = P + (p.x - minX) * scale + ((W - 2 * P) - spanX * scale) / 2;
    const py = H - P - (p.y - minY) * scale - ((H - 2 * P) - spanY * scale) / 2;
    return { px, py };
  };
  const first = project(points[0]);
  const last = project(points[points.length - 1]);
  const d = points
    .map((p, i) => {
      const { px, py } = project(p);
      return `${i === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`;
    })
    .join(" ");
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
      <Path d={d} stroke={colors.brand} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Circle cx={first.px} cy={first.py} r={6} fill={colors.brand} />
      <Circle cx={last.px} cy={last.py} r={6} fill={colors.error} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceTertiary,
  },
  headerTitle: { color: colors.onSurface, fontSize: 16, fontWeight: "800" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  loading: { color: colors.onSurfaceTertiary },
  statusBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  statusText: { fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  date: {
    color: colors.onSurface,
    fontSize: 20,
    fontWeight: "800",
    marginTop: spacing.sm,
    letterSpacing: -0.3,
  },
  hero: {
    marginTop: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    padding: spacing.sm,
    height: 220,
    justifyContent: "center",
  },
  emptyMap: { alignItems: "center", justifyContent: "center", gap: 6, flex: 1 },
  emptyMapText: { color: colors.onSurfaceTertiary, fontSize: 12 },
  metricsGrid: {
    marginTop: spacing.md,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  metricBox: {
    flexBasis: "48%",
    flexGrow: 1,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  metricValue: { color: colors.onSurface, fontSize: 22, fontWeight: "800" },
  metricUnit: { color: colors.onSurfaceTertiary, fontSize: 12, fontWeight: "700" },
  metricLabel: {
    color: colors.onSurfaceTertiary,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.2,
    marginTop: 4,
    textTransform: "uppercase",
  },
  infoCard: {
    marginTop: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  infoText: { color: colors.onSurfaceSecondary, fontSize: 13 },
});
