import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as Linking from "expo-linking";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, Contact } from "@/src/api";
import { colors, radius, spacing } from "@/src/theme";
import { getUserId } from "@/src/user";

export default function SosScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ trigger?: string; ride_id?: string }>();
  const trigger = (params.trigger as "manual" | "crash") ?? "manual";
  const rideId = params.ride_id;

  const [countdown, setCountdown] = useState<number>(15);
  const [primary, setPrimary] = useState<Contact | null>(null);
  const [contactsAll, setContactsAll] = useState<Contact[]>([]);
  const [triggered, setTriggered] = useState(false);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const timerRef = useRef<any>(null);

  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
  }, [pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.15 }],
    opacity: 0.5 + pulse.value * 0.5,
  }));

  useEffect(() => {
    (async () => {
      try {
        const uid = await getUserId();
        const s = await api.getSettings(uid);
        setCountdown(s.sos_countdown_s);
        const list = await api.listContacts(uid);
        setContactsAll(list);
        const p = list.find((c) => c.is_primary) ?? list[0] ?? null;
        setPrimary(p);
      } catch {}
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.granted) {
          const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          setLocation({ lat: loc.coords.latitude, lng: loc.coords.longitude });
        }
      } catch {}
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    })();
  }, []);

  const fireSos = useCallback(async () => {
    if (triggered) return;
    setTriggered(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    try {
      const uid = await getUserId();
      await api.createSos({
        user_id: uid,
        trigger,
        ride_id: rideId || null,
        lat: location?.lat ?? null,
        lng: location?.lng ?? null,
      });
    } catch {}
    if (primary) {
      const mapUrl = location
        ? `https://maps.google.com/?q=${location.lat},${location.lng}`
        : "";
      const body = encodeURIComponent(
        `SAARTHI SOS: I may need help. ${mapUrl ? "My location: " + mapUrl : ""}`
      );
      Linking.openURL(`sms:${primary.phone}?body=${body}`).catch(() => {});
    }
  }, [triggered, trigger, rideId, location, primary]);

  useEffect(() => {
    timerRef.current = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(timerRef.current);
          fireSos();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [fireSos]);

  const cancel = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (timerRef.current) clearInterval(timerRef.current);
    router.back();
  };

  const callNow = () => {
    if (!primary) return;
    Linking.openURL(`tel:${primary.phone}`).catch(() => {});
  };

  return (
    <View testID="sos-screen" style={[styles.screen, { paddingTop: insets.top + spacing.lg }]}>
      <View style={styles.kicker}>
        <Ionicons
          name={trigger === "crash" ? "warning" : "alert-circle"}
          size={14}
          color={colors.error}
        />
        <Text style={styles.kickerText}>
          {trigger === "crash" ? "CRASH DETECTED" : "EMERGENCY SOS"}
        </Text>
      </View>

      <Text style={styles.title}>
        {triggered ? "Alert sent" : "Sending alert in"}
      </Text>

      <View style={styles.countdownWrap}>
        <Animated.View style={[styles.pulseRing, pulseStyle]} />
        <View style={styles.countdownInner}>
          <Text testID="sos-countdown" style={styles.countdownText}>
            {triggered ? "OK" : countdown}
          </Text>
          {!triggered && <Text style={styles.countdownUnit}>seconds</Text>}
        </View>
      </View>

      <View style={styles.contactBlock}>
        {primary ? (
          <>
            <Text style={styles.contactLabel}>Alerting</Text>
            <Text testID="sos-contact-name" style={styles.contactName}>{primary.name}</Text>
            <Text style={styles.contactPhone}>{primary.phone}</Text>
            {contactsAll.length > 1 && (
              <Text style={styles.contactMore}>+{contactsAll.length - 1} more will be notified</Text>
            )}
          </>
        ) : (
          <Text style={styles.noContact} testID="sos-no-contact">
            No family added yet. Add trusted contacts in the Family tab.
          </Text>
        )}
        {location && (
          <View style={styles.locBadge}>
            <Ionicons name="location" size={12} color={colors.brand} />
            <Text style={styles.locText}>
              {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
            </Text>
          </View>
        )}
      </View>

      <View style={{ flex: 1 }} />

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        {triggered ? (
          <>
            {primary && (
              <Pressable testID="sos-call-button" onPress={callNow} style={styles.callBtn}>
                <Ionicons name="call" size={20} color={colors.onBrandPrimary} />
                <Text style={styles.callText}>Call {primary.name.split(" ")[0]}</Text>
              </Pressable>
            )}
            <Pressable testID="sos-close-button" onPress={() => router.back()} style={styles.doneBtn}>
              <Text style={styles.doneText}>Close</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Pressable testID="sos-send-now-button" onPress={fireSos} style={styles.sendBtn}>
              <Ionicons name="send" size={18} color={colors.onSurface} />
              <Text style={styles.sendText}>Send now</Text>
            </Pressable>
            <Pressable testID="sos-cancel-button" onPress={cancel} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>{`I'm OK, cancel`}</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#100404",
    paddingHorizontal: spacing.lg,
  },
  kicker: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "center",
    backgroundColor: "#3B0A0A",
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "#7F1D1D",
  },
  kickerText: { color: colors.error, fontSize: 11, letterSpacing: 3, fontWeight: "800" },
  title: {
    color: colors.onSurface,
    fontSize: 24,
    fontWeight: "800",
    textAlign: "center",
    marginTop: spacing.lg,
  },
  countdownWrap: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xxl,
  },
  pulseRing: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 999,
    backgroundColor: colors.error,
    opacity: 0.25,
  },
  countdownInner: {
    width: 200,
    height: 200,
    borderRadius: 999,
    backgroundColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.error,
    shadowOpacity: 0.5,
    shadowRadius: 40,
    elevation: 10,
  },
  countdownText: {
    color: colors.onSurface,
    fontSize: 88,
    fontWeight: "800",
    letterSpacing: -3,
  },
  countdownUnit: {
    color: colors.onSurface,
    opacity: 0.8,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 2,
    marginTop: -8,
  },
  contactBlock: {
    marginTop: spacing.xxl,
    alignItems: "center",
    gap: 4,
  },
  contactLabel: {
    color: colors.onSurfaceTertiary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 2,
  },
  contactName: { color: colors.onSurface, fontSize: 22, fontWeight: "800" },
  contactPhone: { color: colors.onSurfaceSecondary, fontSize: 14 },
  contactMore: { color: colors.onSurfaceTertiary, fontSize: 12, marginTop: 4 },
  noContact: {
    color: colors.onSurfaceTertiary,
    fontSize: 13,
    textAlign: "center",
    maxWidth: 280,
  },
  locBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  locText: { color: colors.onSurfaceSecondary, fontSize: 12 },
  footer: { gap: spacing.md, paddingTop: spacing.md },
  sendBtn: {
    height: 60,
    borderRadius: radius.lg,
    backgroundColor: colors.error,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  sendText: { color: colors.onSurface, fontWeight: "800", fontSize: 15, letterSpacing: 2 },
  cancelBtn: {
    height: 60,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  cancelText: { color: colors.onSurface, fontWeight: "700", fontSize: 15 },
  callBtn: {
    height: 60,
    borderRadius: radius.lg,
    backgroundColor: colors.brand,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  callText: { color: colors.onBrandPrimary, fontWeight: "800", fontSize: 15 },
  doneBtn: {
    height: 60,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  doneText: { color: colors.onSurface, fontWeight: "700", fontSize: 15 },
});
