// Modal para revisar/editar dados do XML NF-e e cadastrar o fornecedor no PDV LEGAL.
// Usado em /admin/recebimento quando o CNPJ do emitente da NF não consta no PDV.
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { getAdminToken } from "@/src/admin-api";
import { API_BASE } from "@/src/api";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";

type Props = {
  open: boolean;
  onClose: () => void;
  recvId: string;
  header: any;   // parsed.header (nome_emit, cnpj_emit, ie_emit, endereco_emit)
  onSaved: (codigo: number | string, nome?: string) => void;
};

const onlyDigits = (s: string) => (s || "").replace(/\D/g, "");

const maskCnpj = (v: string) => {
  const d = onlyDigits(v).slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
};

const maskCep = (v: string) => {
  const d = onlyDigits(v).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

export function CadastrarFornecedorModal({ open, onClose, recvId, header, onSaved }: Props) {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [form, setForm] = useState<any>({});

  useEffect(() => {
    if (!open) return;
    setErr(null);
    const ender = header?.endereco_emit || {};
    setForm({
      nome: header?.fantasia_emit || header?.nome_emit || "",
      razaoSocial: header?.nome_emit || "",
      cpfCnpj: onlyDigits(header?.cnpj_emit || ""),
      rg: header?.ie_emit || "",
      cep: onlyDigits(ender.cep || ""),
      endereco: ender.logradouro || "",
      numeroEndereco: ender.numero || "",
      complemento: ender.complemento || "",
      bairro: ender.bairro || "",
      cidade: ender.municipio || "",
      estado: ender.uf || "",
      telefone: ender.telefone || "",
      codMunicipio: ender.cod_municipio ? parseInt(ender.cod_municipio, 10) : undefined,
    });
  }, [open, header]);

  const setField = (k: string, v: any) => setForm((p: any) => ({ ...p, [k]: v }));

  async function handleSave() {
    setErr(null);
    if (!form.nome || !form.cpfCnpj || form.cpfCnpj.length !== 14) {
      setErr("Nome e CNPJ (14 dígitos) são obrigatórios");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/admin/recebimento/${recvId}/fornecedor-from-xml`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getAdminToken() || ""}`,
        },
        body: JSON.stringify(form),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.detail || `HTTP ${res.status}`);
      onSaved(j.codigo, j.fornecedor?.nome || form.nome);
    } catch (e: any) {
      setErr(e?.message || "Falha ao cadastrar fornecedor");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.overlay, isMobile && { padding: 0 }]}>
        <View style={[styles.modal, isMobile && { maxWidth: "100%", width: "100%", height: "100%", borderRadius: 0 }]}>
          <View style={styles.head}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
              <Ionicons name="business" size={22} color={colors.primaryDark} />
              <Text style={styles.title} numberOfLines={1}>Cadastrar Fornecedor no PDV</Text>
            </View>
            <Pressable testID="forn-modal-close" onPress={onClose} hitSlop={12}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView style={{ flex: isMobile ? 1 : undefined, maxHeight: isMobile ? undefined : 560 }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
            <View style={styles.banner}>
              <Ionicons name="information-circle" size={20} color={colors.primaryDark} />
              <Text style={{ flex: 1, color: colors.textPrimary, fontSize: 13 }}>
                Os dados abaixo foram extraídos do XML da NF-e. Revise e ajuste se necessário antes de gravar.
              </Text>
            </View>

            <Section title="Dados Básicos">
              <Row>
                <Field label="Nome Fantasia *" testID="forn-nome" value={form.nome} onChange={(v) => setField("nome", v)} flex={1} />
              </Row>
              <Row>
                <Field label="Razão Social" testID="forn-razao" value={form.razaoSocial} onChange={(v) => setField("razaoSocial", v)} flex={1} />
              </Row>
              <Row>
                <Field label="CNPJ *" testID="forn-cnpj" value={maskCnpj(form.cpfCnpj || "")} onChange={(v) => setField("cpfCnpj", onlyDigits(v))} flex={1} editable={false} helper="Não editável (vem do XML)" />
                <Field label="Inscrição Estadual" testID="forn-ie" value={form.rg} onChange={(v) => setField("rg", v)} flex={1} />
              </Row>
              <Row>
                <Field label="Telefone" testID="forn-tel" value={form.telefone} onChange={(v) => setField("telefone", v)} flex={1} />
              </Row>
            </Section>

            <Section title="Endereço (do XML)">
              <Row>
                <Field label="CEP" testID="forn-cep" value={maskCep(form.cep || "")} onChange={(v) => setField("cep", onlyDigits(v))} flex={0.5} />
                <Field label="UF" testID="forn-uf" value={form.estado} onChange={(v) => setField("estado", v.toUpperCase().slice(0, 2))} flex={0.5} />
              </Row>
              <Row>
                <Field label="Logradouro" testID="forn-end" value={form.endereco} onChange={(v) => setField("endereco", v)} flex={2} />
                <Field label="Número" testID="forn-num" value={form.numeroEndereco} onChange={(v) => setField("numeroEndereco", v)} flex={0.5} />
              </Row>
              <Row>
                <Field label="Complemento" testID="forn-cpl" value={form.complemento} onChange={(v) => setField("complemento", v)} flex={1} />
                <Field label="Bairro" testID="forn-bairro" value={form.bairro} onChange={(v) => setField("bairro", v)} flex={1} />
              </Row>
              <Row>
                <Field label="Cidade" testID="forn-cidade" value={form.cidade} onChange={(v) => setField("cidade", v)} flex={1} />
              </Row>
            </Section>

            {err ? (
              <View style={styles.errBox}>
                <Ionicons name="warning-outline" size={18} color={colors.savings} />
                <Text style={{ color: colors.savings, flex: 1 }}>{err}</Text>
              </View>
            ) : null}
          </ScrollView>

          <View style={[styles.foot, isMobile && { paddingHorizontal: spacing.md }]}>
            <Pressable testID="forn-cancel" onPress={onClose} style={[styles.btn, styles.btnGhost]}>
              <Text style={{ color: colors.textSecondary, fontWeight: "700" }}>Cancelar</Text>
            </Pressable>
            <Pressable
              testID="forn-save"
              disabled={saving}
              onPress={handleSave}
              style={[styles.btn, styles.btnPrimary, saving && { opacity: 0.6 }, isMobile && { flex: 1 }]}
            >
              {saving ? <ActivityIndicator color="#fff" /> : (
                <>
                  <Ionicons name="save-outline" size={16} color="#fff" />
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

function Section({ title, children }: { title: string; children: any }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ children }: { children: any }) {
  return <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>{children}</View>;
}

function Field({ label, value, onChange, testID, flex = 1, editable = true, helper }: { label: string; value: any; onChange: (v: string) => void; testID?: string; flex?: number; editable?: boolean; helper?: string }) {
  return (
    <View style={{ flex, minWidth: 140, gap: 4 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        testID={testID}
        value={value ?? ""}
        onChangeText={onChange}
        editable={editable}
        style={[styles.input, !editable && { backgroundColor: colors.divider + "40", color: colors.textSecondary }]}
      />
      {helper ? <Text style={styles.helper}>{helper}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center", padding: spacing.lg },
  modal: { width: "100%", maxWidth: 760, backgroundColor: colors.white, borderRadius: radii.lg, overflow: "hidden", ...shadow.floating },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: spacing.lg, borderBottomWidth: 1, borderColor: colors.divider },
  title: { fontSize: fontSize.heading, fontWeight: "800", color: colors.textPrimary },
  sectionTitle: { fontSize: 12, fontWeight: "800", color: colors.textSecondary, textTransform: "uppercase", letterSpacing: 0.5 },
  banner: { flexDirection: "row", gap: 10, alignItems: "center", padding: spacing.md, backgroundColor: colors.primaryLight, borderRadius: radii.md, borderLeftWidth: 4, borderLeftColor: colors.primaryDark },
  label: { fontSize: 12, color: colors.textSecondary, fontWeight: "700" },
  helper: { fontSize: 11, color: colors.textHint },
  input: { backgroundColor: colors.bg, borderRadius: radii.sm, paddingHorizontal: 12, paddingVertical: 10, fontSize: fontSize.body, color: colors.textPrimary, borderWidth: 1, borderColor: colors.divider, outlineWidth: 0 } as any,
  errBox: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: "#FEF2F2", padding: spacing.md, borderRadius: radii.md },
  foot: { flexDirection: "row", gap: spacing.md, justifyContent: "flex-end", padding: spacing.lg, borderTopWidth: 1, borderColor: colors.divider, backgroundColor: colors.bg },
  btn: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 11, borderRadius: radii.pill },
  btnPrimary: { backgroundColor: colors.primary },
  btnGhost: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: colors.divider },
});
