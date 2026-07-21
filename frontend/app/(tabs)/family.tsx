import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as Linking from "expo-linking";
import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, Contact } from "@/src/api";
import { colors, radius, spacing } from "@/src/theme";
import { getUserId } from "@/src/user";

const RELATIONS = ["Father", "Mother", "Wife", "Husband", "Child", "Brother", "Sister", "Friend", "Other"];

export default function FamilyScreen() {
  const insets = useSafeAreaInsets();
  const [userId, setUserId] = useState("");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [relation, setRelation] = useState("");
  const [isPrimary, setIsPrimary] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const uid = await getUserId();
    setUserId(uid);
    try {
      const c = await api.listContacts(uid);
      setContacts(c);
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openAdd = () => {
    setEditing(null);
    setName("");
    setPhone("");
    setRelation("");
    setIsPrimary(contacts.length === 0);
    setShowForm(true);
  };

  const openEdit = (c: Contact) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone);
    setRelation(c.relation ?? "");
    setIsPrimary(c.is_primary);
    setShowForm(true);
  };

  const save = async () => {
    if (!name.trim() || !phone.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        await api.updateContact(editing.id, { name, phone, relation, is_primary: isPrimary });
      } else {
        await api.createContact({ user_id: userId, name, phone, relation, is_primary: isPrimary });
      }
      setShowForm(false);
      load();
    } catch {}
    setSaving(false);
  };

  const remove = async (c: Contact) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    await api.deleteContact(c.id);
    load();
  };

  const call = (c: Contact) => {
    Linking.openURL(`tel:${c.phone}`).catch(() => {});
  };

  return (
    <View testID="family-screen" style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Family</Text>
        <Text style={styles.sub}>Trusted contacts for SOS alerts</Text>
      </View>

      <FlatList
        testID="family-list"
        data={contacts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 160 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.brand} />}
        ListEmptyComponent={
          <View testID="empty-family" style={styles.empty}>
            <Ionicons name="shield-outline" size={44} color={colors.onSurfaceTertiary} />
            <Text style={styles.emptyTitle}>No family added</Text>
            <Text style={styles.emptySub}>
              Add trusted contacts so we can alert them if you need help.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View testID={`family-item-${item.id}`} style={styles.card}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{item.name.charAt(0).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={styles.name}>{item.name}</Text>
                {item.is_primary && (
                  <View style={styles.primaryBadge}>
                    <Text style={styles.primaryText}>PRIMARY</Text>
                  </View>
                )}
              </View>
              <Text style={styles.phone}>{item.phone}</Text>
              {!!item.relation && <Text style={styles.relation}>{item.relation}</Text>}
            </View>
            <View style={styles.actions}>
              <Pressable testID={`family-call-${item.id}`} onPress={() => call(item)} style={styles.actionBtn}>
                <Ionicons name="call" size={18} color={colors.brand} />
              </Pressable>
              <Pressable testID={`family-edit-${item.id}`} onPress={() => openEdit(item)} style={styles.actionBtn}>
                <Ionicons name="create-outline" size={18} color={colors.onSurface} />
              </Pressable>
              <Pressable
                testID={`family-delete-${item.id}`}
                onPress={() => remove(item)}
                style={styles.actionBtn}
              >
                <Ionicons name="trash-outline" size={18} color={colors.error} />
              </Pressable>
            </View>
          </View>
        )}
      />

      <View style={[styles.fabWrap, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <Pressable testID="add-family-button" onPress={openAdd} style={styles.fab}>
          <Ionicons name="add" size={22} color={colors.onBrandPrimary} />
          <Text style={styles.fabText}>Add Family</Text>
        </Pressable>
      </View>

      <Modal visible={showForm} animationType="slide" transparent onRequestClose={() => setShowForm(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalWrap}
        >
          <Pressable style={styles.backdrop} onPress={() => setShowForm(false)} />
          <View testID="family-form" style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
            <View style={styles.grabber} />
            <Text style={styles.sheetTitle}>{editing ? "Edit family" : "Add family"}</Text>
            <Text style={styles.label}>Name</Text>
            <TextInput
              testID="family-name-input"
              value={name}
              onChangeText={setName}
              placeholder="Priya Sharma"
              placeholderTextColor={colors.onSurfaceTertiary}
              style={styles.input}
            />
            <Text style={styles.label}>Phone</Text>
            <TextInput
              testID="family-phone-input"
              value={phone}
              onChangeText={setPhone}
              placeholder="+91 98xxxxxxxx"
              placeholderTextColor={colors.onSurfaceTertiary}
              keyboardType="phone-pad"
              style={styles.input}
            />
            <Text style={styles.label}>Relationship</Text>
            <View style={styles.relRow}>
              {RELATIONS.map((r) => (
                <Pressable
                  key={r}
                  testID={`family-relation-${r.toLowerCase()}`}
                  onPress={() => setRelation(r)}
                  style={[styles.relChip, relation === r && styles.relChipActive]}
                >
                  <Text style={[styles.relChipText, relation === r && styles.relChipTextActive]}>
                    {r}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>Set as primary</Text>
                <Text style={styles.switchSub}>Called first during an SOS</Text>
              </View>
              <Switch
                testID="family-primary-switch"
                value={isPrimary}
                onValueChange={setIsPrimary}
                thumbColor={isPrimary ? colors.brand : "#666"}
                trackColor={{ true: colors.brandTertiary, false: colors.surfaceTertiary }}
              />
            </View>
            <Pressable
              testID="save-family-button"
              disabled={saving || !name || !phone}
              onPress={save}
              style={[styles.saveBtn, (!name || !phone) && { opacity: 0.5 }]}
            >
              <Text style={styles.saveText}>{saving ? "Saving..." : "Save"}</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  empty: { alignItems: "center", padding: spacing.xxl, gap: 8, marginTop: spacing.xl },
  emptyTitle: { color: colors.onSurface, fontSize: 16, fontWeight: "700" },
  emptySub: { color: colors.onSurfaceTertiary, fontSize: 13, textAlign: "center", maxWidth: 260 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 999,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.brand, fontSize: 20, fontWeight: "800" },
  name: { color: colors.onSurface, fontSize: 16, fontWeight: "700" },
  phone: { color: colors.onSurfaceSecondary, fontSize: 13, marginTop: 2 },
  relation: { color: colors.onSurfaceTertiary, fontSize: 12, marginTop: 2 },
  primaryBadge: {
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  primaryText: { color: colors.onBrandTertiary, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  actions: { flexDirection: "row", gap: 6 },
  actionBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  fabWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 82,
    paddingHorizontal: spacing.lg,
  },
  fab: {
    height: 60,
    backgroundColor: colors.brand,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
    shadowColor: colors.brand,
    shadowOpacity: 0.35,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  fabText: { color: colors.onBrandPrimary, fontWeight: "800", fontSize: 15, letterSpacing: 1 },
  modalWrap: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.7)" },
  sheet: {
    backgroundColor: colors.surfaceSecondary,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: spacing.xl,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: colors.borderStrong,
    marginBottom: spacing.md,
  },
  sheetTitle: { color: colors.onSurface, fontSize: 20, fontWeight: "800", marginBottom: spacing.md },
  label: { color: colors.onSurfaceTertiary, fontSize: 12, fontWeight: "600", marginTop: spacing.sm },
  input: {
    backgroundColor: colors.surface,
    color: colors.onSurface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    fontSize: 16,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: spacing.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  switchLabel: { color: colors.onSurface, fontSize: 15, fontWeight: "600" },
  switchSub: { color: colors.onSurfaceTertiary, fontSize: 12, marginTop: 2 },
  saveBtn: {
    marginTop: spacing.lg,
    backgroundColor: colors.brand,
    height: 60,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { color: colors.onBrandPrimary, fontSize: 15, fontWeight: "800", letterSpacing: 1 },
  relRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 6,
  },
  relChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  relChipActive: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  relChipText: {
    color: colors.onSurfaceSecondary,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  relChipTextActive: {
    color: colors.onBrandPrimary,
  },
});
