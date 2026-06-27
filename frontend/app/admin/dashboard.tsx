// Dashboard administrativo
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { AdminShell, ADMIN_NAV } from "@/src/admin-shell";
import { adminApi } from "@/src/admin-api";

export default function AdminDashboard() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const load = async () => {
    try {
      setLoading(true);
      setErr(null);
      const d = await adminApi.dashboard();
      setData(d);
    } catch (e: any) {
      setErr(e?.message || "Falha ao carregar.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const onSync = async () => {
    setSyncMsg(null);
    setSyncing(true);
    try {
      const r = await adminApi.sync();
      setSyncMsg(`Sincronizado: ${r.categories} categorias, ${r.products_total} produtos (${r.products_with_price} com preço).`);
      await load();
    } catch (e: any) {
      setSyncMsg(e?.message || "Falha ao sincronizar.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <AdminShell title="Dashboard">
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.lg }}>
        <Text style={styles.welcome}>Visão geral do mercado</Text>
        <Pressable testID="dashboard-sync" onPress={onSync} style={[styles.syncBtn, syncing && { opacity: 0.6 }]}>
          <Ionicons name="sync" size={16} color={colors.primary} />
          <Text style={styles.syncText}>{syncing ? "Sincronizando..." : "Sincronizar agora"}</Text>
        </Pressable>
      </View>

      {syncMsg ? (
        <View style={styles.notice}>
          <Ionicons name="information-circle" size={18} color={colors.primaryDark} />
          <Text style={{ color: colors.primaryDark, flex: 1 }}>{syncMsg}</Text>
        </View>
      ) : null}

      {err ? (
        <View style={[styles.notice, { backgroundColor: "#FEF2F2" }]}>
          <Ionicons name="warning-outline" size={18} color={colors.savings} />
          <Text style={{ color: colors.savings, flex: 1 }}>{err}</Text>
        </View>
      ) : null}

      <View style={[styles.stats, isDesktop && { flexDirection: "row" }]}>
        <StatCard
          icon="pricetag-outline"
          label="Produtos PDV"
          value={data?.pdv?.products_total ?? "—"}
          sub={`${data?.pdv?.products_with_price ?? 0} com preço`}
          loading={loading}
          onPress={() => router.push("/admin/produtos")}
        />
        <StatCard
          icon="albums-outline"
          label="Categorias"
          value={data?.pdv?.categories ?? "—"}
          sub="grupos no PDV"
          loading={loading}
          onPress={() => router.push("/admin/grupos")}
        />
        <StatCard
          icon="business-outline"
          label="Fornecedores"
          value={data?.pdv?.suppliers ?? "—"}
          sub="cadastrados no PDV"
          loading={loading}
          onPress={() => router.push("/admin/fornecedores")}
        />
        <StatCard
          icon="people-outline"
          label="Clientes app"
          value={data?.local?.customers_registered ?? "—"}
          sub={`${data?.local?.club_leads ?? 0} leads do site`}
          loading={loading}
          onPress={() => router.push("/admin/leads")}
        />
        <StatCard
          icon="receipt-outline"
          label="Pedidos app"
          value={data?.local?.orders ?? "—"}
          sub="vendas via app"
          loading={loading}
          onPress={() => router.push("/admin/produtos")}
        />
      </View>

      <Text style={styles.sectionTitle}>Acesso rápido</Text>
      <View style={[styles.shortcuts, isDesktop && { flexWrap: "wrap" }]}>
        {ADMIN_NAV.filter((n) => n.key !== "dashboard" && n.key !== "settings").map((n) => (
          <Pressable
            key={n.key}
            testID={`shortcut-${n.key}`}
            onPress={() => router.push(n.path as any)}
            style={({ pressed }) => [styles.shortcut, pressed && { opacity: 0.8 }]}
          >
            <View style={styles.shortcutIcon}>
              <Ionicons name={n.icon} size={22} color={colors.primaryDark} />
            </View>
            <Text style={styles.shortcutLabel}>{n.label}</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textHint} />
          </Pressable>
        ))}
      </View>
    </AdminShell>
  );
}

function StatCard({ icon, label, value, sub, loading, onPress }: any) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.statCard, pressed && { opacity: 0.85 }]}>
      <View style={styles.statIcon}><Ionicons name={icon} size={22} color={colors.primaryDark} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.statLabel}>{label}</Text>
        <Text style={styles.statValue}>{loading ? "..." : value}</Text>
        <Text style={styles.statSub}>{sub}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  welcome: { fontSize: fontSize.title, color: colors.textPrimary, fontWeight: "600" },
  syncBtn: { flexDirection: "row", gap: 6, alignItems: "center", paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.primary },
  syncText: { color: colors.primary, fontWeight: "700" },
  notice: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: colors.primaryLight, padding: spacing.md, borderRadius: radii.md, marginBottom: spacing.md },
  stats: { gap: 12, marginBottom: spacing.xl, flexWrap: "wrap" as any },
  statCard: { flex: 1, minWidth: 220, backgroundColor: colors.white, padding: spacing.lg, borderRadius: radii.md, gap: 8, flexDirection: "row", alignItems: "center", ...shadow.card },
  statIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  statLabel: { fontSize: fontSize.small, color: colors.textSecondary, fontWeight: "600" },
  statValue: { fontSize: fontSize.h1, fontWeight: "900", color: colors.textPrimary },
  statSub: { fontSize: 11, color: colors.textHint },

  sectionTitle: { fontSize: fontSize.title, fontWeight: "800", color: colors.textPrimary, marginBottom: spacing.md },
  shortcuts: { gap: 8, flexDirection: "row", flexWrap: "wrap" },
  shortcut: {
    flexBasis: 280, flexGrow: 1,
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: colors.white, padding: spacing.md, borderRadius: radii.md,
    ...shadow.card,
  },
  shortcutIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  shortcutLabel: { flex: 1, fontWeight: "700", color: colors.textPrimary },
});
