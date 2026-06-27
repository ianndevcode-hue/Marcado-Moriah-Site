// Mobile: realiza a conferência cega de um recebimento
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { employeeApi, Recebimento } from "@/src/employee-api";

const itemKey = (it: any, idx: number) =>
  String(it?.pdv_match?.codigo || it?.codigo_fornec || it?.ean_com || idx);

export default function ConferenciaItem() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [recv, setRecv] = useState<Recebimento | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [conferente, setConferente] = useState("");
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [relatorio, setRelatorio] = useState<any>(null);
  const [reviewIdx, setReviewIdx] = useState<number | null>(0); // item atual em modo um-por-vez

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const r = await employeeApi.getRecebimento(String(id));
        setRecv(r);
        if (r.status === "conferido") {
          setRelatorio(r.conferencia?.relatorio);
        }
      } catch (e: any) {
        setErr(e?.message || "Falha ao carregar recebimento.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const itens = recv?.itens || [];
  const totalItens = itens.length;
  const itensRespondidos = useMemo(
    () => Object.values(qtys).filter((v) => v && parseFloat(v) > 0).length,
    [qtys],
  );

  const setQty = (k: string, v: string) => {
    setQtys((q) => ({ ...q, [k]: v.replace(/[^\d.]/g, "") }));
  };

  const enviar = async () => {
    if (!conferente.trim()) {
      setErr("Informe seu nome.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const conf: { codigo: string; qtd: number }[] = [];
      itens.forEach((it: any, idx: number) => {
        const k = itemKey(it, idx);
        const v = qtys[k];
        if (!v) return;
        const q = parseFloat(v);
        if (!(q > 0)) return;
        const isConjunto = it.decisao_embalagem === "conjunto";
        const upf = Math.max(1, parseInt(String(it.unidades_por_fardo || 1), 10));
        const qtyUnidades = isConjunto && it.estoca_em === "fardo" ? q * upf : q;
        conf.push({ codigo: k, qtd: qtyUnidades });
      });
      const r = await employeeApi.conferir(String(id), {
        conferente: conferente.trim(),
        conferido: conf,
      });
      setRelatorio(r);
    } catch (e: any) {
      setErr(e?.message || "Falha ao enviar conferência.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 80 }} />
      </SafeAreaView>
    );
  }

  if (err && !recv) {
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.errCenter}>
          <Ionicons name="warning-outline" size={48} color={colors.savings} />
          <Text style={styles.errTitle}>{err}</Text>
          <Pressable onPress={() => router.back()} style={styles.outlineBtn}>
            <Text style={styles.outlineBtnText}>Voltar</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (relatorio) {
    const pct = relatorio.resumo?.acertos_pct || 0;
    const allOk = pct === 100;
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <Stack.Screen options={{ title: "Resultado da Conferência" }} />
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
          <View style={[styles.resultCard, allOk ? styles.resultOk : styles.resultWarn]}>
            <View style={[styles.resultCircle, allOk ? { backgroundColor: colors.success } : { backgroundColor: colors.accent }]}>
              <Ionicons name={allOk ? "checkmark" : "alert"} size={36} color={colors.white} />
            </View>
            <Text style={styles.resultTitle}>
              {allOk ? "Conferência 100% OK!" : `${Math.round(pct)}% de acerto`}
            </Text>
            <Text style={styles.resultSub}>
              {allOk ? "Nenhuma divergência encontrada." : "Algumas divergências foram identificadas — veja abaixo."}
            </Text>
          </View>

          <View style={styles.statsRow}>
            <Stat label="OK" value={relatorio.resumo?.ok || 0} color={colors.success} />
            <Stat label="Divergentes" value={relatorio.resumo?.divergentes || 0} color={colors.accent} />
            <Stat label="Faltando" value={relatorio.resumo?.faltando || 0} color={colors.savings} />
            <Stat label="A mais" value={relatorio.resumo?.nao_esperados || 0} color={colors.primaryDark} />
          </View>

          {relatorio.divergentes?.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Divergências</Text>
              {relatorio.divergentes.map((d: any, i: number) => (
                <View key={i} style={styles.divRow}>
                  <Text style={styles.divName} numberOfLines={2}>{d.descricao || d.codigo}</Text>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={styles.divMeta}>NF: {d.qtd_esperada} · Contado: {d.qtd_conferida}</Text>
                    <Text style={[styles.divDelta, { color: d.diferenca > 0 ? colors.accent : colors.savings }]}>
                      {d.diferenca > 0 ? "+" : ""}{d.diferenca}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {relatorio.faltando?.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Itens não recebidos</Text>
              {relatorio.faltando.map((f: any, i: number) => (
                <View key={i} style={styles.divRow}>
                  <Text style={styles.divName} numberOfLines={2}>{f.descricao || f.codigo}</Text>
                  <Text style={[styles.divDelta, { color: colors.savings }]}>{f.qtd_esperada}</Text>
                </View>
              ))}
            </View>
          )}

          <Pressable testID="emp-finish" onPress={() => router.replace("/conferencia")} style={styles.btn}>
            <Ionicons name="arrow-back" size={18} color={colors.white} />
            <Text style={styles.btnText}>Voltar à lista</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Modo conferência cega — um item por vez
  const idx = reviewIdx ?? 0;
  const current = itens[idx];
  const k = current ? itemKey(current, idx) : "";
  const isConjunto = current?.decisao_embalagem === "conjunto";
  const upf = Math.max(1, parseInt(String(current?.unidades_por_fardo || 1), 10));
  const unidade = isConjunto && current?.estoca_em === "fardo" ? `fardo${upf > 1 ? ` (×${upf})` : ""}` : (current?.un_trib || "un");

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <Stack.Screen options={{ title: `Conferência (${idx + 1}/${totalItens})` }} />

      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
        <View style={styles.warnBanner}>
          <Ionicons name="eye-off" size={20} color={colors.accent} />
          <Text style={styles.warnText}>
            <Text style={{ fontWeight: "800" }}>Conferência CEGA:</Text> conte fisicamente sem olhar a NF-e e informe a quantidade.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Seu nome (conferente) *</Text>
          <TextInput
            testID="emp-conferente"
            value={conferente}
            onChangeText={setConferente}
            placeholder="Ex: João Estoque"
            placeholderTextColor={colors.textHint}
            style={styles.input}
          />
        </View>

        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${(itensRespondidos / Math.max(1, totalItens)) * 100}%` }]} />
        </View>
        <Text style={{ color: colors.textSecondary, textAlign: "center", fontSize: 12 }}>
          {itensRespondidos} de {totalItens} itens contados
        </Text>

        {current && (
          <View style={[styles.card, { gap: 12 }]}>
            <View style={styles.itemHeader}>
              <Text style={styles.itemNum}>Item {idx + 1} de {totalItens}</Text>
              {isConjunto ? (
                <View style={[styles.badge, { backgroundColor: colors.accent + "20" }]}>
                  <Ionicons name="apps-outline" size={12} color={colors.accent} />
                  <Text style={[styles.badgeText, { color: colors.accent }]}>CONJUNTO {upf > 1 ? `×${upf}` : ""}</Text>
                </View>
              ) : (
                <View style={[styles.badge, { backgroundColor: colors.primary + "20" }]}>
                  <Ionicons name="cube-outline" size={12} color={colors.primaryDark} />
                  <Text style={[styles.badgeText, { color: colors.primaryDark }]}>INDIVIDUAL</Text>
                </View>
              )}
            </View>

            <Text style={styles.itemDesc}>{current.descricao}</Text>
            <Text style={styles.itemMeta}>
              Código: {current.pdv_match?.codigo || current.codigo_fornec || "—"} · EAN: {current.ean_com || "—"}
            </Text>

            <View style={styles.qtyBox}>
              <Text style={styles.qtyLabel}>Quantidade contada</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Pressable
                  testID={`emp-qty-minus-${idx}`}
                  onPress={() => {
                    const cur = parseFloat(qtys[k] || "0") || 0;
                    if (cur > 0) setQty(k, String(cur - 1));
                  }}
                  style={styles.qtyStep}
                >
                  <Ionicons name="remove" size={22} color={colors.white} />
                </Pressable>
                <TextInput
                  testID={`emp-qty-${idx}`}
                  value={qtys[k] || ""}
                  onChangeText={(v) => setQty(k, v)}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={colors.textHint}
                  style={styles.qtyInput}
                />
                <Pressable
                  testID={`emp-qty-plus-${idx}`}
                  onPress={() => {
                    const cur = parseFloat(qtys[k] || "0") || 0;
                    setQty(k, String(cur + 1));
                  }}
                  style={styles.qtyStep}
                >
                  <Ionicons name="add" size={22} color={colors.white} />
                </Pressable>
              </View>
              <Text style={styles.qtyUnit}>{unidade}</Text>
            </View>

            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                testID={`emp-prev-${idx}`}
                disabled={idx === 0}
                onPress={() => setReviewIdx(Math.max(0, idx - 1))}
                style={[styles.navBtn, idx === 0 && { opacity: 0.4 }]}
              >
                <Ionicons name="chevron-back" size={18} color={colors.textSecondary} />
                <Text style={styles.navBtnText}>Anterior</Text>
              </Pressable>
              <Pressable
                testID={`emp-next-${idx}`}
                onPress={() => setReviewIdx(Math.min(totalItens - 1, idx + 1))}
                style={[styles.navBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
              >
                <Text style={[styles.navBtnText, { color: colors.white }]}>
                  {idx === totalItens - 1 ? "Último item" : "Próximo"}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.white} />
              </Pressable>
            </View>
          </View>
        )}

        {err ? (
          <View style={styles.errBox}>
            <Ionicons name="warning-outline" size={16} color={colors.savings} />
            <Text style={{ color: colors.savings, flex: 1, fontSize: fontSize.small }}>{err}</Text>
          </View>
        ) : null}

        <Pressable
          testID="emp-submit"
          onPress={busy ? undefined : enviar}
          style={[styles.submitBtn, busy && { opacity: 0.5 }]}
        >
          <Ionicons name="checkmark-done-circle" size={22} color={colors.white} />
          <Text style={styles.submitText}>{busy ? "Comparando..." : "Finalizar conferência e comparar"}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={[statStyles.card, { borderColor: color }]}>
      <Text style={[statStyles.value, { color }]}>{value}</Text>
      <Text style={statStyles.label}>{label}</Text>
    </View>
  );
}

const statStyles = StyleSheet.create({
  card: { flex: 1, padding: 10, backgroundColor: colors.white, borderRadius: radii.md, borderWidth: 2, alignItems: "center" },
  value: { fontSize: 22, fontWeight: "900" },
  label: { fontSize: 10, color: colors.textSecondary, fontWeight: "700", textTransform: "uppercase" },
});

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  warnBanner: { flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: "#FEF7E0", padding: spacing.md, borderRadius: radii.md, borderLeftWidth: 4, borderLeftColor: colors.accent },
  warnText: { color: colors.textPrimary, flex: 1, fontSize: fontSize.small, lineHeight: 18 },
  card: { backgroundColor: colors.white, padding: spacing.md, borderRadius: radii.md, ...shadow.card },
  cardTitle: { fontSize: fontSize.title, fontWeight: "800", color: colors.textPrimary, marginBottom: 8 },
  label: { color: colors.textSecondary, fontWeight: "600", fontSize: fontSize.small, marginBottom: 4 },
  input: { backgroundColor: colors.white, borderRadius: radii.md, borderWidth: 1, borderColor: colors.divider, paddingHorizontal: 12, paddingVertical: 10, fontSize: fontSize.body, color: colors.textPrimary },

  itemHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  itemNum: { fontSize: 12, color: colors.textSecondary, fontWeight: "800" },
  badge: { flexDirection: "row", gap: 4, alignItems: "center", paddingHorizontal: 8, paddingVertical: 4, borderRadius: radii.pill },
  badgeText: { fontSize: 11, fontWeight: "800" },
  itemDesc: { fontSize: fontSize.heading, fontWeight: "800", color: colors.textPrimary, lineHeight: 26 },
  itemMeta: { fontSize: 12, color: colors.textSecondary },

  qtyBox: { alignItems: "center", gap: 8, marginTop: spacing.md, paddingVertical: spacing.lg, backgroundColor: colors.bg, borderRadius: radii.md },
  qtyLabel: { color: colors.textSecondary, fontWeight: "700", fontSize: 12 },
  qtyStep: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  qtyInput: { width: 100, height: 60, backgroundColor: colors.white, borderRadius: radii.md, borderWidth: 2, borderColor: colors.primary, paddingHorizontal: 8, fontSize: 28, fontWeight: "900", color: colors.primaryDark, textAlign: "center" },
  qtyUnit: { color: colors.textSecondary, fontWeight: "800", fontSize: 12 },

  navBtn: { flex: 1, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 4, paddingVertical: 12, borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.divider, backgroundColor: colors.white },
  navBtnText: { color: colors.textSecondary, fontWeight: "700" },

  submitBtn: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, paddingVertical: 16, borderRadius: radii.md, marginTop: spacing.md, ...shadow.floating },
  submitText: { color: colors.white, fontWeight: "800", fontSize: fontSize.body },
  btn: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, paddingVertical: 14, borderRadius: radii.md },
  btnText: { color: colors.white, fontWeight: "800", fontSize: fontSize.body },

  progressBar: { height: 6, backgroundColor: colors.divider, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: colors.primary },

  errBox: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: "#FEF2F2", padding: spacing.sm, borderRadius: radii.md },
  errCenter: { flex: 1, justifyContent: "center", alignItems: "center", padding: spacing.xl, gap: 12 },
  errTitle: { fontSize: fontSize.title, fontWeight: "800", color: colors.savings, textAlign: "center" },
  outlineBtn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.primary, marginTop: spacing.md },
  outlineBtnText: { color: colors.primary, fontWeight: "700" },

  resultCard: { padding: spacing.lg, borderRadius: radii.md, alignItems: "center", gap: 8 },
  resultOk: { backgroundColor: colors.primaryLight },
  resultWarn: { backgroundColor: "#FEF7E0" },
  resultCircle: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center" },
  resultTitle: { fontSize: fontSize.h1, fontWeight: "900", color: colors.textPrimary, marginTop: 8, textAlign: "center" },
  resultSub: { color: colors.textSecondary, textAlign: "center" },

  statsRow: { flexDirection: "row", gap: 8 },

  divRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 8, borderTopWidth: 1, borderColor: colors.divider, gap: 12 },
  divName: { flex: 1, fontSize: fontSize.small, color: colors.textPrimary, fontWeight: "600" },
  divMeta: { fontSize: 11, color: colors.textSecondary },
  divDelta: { fontSize: fontSize.body, fontWeight: "900" },
});
