// Componente genérico de formulário CRUD: cria/edita registros do PDV LEGAL via /api/admin/pdv/{entity}
import React, { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, ActivityIndicator, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { adminApi } from "@/src/admin-api";

export type FieldType = "text" | "textarea" | "number" | "int" | "money" | "bool" | "select" | "entity-select" | "image" | "color";

export type Field = {
  key: string;             // dot path e.g. "_preco.valor" ou "descricaoCupom"
  label: string;
  type: FieldType;
  placeholder?: string;
  required?: boolean;
  options?: Array<{ value: any; label: string }>; // para select
  /** Para entity-select: busca opções dinâmicas no PDV LEGAL */
  entityRef?: {
    entity: string;          // ex: "grupos", "fornecedores", "impressoras"
    valueKey?: string;       // chave do valor (default: "codigo")
    labelKey?: string;       // chave do label (default: "nome")
    fallbackLabelKey?: string; // ex: "razaoSocial" se nome vazio
    pageSize?: number;
  };
  width?: number;          // em %
  group?: string;          // título do grupo (seção)
  helper?: string;
};

export type EntitySchema = {
  entity: string;
  title: string;
  codeKey?: string;        // chave do código (default: "codigo")
  fields: Field[];
};

// ---------- helpers ----------
function getPath(obj: any, path: string): any {
  return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
function setPath(obj: any, path: string, val: any): any {
  const out = { ...obj };
  const parts = path.split(".");
  let cur: any = out;
  for (let i = 0; i < parts.length - 1; i++) {
    cur[parts[i]] = { ...(cur[parts[i]] || {}) };
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = val;
  return out;
}

type Props = {
  open: boolean;
  onClose: () => void;
  schema: EntitySchema;
  recordCode?: string | number | null; // null = create; number = edit
  onSaved?: () => void;
};

export function EntityForm({ open, onClose, schema, recordCode, onSaved }: Props) {
  const isEdit = recordCode !== null && recordCode !== undefined;
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const [form, setForm] = useState<any>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    if (isEdit && recordCode != null) {
      setLoading(true);
      adminApi
        .get(schema.entity, String(recordCode))
        .then((r) => setForm(r || {}))
        .catch((e) => setErr(e?.message || "Falha ao carregar registro"))
        .finally(() => setLoading(false));
    } else {
      // Defaults para "novo"
      const empty: any = {};
      schema.fields.forEach((f) => {
        if (f.type === "bool") empty[f.key] = false;
      });
      setForm(empty);
    }
  }, [open, recordCode, schema.entity]);

  const updateField = (key: string, val: any) => setForm((prev: any) => setPath(prev, key, val));

  async function handleSave() {
    setErr(null);
    // Valida required
    for (const f of schema.fields) {
      if (f.required) {
        const v = getPath(form, f.key);
        if (v === undefined || v === null || String(v).trim() === "") {
          setErr(`Campo obrigatório: ${f.label}`);
          return;
        }
      }
    }
    setSaving(true);
    try {
      const payload = { ...form };
      if (isEdit && recordCode != null) {
        await adminApi.update(schema.entity, String(recordCode), payload);
      } else {
        await adminApi.create(schema.entity, payload);
      }
      onSaved?.();
      onClose();
    } catch (e: any) {
      setErr(e?.message || "Falha ao salvar");
    } finally {
      setSaving(false);
    }
  }

  // Agrupa fields por group
  const groups: Record<string, Field[]> = {};
  for (const f of schema.fields) {
    const g = f.group || "Geral";
    if (!groups[g]) groups[g] = [];
    groups[g].push(f);
  }
  const groupNames = Object.keys(groups);

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.overlay, isMobile && { padding: 0 }]}>
        <View style={[styles.modal, isMobile && { maxWidth: "100%", width: "100%", height: "100%", borderRadius: 0 }]}>
          <View style={styles.head}>
            <Text style={styles.title} numberOfLines={1}>{isEdit ? `Editar ${schema.title}` : `Novo ${schema.title}`}</Text>
            <Pressable testID="entity-form-close" onPress={onClose} hitSlop={12}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>
          {loading ? (
            <View style={{ alignItems: "center", padding: 60 }}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : (
            <ScrollView style={{ maxHeight: isMobile ? undefined : 560, flex: isMobile ? 1 : undefined }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
              {groupNames.map((gn) => (
                <View key={gn} style={styles.section}>
                  <Text style={styles.sectionTitle}>{gn}</Text>
                  <View style={styles.fieldsGrid}>
                    {groups[gn].map((f) => (
                      <FieldInput key={f.key} field={f} value={getPath(form, f.key)} onChange={(v) => updateField(f.key, v)} isMobile={isMobile} />
                    ))}
                  </View>
                </View>
              ))}
              {err ? (
                <View style={[styles.notice, { backgroundColor: "#FEF2F2", borderColor: colors.savings }]}>
                  <Ionicons name="warning-outline" size={18} color={colors.savings} />
                  <Text style={{ color: colors.savings, flex: 1 }}>{err}</Text>
                </View>
              ) : null}
            </ScrollView>
          )}
          <View style={[styles.foot, isMobile && { paddingHorizontal: spacing.md }]}>
            <Pressable testID="entity-form-cancel" onPress={onClose} style={[styles.btn, styles.btnGhost]}>
              <Text style={{ color: colors.textSecondary, fontWeight: "700" }}>Cancelar</Text>
            </Pressable>
            <Pressable
              testID="entity-form-save"
              disabled={saving}
              onPress={handleSave}
              style={[styles.btn, styles.btnPrimary, saving && { opacity: 0.6 }, isMobile && { flex: 1 }]}
            >
              {saving ? <ActivityIndicator color="#fff" /> : (
                <>
                  <Ionicons name="save-outline" size={16} color="#fff" />
                  <Text style={{ color: "#fff", fontWeight: "800" }}>{isMobile ? "Salvar" : "Salvar no PDV LEGAL"}</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function EntitySelect({ field, value, onChange }: { field: Field; value: any; onChange: (v: any) => void }) {
  const ref = field.entityRef!;
  const valueKey = ref.valueKey || "codigo";
  const labelKey = ref.labelKey || "nome";
  const pageSize = ref.pageSize || 200;
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  const labelOf = (item: any) => {
    if (!item) return "";
    return String(item[labelKey] ?? (ref.fallbackLabelKey ? item[ref.fallbackLabelKey] : "") ?? "");
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    adminApi
      .list(ref.entity, 1, pageSize)
      .then((r) => {
        if (cancelled) return;
        const data = r?.data || (Array.isArray(r) ? r : []);
        setItems(data);
      })
      .catch(() => { if (!cancelled) setItems([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [ref.entity, pageSize]);

  const selected = items.find((i) => String(i[valueKey]) === String(value));
  const filtered = search
    ? items.filter((i) => labelOf(i).toLowerCase().includes(search.toLowerCase()) || String(i[valueKey]).includes(search))
    : items;

  return (
    <View>
      <Pressable
        testID={`entity-select-${field.key}`}
        onPress={() => setOpen((o) => !o)}
        style={[styles.input, { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 12 }]}
      >
        <Text style={{ color: selected ? colors.textPrimary : colors.textHint, fontSize: fontSize.body, flex: 1 }} numberOfLines={1}>
          {selected ? `${labelOf(selected)} (cód ${selected[valueKey]})` : (loading ? "Carregando..." : `Selecione um ${field.label.toLowerCase()}`)}
        </Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={colors.textSecondary} />
      </Pressable>
      {open ? (
        <View style={styles.dropdown}>
          <View style={[styles.dropSearchRow]}>
            <Ionicons name="search" size={14} color={colors.textHint} />
            <TextInput
              testID={`entity-select-search-${field.key}`}
              value={search}
              onChangeText={setSearch}
              placeholder="Buscar..."
              placeholderTextColor={colors.textHint}
              style={[styles.input, { flex: 1, paddingVertical: 6, borderWidth: 0, backgroundColor: "transparent" }]}
            />
            {value ? (
              <Pressable
                testID={`entity-select-clear-${field.key}`}
                onPress={() => { onChange(0); setOpen(false); }}
                style={{ paddingHorizontal: 8 }}
              >
                <Text style={{ color: colors.savings, fontSize: 12, fontWeight: "700" }}>Limpar</Text>
              </Pressable>
            ) : null}
          </View>
          <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled>
            {loading ? (
              <View style={{ padding: 14, alignItems: "center" }}><ActivityIndicator color={colors.primary} /></View>
            ) : filtered.length === 0 ? (
              <Text style={{ padding: 14, color: colors.textHint }}>Nenhum {field.label.toLowerCase()} encontrado.</Text>
            ) : (
              filtered.map((it) => {
                const active = String(it[valueKey]) === String(value);
                return (
                  <Pressable
                    key={String(it[valueKey])}
                    testID={`entity-select-opt-${field.key}-${it[valueKey]}`}
                    onPress={() => { onChange(it[valueKey]); setOpen(false); setSearch(""); }}
                    style={[styles.dropOpt, active && { backgroundColor: colors.primaryLight }]}
                  >
                    <Text style={{ color: active ? colors.primaryDark : colors.textPrimary, fontWeight: active ? "700" : "500" }}>
                      {labelOf(it)}
                    </Text>
                    <Text style={{ color: colors.textHint, fontSize: 11 }}>cód {it[valueKey]}</Text>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

function FieldInput({ field, value, onChange, isMobile = false }: { field: Field; value: any; onChange: (v: any) => void; isMobile?: boolean }) {
  const w = isMobile ? "100%" : (field.width ? `${field.width}%` : (field.type === "textarea" || field.type === "image" ? "100%" : "48%"));
  if (field.type === "bool") {
    return (
      <View style={[styles.fieldWrap, { width: w as any, flexDirection: "row", alignItems: "center", gap: 10 }]}>
        <Switch
          testID={`field-${field.key}`}
          value={!!value}
          onValueChange={onChange}
          trackColor={{ false: colors.divider, true: colors.primaryLight }}
          thumbColor={value ? colors.primary : "#cbd5e1"}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>{field.label}</Text>
          {field.helper ? <Text style={styles.helper}>{field.helper}</Text> : null}
        </View>
      </View>
    );
  }
  if (field.type === "select") {
    return (
      <View style={[styles.fieldWrap, { width: w as any }]}>
        <Text style={styles.label}>{field.label}{field.required ? " *" : ""}</Text>
        <View style={styles.selectRow}>
          {field.options?.map((opt) => {
            const active = String(opt.value) === String(value);
            return (
              <Pressable
                key={String(opt.value)}
                testID={`opt-${field.key}-${opt.value}`}
                onPress={() => onChange(opt.value)}
                style={[styles.selectChip, active && styles.selectChipActive]}
              >
                <Text style={{ color: active ? "#fff" : colors.textPrimary, fontSize: 13 }}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </View>
        {field.helper ? <Text style={styles.helper}>{field.helper}</Text> : null}
      </View>
    );
  }
  if (field.type === "entity-select") {
    return (
      <View style={[styles.fieldWrap, { width: w as any }]}>
        <Text style={styles.label}>{field.label}{field.required ? " *" : ""}</Text>
        <EntitySelect field={field} value={value} onChange={onChange} />
        {field.helper ? <Text style={styles.helper}>{field.helper}</Text> : null}
      </View>
    );
  }
  if (field.type === "image") {
    return (
      <View style={[styles.fieldWrap, { width: w as any }]}>
        <Text style={styles.label}>{field.label}</Text>
        <Pressable
          testID={`upload-${field.key}`}
          style={styles.uploadBox}
          onPress={() => {
            // Web file picker
            if (typeof document !== "undefined") {
              const input = document.createElement("input");
              input.type = "file";
              input.accept = "image/*";
              input.onchange = (ev: any) => {
                const file = ev.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const dataUrl = String(reader.result || "");
                  // mantém só base64 puro (sem prefixo) — PDV aceita base64
                  const b64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
                  onChange(b64);
                };
                reader.readAsDataURL(file);
              };
              input.click();
            }
          }}
        >
          {value ? (
            <View style={{ alignItems: "center", gap: 8 }}>
              {/* eslint-disable-next-line jsx-a11y/alt-text */}
              {typeof document !== "undefined" ? (
                // @ts-ignore - DOM image on web
                <img src={String(value).startsWith("data:") ? value : `data:image/png;base64,${value}`} style={{ maxWidth: 160, maxHeight: 120, borderRadius: 8 }} />
              ) : null}
              <Text style={{ color: colors.primary, fontWeight: "700" }}>Trocar imagem</Text>
            </View>
          ) : (
            <View style={{ alignItems: "center", gap: 6 }}>
              <Ionicons name="cloud-upload-outline" size={28} color={colors.textSecondary} />
              <Text style={{ color: colors.textSecondary }}>Clique para enviar imagem</Text>
            </View>
          )}
        </Pressable>
        {value ? (
          <Pressable onPress={() => onChange("")} style={{ marginTop: 6 }}>
            <Text style={{ color: colors.savings, fontSize: 12 }}>Remover</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  if (field.type === "color") {
    return (
      <View style={[styles.fieldWrap, { width: w as any }]}>
        <Text style={styles.label}>{field.label}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: value ? `#${value}` : "#ddd", borderWidth: 1, borderColor: colors.divider }} />
          <TextInput
            testID={`field-${field.key}`}
            value={value || ""}
            onChangeText={(t) => onChange(t.replace(/[^0-9A-Fa-f]/g, "").slice(0, 6))}
            placeholder="2E9E3F"
            placeholderTextColor={colors.textHint}
            style={[styles.input, { flex: 1 }]}
            autoCapitalize="characters"
          />
        </View>
      </View>
    );
  }
  if (field.type === "textarea") {
    return (
      <View style={[styles.fieldWrap, { width: w as any }]}>
        <Text style={styles.label}>{field.label}{field.required ? " *" : ""}</Text>
        <TextInput
          testID={`field-${field.key}`}
          value={value ?? ""}
          onChangeText={onChange}
          placeholder={field.placeholder}
          placeholderTextColor={colors.textHint}
          style={[styles.input, { minHeight: 80, textAlignVertical: "top" }]}
          multiline
          numberOfLines={4}
        />
        {field.helper ? <Text style={styles.helper}>{field.helper}</Text> : null}
      </View>
    );
  }
  // text/number/int/money
  const isNumeric = field.type === "number" || field.type === "int" || field.type === "money";
  return (
    <View style={[styles.fieldWrap, { width: w as any }]}>
      <Text style={styles.label}>{field.label}{field.required ? " *" : ""}</Text>
      <TextInput
        testID={`field-${field.key}`}
        value={value === undefined || value === null ? "" : String(value)}
        onChangeText={(t) => {
          if (field.type === "int") {
            const n = parseInt(t.replace(/[^0-9-]/g, ""), 10);
            onChange(isNaN(n) ? 0 : n);
          } else if (isNumeric) {
            const cleaned = t.replace(/[^0-9.,-]/g, "").replace(",", ".");
            const n = parseFloat(cleaned);
            onChange(isNaN(n) ? 0 : n);
          } else {
            onChange(t);
          }
        }}
        placeholder={field.placeholder}
        placeholderTextColor={colors.textHint}
        keyboardType={isNumeric ? "decimal-pad" : "default"}
        style={styles.input}
      />
      {field.helper ? <Text style={styles.helper}>{field.helper}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center", padding: spacing.lg },
  modal: { width: "100%", maxWidth: 920, backgroundColor: colors.white, borderRadius: radii.lg, overflow: "hidden", ...shadow.floating },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: spacing.lg, borderBottomWidth: 1, borderColor: colors.divider },
  title: { fontSize: fontSize.heading, fontWeight: "800", color: colors.textPrimary },
  section: { gap: spacing.md },
  sectionTitle: { fontSize: 13, fontWeight: "800", color: colors.textSecondary, textTransform: "uppercase", letterSpacing: 0.5 },
  fieldsGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  fieldWrap: { gap: 6 },
  label: { fontSize: 12, color: colors.textSecondary, fontWeight: "700" },
  helper: { fontSize: 11, color: colors.textHint },
  input: { backgroundColor: colors.bg, borderRadius: radii.sm, paddingHorizontal: 12, paddingVertical: 10, fontSize: fontSize.body, color: colors.textPrimary, borderWidth: 1, borderColor: colors.divider, outlineWidth: 0 } as any,
  selectRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  selectChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.divider, backgroundColor: colors.white },
  selectChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  dropdown: { marginTop: 4, backgroundColor: colors.white, borderRadius: radii.md, borderWidth: 1, borderColor: colors.divider, overflow: "hidden", ...shadow.card },
  dropSearchRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 10, gap: 6, borderBottomWidth: 1, borderColor: colors.divider },
  dropOpt: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.divider, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  uploadBox: { borderWidth: 2, borderColor: colors.divider, borderStyle: "dashed", borderRadius: radii.md, padding: spacing.lg, alignItems: "center", justifyContent: "center", minHeight: 140, backgroundColor: colors.bg },
  notice: { flexDirection: "row", gap: 8, alignItems: "center", padding: spacing.md, borderRadius: radii.md, borderWidth: 1 },
  foot: { flexDirection: "row", gap: spacing.md, justifyContent: "flex-end", padding: spacing.lg, borderTopWidth: 1, borderColor: colors.divider, backgroundColor: colors.bg },
  btn: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 11, borderRadius: radii.pill },
  btnPrimary: { backgroundColor: colors.primary },
  btnGhost: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: colors.divider },
});
