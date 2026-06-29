import React, { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AdminShell } from "@/src/admin-shell";
import { adminApi } from "@/src/admin-api";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { EntitySelect } from "@/src/entity-form";

type MovItem = { codProduto: number | string; quantidade: string; valorUnitario: string };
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
    { value: 23, label: "23 - Outros (Saída)" },
  ],
  devolucao: [
    { value: 13, label: "13 - Ajuste/Outros" },
    { value: 24, label: "24 - Transferência" },
  ],
  inventario: [],
};

// Aceita "1,5" ou "1.5" ou "1500" → number. Mantém digitação livre no input.
function toNumber(s: string): number {
  if (!s) return 0;
  const norm = String(s).replace(/[^\d.,-]/g, "").replace(/\.(?=.*[.,])/g, "").replace(",", ".");
  const n = parseFloat(norm);
  return isNaN(n) ? 0 : n;
}

// Campo numérico que aceita vírgula E ponto sem perder o que o usuário digitou
function NumInput({ value, onChange, placeholder, testID }: { value: string; onChange: (v: string) => void; placeholder?: string; testID?: string }) {
  return (
    <TextInput
      testID={testID}
      value={value}
      onChangeText={(t) => onChange(t.replace(/[^\d.,-]/g, ""))}
      placeholder={placeholder || "0,00"}
      placeholderTextColor={colors.textHint}
      keyboardType="decimal-pad"
      style={styles.input}
    />
  );
}

const FORNEC_FIELD = {
  key: "codFornecedor",
  label: "Fornecedor",
  type: "entity-select" as const,
  entityRef: { entity: "fornecedores", valueKey: "codigo", labelKey: "nome", fallbackLabelKey: "razaoSocial", pageSize: 500 },
};

const PROD_FIELD = {
  key: "codProduto",
  label: "Produto",
  type: "entity-select" as const,
  entityRef: { entity: "produtos", valueKey: "codigo", labelKey: "descricaoCupom", fallbackLabelKey: "descricaoDetalhada", pageSize: 500 },
};

