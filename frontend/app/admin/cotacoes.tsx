// Cotações multifornecedor
import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { AdminShell } from "@/src/admin-shell";
import { adminApi } from "@/src/admin-api";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { formatBRL } from "@/src/api";

type Mode = "list" | "create";

export default function AdminCotacoes() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("list");
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_URL?.replace(/\/$/, "")}/api/admin/cotacoes`, {
        headers: { Authorization: `Bearer ${(typeof localStorage !== "undefined" && localStorage.getItem("moriah.admin.token")) || ""}` },
      });
      const j = await r.json();
      setList(j.data || []);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  return (
    <AdminShell title={mode === "create" ? "Nova Cotação" : "Cotações"}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: spacing.md }}>
        <Text style={{ color: colors.textSecondary }}>Crie cotações e envie links únicos para cada fornecedor.</Text>
        {mode === "list" ? (
          <Pressable testID="cotacao-new" onPress={() => setMode("create")} style={styles.btnPrimary}>
            <Ionicons name="add-circle" size={16} color={colors.white} />
            <Text style={styles.btnPrimaryText}>Nova cotação</Text>
          </Pressable>
        ) : (
          <Pressable testID="cotacao-back-list" onPress={() => setMode("list")} style={styles.btnOutline}>
            <Text style={styles.btnOutlineText}>← Voltar</Text>
          </Pressable>
        )}
      </View>

      {mode === "list" && (
        <View style={styles.card}>
          {loading ? (
            <Text style={{ padding: 32, textAlign: "center", color: colors.textHint }}>Carregando...</Text>
          ) : list.length === 0 ? (
            <View style={{ padding: 48, alignItems: "center" }}>
              <Ionicons name="calculator-outline" size={48} color={colors.textHint} />
              <Text style={{ color: colors.textHint, marginTop: 12, textAlign: "center" }}>
                Sem cotações ainda. Crie a primeira!
              </Text>
            </View>
          ) : (
            list.map((c, idx) => (
              <Pressable
                key={c.id}
                testID={`cotacao-card-${c.id}`}
                onPress={() => router.push(`/admin/cotacao/${c.id}` as any)}
                style={[styles.cotRow, idx % 2 === 1 && { backgroundColor: colors.bg }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.cotTitle}>{c.title}</Text>
                  <Text style={styles.cotMeta}>
                    {c.items?.length || 0} itens · {c.suppliers?.length || 0} fornecedores ·{" "}
                    {c.suppliers?.filter((s: any) => s.submitted_at).length || 0} já responderam
                  </Text>
                </View>
                <View style={[styles.statusPill, c.status === "aberta" ? { backgroundColor: colors.primaryLight } : {}]}>
                  <Text style={{ color: colors.primaryDark, fontWeight: "700", fontSize: 11 }}>{c.status?.toUpperCase()}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textHint} />
              </Pressable>
            ))
          )}
        </View>
      )}

      {mode === "create" && <CotacaoCreate onCreated={() => { setMode("list"); load(); }} />}
    </AdminShell>
  );
}

function CotacaoCreate({ onCreated }: { onCreated: () => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [deadline, setDeadline] = useState("");
  const [items, setItems] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [pdvSuppliers, setPdvSuppliers] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [showItemPicker, setShowItemPicker] = useState(false);
  const [showSupplierPicker, setShowSupplierPicker] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [p, s] = await Promise.all([
          adminApi.list("produtos", 1, 200),
          adminApi.list("fornecedores", 1, 100),
        ]);
        setProducts(p?.data || []);
        setPdvSuppliers(s?.data || []);
      } catch {}
    })();
  }, []);

  const addProduct = (prod: any) => {
    if (items.find((i) => i.pdv_product_id === String(prod.codigo))) return;
    setItems((arr) => [...arr, {
      pdv_product_id: String(prod.codigo),
      name: prod.descricaoCupom || prod.descricaoDetalhada,
      quantidade: 1,
      unidade: prod.unidade || "un",
    }]);
  };

  const addSupplier = (s: any) => {
    if (suppliers.find((x) => x.name === s.razaoSocial)) return;
    setSuppliers((arr) => [...arr, { id: String(s.codigo), name: s.razaoSocial || s.nomeFantasia }]);
  };

  const submit = async () => {
    setErr(null);
    if (!title.trim()) return setErr("Informe um título.");
    if (items.length === 0) return setErr("Adicione pelo menos 1 produto.");
    if (suppliers.length === 0) return setErr("Adicione pelo menos 1 fornecedor.");
    setBusy(true);
    try {
      await fetch(`${process.env.EXPO_PUBLIC_BACKEND_URL?.replace(/\/$/, "")}/api/admin/cotacoes`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${(typeof localStorage !== "undefined" && localStorage.getItem("moriah.admin.token")) || ""}`,
        },
        body: JSON.stringify({
          title,
          description,
          deadline,
          items,
          supplier_ids: suppliers.map((s) => s.id),
          supplier_names: suppliers.map((s) => s.name),
        }),
      });
      onCreated();
    } catch (e: any) {
      setErr(e?.message || "Falha");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Informações</Text>
        <TextInput testID="cot-title" value={title} onChangeText={setTitle} placeholder="Ex: Cotação Junho - Bebidas" placeholderTextColor={colors.textHint} style={styles.input} />
        <TextInput testID="cot-desc" value={description} onChangeText={setDescription} placeholder="Observações (opcional)" placeholderTextColor={colors.textHint} style={styles.input} />
        <TextInput testID="cot-deadline" value={deadline} onChangeText={setDeadline} placeholder="Prazo (ex: até 30/06)" placeholderTextColor={colors.textHint} style={styles.input} />
      </View>

      <View style={styles.card}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={styles.cardTitle}>Produtos ({items.length})</Text>
          <Pressable testID="cot-add-item" onPress={() => setShowItemPicker(true)} style={styles.btnOutline}>
            <Ionicons name="add" size={16} color={colors.primary} />
            <Text style={styles.btnOutlineText}>Adicionar</Text>
          </Pressable>
        </View>
        {items.length === 0 ? (
          <Text style={{ color: colors.textHint }}>Nenhum produto selecionado.</Text>
        ) : items.map((it, idx) => (
          <View key={it.pdv_product_id} style={styles.itemRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemName}>{it.name}</Text>
              <Text style={styles.itemMeta}>Cód PDV: {it.pdv_product_id}</Text>
            </View>
            <TextInput
              testID={`cot-qty-${idx}`}
              value={String(it.quantidade)}
              onChangeText={(v) => setItems((arr) => arr.map((x, i) => (i === idx ? { ...x, quantidade: parseInt(v) || 1 } : x)))}
              keyboardType="numeric"
              style={styles.qtyInput}
            />
            <Text style={styles.unitText}>{it.unidade}</Text>
            <Pressable onPress={() => setItems((arr) => arr.filter((_, i) => i !== idx))}>
              <Ionicons name="trash-outline" size={18} color={colors.savings} />
            </Pressable>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={styles.cardTitle}>Fornecedores convidados ({suppliers.length})</Text>
          <Pressable testID="cot-add-supplier" onPress={() => setShowSupplierPicker(true)} style={styles.btnOutline}>
            <Ionicons name="add" size={16} color={colors.primary} />
            <Text style={styles.btnOutlineText}>Convidar</Text>
          </Pressable>
        </View>
        {suppliers.length === 0 ? (
          <Text style={{ color: colors.textHint }}>Nenhum fornecedor convidado.</Text>
        ) : suppliers.map((s, idx) => (
          <View key={s.id || idx} style={styles.itemRow}>
            <Ionicons name="business-outline" size={18} color={colors.primaryDark} />
            <Text style={{ flex: 1, fontWeight: "600", color: colors.textPrimary }}>{s.name}</Text>
            <Pressable onPress={() => setSuppliers((arr) => arr.filter((_, i) => i !== idx))}>
              <Ionicons name="trash-outline" size={18} color={colors.savings} />
            </Pressable>
          </View>
        ))}
      </View>

      {err && (
        <View style={styles.errBox}>
          <Ionicons name="warning-outline" size={18} color={colors.savings} />
          <Text style={{ color: colors.savings, flex: 1 }}>{err}</Text>
        </View>
      )}

      <Pressable testID="cot-submit" onPress={busy ? undefined : submit} style={[styles.btnPrimary, busy && { opacity: 0.5 }]}>
        <Ionicons name="paper-plane" size={16} color={colors.white} />
        <Text style={styles.btnPrimaryText}>{busy ? "Criando..." : "Criar cotação e gerar links"}</Text>
      </Pressable>

      {showItemPicker && (
        <Picker
          title="Selecione produtos"
          data={products}
          renderItem={(p) => `${p.codigo} · ${p.descricaoCupom || p.descricaoDetalhada}`}
          onSelect={addProduct}
          onClose={() => setShowItemPicker(false)}
        />
      )}
      {showSupplierPicker && (
        <Picker
          title="Selecione fornecedores"
          data={pdvSuppliers}
          renderItem={(s) => `${s.codigo} · ${s.razaoSocial || s.nomeFantasia}`}
          onSelect={addSupplier}
          onClose={() => setShowSupplierPicker(false)}
        />
      )}
    </View>
  );
}

function Picker({ title, data, renderItem, onSelect, onClose }: { title: string; data: any[]; renderItem: (i: any) => string; onSelect: (i: any) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const filtered = q ? data.filter((i) => renderItem(i).toLowerCase().includes(q.toLowerCase())) : data;
  return (
    <View style={styles.pickerOverlay}>
      <View style={styles.pickerCard}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={styles.cardTitle}>{title}</Text>
          <Pressable onPress={onClose}><Ionicons name="close" size={24} color={colors.textSecondary} /></Pressable>
        </View>
        <TextInput
          testID="picker-search"
          value={q}
          onChangeText={setQ}
          placeholder="Filtrar..."
          placeholderTextColor={colors.textHint}
          style={styles.input}
        />
        <ScrollView style={{ maxHeight: 400 }}>
          {filtered.map((item, idx) => (
            <Pressable
              key={String(item.codigo || idx)}
              testID={`picker-item-${idx}`}
              onPress={() => { onSelect(item); }}
              style={({ pressed }) => [styles.pickerItem, pressed && { backgroundColor: colors.primaryLight }]}
            >
              <Text style={{ color: colors.textPrimary }}>{renderItem(item)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  btnPrimary: { flexDirection: "row", gap: 6, alignItems: "center", backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.pill },
  btnPrimaryText: { color: colors.white, fontWeight: "700" },
  btnOutline: { flexDirection: "row", gap: 4, alignItems: "center", paddingHorizontal: 12, paddingVertical: 6, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.primary },
  btnOutlineText: { color: colors.primary, fontWeight: "700" },
  card: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: radii.md, gap: 10, ...shadow.card },
  cardTitle: { fontSize: fontSize.title, fontWeight: "800", color: colors.textPrimary },
  cotRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: spacing.md, borderBottomWidth: 1, borderColor: colors.divider },
  cotTitle: { fontWeight: "700", color: colors.textPrimary, fontSize: fontSize.body },
  cotMeta: { color: colors.textSecondary, fontSize: 12 },
  statusPill: { backgroundColor: colors.divider, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radii.pill },
  input: { backgroundColor: colors.white, borderRadius: radii.md, borderWidth: 1, borderColor: colors.divider, paddingHorizontal: 12, paddingVertical: 10, color: colors.textPrimary },
  itemRow: { flexDirection: "row", paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.divider, gap: 10, alignItems: "center" },
  itemName: { fontWeight: "600", color: colors.textPrimary },
  itemMeta: { color: colors.textSecondary, fontSize: 11 },
  qtyInput: { width: 60, borderWidth: 1, borderColor: colors.divider, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, textAlign: "center" },
  unitText: { width: 40, color: colors.textSecondary },
  errBox: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: "#FEF2F2", padding: spacing.md, borderRadius: radii.md },
  pickerOverlay: { position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", zIndex: 100 } as any,
  pickerCard: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: radii.lg, width: 600, maxWidth: "95%" as any, gap: 8, ...shadow.floating },
  pickerItem: { padding: spacing.md, borderRadius: radii.sm, borderBottomWidth: 1, borderColor: colors.divider },
});
