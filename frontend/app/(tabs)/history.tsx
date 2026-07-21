import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, Ride } from "@/src/api";
import { colors, radius, spacing } from "@/src/theme";
import { getUserId } from "@/src/user";

function fmtDur(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  return `${m}:${String(ss).padStart(2, "0")}`;
}

function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function fmtTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const uid = await getUserId();
    try {
      const r = await api.listRides(uid);
      setRides(r.filter((x) => x.status === "ended"));
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const totalDistance = rides.reduce((s, r) => s + r.distance_m, 0);
  const totalDuration = rides.reduce((s, r) => s + r.duration_s, 0);

  return (
    <View testID="history-screen" style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Ride History</Text>
        <Text style={styles.sub}>{rides.length} completed rides</Text>
      </View>

      <View style={styles.summaryRow}>
        <SummaryCard
          testID="summary-distance"
          icon="navigate"
          label="Total distance"
          value={`${(totalDistance / 1000).toFixed(1)}`}
          unit="km"
        />
        <SummaryCard
          testID="summary-duration"
          icon="time"
          label="Total time"
          value={fmtDur(totalDuration)}
          unit=""
        />
      </View>

      <FlatList
        testID="history-list"
        data={rides}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: 120, paddingHorizontal: spacing.lg }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.brand} />}
        ListEmptyComponent={
          <View testID="empty-history" style={styles.empty}>
            <Ionicons name="map-outline" size={44} color={colors.onSurfaceTertiary} />
            <Text style={styles.emptyTitle}>No rides yet</Text>
            <Text style={styles.emptySub}>Start your first tracked ride from Home.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const outcome = item.outcome ?? "safe";
          const badge =
            outcome === "crash"
              ? { label: "Crash Detected", dot: colors.error, bg: "#2A0808", border: "#7F1D1D", fg: colors.error }
              : outcome === "sos"
              ? { label: "SOS Triggered", dot: "#F97316", bg: "#2A1A08", border: "#78350F", fg: colors.warning }
              : { label: "Safe Ride", dot: colors.brand, bg: "#07271E", border: colors.brandTertiary, fg: colors.brand };
          return (
            <Pressable
              testID={`ride-item-${item.id}`}
              onPress={() => router.push({ pathname: "/ride/[id]", params: { id: item.id } })}
              style={({ pressed }) => [styles.rideItem, pressed && styles.rideItemPressed]}
            >
              <View
                testID={`ride-badge-${item.id}`}
                style={[styles.badge, { backgroundColor: badge.bg, borderColor: badge.border }]}
              >
                <View style={[styles.badgeDot, { backgroundColor: badge.dot }]} />
                <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.label}</Text>
              </View>
              <View style={styles.rideDateRow}>
                <Text style={styles.rideDate}>{fmtDate(item.started_at)}</Text>
                <Text style={styles.rideDot}>·</Text>
                <Text style={styles.rideTime}>{fmtTime(item.started_at)}</Text>
              </View>
              <View style={styles.rideStatsRow}>
                <View style={styles.statItem}>
                  <Ionicons name="navigate" size={14} color={colors.onSurfaceTertiary} />
                  <Text style={styles.statText}>{(item.distance_m / 1000).toFixed(2)} km</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Ionicons name="time" size={14} color={colors.onSurfaceTertiary} />
                  <Text style={styles.statText}>{fmtDur(item.duration_s)}</Text>
                </View>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  unit,
  testID,
}: {
  icon: any;
  label: string;
  value: string;
  unit: string;
  testID?: string;
}) {
  return (
    <View testID={testID} style={styles.summaryCard}>
      <Ionicons name={icon} size={16} color={colors.brand} />
      <Text style={styles.summaryLabel}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
        <Text style={styles.summaryValue}>{value}</Text>
        {!!unit && <Text style={styles.summaryUnit}>{unit}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  title: { color: colors.onSurface, fontSize: 28, fontWeight: "800", letterSpacing: -0.4 },
  sub: { color: colors.onSurfaceTertiary, fontSize: 13, marginTop: 2 },
  summaryRow: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 6,
  },
  summaryLabel: {
    color: colors.onSurfaceTertiary,
    fontSize: 11,
    letterSpacing: 1.2,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  summaryValue: { color: colors.onSurface, fontSize: 22, fontWeight: "800" },
  summaryUnit: { color: colors.onSurfaceTertiary, fontSize: 12, fontWeight: "700" },
  empty: { alignItems: "center", padding: spacing.xxl, gap: 8, marginTop: spacing.xl },
  emptyTitle: { color: colors.onSurface, fontSize: 16, fontWeight: "700" },
  emptySub: { color: colors.onSurfaceTertiary, fontSize: 13, textAlign: "center" },
  rideItem: {
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
    gap: 8,
  },
  rideItemPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.995 }],
  },
  rideDateRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  rideDate: { color: colors.onSurface, fontSize: 16, fontWeight: "700" },
  rideDot: { color: colors.onSurfaceTertiary, fontSize: 14 },
  rideTime: { color: colors.onSurfaceSecondary, fontSize: 14, fontWeight: "600" },
  rideStatsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: 2,
  },
  statItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  statText: { color: colors.onSurfaceSecondary, fontSize: 13, fontWeight: "600" },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 14,
    backgroundColor: colors.border,
  },
  badge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  badgeDot: { width: 6, height: 6, borderRadius: 999 },
  badgeText: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
});
