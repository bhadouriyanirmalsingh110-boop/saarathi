import { Ionicons } from "@expo/vector-icons";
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

import { api, Settings } from "@/src/api";
import { colors, radius, spacing } from "@/src/theme";
import { getUserId } from "@/src/user";

const SENSITIVITY: Settings["crash_sensitivity"][] = ["low", "medium", "high"];
const COUNTDOWNS = [10, 15, 20, 30];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const [userId, setUserId] = useState("");
  const [settings, setSettings] = useState<Settings | null>(null);

  const load = useCallback(async () => {
    const uid = await getUserId();
    setUserId(uid);
    try {
      const s = await api.getSettings(uid);
      setSettings(s);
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

  if (!settings) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Text style={styles.title}>Settings</Text>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1 }}
    >
      <View testID="settings-screen" style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Text style={styles.title}>Settings</Text>
          <Text style={styles.sub}>Profile, safety & app preferences</Text>
        </View>

        <ScrollView
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 140 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Profile */}
          <SectionTitle>Rider profile</SectionTitle>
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
          </View>

          {/* Safety */}
          <SectionTitle>Safety</SectionTitle>
          <View style={styles.card}>
            <Row icon="pulse" title="Crash sensitivity" subtitle="Detects sudden impacts">
              <View style={styles.chipRow}>
                {SENSITIVITY.map((s) => (
                  <Pressable
                    key={s}
                    testID={`sens-${s}`}
                    onPress={() => update({ crash_sensitivity: s })}
                    style={[
                      styles.segChip,
                      settings.crash_sensitivity === s && styles.segChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.segChipText,
                        settings.crash_sensitivity === s && styles.segChipTextActive,
                      ]}
                    >
                      {s.toUpperCase()}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </Row>
            <Divider />
            <Row icon="timer" title="SOS countdown" subtitle="Time before contacts are alerted">
              <View style={styles.chipRow}>
                {COUNTDOWNS.map((c) => (
                  <Pressable
                    key={c}
                    testID={`countdown-${c}`}
                    onPress={() => update({ sos_countdown_s: c })}
                    style={[
                      styles.segChip,
                      settings.sos_countdown_s === c && styles.segChipActive,
                    ]}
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
            </Row>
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

          {/* About */}
          <SectionTitle>About</SectionTitle>
          <View style={styles.card}>
            <StaticRow icon="information-circle" title="Saarthi" subtitle="v1.0.0 · Bike rider safety" />
            <Divider />
            <StaticRow icon="shield-checkmark" title="Guardian" subtitle="Crash detection powered by accelerometer" />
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

function Row({
  icon,
  title,
  subtitle,
  children,
}: {
  icon: any;
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={18} color={colors.brand} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {!!subtitle && <Text style={styles.rowSub}>{subtitle}</Text>}
        {children ? <View style={{ marginTop: spacing.sm }}>{children}</View> : null}
      </View>
    </View>
  );
}

function StaticRow({ icon, title, subtitle }: { icon: any; title: string; subtitle?: string }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={18} color={colors.onSurfaceSecondary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {!!subtitle && <Text style={styles.rowSub}>{subtitle}</Text>}
      </View>
    </View>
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
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
  },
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
  chipRow: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  segChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segChipActive: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  segChipText: { color: colors.onSurfaceSecondary, fontSize: 11, fontWeight: "800", letterSpacing: 1 },
  segChipTextActive: { color: colors.onBrandPrimary },
  fieldLabel: {
    color: colors.onSurfaceTertiary,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  fieldInput: {
    color: colors.onSurface,
    fontSize: 15,
    marginTop: 4,
    paddingVertical: 4,
  },
});
