// Leads do site
import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AdminShell } from "@/src/admin-shell";
import { adminApi } from "@/src/admin-api";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { formatCPF, formatPhone } from "@/src/api";

export default function AdminLeads() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setErr(null);
    try {
      const r = await adminApi.leads();
      setData(r.data);
    } catch (e: any) {
      setErr(e?.message || "Falha ao carregar.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  return (
    <AdminShell title="Leads do Site">
      <View style={styles.toolbar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.subTitle}>Cadastros do site institucional aguardando ativação no Clube</Text>
        </View>
        <Pressable onPress={load} testID="leads-reload" style={styles.toolBtn}>
          <Ionicons name="reload" size={16} color={colors.primary} />
          <Text style={styles.toolBtnText}>Atualizar</Text>
        </Pressable>
      </View>

      {err ? (
        <View style={[styles.notice, { backgroundColor: "#FEF2F2" }]}>
          <Ionicons name="warning-outline" size={18} color={colors.savings} />
          <Text style={{ color: colors.savings, flex: 1 }}>{err}</Text>
        </View>
      ) : null}

      <View style={styles.card}>
        {loading ? (
          <View style={styles.center}>
            <Ionicons name="hourglass-outline" size={32} color={colors.textHint} />
            <Text style={{ color: colors.textHint, marginTop: 8 }}>Carregando...</Text>
          </View>
        ) : data.length === 0 ? (
          <View style={styles.center}>
            <Ionicons name="mail-open-outline" size={32} color={colors.textHint} />
            <Text style={{ color: colors.textHint, marginTop: 8 }}>Nenhum lead ainda. Compartilhe o site!</Text>
          </View>
        ) : (
          <ScrollView style={{ maxHeight: 600 }}>
            {data.map((lead, idx) => (
              <View key={lead.id} style={[styles.row, idx % 2 === 1 && { backgroundColor: colors.bg }]}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {lead.name.split(" ").map((n: string) => n[0]).slice(0, 2).join("").toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.leadName}>{lead.name}</Text>
                  <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
                    <Text style={styles.leadMeta}><Ionicons name="mail-outline" size={11} /> {lead.email}</Text>
                    <Text style={styles.leadMeta}><Ionicons name="call-outline" size={11} /> {formatPhone(lead.phone)}</Text>
                    {lead.cpf ? <Text style={styles.leadMeta}><Ionicons name="card-outline" size={11} /> {formatCPF(lead.cpf)}</Text> : null}
                  </View>
                </View>
                <Text style={styles.leadDate}>
                  {new Date(lead.created_at).toLocaleDateString("pt-BR")}
                </Text>
              </View>
            ))}
          </ScrollView>
        )}
      </View>
    </AdminShell>
  );
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: "row", alignItems: "center", marginBottom: spacing.md },
  subTitle: { color: colors.textSecondary, fontSize: fontSize.body },
  toolBtn: { flexDirection: "row", gap: 6, alignItems: "center", paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.primary },
  toolBtnText: { color: colors.primary, fontWeight: "700" },
  notice: { flexDirection: "row", gap: 8, alignItems: "center", padding: spacing.md, borderRadius: radii.md, marginBottom: spacing.md },
  card: { backgroundColor: colors.white, borderRadius: radii.md, overflow: "hidden", ...shadow.card },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: spacing.md, borderBottomWidth: 1, borderColor: colors.divider },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.primaryDark, fontWeight: "800" },
  leadName: { fontWeight: "700", color: colors.textPrimary, fontSize: fontSize.body },
  leadMeta: { color: colors.textSecondary, fontSize: 12 },
  leadDate: { color: colors.textHint, fontSize: 12 },
  center: { alignItems: "center", padding: 48 },
});
