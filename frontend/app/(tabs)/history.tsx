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
  return (
    d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
    " · " +
    d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
  );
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
              ? { label: "CRASH DETECTED", bg: "#3B0A0A", fg: colors.error, border: "#7F1D1D", icon: "warning" as const }
              : outcome === "sos"
              ? { label: "SOS TRIGGERED", bg: "#3B2A0A", fg: colors.warning, border: "#78350F", icon: "alert-circle" as const }
              : { label: "SAFE RIDE", bg: "#07271E", fg: colors.brand, border: colors.brandTertiary, icon: "shield-checkmark" as const };
          return (
            <Pressable
              testID={`ride-item-${item.id}`}
              onPress={() => router.push({ pathname: "/ride/[id]", params: { id: item.id } })}
              style={({ pressed }) => [styles.rideItem, pressed && { opacity: 0.85 }]}
            >
              <View style={styles.rideThumb}>
                <Ionicons name={badge.icon} size={20} color={badge.fg} />
              </View>
              <View style={{ flex: 1 }}>
                <View
                  testID={`ride-badge-${item.id}`}
                  style={[styles.badge, { backgroundColor: badge.bg, borderColor: badge.border }]}
                >
                  <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.label}</Text>
                </View>
                <Text style={styles.rideDate}>{fmtDate(item.started_at)}</Text>
                <Text style={styles.rideStats}>
                  {(item.distance_m / 1000).toFixed(2)} km · {fmtDur(item.duration_s)} ·{" "}
                  {(item.max_speed * 3.6).toFixed(0)} km/h max
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceTertiary} />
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
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
  },
  rideThumb: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  rideDate: { color: colors.onSurface, fontSize: 14, fontWeight: "700", marginTop: 6 },
  rideStats: { color: colors.onSurfaceTertiary, fontSize: 12, marginTop: 2 },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
});
