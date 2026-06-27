// Detalhe / comparação de cotação
import React, { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AdminShell } from "@/src/admin-shell";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { formatBRL, API_BASE } from "@/src/api";

export default function CotacaoDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [cot, setCot] = useState<any>(null);
  const [comparacao, setComparacao] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const token = (typeof localStorage !== "undefined" && localStorage.getItem("moriah.admin.token")) || "";
      const [c, cmp] = await Promise.all([
        fetch(`${API_BASE}/admin/cotacoes/${id}`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()),
        fetch(`${API_BASE}/admin/cotacoes/${id}/comparar`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()),
      ]);
      setCot(c);
      setComparacao(cmp);
      setLoading(false);
    })();
  }, [id]);

  const baseUrl = typeof window !== "undefined" ? window.location.origin : "";
  const copyLink = (token: string) => {
    const url = `${baseUrl}/cotacao/${token}`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(url);
    }
    if (Platform.OS === "web" && typeof window !== "undefined") {
      try { window.alert(`Link copiado!\n${url}`); } catch {}
    }
  };

  return (
    <AdminShell title="Cotação">
      <Pressable testID="cot-back" onPress={() => router.push("/admin/cotacoes")} style={{ flexDirection: "row", gap: 4, alignItems: "center", marginBottom: spacing.md }}>
        <Ionicons name="arrow-back" size={18} color={colors.primary} />
        <Text style={{ color: colors.primary, fontWeight: "700" }}>Voltar para cotações</Text>
      </Pressable>

      {loading ? (
        <Text style={{ color: colors.textHint }}>Carregando...</Text>
      ) : !cot ? (
        <Text style={{ color: colors.savings }}>Não encontrada.</Text>
      ) : (
        <View style={{ gap: spacing.md }}>
          <View style={styles.card}>
            <Text style={styles.title}>{cot.title}</Text>
            {cot.description ? <Text style={styles.sub}>{cot.description}</Text> : null}
            {cot.deadline ? <Text style={styles.sub}>Prazo: {cot.deadline}</Text> : null}
          </View>

          {/* Links públicos por fornecedor */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Links únicos para fornecedores</Text>
            {cot.suppliers.map((s: any) => (
              <View key={s.token} style={styles.supplierRow}>
                <Ionicons name="business-outline" size={20} color={colors.primaryDark} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "700", color: colors.textPrimary }}>{s.name}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                    {s.submitted_at ? `✓ Respondeu em ${new Date(s.submitted_at).toLocaleDateString("pt-BR")}` : "Aguardando resposta"}
                  </Text>
                  <Text style={{ color: colors.textHint, fontSize: 11 }} selectable>
                    {`${baseUrl}/cotacao/${s.token}`}
                  </Text>
                </View>
                <Pressable testID={`cot-copy-${s.token}`} onPress={() => copyLink(s.token)} style={styles.copyBtn}>
                  <Ionicons name="copy-outline" size={14} color={colors.primary} />
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: "700" }}>Copiar link</Text>
                </Pressable>
              </View>
            ))}
          </View>

          {/* Matriz comparativa */}
          {comparacao && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Comparativo de preços</Text>
              <ScrollView horizontal>
                <View>
                  {/* Header */}
                  <View style={[styles.row, styles.headerRow]}>
                    <Text style={[styles.cellHead, { width: 240 }]}>Produto</Text>
                    <Text style={[styles.cellHead, { width: 80, textAlign: "center" }]}>Qtd</Text>
                    {cot.suppliers.map((s: any) => (
                      <Text key={s.token} style={[styles.cellHead, { width: 160, textAlign: "center" }]}>
                        {s.name}
                      </Text>
                    ))}
                    <Text style={[styles.cellHead, { width: 140, textAlign: "center", color: colors.primaryDark }]}>Melhor</Text>
                  </View>
                  {comparacao.items.map((it: any, idx: number) => (
                    <View key={it.pdv_product_id} style={[styles.row, idx % 2 === 1 && { backgroundColor: colors.bg }]}>
                      <Text style={[styles.cell, { width: 240 }]} numberOfLines={2}>{it.name}</Text>
                      <Text style={[styles.cell, { width: 80, textAlign: "center" }]}>{it.quantidade} {it.unidade}</Text>
                      {cot.suppliers.map((s: any) => {
                        const price = it.prices[s.name];
                        const isBest = it.best && it.best.supplier === s.name;
                        return (
                          <View key={s.token} style={[styles.cell, { width: 160 }, isBest && styles.bestCell]}>
                            {price ? (
                              <View>
                                <Text style={[styles.priceText, isBest && { color: colors.primaryDark, fontWeight: "800" }]}>
                                  {formatBRL(price.unit_price)}
                                </Text>
                                <Text style={styles.priceSub}>Total: {formatBRL(price.total)}</Text>
                                {price.brand ? <Text style={styles.priceSub}>{price.brand}</Text> : null}
                              </View>
                            ) : (
                              <Text style={{ color: colors.textHint }}>—</Text>
                            )}
                          </View>
                        );
                      })}
                      <View style={[styles.cell, { width: 140, alignItems: "center" }]}>
                        {it.best ? (
                          <View>
                            <Text style={{ color: colors.primaryDark, fontWeight: "800" }}>{formatBRL(it.best.unit_price)}</Text>
                            <Text style={{ color: colors.textSecondary, fontSize: 10 }}>{it.best.supplier}</Text>
                          </View>
                        ) : (
                          <Text style={{ color: colors.textHint }}>—</Text>
                        )}
                      </View>
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}

          {comparacao && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Resumo por fornecedor</Text>
              {comparacao.suppliers_summary.map((s: any) => (
                <View key={s.name} style={styles.supplierRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700", color: colors.textPrimary }}>{s.name}</Text>
                    <Text style={{ color: s.submitted ? colors.primaryDark : colors.textHint, fontSize: 12 }}>
                      {s.submitted ? `${s.items_quoted} itens cotados` : "Aguardando"}
                    </Text>
                  </View>
                  <Text style={{ fontWeight: "800", color: colors.textPrimary, fontSize: fontSize.title }}>
                    {s.total_estimado > 0 ? formatBRL(s.total_estimado) : "—"}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}
    </AdminShell>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: radii.md, gap: 10, ...shadow.card },
  cardTitle: { fontSize: fontSize.title, fontWeight: "800", color: colors.textPrimary },
  title: { fontSize: fontSize.h1, fontWeight: "900", color: colors.textPrimary },
  sub: { color: colors.textSecondary },
  supplierRow: { flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.divider },
  copyBtn: { flexDirection: "row", gap: 4, alignItems: "center", paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.primary },
  row: { flexDirection: "row", paddingVertical: spacing.sm, borderBottomWidth: 1, borderColor: colors.divider },
  headerRow: { backgroundColor: "#F1F5F9", borderBottomWidth: 2 },
  cellHead: { paddingHorizontal: 8, fontWeight: "800", color: colors.textSecondary, fontSize: 11, textTransform: "uppercase" },
  cell: { paddingHorizontal: 8, justifyContent: "center" },
  bestCell: { backgroundColor: "#E8F6EB" },
  priceText: { color: colors.textPrimary, fontWeight: "700" },
  priceSub: { color: colors.textSecondary, fontSize: 11 },
});
