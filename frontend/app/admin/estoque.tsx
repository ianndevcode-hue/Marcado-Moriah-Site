import React, { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AdminShell } from "@/src/admin-shell";
import { adminApi } from "@/src/admin-api";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";

type MovItem = { codProduto: number | string; quantidade: number; valorUnitario: number };
type Op = "entrada" | "saida" | "devolucao" | "inventario";

const OP_LABEL: Record<Op, string> = {
  entrada: "Entrada de Estoque",
  saida: "Saída de Estoque",
  devolucao: "Devolução",
  inventario: "Inventário (Acerto)",
};

const OP_ICON: Record<Op, any> = {
  entrada: "arrow-down-circle",
  saida: "arrow-up-circle",
  devolucao: "return-down-back",
  inventario: "checkbox",
};

// Códigos de classificação aceitos pelo PDV LEGAL
const CLASSIFICACOES: Record<Op, Array<{ value: number; label: string }>> = {
  entrada: [
    { value: 1, label: "1 - Compra" },
    { value: 2, label: "2 - Devolução de Cliente" },
    { value: 13, label: "13 - Ajuste/Outros (Entrada)" },
    { value: 24, label: "24 - Transferência (Entrada)" },
  ],
  saida: [
    { value: 3, label: "3 - Devolução p/ Fornecedor" },
    { value: 4, label: "4 - Consumo Próprio" },
    { value: 5, label: "5 - Perda/Quebra" },
    { value: 6, label: "6 - Brinde" },
    { value: 12, label: "12 - Transferência (Saída)" },
    { value: 14, label: "14 - Vencido" },
    { value: 15, label: "15 - Avariado" },
    { value: 16, label: "16 - Furto" },
    { value: 17, label: "17 - Bonificação" },
    { value: 18, label: "18 - Amostra" },
    { value: 19, label: "19 - Doação" },
    { value: 20, label: "20 - Cortesia" },
    { value: 21, label: "21 - Processo Produtivo" },
    { value: 22, label: "22 - Demonstração" },
    { value: 23, label: "23 - Outros (Saída)" },
    { value: 25, label: "25 - Acerto" },
    { value: 26, label: "26 - Estoque Inicial" },
  ],
  devolucao: [
    { value: 13, label: "13 - Ajuste/Outros" },
    { value: 24, label: "24 - Transferência" },
  ],
  inventario: [],
};

