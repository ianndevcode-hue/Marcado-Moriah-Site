// Modal para revisar e cadastrar um produto do XML NF-e no PDV LEGAL.
// Permite ao usuário ajustar dados (descrição, EAN, unidade, NCM, grupo etc.),
// decidir se é individual/conjunto e estocavel/venda, e gravar no PDV.
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { adminApi } from "@/src/admin-api";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";

type Props = {
  open: boolean;
  onClose: () => void;
  recvId: string;
  item: any; // item do parsed NF-e
  onSaved: (codigo: number | string) => void;
};

export function CadastrarProdutoModal({ open, onClose, recvId, item, onSaved }: Props) {
  const [grupos, setGrupos] = useState<any[]>([]);
  const [impressoras, setImpressoras] = useState<any[]>([]);
  const [fornecedores, setFornecedores] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [decisao, setDecisao] = useState<"individual" | "conjunto">("individual");
  const [unidadesPorFardo, setUnidadesPorFardo] = useState<string>("1");
  const [estocavel, setEstocavel] = useState<boolean>(true);
  const [paraVenda, setParaVenda] = useState<boolean>(true);

  const [form, setForm] = useState<any>({});
  const [preco, setPreco] = useState<any>({});

  useEffect(() => {
    if (!open) return;
    setErr(null);
    setLoading(true);
    Promise.all([
      adminApi.list("grupos", 1, 100).catch(() => ({ data: [] })),
      adminApi.list("impressoras", 1, 50).catch(() => ({ data: [] })),
      adminApi.list("fornecedores", 1, 50).catch(() => ({ data: [] })),
    ])
      .then(([g, i, f]) => {
        setGrupos(g?.data || []);
        setImpressoras(i?.data || []);
        setFornecedores(f?.data || []);
      })
      .finally(() => setLoading(false));
    // pré-popula
    const ean = item?.ean_com || item?.ean_trib || "";
    const fator = Math.round(item?.fator_conversao || 1);
    const isFardo = item?.tipo_embalagem === "fardo" || item?.tipo_embalagem === "caixa";
    setDecisao(isFardo ? "conjunto" : "individual");
    setUnidadesPorFardo(isFardo ? String(fator || 1) : "1");
    setEstocavel(true);
    setParaVenda(true);
    setForm({
      descricaoCupom: (item?.descricao || "").slice(0, 40),
      descricaoDetalhada: item?.descricao || "",
      codigoEAN: ean,
      unidade: isFardo ? item?.un_trib || "UN" : item?.un_com || "UN",
      unidadeCompra: item?.un_com || "",
      fatorUnidade: isFardo ? fator : 1,
      codigoNCM: item?.ncm || "",
      codigoCest: item?.cest || "",
      origem: item?.origem ? String(item.origem) : "0",
      status: true,
      eServico: false,
      fracionado: false,
      balanca: false,
      favorito: false,
      permiteDesconto: true,
      mostraPrecoVenda: true,
      codGrupo: 0,
      codigoFornecedor: 0,
      codigoImpressora: 0,
    });
    setPreco({
      valor: item?.valor_unit_trib || 0,
      valorCusto: item?.valor_unit_trib || 0,
      markup: 0,
      codCfop: "5102",
      codCsosn: "102",
      codCst: "00",
      cstPisCofins: "01",
      pis: 0,
      cofins: 0,
    });
  }, [open, item]);

  const updateForm = (k: string, v: any) => setForm((p: any) => ({ ...p, [k]: v }));
  const updatePreco = (k: string, v: any) => setPreco((p: any) => ({ ...p, [k]: v }));

  async function handleSave() {
    setErr(null);
    if (!form.descricaoCupom?.trim()) { setErr("Descrição do cupom é obrigatória"); return; }
    if (!form.unidade) { setErr("Unidade é obrigatória"); return; }
    if (!form.codGrupo) { setErr("Selecione um grupo"); return; }
    setSaving(true);
    try {
      const upf = parseInt(unidadesPorFardo, 10) || 1;
      const payload = {
        ...form,
        codGrupo: Number(form.codGrupo) || 0,
        codigoFornecedor: Number(form.codigoFornecedor) || 0,
        codigoImpressora: Number(form.codigoImpressora) || 0,
        baixaEstoque: !!estocavel,
        mostraPrecoVenda: !!paraVenda,
        permiteEdicaoVenda: !!paraVenda,
        autoAtendimento: !!paraVenda,
      };
      const body = {
        ean: item?.ean_com || item?.ean_trib || "",
        payload,
        preco: paraVenda ? preco : null,
        decisao,
        unidades_por_fardo: upf,
        vende_em: decisao === "conjunto" ? "fardo" : "unidade",
        estoca_em: estocavel ? (decisao === "conjunto" ? "fardo" : "unidade") : "unidade",
      };
      const r = await adminApi.recvCadastrarProduto(recvId, body);
      onSaved?.(r.codigo);
      onClose();
    } catch (e: any) {
      setErr(e?.message || "Falha ao cadastrar no PDV LEGAL");
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Cadastrar Produto no PDV LEGAL</Text>
              <Text style={styles.subtitle}>{item?.descricao}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12} testID="cad-prod-close">
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
            {loading && <ActivityIndicator color={colors.primary} />}
            {/* Decisões */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>1. Como tratar este item?</Text>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Embalagem</Text>
                  <View style={styles.pills}>
                    <Pressable testID="dec-individual" onPress={() => setDecisao("individual")} style={[styles.pill, decisao === "individual" && styles.pillActive]}>
                      <Ionicons name="cube-outline" size={14} color={decisao === "individual" ? "#fff" : colors.textPrimary} />
                      <Text style={[styles.pillText, decisao === "individual" && { color: "#fff" }]}>Individual</Text>
                    </Pressable>
                    <Pressable testID="dec-conjunto" onPress={() => setDecisao("conjunto")} style={[styles.pill, decisao === "conjunto" && styles.pillActive]}>
                      <Ionicons name="apps-outline" size={14} color={decisao === "conjunto" ? "#fff" : colors.textPrimary} />
                      <Text style={[styles.pillText, decisao === "conjunto" && { color: "#fff" }]}>Conjunto / Fardo</Text>
                    </Pressable>
                  </View>
                </View>
                {decisao === "conjunto" && (
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Unidades por fardo</Text>
                    <TextInput
                      testID="cad-upf"
                      value={unidadesPorFardo}
                      onChangeText={(t) => setUnidadesPorFardo(t.replace(/[^0-9]/g, ""))}
                      keyboardType="number-pad"
                      style={styles.input}
                    />
                  </View>
                )}
              </View>
              <View style={styles.row}>
                <View style={[styles.boolBox, { flex: 1 }]}>
                  <Switch
                    testID="cad-estocavel"
                    value={estocavel}
                    onValueChange={setEstocavel}
                    trackColor={{ false: colors.divider, true: colors.primaryLight }}
                    thumbColor={estocavel ? colors.primary : "#cbd5e1"}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Estocável</Text>
                    <Text style={styles.helper}>Baixa estoque ao vender</Text>
                  </View>
                </View>
                <View style={[styles.boolBox, { flex: 1 }]}>
                  <Switch
                    testID="cad-venda"
                    value={paraVenda}
                    onValueChange={setParaVenda}
                    trackColor={{ false: colors.divider, true: colors.primaryLight }}
                    thumbColor={paraVenda ? colors.primary : "#cbd5e1"}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Para venda no PDV</Text>
                    <Text style={styles.helper}>Cria tabela de preço da filial</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Identificação */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>2. Identificação</Text>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Descrição Cupom *</Text>
                  <TextInput testID="cad-descCupom" value={form.descricaoCupom} onChangeText={(t) => updateForm("descricaoCupom", t)} style={styles.input} maxLength={40} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>EAN</Text>
                  <TextInput testID="cad-ean" value={form.codigoEAN} onChangeText={(t) => updateForm("codigoEAN", t)} style={styles.input} />
                </View>
              </View>
              <View>
                <Text style={styles.label}>Descrição Detalhada</Text>
                <TextInput testID="cad-descDet" value={form.descricaoDetalhada} onChangeText={(t) => updateForm("descricaoDetalhada", t)} style={[styles.input, { minHeight: 60 }]} multiline />
              </View>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Grupo *</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 50 }}>
                    <View style={styles.pills}>
                      {grupos.slice(0, 30).map((g) => (
                        <Pressable
                          key={g.codigo}
                          testID={`cad-grupo-${g.codigo}`}
                          onPress={() => updateForm("codGrupo", g.codigo)}
                          style={[styles.pill, Number(form.codGrupo) === g.codigo && styles.pillActive]}
                        >
                          <Text style={[styles.pillText, Number(form.codGrupo) === g.codigo && { color: "#fff" }]}>{g.nome}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>
                </View>
              </View>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Fornecedor</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 50 }}>
                    <View style={styles.pills}>
                      <Pressable onPress={() => updateForm("codigoFornecedor", 0)} style={[styles.pill, !form.codigoFornecedor && styles.pillActive]}>
                        <Text style={[styles.pillText, !form.codigoFornecedor && { color: "#fff" }]}>Nenhum</Text>
                      </Pressable>
                      {fornecedores.slice(0, 20).map((f) => (
                        <Pressable
                          key={f.codigo}
                          testID={`cad-forn-${f.codigo}`}
                          onPress={() => updateForm("codigoFornecedor", f.codigo)}
                          style={[styles.pill, Number(form.codigoFornecedor) === f.codigo && styles.pillActive]}
                        >
                          <Text style={[styles.pillText, Number(form.codigoFornecedor) === f.codigo && { color: "#fff" }]}>{f.nome || f.razaoSocial}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Impressora / KDS</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 50 }}>
                    <View style={styles.pills}>
                      <Pressable onPress={() => updateForm("codigoImpressora", 0)} style={[styles.pill, !form.codigoImpressora && styles.pillActive]}>
                        <Text style={[styles.pillText, !form.codigoImpressora && { color: "#fff" }]}>Nenhuma</Text>
                      </Pressable>
                      {impressoras.map((i) => (
                        <Pressable
                          key={i.codigo}
                          testID={`cad-imp-${i.codigo}`}
                          onPress={() => updateForm("codigoImpressora", i.codigo)}
                          style={[styles.pill, Number(form.codigoImpressora) === i.codigo && styles.pillActive]}
                        >
                          <Text style={[styles.pillText, Number(form.codigoImpressora) === i.codigo && { color: "#fff" }]}>{i.nome}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>
                </View>
              </View>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Unidade Venda *</Text>
                  <TextInput testID="cad-unid" value={form.unidade} onChangeText={(t) => updateForm("unidade", t.toUpperCase())} style={styles.input} maxLength={6} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Unidade Compra</Text>
                  <TextInput testID="cad-unidComp" value={form.unidadeCompra} onChangeText={(t) => updateForm("unidadeCompra", t.toUpperCase())} style={styles.input} maxLength={6} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Fator Compra→Venda</Text>
                  <TextInput testID="cad-fator" value={String(form.fatorUnidade)} onChangeText={(t) => updateForm("fatorUnidade", parseFloat(t.replace(",", ".")) || 1)} keyboardType="decimal-pad" style={styles.input} />
                </View>
              </View>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>NCM</Text>
                  <TextInput testID="cad-ncm" value={form.codigoNCM} onChangeText={(t) => updateForm("codigoNCM", t)} style={styles.input} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>CEST</Text>
                  <TextInput testID="cad-cest" value={form.codigoCest} onChangeText={(t) => updateForm("codigoCest", t)} style={styles.input} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Origem</Text>
                  <TextInput testID="cad-origem" value={String(form.origem)} onChangeText={(t) => updateForm("origem", t)} style={styles.input} maxLength={1} />
                </View>
              </View>
            </View>

            {paraVenda && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>3. Preço & Tributos (filial padrão)</Text>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Preço Venda (R$)</Text>
                    <TextInput testID="cad-pvenda" value={String(preco.valor)} onChangeText={(t) => updatePreco("valor", parseFloat(t.replace(",", ".")) || 0)} keyboardType="decimal-pad" style={styles.input} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Preço Custo (R$)</Text>
                    <TextInput testID="cad-pcusto" value={String(preco.valorCusto)} onChangeText={(t) => updatePreco("valorCusto", parseFloat(t.replace(",", ".")) || 0)} keyboardType="decimal-pad" style={styles.input} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Markup (%)</Text>
                    <TextInput testID="cad-markup" value={String(preco.markup)} onChangeText={(t) => updatePreco("markup", parseFloat(t.replace(",", ".")) || 0)} keyboardType="decimal-pad" style={styles.input} />
                  </View>
                </View>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>CFOP</Text>
                    <TextInput value={preco.codCfop} onChangeText={(t) => updatePreco("codCfop", t)} style={styles.input} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>CSOSN</Text>
                    <TextInput value={preco.codCsosn} onChangeText={(t) => updatePreco("codCsosn", t)} style={styles.input} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>CST</Text>
                    <TextInput value={preco.codCst} onChangeText={(t) => updatePreco("codCst", t)} style={styles.input} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>CST PIS/COFINS</Text>
                    <TextInput value={preco.cstPisCofins} onChangeText={(t) => updatePreco("cstPisCofins", t)} style={styles.input} />
                  </View>
                </View>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>PIS (%)</Text>
                    <TextInput value={String(preco.pis)} onChangeText={(t) => updatePreco("pis", parseFloat(t.replace(",", ".")) || 0)} keyboardType="decimal-pad" style={styles.input} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>COFINS (%)</Text>
                    <TextInput value={String(preco.cofins)} onChangeText={(t) => updatePreco("cofins", parseFloat(t.replace(",", ".")) || 0)} keyboardType="decimal-pad" style={styles.input} />
                  </View>
                </View>
              </View>
            )}

            {err ? (
              <View style={[styles.notice, { borderColor: colors.savings, backgroundColor: "#FEF2F2" }]}>
                <Ionicons name="warning-outline" size={18} color={colors.savings} />
                <Text style={{ color: colors.savings, flex: 1 }}>{err}</Text>
              </View>
            ) : null}
          </ScrollView>
          <View style={styles.foot}>
            <Pressable onPress={onClose} style={styles.btnGhost} testID="cad-cancel">
              <Text style={{ color: colors.textSecondary, fontWeight: "700" }}>Cancelar</Text>
            </Pressable>
            <Pressable disabled={saving} onPress={handleSave} style={[styles.btnPrimary, saving && { opacity: 0.6 }]} testID="cad-save">
              {saving ? <ActivityIndicator color="#fff" /> : (
                <>
                  <Ionicons name="cloud-upload-outline" size={16} color="#fff" />
                  <Text style={{ color: "#fff", fontWeight: "800" }}>Cadastrar no PDV LEGAL</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center", padding: spacing.md },
  modal: { width: "100%", maxWidth: 980, backgroundColor: colors.white, borderRadius: radii.lg, overflow: "hidden", ...shadow.floating, maxHeight: "95%" } as any,
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: spacing.lg, borderBottomWidth: 1, borderColor: colors.divider },
  title: { fontSize: fontSize.heading, fontWeight: "800", color: colors.textPrimary },
  subtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  section: { gap: spacing.md, padding: spacing.md, borderRadius: radii.md, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.divider },
  sectionTitle: { fontSize: 13, fontWeight: "800", color: colors.textSecondary, textTransform: "uppercase", letterSpacing: 0.5 },
  row: { flexDirection: "row", gap: spacing.md, flexWrap: "wrap" },
  label: { fontSize: 12, color: colors.textSecondary, fontWeight: "700", marginBottom: 4 },
  helper: { fontSize: 11, color: colors.textHint },
  input: { backgroundColor: colors.white, borderRadius: radii.sm, paddingHorizontal: 12, paddingVertical: 10, fontSize: fontSize.body, color: colors.textPrimary, borderWidth: 1, borderColor: colors.divider, outlineWidth: 0 } as any,
  pills: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.divider, backgroundColor: colors.white },
  pillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  pillText: { fontSize: 13, color: colors.textPrimary, fontWeight: "600" },
  boolBox: { flexDirection: "row", alignItems: "center", gap: 10, padding: spacing.md, backgroundColor: colors.white, borderRadius: radii.md, borderWidth: 1, borderColor: colors.divider },
  notice: { flexDirection: "row", gap: 8, alignItems: "center", padding: spacing.md, borderRadius: radii.md, borderWidth: 1 },
  foot: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.md, padding: spacing.lg, borderTopWidth: 1, borderColor: colors.divider, backgroundColor: colors.bg },
  btnPrimary: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 11, borderRadius: radii.pill, backgroundColor: colors.primary },
  btnGhost: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.divider, backgroundColor: "transparent" },
});
