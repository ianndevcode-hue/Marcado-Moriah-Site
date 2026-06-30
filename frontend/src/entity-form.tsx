// Componente genérico de formulário CRUD: cria/edita registros do PDV LEGAL via /api/admin/pdv/{entity}
import React, { useEffect, useRef, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, ActivityIndicator, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { adminApi } from "@/src/admin-api";

export type FieldType = "text" | "textarea" | "number" | "int" | "money" | "bool" | "select" | "entity-select" | "image" | "color" | "cnpj" | "cep" | "phone" | "date";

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
  /** Para cep: mapa de campos para autopreencher após buscar ViaCEP */
  cepAutoFill?: {
    endereco?: string;     // ex: "endereco"
    bairro?: string;
    cidade?: string;
    estado?: string;
    complemento?: string;
    codMunicipio?: string;
  };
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
  const [draftRestored, setDraftRestored] = useState<boolean>(false);

  // Flags de interação:
  // - userEditedValorRef: usuário tocou manualmente em _preco.valor (não auto-sobrescrever)
  // - userTouchedCostMarkupRef: usuário tocou em custo OU markup desde abrir o modal
  //   (auto-calc só dispara DEPOIS que o usuário alterou um deles; respeita preço do PDV ao abrir)
  const userEditedValorRef = useRef<boolean>(false);
  const userTouchedCostMarkupRef = useRef<boolean>(false);
  // Para persistir rascunho do formulário no browser
  const draftKey = `entityform_draft_${schema.entity}_${recordCode ?? "new"}`;
  const skipNextDraftSaveRef = useRef<boolean>(false);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    setDraftRestored(false);
    userEditedValorRef.current = false; // reset ao abrir
    userTouchedCostMarkupRef.current = false; // só auto-calc depois de tocar
    if (isEdit && recordCode != null) {
      setLoading(true);
      adminApi
        .get(schema.entity, String(recordCode))
        .then((r) => {
          let next = r || {};
          // Tenta restaurar rascunho (mais recente que o load)
          try {
            const raw = typeof localStorage !== "undefined" ? localStorage.getItem(draftKey) : null;
            if (raw) {
              const draft = JSON.parse(raw);
              if (draft && typeof draft === "object" && draft.__form) {
                next = { ...next, ...draft.__form };
                setDraftRestored(true);
              }
            }
          } catch { /* ignora */ }
          skipNextDraftSaveRef.current = true; // não salva o que acabou de carregar
          setForm(next);
          if (Number(getPath(next, "_preco.valor")) > 0) {
            userEditedValorRef.current = true;
          }
        })
        .catch((e) => setErr(e?.message || "Falha ao carregar registro"))
        .finally(() => setLoading(false));
    } else {
      // Defaults para "novo"
      const empty: any = {};
      schema.fields.forEach((f) => {
        if (f.type === "bool") empty[f.key] = false;
      });
      let next = empty;
      try {
        const raw = typeof localStorage !== "undefined" ? localStorage.getItem(draftKey) : null;
        if (raw) {
          const draft = JSON.parse(raw);
          if (draft && typeof draft === "object" && draft.__form) {
            next = { ...empty, ...draft.__form };
            setDraftRestored(true);
          }
        }
      } catch { /* ignora */ }
      skipNextDraftSaveRef.current = true;
      setForm(next);
    }
  }, [open, recordCode, schema.entity]);

  // Salva rascunho a cada mudança do form (com debounce simples)
  useEffect(() => {
    if (!open) return;
    if (skipNextDraftSaveRef.current) {
      skipNextDraftSaveRef.current = false;
      return;
    }
    const t = setTimeout(() => {
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(draftKey, JSON.stringify({ __form: form, ts: Date.now() }));
        }
      } catch { /* localStorage cheio ou indisponível */ }
    }, 500);
    return () => clearTimeout(t);
  }, [form, open, draftKey]);

  const discardDraft = () => {
    try {
      if (typeof localStorage !== "undefined") localStorage.removeItem(draftKey);
    } catch { /* */ }
    setDraftRestored(false);
  };

  const updateField = (key: string, val: any) => {
    // Se o usuário tocar no campo _preco.valor manualmente, marca para não auto-sobrescrever.
    if (key === "_preco.valor") userEditedValorRef.current = true;
    // Se o usuário tocar em custo OU markup, libera o auto-cálculo do preço de venda
    if (key === "_preco.valorCusto" || key === "_preco.markup") {
      userTouchedCostMarkupRef.current = true;
    }
    // Quando muda dataValidade, recalcula diasValidade (dias entre hoje e a data)
    if (key === "_dataValidade") {
      setForm((prev: any) => {
        const p = setPath(prev, key, val);
        if (val && /^\d{4}-\d{2}-\d{2}$/.test(String(val))) {
          const target = new Date(`${val}T00:00:00`);
          const today = new Date(); today.setHours(0, 0, 0, 0);
          const days = Math.max(0, Math.round((target.getTime() - today.getTime()) / 86400000));
          return setPath(p, "diasValidade", days);
        }
        return p;
      });
      return;
    }
    setForm((prev: any) => setPath(prev, key, val));
  };

  // Auto-cálculo do preço de venda quando valorCusto + markup mudam.
  // Só dispara DEPOIS que o usuário tocar em custo ou markup (evita sobrescrever preço do PDV ao abrir).
  const valorCusto = getPath(form, "_preco.valorCusto");
  const markup = getPath(form, "_preco.markup");
  useEffect(() => {
    if (schema.entity !== "produtos") return;
    if (!userTouchedCostMarkupRef.current) return; // ainda não tocou em custo/markup
    if (userEditedValorRef.current) return; // usuário fixou um preço manualmente
    const c = Number(valorCusto);
    const m = Number(markup);
    if (c > 0 && m >= 0) {
      const calc = Number((c * (1 + m / 100)).toFixed(2));
      setForm((prev: any) => setPath(prev, "_preco.valor", calc));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valorCusto, markup, schema.entity]);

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
      // Limpa rascunho ao salvar com sucesso
      try {
        if (typeof localStorage !== "undefined") localStorage.removeItem(draftKey);
      } catch { /* */ }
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
              {draftRestored ? (
                <View style={styles.draftBanner} testID="draft-restored-banner">
                  <Ionicons name="document-text" size={18} color={colors.primaryDark} />
                  <Text style={{ flex: 1, color: colors.textPrimary, fontSize: 12, fontWeight: "600" }}>
                    Rascunho não salvo restaurado. As alterações que você fez antes foram preservadas.
                  </Text>
                  <Pressable testID="draft-discard" onPress={() => { discardDraft(); /* recarrega do PDV */ if (isEdit && recordCode != null) { adminApi.get(schema.entity, String(recordCode)).then((r) => { skipNextDraftSaveRef.current = true; setForm(r || {}); }); } else { const empty: any = {}; schema.fields.forEach((f) => { if (f.type === "bool") empty[f.key] = false; }); skipNextDraftSaveRef.current = true; setForm(empty); } }} style={styles.draftBtn}>
                    <Text style={{ color: colors.savings, fontWeight: "700", fontSize: 12 }}>Descartar</Text>
                  </Pressable>
                </View>
              ) : null}
              {isEdit && schema.entity === "produtos" && form?._estoque_atual !== undefined ? (
                <View style={styles.estoqueInfo} testID="estoque-atual-info">
                  <Ionicons name="cube" size={18} color={colors.primaryDark} />
                  <Text style={{ flex: 1, color: colors.textPrimary, fontSize: 13 }}>
                    Estoque atual no PDV: <Text style={{ fontWeight: "800", color: colors.primaryDark }}>{form._estoque_atual}</Text> unidades · Filial padrão
                  </Text>
                </View>
              ) : null}
              {groupNames.map((gn) => (
                <View key={gn} style={styles.section}>
                  <Text style={styles.sectionTitle}>{gn}</Text>
                  <View style={styles.fieldsGrid}>
                    {groups[gn].map((f) => (
                      <FieldInput
                        key={f.key}
                        field={f}
                        value={getPath(form, f.key)}
                        onChange={(v) => updateField(f.key, v)}
                        onAutoFill={(patch) => setForm((prev: any) => {
                          let next = prev;
                          Object.entries(patch).forEach(([k, v]) => { next = setPath(next, k, v); });
                          return next;
                        })}
                        isMobile={isMobile}
                      />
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

export function EntitySelect({ field, value, onChange }: { field: Field; value: any; onChange: (v: any) => void }) {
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

function FieldInput({ field, value, onChange, onAutoFill, isMobile = false }: { field: Field; value: any; onChange: (v: any) => void; onAutoFill?: (patch: Record<string, any>) => void; isMobile?: boolean }) {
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
  if (field.type === "cnpj") {
    return <CnpjField field={field} value={value} onChange={onChange} w={w} />;
  }
  if (field.type === "date") {
    return <DateField field={field} value={value} onChange={onChange} w={w} />;
  }
  if (field.type === "cep") {
    return <CepField field={field} value={value} onChange={onChange} onAutoFill={onAutoFill} w={w} />;
  }
  if (field.type === "phone") {
    return <PhoneField field={field} value={value} onChange={onChange} w={w} />;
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
  if (isNumeric) {
    return <NumericField field={field} value={value} onChange={onChange} w={w} />;
  }
  return (
    <View style={[styles.fieldWrap, { width: w as any }]}>
      <Text style={styles.label}>{field.label}{field.required ? " *" : ""}</Text>
      <TextInput
        testID={`field-${field.key}`}
        value={value === undefined || value === null ? "" : String(value)}
        onChangeText={(t) => {
          onChange(t);
        }}
        placeholder={field.placeholder}
        placeholderTextColor={colors.textHint}
        keyboardType="default"
        style={styles.input}
      />
      {field.helper ? <Text style={styles.helper}>{field.helper}</Text> : null}
    </View>
  );
}

// ---------- Mask helpers + CNPJ/CEP/Phone fields ----------
function maskCpfCnpj(v: string): string {
  const d = (v || "").replace(/\D/g, "").slice(0, 14);
  if (d.length <= 11) {
    // CPF: 000.000.000-00
    return d
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1-$2");
  }
  // CNPJ: 00.000.000/0000-00
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

function isValidCnpj(cnpj: string): boolean {
  const d = (cnpj || "").replace(/\D/g, "");
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const calc = (slice: string, weights: number[]) => {
    const sum = slice.split("").reduce((a, c, i) => a + parseInt(c, 10) * weights[i], 0);
    const m = sum % 11;
    return m < 2 ? 0 : 11 - m;
  };
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  return calc(d.slice(0, 12), w1) === parseInt(d[12], 10) && calc(d.slice(0, 13), w2) === parseInt(d[13], 10);
}

function isValidCpf(cpf: string): boolean {
  const d = (cpf || "").replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const calc = (slice: string) => {
    let sum = 0;
    for (let i = 0; i < slice.length; i++) sum += parseInt(slice[i], 10) * (slice.length + 1 - i);
    const m = (sum * 10) % 11;
    return m === 10 ? 0 : m;
  };
  return calc(d.slice(0, 9)) === parseInt(d[9], 10) && calc(d.slice(0, 10)) === parseInt(d[10], 10);
}

function maskCep(v: string): string {
  const d = (v || "").replace(/\D/g, "").slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

function maskPhone(v: string): string {
  const d = (v || "").replace(/\D/g, "").slice(0, 11);
  if (d.length <= 10) {
    return d
      .replace(/^(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  }
  return d
    .replace(/^(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d)/, "$1-$2");
}

function NumericField({ field, value, onChange, w }: { field: Field; value: any; onChange: (v: any) => void; w: any }) {
  // Mantém o texto digitado pelo usuário (com vírgula ou ponto). Só sincroniza com `value`
  // quando vier mudança EXTERNA (ex.: auto-cálculo do pai), nunca durante a digitação.
  const fmtFromValue = (v: any) => v === undefined || v === null || v === 0 || v === ""
    ? ""
    : (field.type === "int" ? String(Math.trunc(Number(v) || 0)) : String(v).replace(".", ","));

  const [text, setText] = useState<string>(fmtFromValue(value));
  // Última saída que esse componente emitiu p/ o pai — usado para detectar mudanças externas
  const lastEmittedRef = useRef<number>(Number(value) || 0);

  useEffect(() => {
    // Se o `value` que veio do pai é igual ao último que emitimos, é eco do nosso onChange —
    // não toca no texto pra não atropelar o que o usuário acabou de digitar.
    if (Math.abs(Number(value || 0) - lastEmittedRef.current) < 0.0001) return;
    lastEmittedRef.current = Number(value) || 0;
    setText(fmtFromValue(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const handleChange = (t: string) => {
    let cleaned = field.type === "int"
      ? t.replace(/[^\d-]/g, "")
      : t.replace(/[^\d.,-]/g, "");
    setText(cleaned);
    let n: number;
    if (field.type === "int") {
      const p = parseInt(cleaned, 10);
      n = isNaN(p) ? 0 : p;
    } else {
      const normalized = cleaned.replace(/\.(?=.*[.,])/g, "").replace(/,/g, ".");
      const p = parseFloat(normalized);
      n = isNaN(p) ? 0 : p;
    }
    lastEmittedRef.current = n;
    onChange(n);
  };

  return (
    <View style={[styles.fieldWrap, { width: w as any }]}>
      <Text style={styles.label}>{field.label}{field.required ? " *" : ""}</Text>
      <TextInput
        testID={`field-${field.key}`}
        value={text}
        onChangeText={handleChange}
        placeholder={field.placeholder || (field.type === "money" ? "0,00" : "0")}
        placeholderTextColor={colors.textHint}
        keyboardType="decimal-pad"
        style={styles.input}
      />
      {field.helper ? <Text style={styles.helper}>{field.helper}</Text> : null}
    </View>
  );
}

function CnpjField({ field, value, onChange, w }: { field: Field; value: any; onChange: (v: any) => void; w: any }) {
  const masked = maskCpfCnpj(String(value ?? ""));
  const digits = (value || "").replace(/\D/g, "");
  const isCpf = digits.length <= 11 && digits.length > 0;
  const isCnpj = digits.length === 14;
  const valid = (isCnpj && isValidCnpj(digits)) || (digits.length === 11 && isValidCpf(digits));
  const showInvalid = digits.length >= 11 && !valid;
  return (
    <View style={[styles.fieldWrap, { width: w }]}>
      <Text style={styles.label}>{field.label}{field.required ? " *" : ""}</Text>
      <TextInput
        testID={`field-${field.key}`}
        value={masked}
        onChangeText={(t) => onChange(t.replace(/\D/g, ""))}
        placeholder={field.placeholder || "00.000.000/0000-00"}
        placeholderTextColor={colors.textHint}
        keyboardType="numeric"
        style={[styles.input, showInvalid && { borderColor: colors.savings, borderWidth: 1.5 }]}
        maxLength={18}
      />
      {showInvalid ? (
        <Text style={[styles.helper, { color: colors.savings }]}>
          {isCpf ? "CPF inválido" : "CNPJ inválido"}
        </Text>
      ) : digits.length === 14 && valid ? (
        <Text style={[styles.helper, { color: colors.success }]}>✓ CNPJ válido</Text>
      ) : field.helper ? (
        <Text style={styles.helper}>{field.helper}</Text>
      ) : null}
    </View>
  );
}

function CepField({ field, value, onChange, onAutoFill, w }: { field: Field; value: any; onChange: (v: any) => void; onAutoFill?: (p: Record<string, any>) => void; w: any }) {
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const masked = maskCep(String(value ?? ""));
  const digits = (value || "").replace(/\D/g, "");

  const fetchCep = async (cep: string) => {
    const cleaned = cep.replace(/\D/g, "");
    if (cleaned.length !== 8 || !onAutoFill || !field.cepAutoFill) return;
    setErr(null);
    setLoading(true);
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cleaned}/json/`);
      const j = await r.json();
      if (j.erro) {
        setErr("CEP não encontrado");
        return;
      }
      const map = field.cepAutoFill;
      const patch: Record<string, any> = {};
      if (map.endereco && j.logradouro) patch[map.endereco] = j.logradouro;
      if (map.bairro && j.bairro) patch[map.bairro] = j.bairro;
      if (map.cidade && j.localidade) patch[map.cidade] = j.localidade;
      if (map.estado && j.uf) patch[map.estado] = j.uf;
      if (map.complemento && j.complemento) patch[map.complemento] = j.complemento;
      if (map.codMunicipio && j.ibge) patch[map.codMunicipio] = parseInt(j.ibge, 10);
      onAutoFill(patch);
    } catch (e) {
      setErr("Falha ao consultar CEP");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.fieldWrap, { width: w }]}>
      <Text style={styles.label}>{field.label}{field.required ? " *" : ""}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <TextInput
          testID={`field-${field.key}`}
          value={masked}
          onChangeText={(t) => {
            const d = t.replace(/\D/g, "");
            onChange(d);
            if (d.length === 8) fetchCep(d);
          }}
          onBlur={() => digits.length === 8 && fetchCep(digits)}
          placeholder={field.placeholder || "00000-000"}
          placeholderTextColor={colors.textHint}
          keyboardType="numeric"
          style={[styles.input, { flex: 1 }]}
          maxLength={9}
        />
        {loading ? <ActivityIndicator color={colors.primary} /> : null}
      </View>
      {err ? (
        <Text style={[styles.helper, { color: colors.savings }]}>{err}</Text>
      ) : field.helper ? (
        <Text style={styles.helper}>{field.helper}</Text>
      ) : (
        <Text style={styles.helper}>Digite o CEP para preencher endereço automaticamente</Text>
      )}
    </View>
  );
}

function DateField({ field, value, onChange, w }: { field: Field; value: any; onChange: (v: any) => void; w: any }) {
  // No web, React Native TextInput não suporta type="date" nativamente.
  // Renderiza um <input type="date"> HTML5 via React.createElement para abrir o picker do navegador.
  const ymd = typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : "";
  let daysLeft: number | null = null;
  if (ymd) {
    const target = new Date(`${ymd}T00:00:00`);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    daysLeft = Math.round((target.getTime() - today.getTime()) / 86400000);
  }
  const ddmmyyyy = ymd ? `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}` : "";
  const inputStyle = {
    backgroundColor: colors.bg,
    border: `1px solid ${colors.divider}`,
    borderRadius: radii.sm,
    padding: "10px 12px",
    fontSize: fontSize.body,
    color: colors.textPrimary,
    outline: "none",
    fontFamily: "inherit",
    width: "100%",
    boxSizing: "border-box" as const,
  };

  return (
    <View style={[styles.fieldWrap, { width: w as any }]}>
      <Text style={styles.label}>{field.label}{field.required ? " *" : ""}</Text>
      {Platform.OS === "web"
        ? React.createElement("input", {
            "data-testid": `field-${field.key}`,
            type: "date",
            value: ymd,
            onChange: (e: any) => onChange(e.target.value),
            style: inputStyle,
          })
        : (
          <TextInput
            testID={`field-${field.key}`}
            value={ymd}
            onChangeText={onChange}
            placeholder="AAAA-MM-DD"
            placeholderTextColor={colors.textHint}
            style={styles.input}
          />
        )}
      {ymd ? (
        <Text style={[styles.helper, { color: daysLeft !== null && daysLeft < 30 ? colors.savings : colors.textSecondary }]}>
          {ddmmyyyy}
          {daysLeft !== null ? (
            daysLeft < 0
              ? ` · ⚠ VENCIDO há ${Math.abs(daysLeft)} dia(s)`
              : daysLeft === 0
              ? ` · ⚠ VENCE HOJE`
              : ` · vence em ${daysLeft} dia(s)`
          ) : null}
        </Text>
      ) : field.helper ? (
        <Text style={styles.helper}>{field.helper}</Text>
      ) : null}
    </View>
  );
}

function PhoneField({ field, value, onChange, w }: { field: Field; value: any; onChange: (v: any) => void; w: any }) {
  const masked = maskPhone(String(value ?? ""));
  return (
    <View style={[styles.fieldWrap, { width: w }]}>
      <Text style={styles.label}>{field.label}{field.required ? " *" : ""}</Text>
      <TextInput
        testID={`field-${field.key}`}
        value={masked}
        onChangeText={(t) => onChange(t.replace(/\D/g, ""))}
        placeholder={field.placeholder || "(00) 00000-0000"}
        placeholderTextColor={colors.textHint}
        keyboardType="phone-pad"
        style={styles.input}
        maxLength={15}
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
  draftBanner: { flexDirection: "row", gap: 10, alignItems: "center", padding: spacing.md, backgroundColor: "#FEF7E0", borderRadius: radii.md, borderLeftWidth: 4, borderLeftColor: colors.accent },
  draftBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.savings, backgroundColor: colors.white },
  estoqueInfo: { flexDirection: "row", gap: 10, alignItems: "center", padding: spacing.md, backgroundColor: colors.primaryLight, borderRadius: radii.md, borderLeftWidth: 4, borderLeftColor: colors.primaryDark },
  foot: { flexDirection: "row", gap: spacing.md, justifyContent: "flex-end", padding: spacing.lg, borderTopWidth: 1, borderColor: colors.divider, backgroundColor: colors.bg },
  btn: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 11, borderRadius: radii.pill },
  btnPrimary: { backgroundColor: colors.primary },
  btnGhost: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: colors.divider },
});
