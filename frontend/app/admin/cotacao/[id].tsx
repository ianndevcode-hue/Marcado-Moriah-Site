// Detalhe / comparação de cotação
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AdminShell } from "@/src/admin-shell";
import { adminApi } from "@/src/admin-api";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { formatBRL, API_BASE } from "@/src/api";

export default function CotacaoDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [cot, setCot] = useState<any>(null);
  const [comparacao, setComparacao] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [winner, setWinner] = useState<string>("");
  const [updateSale, setUpdateSale] = useState<boolean>(false);
  const [markupDefault, setMarkupDefault] = useState<string>("30");
  const [applying, setApplying] = useState(false);
  const [applyResult, setApplyResult] = useState<any>(null);
  const [applyErr, setApplyErr] = useState<string | null>(null);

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

          {/* APLICAR VENCEDOR — sincroniza valorCusto dos produtos no PDV LEGAL */}
          {comparacao && (
            <View style={[styles.card, { borderWidth: 2, borderColor: colors.primary }]}> 
              <Text style={styles.cardTitle}>📤 Aplicar vencedor no PDV LEGAL</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                Atualiza o <Text style={{ fontWeight: "700" }}>preço de custo</Text> de cada produto no PDV LEGAL com o valor da cotação vencedora. Opcionalmente recalcula o preço de venda usando o markup.
              </Text>
              <View style={{ marginTop: 8 }}>
                <Text style={styles.label}>Fornecedor vencedor (geral)</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {cot.suppliers.filter((s: any) => s.submitted_at).map((s: any) => {
                    const active = winner === s.name;
                    return (
                      <Pressable
                        key={s.token}
                        testID={`winner-pick-${s.token}`}
                        onPress={() => setWinner(s.name)}
                        style={[styles.winnerPill, active && styles.winnerPillActive]}
                      >
                        <Ionicons name={active ? "trophy" : "trophy-outline"} size={14} color={active ? "#fff" : colors.textPrimary} />
                        <Text style={{ color: active ? "#fff" : colors.textPrimary, fontWeight: "700", fontSize: 13 }}>{s.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: 16, marginTop: 10, alignItems: "center" }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Switch
                    testID="update-sale-toggle"
                    value={updateSale}
                    onValueChange={setUpdateSale}
                    trackColor={{ false: colors.divider, true: colors.primaryLight }}
                    thumbColor={updateSale ? colors.primary : "#cbd5e1"}
                  />
                  <Text style={{ color: colors.textSecondary }}>Recalcular preço de venda</Text>
                </View>
                {updateSale ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text style={{ color: colors.textSecondary }}>Markup default (%)</Text>
                    <TextInput
                      testID="markup-default"
                      value={markupDefault}
                      onChangeText={(t) => setMarkupDefault(t.replace(/[^0-9.,]/g, ""))}
                      keyboardType="decimal-pad"
                      style={[styles.input, { width: 80 }]}
                    />
                  </View>
                ) : null}
              </View>
              {applyErr ? <Text style={{ color: colors.savings, marginTop: 6 }}>{applyErr}</Text> : null}
              {applyResult ? (
                <View style={{ marginTop: 8, padding: 10, backgroundColor: colors.bg, borderRadius: radii.sm }}>
                  <Text style={{ fontWeight: "700", color: colors.textPrimary }}>
                    ✅ Aplicado: {applyResult.applied} produtos · Pulados: {applyResult.skipped} · Erros: {applyResult.errors}
                  </Text>
                  {(applyResult.results || []).slice(0, 8).map((r: any) => (
                    <Text key={r.product_id} style={{ color: r.error ? colors.savings : colors.textSecondary, fontSize: 11 }}>
                      • {r.name || r.product_id}: {r.ok ? `custo R$ ${r.novo_custo?.toFixed?.(2) || r.novo_custo}${r.novo_valor_venda ? ` → venda R$ ${r.novo_valor_venda?.toFixed?.(2)}` : ""}` : (r.reason || r.error)}
                    </Text>
                  ))}
                </View>
              ) : null}
              <Pressable
                testID="aplicar-vencedor-btn"
                disabled={!winner || applying}
                onPress={async () => {
                  setApplying(true);
                  setApplyErr(null);
                  setApplyResult(null);
                  try {
                    const r = await adminApi.cotacaoAplicarVencedor(String(id), {
                      winner_supplier: winner,
                      update_sale_price: updateSale,
                      markup_default: parseFloat(markupDefault) || 0,
                    });
                    setApplyResult(r);
                  } catch (e: any) {
                    setApplyErr(e?.message || "Falha ao aplicar");
                  } finally {
                    setApplying(false);
                  }
                }}
                style={[styles.btnPrimary, { marginTop: 12, alignSelf: "flex-start" }, (!winner || applying) && { opacity: 0.5 }]}
              >
                {applying ? <ActivityIndicator color="#fff" /> : (
                  <>
                    <Ionicons name="cloud-upload-outline" size={16} color="#fff" />
                    <Text style={styles.btnPrimaryText}>Aplicar no PDV LEGAL</Text>
                  </>
                )}
              </Pressable>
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
  label: { fontSize: 12, color: colors.textSecondary, fontWeight: "700", marginBottom: 6 },
  input: { backgroundColor: colors.bg, borderRadius: radii.sm, paddingHorizontal: 10, paddingVertical: 6, fontSize: fontSize.body, color: colors.textPrimary, borderWidth: 1, borderColor: colors.divider, outlineWidth: 0 } as any,
  winnerPill: { flexDirection: "row", gap: 6, alignItems: "center", paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.divider, backgroundColor: colors.white },
  winnerPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  btnPrimary: { flexDirection: "row", gap: 8, alignItems: "center", paddingHorizontal: 18, paddingVertical: 11, borderRadius: radii.pill, backgroundColor: colors.primary },
  btnPrimaryText: { color: "#fff", fontWeight: "800" },
});