export default function AdminEstoque() {
  const [op, setOp] = useState<Op | null>(null);
  const [obs, setObs] = useState("");
  const [codFornecedor, setCodFornecedor] = useState<any>(0);
  const [codClassificacao, setCodClassificacao] = useState<number>(0);
  const [itens, setItens] = useState<MovItem[]>([{ codProduto: "", quantidade: "1", valorUnitario: "" }]);
  const [saving, setSaving] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Saldo lookup (agora por entity-select)
  const [saldoCod, setSaldoCod] = useState<any>(0);
  const [saldoRes, setSaldoRes] = useState<any>(null);
  const [saldoLoading, setSaldoLoading] = useState(false);

  // Histórico de movimentações
  const [movs, setMovs] = useState<any[]>([]);
  const [movsLoading, setMovsLoading] = useState(false);

  const loadMovs = async () => {
    setMovsLoading(true);
    try {
      const r = await adminApi.estoqueMovs(50);
      setMovs(r?.data || []);
    } catch {
      setMovs([]);
    } finally {
      setMovsLoading(false);
    }
  };

  useEffect(() => { loadMovs(); }, []);

  const openOp = (o: Op) => {
    setOp(o);
    setObs("");
    setCodFornecedor(0);
    const defaults: Record<Op, number> = { entrada: 1, saida: 5, devolucao: 13, inventario: 0 };
    setCodClassificacao(defaults[o]);
    setItens([{ codProduto: "", quantidade: "1", valorUnitario: "" }]);
    setErr(null);
    setResultMsg(null);
  };

  const closeOp = () => { if (!saving) setOp(null); };

  const updateItem = (idx: number, patch: Partial<MovItem>) => {
    setItens((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };
  const addItem = () => setItens((prev) => [...prev, { codProduto: "", quantidade: "1", valorUnitario: "" }]);
  const removeItem = (idx: number) => setItens((prev) => prev.filter((_, i) => i !== idx));

  async function save() {
    setErr(null);
    setResultMsg(null);
    const cleanItens = itens.filter((it) => Number(it.codProduto) > 0 && toNumber(it.quantidade) > 0);
    if (cleanItens.length === 0) {
      setErr("Selecione ao menos um produto e informe quantidade > 0.");
      return;
    }
    if (op === "entrada" && !Number(codFornecedor)) {
      setErr("Selecione o fornecedor (obrigatório para entrada).");
      return;
    }
    setSaving(true);
    try {
      if (op === "inventario") {
        const payload: any = {
          obsHistorico: obs,
          itens: cleanItens.map((it) => ({ codProduto: Number(it.codProduto), quantidadeContada: toNumber(it.quantidade) })),
        };
        const r = await adminApi.estoqueOp("inventario", payload);
        setResultMsg(`✓ Inventário gravado no PDV LEGAL.`);
        loadMovs();
        // eslint-disable-next-line no-console
        console.log("inventario resp:", r);
      } else {
        const payload: any = {
          obsHistorico: obs,
          desconto: 0,
          acrescimo: 0,
          codClassificacao: codClassificacao,
          itens: cleanItens.map((it) => ({
            codProduto: Number(it.codProduto),
            quantidade: toNumber(it.quantidade),
            valorUnitario: toNumber(it.valorUnitario) || 0,
          })),
        };
        if (op === "entrada" && Number(codFornecedor)) payload.codFornecedor = Number(codFornecedor);
        const r = await adminApi.estoqueOp(op as any, payload);
        setResultMsg(`✓ Movimentação ${op} gravada no PDV LEGAL.`);
        loadMovs();
        // eslint-disable-next-line no-console
        console.log("estoque resp:", r);
      }
      setItens([{ codProduto: "", quantidade: "1", valorUnitario: "" }]);
    } catch (e: any) {
      setErr(e?.message || "Falha ao gravar no PDV LEGAL");
    } finally {
      setSaving(false);
    }
  }

  async function lookupSaldo() {
    if (!Number(saldoCod)) return;
    setSaldoLoading(true);
    setSaldoRes(null);
    try {
      const r = await adminApi.estoqueSaldo(Number(saldoCod));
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
                  {o === "inventario" && "Contagem física → ajuste"}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={[styles.card, { padding: spacing.lg }]}>
          <Text style={styles.h2}>Saldo de Estoque por Produto</Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
            <View style={{ flex: 1, minWidth: 220 }}>
              <Text style={styles.label}>Produto</Text>
              <EntitySelect field={PROD_FIELD as any} value={saldoCod} onChange={(v) => setSaldoCod(v || 0)} />
            </View>
            <Pressable testID="saldo-search" onPress={lookupSaldo} disabled={saldoLoading || !Number(saldoCod)} style={[styles.btnPrimary, (saldoLoading || !Number(saldoCod)) && { opacity: 0.6 }]}>
              {saldoLoading ? <ActivityIndicator color="#fff" /> : (
                <>
                  <Ionicons name="search" size={16} color="#fff" />
                  <Text style={{ color: "#fff", fontWeight: "700" }}>Consultar</Text>
                </>
              )}
            </Pressable>
          </View>
          {saldoRes ? (
            <View style={styles.saldoBox}>
              {saldoRes.error ? (
                <Text style={{ color: colors.savings }}>{String(saldoRes.error)}</Text>
              ) : (
                <>
                  <Text style={styles.saldoTotal}>
                    Saldo total: <Text style={{ color: colors.primaryDark, fontWeight: "800" }}>{saldoRes.saldoTotal ?? 0}</Text>
                  </Text>
                  {(saldoRes.filiais || []).map((f: any, i: number) => (
                    <Text key={i} style={{ color: colors.textSecondary, fontSize: 13 }}>
                      Filial {f.codFilial}: {f.saldo}
                    </Text>
                  ))}
                </>
              )}
            </View>
          ) : null}
        </View>

        {/* Tabela de movimentações */}
        <View style={[styles.card, { padding: spacing.lg }]}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <Text style={styles.h2}>Últimas movimentações</Text>
            <Pressable onPress={loadMovs} testID="movs-refresh" disabled={movsLoading} style={styles.refreshBtn}>
              <Ionicons name="refresh" size={16} color={colors.primary} />
              <Text style={{ color: colors.primary, fontWeight: "700", fontSize: 12 }}>{movsLoading ? "Atualizando..." : "Atualizar"}</Text>
            </Pressable>
          </View>
          {movs.length === 0 && !movsLoading ? (
            <Text style={{ color: colors.textHint }}>Nenhuma movimentação registrada ainda neste app.</Text>
          ) : (
            <ScrollView horizontal style={{ width: "100%" }}>
              <View style={{ minWidth: 720 }}>
                <View style={[styles.movRow, styles.movHead]}>
                  <Text style={[styles.movCell, styles.movCellHead, { flex: 1 }]}>Data</Text>
                  <Text style={[styles.movCell, styles.movCellHead, { width: 100 }]}>Operação</Text>
                  <Text style={[styles.movCell, styles.movCellHead, { flex: 1.5 }]}>Observação</Text>
                  <Text style={[styles.movCell, styles.movCellHead, { width: 60, textAlign: "right" }]}>Itens</Text>
                  <Text style={[styles.movCell, styles.movCellHead, { width: 100, textAlign: "right" }]}>Status</Text>
                </View>
                {movs.map((m, i) => {
                  const dt = m.created_at ? new Date(m.created_at).toLocaleString("pt-BR") : "—";
                  const obsTxt = m.payload?.obsHistorico || "—";
                  const itC = (m.payload?.itens || []).length;
                  const okStatus = m.error ? false : true;
                  return (
                    <View key={m.id || i} style={styles.movRow} testID={`mov-row-${i}`}>
                      <Text style={[styles.movCell, { flex: 1, fontSize: 12 }]}>{dt}</Text>
                      <Text style={[styles.movCell, { width: 100 }]}>
                        <Text style={{ color: m.op === "entrada" ? colors.success : (m.op === "saida" ? colors.savings : colors.accent), fontWeight: "800", fontSize: 12 }}>
                          {String(m.op || "").toUpperCase()}
                        </Text>
                      </Text>
                      <Text style={[styles.movCell, { flex: 1.5, fontSize: 12 }]} numberOfLines={1}>{obsTxt}</Text>
                      <Text style={[styles.movCell, { width: 60, textAlign: "right", fontSize: 12 }]}>{itC}</Text>
                      <Text style={[styles.movCell, { width: 100, textAlign: "right", fontWeight: "700", fontSize: 12, color: okStatus ? colors.success : colors.savings }]}>
                        {okStatus ? "✓ OK" : "✗ Erro"}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          )}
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
            <ScrollView style={{ maxHeight: 600 }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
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
                  <Text style={styles.label}>Fornecedor *</Text>
                  <EntitySelect
                    field={FORNEC_FIELD as any}
                    value={codFornecedor}
                    onChange={(v) => setCodFornecedor(v || 0)}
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
                  <View style={{ flex: 2, minWidth: 200 }}>
                    <Text style={styles.miniLabel}>Produto *</Text>
                    <EntitySelect
                      field={PROD_FIELD as any}
                      value={it.codProduto}
                      onChange={(v) => updateItem(idx, { codProduto: v || "" })}
                    />
                  </View>
                  <View style={{ flex: 0.8, minWidth: 110 }}>
                    <Text style={styles.miniLabel}>{op === "inventario" ? "Qtd. contada *" : "Quantidade *"}</Text>
                    <NumInput
                      testID={`item-qtd-${idx}`}
                      value={it.quantidade}
                      onChange={(v) => updateItem(idx, { quantidade: v })}
                      placeholder="0"
                    />
                  </View>
                  {op !== "inventario" && (
                    <View style={{ flex: 0.8, minWidth: 110 }}>
                      <Text style={styles.miniLabel}>Valor unitário</Text>
                      <NumInput
                        testID={`item-val-${idx}`}
                        value={it.valorUnitario}
                        onChange={(v) => updateItem(idx, { valorUnitario: v })}
                        placeholder="0,00"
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
              {err ? (
                <View style={styles.errBox}>
                  <Ionicons name="warning-outline" size={18} color={colors.savings} />
                  <Text style={{ color: colors.savings, flex: 1 }}>{err}</Text>
                </View>
              ) : null}
              {resultMsg ? (
                <View style={styles.okBox}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                  <Text style={{ color: colors.success, flex: 1 }}>{resultMsg}</Text>
                </View>
              ) : null}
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
  errBox: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: "#FEF2F2", padding: spacing.md, borderRadius: radii.md },
  okBox: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: "#E8F6EB", padding: spacing.md, borderRadius: radii.md },
  saldoBox: { marginTop: 14, padding: 14, backgroundColor: colors.bg, borderRadius: radii.md, borderWidth: 1, borderColor: colors.divider, gap: 4 },
  saldoTotal: { fontSize: fontSize.body, color: colors.textPrimary, fontWeight: "700" },
  refreshBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.primaryLight },
  movHead: { backgroundColor: colors.primaryLight, borderRadius: radii.sm },
  movRow: { flexDirection: "row", paddingVertical: 8, paddingHorizontal: 8, borderBottomWidth: 1, borderColor: colors.divider, alignItems: "center" },
  movCell: { color: colors.textPrimary, paddingHorizontal: 6 },
  movCellHead: { color: colors.textSecondary, fontWeight: "800", fontSize: 11, textTransform: "uppercase" },
});