export default function AdminEstoque() {
  const [op, setOp] = useState<Op | null>(null);
  const [obs, setObs] = useState("");
  const [codFornecedor, setCodFornecedor] = useState<string>("");
  const [codClassificacao, setCodClassificacao] = useState<number>(0);
  const [itens, setItens] = useState<MovItem[]>([{ codProduto: "", quantidade: 1, valorUnitario: 0 }]);
  const [saving, setSaving] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Saldo lookup
  const [saldoCod, setSaldoCod] = useState("");
  const [saldoRes, setSaldoRes] = useState<any>(null);
  const [saldoLoading, setSaldoLoading] = useState(false);

  const openOp = (o: Op) => {
    setOp(o);
    setObs("");
    setCodFornecedor("");
    // Default classification
    const defaults: Record<Op, number> = { entrada: 1, saida: 5, devolucao: 13, inventario: 0 };
    setCodClassificacao(defaults[o]);
    setItens([{ codProduto: "", quantidade: 1, valorUnitario: 0 }]);
    setErr(null);
    setResultMsg(null);
  };

  const closeOp = () => { if (!saving) setOp(null); };

  const updateItem = (idx: number, patch: Partial<MovItem>) => {
    setItens((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };
  const addItem = () => setItens((prev) => [...prev, { codProduto: "", quantidade: 1, valorUnitario: 0 }]);
  const removeItem = (idx: number) => setItens((prev) => prev.filter((_, i) => i !== idx));

  async function save() {
    setErr(null);
    setResultMsg(null);
    // Validate
    const cleanItens = itens.filter((it) => it.codProduto !== "" && Number(it.quantidade) > 0);
    if (cleanItens.length === 0) {
      setErr("Adicione ao menos um item com Cód. Produto e quantidade > 0.");
      return;
    }
    setSaving(true);
    try {
      if (op === "inventario") {
        const payload: any = {
          obsHistorico: obs,
          itens: cleanItens.map((it) => ({ codProduto: Number(it.codProduto), quantidadeContada: Number(it.quantidade) })),
        };
        const r = await adminApi.estoqueOp("inventario", payload);
        setResultMsg(`Inventário gravado no PDV LEGAL. Resposta: ${JSON.stringify(r).slice(0, 200)}`);
      } else {
        const payload: any = {
          obsHistorico: obs,
          desconto: 0,
          acrescimo: 0,
          codClassificacao: codClassificacao,
          itens: cleanItens.map((it) => ({
            codProduto: Number(it.codProduto),
            quantidade: Number(it.quantidade),
            valorUnitario: Number(it.valorUnitario) || 0,
          })),
        };
        if (op === "entrada" && codFornecedor) payload.codFornecedor = Number(codFornecedor);
        const r = await adminApi.estoqueOp(op as any, payload);
        setResultMsg(`Movimentação ${op} gravada no PDV LEGAL. Resposta: ${JSON.stringify(r).slice(0, 200)}`);
      }
      setItens([{ codProduto: "", quantidade: 1, valorUnitario: 0 }]);
    } catch (e: any) {
      setErr(e?.message || "Falha ao gravar no PDV LEGAL");
    } finally {
      setSaving(false);
    }
  }

  async function lookupSaldo() {
    if (!saldoCod) return;
    setSaldoLoading(true);
    setSaldoRes(null);
    try {
      const r = await adminApi.estoqueSaldo(saldoCod);
      setSaldoRes(r);
    } catch (e: any) {
      setSaldoRes({ error: e?.message || "Falha" });
    } finally {
      setSaldoLoading(false);
    }
  }

  return (
    <AdminShell title="Estoque">
      <View style={{ gap: spacing.lg }}>
        <View style={[styles.card, { padding: spacing.lg }]}>
          <Text style={styles.h2}>Movimentações de Estoque</Text>
          <Text style={styles.helper}>
            Toda movimentação é gravada diretamente no PDV LEGAL (filial padrão configurada no .env).
          </Text>
          <View style={styles.opsGrid}>
            {(Object.keys(OP_LABEL) as Op[]).map((o) => (
              <Pressable key={o} testID={`open-${o}`} onPress={() => openOp(o)} style={styles.opBtn}>
                <Ionicons name={OP_ICON[o]} size={28} color={colors.primary} />
                <Text style={styles.opLabel}>{OP_LABEL[o]}</Text>
                <Text style={styles.opHint}>
                  {o === "entrada" && "Compras, NF-e, manuais"}
                  {o === "saida" && "Perdas, ajustes p/ baixo"}
                  {o === "devolucao" && "Retorno ao estoque"}
                  {o === "inventario" && "Contagem física → ajuste automático"}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={[styles.card, { padding: spacing.lg }]}>
          <Text style={styles.h2}>Saldo de Estoque por Produto</Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 10, alignItems: "flex-end" }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Cód. Produto (PDV)</Text>
              <TextInput
                testID="saldo-cod"
                value={saldoCod}
                onChangeText={(t) => setSaldoCod(t.replace(/[^0-9]/g, ""))}
                placeholder="Ex: 1234"
                placeholderTextColor={colors.textHint}
                keyboardType="number-pad"
                style={styles.input}
              />
            </View>
            <Pressable testID="saldo-search" onPress={lookupSaldo} disabled={saldoLoading} style={[styles.btnPrimary, saldoLoading && { opacity: 0.6 }]}>
              {saldoLoading ? <ActivityIndicator color="#fff" /> : (
                <>
                  <Ionicons name="search" size={16} color="#fff" />
                  <Text style={{ color: "#fff", fontWeight: "700" }}>Consultar</Text>
                </>
              )}
            </Pressable>
          </View>
          {saldoRes ? (
            <View style={{ marginTop: 14, padding: 14, backgroundColor: colors.bg, borderRadius: radii.md, borderWidth: 1, borderColor: colors.divider }}>
              <Text style={{ fontSize: 12, color: colors.textSecondary, fontFamily: "monospace" }}>{JSON.stringify(saldoRes, null, 2)}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Modal de movimentação */}
      <Modal visible={!!op} transparent animationType="slide" onRequestClose={closeOp}>
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <View style={styles.modalHead}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                {op ? <Ionicons name={OP_ICON[op]} size={22} color={colors.primary} /> : null}
                <Text style={styles.h2}>{op ? OP_LABEL[op] : ""}</Text>
              </View>
              <Pressable onPress={closeOp} testID="op-close" hitSlop={12}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
              <View>
                <Text style={styles.label}>Observação / Histórico</Text>
                <TextInput
                  testID="op-obs"
                  value={obs}
                  onChangeText={setObs}
                  placeholder="Ex: Compra Distribuidor X NFe 12345"
                  placeholderTextColor={colors.textHint}
                  style={styles.input}
                />
              </View>
              {op === "entrada" && (
                <View>
                  <Text style={styles.label}>Cód. Fornecedor (obrigatório para entrada)</Text>
                  <TextInput
                    testID="op-fornec"
                    value={codFornecedor}
                    onChangeText={(t) => setCodFornecedor(t.replace(/[^0-9]/g, ""))}
                    placeholder="Cód. PDV"
                    placeholderTextColor={colors.textHint}
                    keyboardType="number-pad"
                    style={styles.input}
                  />
                </View>
              )}
              {op !== "inventario" && CLASSIFICACOES[op!]?.length > 0 && (
                <View>
                  <Text style={styles.label}>Classificação (PDV LEGAL) *</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      {CLASSIFICACOES[op!].map((c) => {
                        const active = codClassificacao === c.value;
                        return (
                          <Pressable
                            key={c.value}
                            testID={`class-${c.value}`}
                            onPress={() => setCodClassificacao(c.value)}
                            style={[styles.classPill, active && styles.classPillActive]}
                          >
                            <Text style={{ color: active ? "#fff" : colors.textPrimary, fontSize: 12, fontWeight: "600" }}>{c.label}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </ScrollView>
                </View>
              )}
              <Text style={styles.label}>Itens</Text>
              {itens.map((it, idx) => (
                <View key={idx} style={styles.itemRow}>
                  <View style={{ flex: 1.3 }}>
                    <Text style={styles.miniLabel}>Cód. Produto *</Text>
                    <TextInput
                      testID={`item-cod-${idx}`}
                      value={String(it.codProduto)}
                      onChangeText={(t) => updateItem(idx, { codProduto: t.replace(/[^0-9]/g, "") })}
                      placeholder="Ex: 1234"
                      placeholderTextColor={colors.textHint}
                      keyboardType="number-pad"
                      style={styles.input}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.miniLabel}>{op === "inventario" ? "Qtd. contada *" : "Quantidade *"}</Text>
                    <TextInput
                      testID={`item-qtd-${idx}`}
                      value={String(it.quantidade)}
                      onChangeText={(t) => updateItem(idx, { quantidade: parseFloat(t.replace(",", ".")) || 0 })}
                      keyboardType="decimal-pad"
                      style={styles.input}
                    />
                  </View>
                  {op !== "inventario" && (
                    <View style={{ flex: 1 }}>
                      <Text style={styles.miniLabel}>Valor unitário</Text>
                      <TextInput
                        testID={`item-val-${idx}`}
                        value={String(it.valorUnitario)}
                        onChangeText={(t) => updateItem(idx, { valorUnitario: parseFloat(t.replace(",", ".")) || 0 })}
                        keyboardType="decimal-pad"
                        style={styles.input}
                      />
                    </View>
                  )}
                  <Pressable testID={`item-del-${idx}`} onPress={() => removeItem(idx)} style={styles.delBtn}>
                    <Ionicons name="trash-outline" size={16} color={colors.savings} />
                  </Pressable>
                </View>
              ))}
              <Pressable testID="op-add-item" onPress={addItem} style={styles.addItemBtn}>
                <Ionicons name="add" size={16} color={colors.primary} />
                <Text style={{ color: colors.primary, fontWeight: "700" }}>Adicionar item</Text>
              </Pressable>
              {err ? <Text style={{ color: colors.savings }}>{err}</Text> : null}
              {resultMsg ? <Text style={{ color: colors.success }}>{resultMsg}</Text> : null}
            </ScrollView>
            <View style={styles.modalFoot}>
              <Pressable onPress={closeOp} style={[styles.btnGhost]} testID="op-cancel">
                <Text style={{ color: colors.textSecondary, fontWeight: "700" }}>Fechar</Text>
              </Pressable>
              <Pressable testID="op-save" onPress={save} disabled={saving} style={[styles.btnPrimary, saving && { opacity: 0.6 }]}>
                {saving ? <ActivityIndicator color="#fff" /> : (
                  <>
                    <Ionicons name="save-outline" size={16} color="#fff" />
                    <Text style={{ color: "#fff", fontWeight: "800" }}>Gravar no PDV LEGAL</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </AdminShell>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: radii.lg, ...shadow.card },
  h2: { fontSize: fontSize.heading, fontWeight: "800", color: colors.textPrimary, marginBottom: 4 },
  helper: { fontSize: 12, color: colors.textSecondary, marginBottom: spacing.md },
  label: { fontSize: 12, color: colors.textSecondary, fontWeight: "700", marginBottom: 4 },
  miniLabel: { fontSize: 11, color: colors.textHint, fontWeight: "700", marginBottom: 3 },
  input: { backgroundColor: colors.bg, borderRadius: radii.sm, paddingHorizontal: 12, paddingVertical: 10, fontSize: fontSize.body, color: colors.textPrimary, borderWidth: 1, borderColor: colors.divider, outlineWidth: 0 } as any,
  opsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 8 },
  opBtn: { flexBasis: "47%", minWidth: 160, flexGrow: 1, backgroundColor: colors.primaryLight, borderRadius: radii.md, padding: spacing.md, alignItems: "flex-start", gap: 8, borderWidth: 1, borderColor: colors.divider },
  opLabel: { fontSize: fontSize.body, fontWeight: "800", color: colors.primaryDark },
  opHint: { fontSize: 11, color: colors.textSecondary },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center", padding: spacing.md },
  modal: { width: "100%", maxWidth: 880, backgroundColor: colors.white, borderRadius: radii.lg, overflow: "hidden", ...shadow.floating, maxHeight: "95%" } as any,
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: spacing.lg, borderBottomWidth: 1, borderColor: colors.divider },
  modalFoot: { flexDirection: "row", justifyContent: "flex-end", padding: spacing.lg, gap: spacing.md, borderTopWidth: 1, borderColor: colors.divider, backgroundColor: colors.bg },
  itemRow: { flexDirection: "row", gap: 8, alignItems: "flex-end", flexWrap: "wrap" },
  delBtn: { width: 36, height: 38, borderRadius: 8, borderWidth: 1, borderColor: "#FCA5A5", alignItems: "center", justifyContent: "center", backgroundColor: colors.white },
  classPill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.divider, backgroundColor: colors.white },
  classPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  addItemBtn: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.primary, borderStyle: "dashed" },
  btnPrimary: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 11, borderRadius: radii.pill, backgroundColor: colors.primary },
  btnGhost: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.divider, backgroundColor: "transparent" },
});
