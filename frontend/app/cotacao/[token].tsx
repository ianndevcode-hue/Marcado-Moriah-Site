// Página PÚBLICA para fornecedor preencher cotação (sem login, com token)
import React, { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { API_BASE, formatBRL } from "@/src/api";

export default function CotacaoPublica() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { width } = useWindowDimensions();
  const isWide = width >= 720;
  const [cot, setCot] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [responses, setResponses] = useState<Record<string, { unit_price: string; brand_offered?: string; notes?: string }>>({});
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch(`${API_BASE}/cotacao/${token}`);
        const j = await r.json();
        if (!r.ok) {
          setErr(j.detail || "Link inválido");
        } else {
          setCot(j);
          // Pre-fill com respostas anteriores
          if (j.previous_responses) {
            const map: any = {};
            for (const resp of j.previous_responses) {
              map[String(resp.product_id)] = {
                unit_price: String(resp.unit_price || ""),
                brand_offered: resp.brand_offered || "",
                notes: resp.notes || "",
              };
            }
            setResponses(map);
          }
        }
      } catch (e: any) {
        setErr(e?.message || "Falha ao carregar.");
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const updateResp = (pid: string, field: string, val: string) => {
    setResponses((r) => ({ ...r, [pid]: { ...r[pid], [field]: val } }));
  };

  const submit = async () => {
    if (!contactName.trim()) return setErr("Informe seu nome.");
    setErr(null);
    setSubmitting(true);
    try {
      const payload = {
        contact_name: contactName.trim(),
        contact_phone: contactPhone.replace(/\D/g, ""),
        responses: Object.entries(responses)
          .filter(([, r]) => r.unit_price && parseFloat(r.unit_price.replace(",", ".")) > 0)
          .map(([pid, r]) => ({
            product_id: pid,
            unit_price: parseFloat(r.unit_price.replace(",", ".")),
            brand_offered: r.brand_offered || null,
            notes: r.notes || null,
          })),
      };
      const res = await fetch(`${API_BASE}/cotacao/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.detail || `HTTP ${res.status}`);
      }
      setDone(true);
    } catch (e: any) {
      setErr(e?.message || "Falha ao enviar.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.root, { justifyContent: "center", alignItems: "center" }]}>
        <Ionicons name="hourglass-outline" size={32} color={colors.textHint} />
        <Text style={{ marginTop: 12, color: colors.textHint }}>Carregando cotação...</Text>
      </View>
    );
  }

  if (err && !cot) {
    return (
      <View style={[styles.root, { justifyContent: "center", alignItems: "center" }]}>
        <Ionicons name="warning-outline" size={48} color={colors.savings} />
        <Text style={{ marginTop: 12, color: colors.savings, fontSize: fontSize.title, fontWeight: "700" }}>{err}</Text>
        <Text style={{ marginTop: 4, color: colors.textSecondary }}>O link da cotação pode ter expirado.</Text>
      </View>
    );
  }

  if (done) {
    return (
      <View style={[styles.root, { justifyContent: "center", alignItems: "center", padding: 32 }]}>
        <View style={styles.successCircle}>
          <Ionicons name="checkmark" size={56} color={colors.white} />
        </View>
        <Text style={styles.successTitle}>Cotação recebida!</Text>
        <Text style={styles.successSub}>
          Obrigado, {contactName}. O comprador do Moriah Mercado vai analisar sua proposta
          e retornar em breve. Você pode fechar esta página.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={{ padding: spacing.xl, maxWidth: 900, alignSelf: "center", width: "100%" }}>
      <View style={styles.header}>
        <Image source={require("../../assets/images/moriah_logo.png")} style={{ width: 56, height: 43 }} resizeMode="contain" />
        <View style={{ flex: 1 }}>
          <Text style={styles.brandText}>Mercado Moriah</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>Solicitação de Cotação</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>{cot.title}</Text>
        {cot.description ? <Text style={styles.subtitle}>{cot.description}</Text> : null}
        {cot.deadline ? (
          <View style={styles.deadline}>
            <Ionicons name="time-outline" size={14} color={colors.accent} />
            <Text style={{ color: colors.accent, fontWeight: "700" }}>Prazo: {cot.deadline}</Text>
          </View>
        ) : null}
        <Text style={styles.greeting}>Olá, {cot.supplier?.name || "Fornecedor"}!</Text>
        <Text style={styles.instructions}>
          Preencha o preço unitário para cada produto. Pode deixar em branco os que não tem.
          Suas respostas anteriores foram preservadas.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Seus dados</Text>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Seu nome *</Text>
            <TextInput
              testID="cot-contact-name"
              value={contactName}
              onChangeText={setContactName}
              placeholder="João Vendedor"
              placeholderTextColor={colors.textHint}
              style={styles.input}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Telefone / WhatsApp</Text>
            <TextInput
              testID="cot-contact-phone"
              value={contactPhone}
              onChangeText={setContactPhone}
              placeholder="(00) 00000-0000"
              placeholderTextColor={colors.textHint}
              keyboardType="phone-pad"
              style={styles.input}
            />
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Produtos para cotar ({cot.items.length})</Text>
        {cot.items.map((it: any, idx: number) => {
          const pid = String(it.pdv_product_id);
          const resp = responses[pid] || { unit_price: "", brand_offered: "", notes: "" };
          const total = resp.unit_price && !isNaN(parseFloat(resp.unit_price.replace(",", ".")))
            ? parseFloat(resp.unit_price.replace(",", ".")) * (it.quantidade || 1)
            : 0;
          return (
            <View key={pid} style={[styles.itemRow, !isWide && { flexDirection: "column", alignItems: "stretch", gap: 8 }]}>
              <View style={{ flex: isWide ? 2 : undefined, minWidth: 180 }}>
                <Text style={styles.itemName}>{it.name}</Text>
                <Text style={styles.itemMeta}>Quantidade desejada: {it.quantidade} {it.unidade}</Text>
              </View>
              <View style={[isWide ? { width: 130 } : { width: "100%" }]}>
                <Text style={styles.label}>Preço unit. (R$)</Text>
                <TextInput
                  testID={`cot-price-${idx}`}
                  value={resp.unit_price}
                  onChangeText={(v) => updateResp(pid, "unit_price", v.replace(/[^0-9.,]/g, ""))}
                  keyboardType="decimal-pad"
                  placeholder="0,00"
                  placeholderTextColor={colors.textHint}
                  style={styles.input}
                />
              </View>
              <View style={[isWide ? { width: 140 } : { width: "100%" }]}>
                <Text style={styles.label}>Marca ofertada</Text>
                <TextInput
                  testID={`cot-brand-${idx}`}
                  value={resp.brand_offered}
                  onChangeText={(v) => updateResp(pid, "brand_offered", v)}
                  placeholder="Opcional"
                  placeholderTextColor={colors.textHint}
                  style={styles.input}
                />
              </View>
              <View
                style={[
                  isWide
                    ? { width: 110, alignItems: "flex-end", paddingTop: 18 }
                    : { width: "100%", flexDirection: "row", justifyContent: "space-between", paddingTop: 4 },
                ]}
              >
                <Text style={{ color: colors.textHint, fontSize: 11 }}>Total</Text>
                <Text style={{ color: total > 0 ? colors.primaryDark : colors.textHint, fontWeight: "800" }}>
                  {total > 0 ? formatBRL(total) : "—"}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {err && (
        <View style={[styles.errBox]}>
          <Ionicons name="warning-outline" size={18} color={colors.savings} />
          <Text style={{ color: colors.savings, flex: 1 }}>{err}</Text>
        </View>
      )}

      <Pressable
        testID="cot-public-submit"
        onPress={submitting ? undefined : submit}
        style={[styles.btnSubmit, submitting && { opacity: 0.5 }]}
      >
        <Ionicons name="paper-plane" size={20} color={colors.white} />
        <Text style={styles.btnSubmitText}>{submitting ? "Enviando..." : "Enviar minha cotação"}</Text>
      </Pressable>

      <Text style={styles.legal}>
        Suas informações são protegidas e visíveis apenas para o comprador do Moriah Mercado.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: spacing.lg },
  brandText: { fontSize: fontSize.heading, fontWeight: "900", color: colors.primaryDark },
  card: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: radii.md, gap: 8, marginBottom: spacing.md, ...shadow.card },
  cardTitle: { fontSize: fontSize.title, fontWeight: "800", color: colors.textPrimary, marginBottom: 6 },
  title: { fontSize: fontSize.h1, fontWeight: "900", color: colors.textPrimary },
  subtitle: { color: colors.textSecondary },
  deadline: { flexDirection: "row", gap: 6, alignItems: "center", backgroundColor: "#FEF7E0", paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.pill, alignSelf: "flex-start" },
  greeting: { marginTop: 12, fontSize: fontSize.title, color: colors.primaryDark, fontWeight: "700" },
  instructions: { color: colors.textSecondary, lineHeight: 20 },
  itemRow: { flexDirection: "row", gap: 12, paddingVertical: spacing.md, borderTopWidth: 1, borderColor: colors.divider, alignItems: "center", flexWrap: "wrap" },
  itemName: { fontWeight: "700", color: colors.textPrimary, fontSize: fontSize.body },
  itemMeta: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  label: { color: colors.textSecondary, fontWeight: "600", fontSize: 11 },
  input: { backgroundColor: colors.white, borderRadius: radii.md, borderWidth: 1, borderColor: colors.divider, paddingHorizontal: 10, paddingVertical: 10, fontSize: fontSize.body, color: colors.textPrimary, marginTop: 4 },
  errBox: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: "#FEF2F2", padding: spacing.md, borderRadius: radii.md, marginBottom: spacing.md },
  btnSubmit: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: colors.primary, paddingHorizontal: 24, paddingVertical: 16, borderRadius: radii.pill, justifyContent: "center", ...shadow.floating },
  btnSubmitText: { color: colors.white, fontWeight: "800", fontSize: fontSize.title },
  legal: { textAlign: "center", color: colors.textHint, fontSize: 11, marginTop: spacing.md, marginBottom: spacing.xl },
  successCircle: { width: 100, height: 100, borderRadius: 50, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  successTitle: { fontSize: fontSize.h1, fontWeight: "900", color: colors.textPrimary, marginTop: 20, textAlign: "center" },
  successSub: { color: colors.textSecondary, marginTop: 8, textAlign: "center", maxWidth: 420 },
});
