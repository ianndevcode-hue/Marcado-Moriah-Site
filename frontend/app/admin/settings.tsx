// Configurações do painel
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AdminShell } from "@/src/admin-shell";
import { adminApi } from "@/src/admin-api";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";

export default function AdminSettings() {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const sync = async () => {
    setMsg(null);
    setBusy(true);
    try {
      const r = await adminApi.sync();
      setMsg(`Sync OK: ${r.products_total} produtos (${r.products_with_price} c/ preço), ${r.categories} grupos.`);
    } catch (e: any) {
      setMsg(e?.message || "Falha");
    } finally {
      setBusy(false);
    }
  };

  const clearCache = async () => {
    setMsg(null);
    setBusy(true);
    try {
      const r = await adminApi.clearCache();
      setMsg(`Cache limpo: ${r.cleared} entradas removidas.`);
    } catch (e: any) {
      setMsg(e?.message || "Falha");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminShell title="Configurações">
      <View style={{ gap: spacing.md }}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Sincronização com PDV LEGAL</Text>
          <Text style={styles.cardSub}>
            Force a busca de produtos, grupos e tabela de preço diretamente da API PDV LEGAL,
            ignorando o cache.
          </Text>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Pressable
              testID="settings-sync"
              onPress={busy ? undefined : sync}
              style={[styles.btn, busy && { opacity: 0.6 }]}
            >
              <Ionicons name="sync" size={18} color={colors.white} />
              <Text style={styles.btnText}>{busy ? "Sincronizando..." : "Sincronizar agora"}</Text>
            </Pressable>
            <Pressable
              testID="settings-clear-cache"
              onPress={busy ? undefined : clearCache}
              style={[styles.btnOutline, busy && { opacity: 0.6 }]}
            >
              <Ionicons name="trash-outline" size={18} color={colors.primary} />
              <Text style={styles.btnOutlineText}>Limpar cache</Text>
            </Pressable>
          </View>
          {msg ? (
            <View style={styles.notice}>
              <Ionicons name="information-circle" size={18} color={colors.primaryDark} />
              <Text style={{ color: colors.primaryDark, flex: 1 }}>{msg}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Integrações</Text>
          <Text style={styles.cardSub}>API PDV LEGAL configurada e operante.</Text>
          <View style={styles.kv}>
            <Text style={styles.k}>API Base</Text>
            <Text style={styles.v}>api.pdvlegal.com.br</Text>
          </View>
          <View style={styles.kv}>
            <Text style={styles.k}>Filial padrão</Text>
            <Text style={styles.v}>38429 — Moriah Mercado</Text>
          </View>
          <View style={styles.kv}>
            <Text style={styles.k}>Token</Text>
            <Text style={styles.v}>OAuth2 ROPC · renovação automática</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Próximas fases</Text>
          <View style={styles.bullet}>
            <Ionicons name="ellipse-outline" size={10} color={colors.textSecondary} />
            <Text style={styles.bulletText}>Cadastro/edição inline de produtos e fornecedores</Text>
          </View>
          <View style={styles.bullet}>
            <Ionicons name="ellipse-outline" size={10} color={colors.textSecondary} />
            <Text style={styles.bulletText}>Cotações para fornecedores (link público de preenchimento)</Text>
          </View>
          <View style={styles.bullet}>
            <Ionicons name="ellipse-outline" size={10} color={colors.textSecondary} />
            <Text style={styles.bulletText}>Upload de XML NF-e e conferência cega de estoque</Text>
          </View>
          <View style={styles.bullet}>
            <Ionicons name="ellipse-outline" size={10} color={colors.textSecondary} />
            <Text style={styles.bulletText}>Identificação automática fardo/caixa/unidade</Text>
          </View>
        </View>
      </View>
    </AdminShell>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: radii.md, padding: spacing.lg, gap: 12, ...shadow.card },
  cardTitle: { fontSize: fontSize.title, fontWeight: "800", color: colors.textPrimary },
  cardSub: { color: colors.textSecondary },
  btn: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: colors.primary, paddingHorizontal: 20, paddingVertical: 12, borderRadius: radii.md },
  btnText: { color: colors.white, fontWeight: "700" },
  btnOutline: { flexDirection: "row", gap: 8, alignItems: "center", borderWidth: 1.5, borderColor: colors.primary, paddingHorizontal: 20, paddingVertical: 12, borderRadius: radii.md },
  btnOutlineText: { color: colors.primary, fontWeight: "700" },
  notice: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: colors.primaryLight, padding: spacing.md, borderRadius: radii.md },
  kv: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, borderTopWidth: 1, borderColor: colors.divider },
  k: { color: colors.textSecondary },
  v: { color: colors.textPrimary, fontWeight: "700" },
  bullet: { flexDirection: "row", gap: 8, alignItems: "center", paddingVertical: 4 },
  bulletText: { color: colors.textPrimary },
});
