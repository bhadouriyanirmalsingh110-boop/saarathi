import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, Contact, Settings } from "@/src/api";
import { colors, radius, spacing } from "@/src/theme";
import { getUserId } from "@/src/user";

const SENSITIVITY: Settings["crash_sensitivity"][] = ["low", "medium", "high"];
const COUNTDOWNS = [10, 15, 20, 30];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [locationPerm, setLocationPerm] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    const uid = await getUserId();
    setUserId(uid);
    try {
      const s = await api.getSettings(uid);
      setSettings(s);
    } catch {}
    try {
      const c = await api.listContacts(uid);
      setContacts(c);
    } catch {}
    try {
      const perm = await Location.getForegroundPermissionsAsync();
      setLocationPerm(perm.granted);
    } catch {}
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const update = useCallback(
    async (patch: Partial<Settings>) => {
      if (!userId || !settings) return;
      const next = { ...settings, ...patch };
      setSettings(next);
      try {
        await api.updateSettings(userId, patch);
      } catch {}
    },
    [userId, settings]
  );

  const requestLocation = async () => {
    const perm = await Location.requestForegroundPermissionsAsync();
    setLocationPerm(perm.granted);
    if (!perm.granted && !perm.canAskAgain) {
      Linking.openSettings().catch(() => {});
    }
  };

  if (!settings) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Text style={styles.title}>Settings</Text>
        </View>
      </View>
    );
  }

  const primary = contacts.find((c) => c.is_primary);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <View testID="settings-screen" style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Text style={styles.title}>Settings</Text>
          <Text style={styles.sub}>Safety, profile & app preferences</Text>
        </View>

        <ScrollView
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 140 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Guardian Mode */}
          <SectionTitle>Guardian Mode</SectionTitle>
          <View style={styles.card}>
            <FieldText
              testID="profile-name-input"
              label="Display name"
              value={settings.display_name ?? ""}
              onChangeText={(v) => update({ display_name: v })}
            />
            <Divider />
            <FieldText
              testID="profile-blood-input"
              label="Blood group"
              placeholder="e.g. O+"
              value={settings.blood_group ?? ""}
              onChangeText={(v) => update({ blood_group: v })}
            />
            <Divider />
            <FieldText
              testID="profile-medical-input"
              label="Medical notes"
              placeholder="Allergies, conditions..."
              value={settings.medical_notes ?? ""}
              onChangeText={(v) => update({ medical_notes: v })}
              multiline
            />
            <Divider />
            <ToggleRow
              testID="toggle-share-location"
              icon="location"
              title="Auto-share location"
              subtitle="Send live location during SOS"
              value={settings.auto_share_location}
              onValueChange={(v) => update({ auto_share_location: v })}
            />
            <Divider />
            <ToggleRow
              testID="toggle-haptics"
              icon="phone-portrait"
              title="Haptic feedback"
              subtitle="Vibrate on key actions"
              value={settings.guardian_haptics}
              onValueChange={(v) => update({ guardian_haptics: v })}
            />
          </View>

          {/* Crash Sensitivity */}
          <SectionTitle>Crash Sensitivity</SectionTitle>
          <View style={styles.card}>
            <View style={styles.rowNoIcon}>
              <Text style={styles.rowTitle}>Detection threshold</Text>
              <Text style={styles.rowSub}>Higher sensitivity triggers on smaller impacts</Text>
              <View style={styles.chipRow}>
                {SENSITIVITY.map((s) => (
                  <Pressable
                    key={s}
                    testID={`sens-${s}`}
                    onPress={() => update({ crash_sensitivity: s })}
                    style={[styles.segChip, settings.crash_sensitivity === s && styles.segChipActive]}
                  >
                    <Text
                      style={[
                        styles.segChipText,
                        settings.crash_sensitivity === s && styles.segChipTextActive,
                      ]}
                    >
                      {s === "low" ? "Low" : s === "medium" ? "Medium" : "High"}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <Divider />
            <View style={styles.rowNoIcon}>
              <Text style={styles.rowTitle}>SOS countdown</Text>
              <Text style={styles.rowSub}>Time before contacts are alerted</Text>
              <View style={styles.chipRow}>
                {COUNTDOWNS.map((c) => (
                  <Pressable
                    key={c}
                    testID={`countdown-${c}`}
                    onPress={() => update({ sos_countdown_s: c })}
                    style={[styles.segChip, settings.sos_countdown_s === c && styles.segChipActive]}
                  >
                    <Text
                      style={[
                        styles.segChipText,
                        settings.sos_countdown_s === c && styles.segChipTextActive,
                      ]}
                    >
                      {c}s
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>

          {/* Emergency Contacts */}
          <SectionTitle>Emergency Contacts</SectionTitle>
          <View style={styles.card}>
            <Pressable
              testID="open-family"
              onPress={() => router.push("/family")}
              style={({ pressed }) => [styles.rowBtn, pressed && { opacity: 0.9 }]}
            >
              <View style={styles.rowIcon}>
                <Ionicons name="people" size={18} color={colors.brand} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Family & contacts</Text>
                <Text style={styles.rowSub}>
                  {contacts.length === 0
                    ? "None added"
                    : `${contacts.length} contact${contacts.length > 1 ? "s" : ""}${primary ? ` · Primary: ${primary.name}` : ""}`}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceTertiary} />
            </Pressable>
          </View>

          {/* Permissions */}
          <SectionTitle>Permissions</SectionTitle>
          <View style={styles.card}>
            <PermissionRow
              testID="perm-location"
              icon="location"
              title="Location"
              subtitle="Required for GPS tracking & SOS"
              granted={locationPerm === true}
              onPress={requestLocation}
            />
            <Divider />
            <View style={styles.rowBtn}>
              <View style={styles.rowIcon}>
                <Ionicons name="pulse" size={18} color={colors.brand} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Motion & Sensors</Text>
                <Text style={styles.rowSub}>Used for crash detection during rides</Text>
              </View>
              <View style={styles.permBadgeOk}>
                <Text style={styles.permBadgeOkText}>Auto</Text>
              </View>
            </View>
            <Divider />
            <Pressable
              testID="open-system-settings"
              onPress={() => Linking.openSettings().catch(() => {})}
              style={({ pressed }) => [styles.rowBtn, pressed && { opacity: 0.9 }]}
            >
              <View style={styles.rowIcon}>
                <Ionicons name="settings-outline" size={18} color={colors.onSurface} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Open system settings</Text>
                <Text style={styles.rowSub}>Manage app permissions</Text>
              </View>
              <Ionicons name="open-outline" size={18} color={colors.onSurfaceTertiary} />
            </Pressable>
          </View>

          {/* About */}
          <SectionTitle>About Saarthi</SectionTitle>
          <View style={styles.card}>
            <View style={styles.rowBtn}>
              <View style={styles.rowIcon}>
                <Ionicons name="shield-checkmark" size={18} color={colors.brand} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Saarthi</Text>
                <Text style={styles.rowSub}>v1.0.0 · Premium rider safety</Text>
              </View>
            </View>
            <Divider />
            <View style={styles.rowBtn}>
              <View style={styles.rowIcon}>
                <Ionicons name="information-circle" size={18} color={colors.onSurfaceSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>How it works</Text>
                <Text style={styles.rowSub}>
                  Guardian activates automatically when you start a ride. Motion sensors and GPS
                  track your journey. Emergency SOS alerts your family instantly.
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

function Divider() {
  return <View style={styles.divider} />;
}

function PermissionRow({
  icon,
  title,
  subtitle,
  granted,
  onPress,
  testID,
}: {
  icon: any;
  title: string;
  subtitle?: string;
  granted: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={granted ? undefined : onPress}
      style={({ pressed }) => [styles.rowBtn, pressed && !granted && { opacity: 0.9 }]}
    >
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={18} color={granted ? colors.brand : colors.warning} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {!!subtitle && <Text style={styles.rowSub}>{subtitle}</Text>}
      </View>
      {granted ? (
        <View style={styles.permBadgeOk}>
          <Text style={styles.permBadgeOkText}>Granted</Text>
        </View>
      ) : (
        <View style={styles.permBadgeWarn}>
          <Text style={styles.permBadgeWarnText}>Enable</Text>
        </View>
      )}
    </Pressable>
  );
}

function ToggleRow({
  icon,
  title,
  subtitle,
  value,
  onValueChange,
  testID,
}: {
  icon: any;
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  testID?: string;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={18} color={colors.brand} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {!!subtitle && <Text style={styles.rowSub}>{subtitle}</Text>}
      </View>
      <Switch
        testID={testID}
        value={value}
        onValueChange={onValueChange}
        thumbColor={value ? colors.brand : "#666"}
        trackColor={{ true: colors.brandTertiary, false: colors.surfaceTertiary }}
      />
    </View>
  );
}

function FieldText({
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
  testID,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  testID?: string;
}) {
  return (
    <View style={{ padding: spacing.md }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.onSurfaceTertiary}
        multiline={multiline}
        style={[styles.fieldInput, multiline && { minHeight: 60, textAlignVertical: "top" }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md },
  title: { color: colors.onSurface, fontSize: 28, fontWeight: "800", letterSpacing: -0.4 },
  sub: { color: colors.onSurfaceTertiary, fontSize: 13, marginTop: 2 },
  sectionTitle: {
    color: colors.onSurfaceTertiary,
    fontSize: 11,
    letterSpacing: 2,
    fontWeight: "800",
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    textTransform: "uppercase",
  },
  card: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: 60,
  },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md },
  rowBtn: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md },
  rowNoIcon: { padding: spacing.md },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { color: colors.onSurface, fontSize: 15, fontWeight: "700" },
  rowSub: { color: colors.onSurfaceTertiary, fontSize: 12, marginTop: 2 },
  chipRow: { flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: spacing.sm },
  segChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segChipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  segChipText: { color: colors.onSurfaceSecondary, fontSize: 12, fontWeight: "700", letterSpacing: 0.3 },
  segChipTextActive: { color: colors.onBrandPrimary },
  fieldLabel: {
    color: colors.onSurfaceTertiary,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  fieldInput: { color: colors.onSurface, fontSize: 15, marginTop: 4, paddingVertical: 4 },
  permBadgeOk: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.brandTertiary,
  },
  permBadgeOkText: { color: colors.onBrandTertiary, fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  permBadgeWarn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: "#3B2A0A",
    borderWidth: 1,
    borderColor: "#78350F",
  },
  permBadgeWarnText: { color: colors.warning, fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
});
