// Componente genérico para listar entidades do PDV LEGAL com colunas configuráveis
import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { adminApi } from "@/src/admin-api";

export type Column<T = any> = {
  key: string;
  label: string;
  width?: number | string;
  render?: (row: T) => any;
};

type EntityListProps = {
  entity: string;
  columns: Column[];
  searchKeys?: string[];
  emptyMessage?: string;
};

export function EntityList({ entity, columns, searchKeys = [], emptyMessage }: EntityListProps) {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;
  const [data, setData] = useState<any[]>([]);
  const [meta, setMeta] = useState<{ total_records?: number; current_page?: number; total_pages?: number }>({});
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");

  const load = async (pg: number = 1) => {
    setLoading(true);
    setErr(null);
    try {
      const r = await adminApi.list(entity, pg, 50);
      const items = r?.data || (Array.isArray(r) ? r : []);
      setData(items);
      setMeta({
        total_records: r?.total_records,
        current_page: r?.current_page || pg,
        total_pages: r?.total_pages,
      });
      setPage(pg);
    } catch (e: any) {
      setErr(e?.message || "Falha ao carregar.");
      setData([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(1); /* eslint-disable-next-line */ }, [entity]);

  const filtered = search
    ? data.filter((row) =>
        searchKeys.some((k) =>
          String(row[k] || "").toLowerCase().includes(search.toLowerCase()),
        ),
      )
    : data;

  return (
    <View>
      <View style={styles.toolbar}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color={colors.textHint} />
          <TextInput
            testID="entity-search"
            value={search}
            onChangeText={setSearch}
            placeholder={`Buscar em ${entity}...`}
            placeholderTextColor={colors.textHint}
            style={styles.searchInput}
          />
        </View>
        <Pressable testID="entity-reload" onPress={() => load(page)} style={styles.toolBtn}>
          <Ionicons name="reload" size={16} color={colors.primary} />
          <Text style={styles.toolBtnText}>Atualizar</Text>
        </Pressable>
      </View>

      {err ? (
        <View style={[styles.notice, { backgroundColor: "#FEF2F2" }]}>
          <Ionicons name="warning-outline" size={18} color={colors.savings} />
          <Text style={{ color: colors.savings, flex: 1 }}>{err}</Text>
        </View>
      ) : null}

      <View style={styles.card}>
        {/* Header */}
        {isDesktop && (
          <View style={[styles.row, styles.headerRow]}>
            {columns.map((c) => (
              <Text key={c.key} style={[styles.cellHeader, c.width ? { width: c.width as any, flex: undefined } : null]}>
                {c.label}
              </Text>
            ))}
          </View>
        )}

        <ScrollView style={{ maxHeight: 600 }}>
          {loading ? (
            <View style={styles.center}>
              <Ionicons name="hourglass-outline" size={32} color={colors.textHint} />
              <Text style={{ color: colors.textHint, marginTop: 8 }}>Carregando...</Text>
            </View>
          ) : filtered.length === 0 ? (
            <View style={styles.center}>
              <Ionicons name="folder-open-outline" size={32} color={colors.textHint} />
              <Text style={{ color: colors.textHint, marginTop: 8 }}>
                {search ? "Nenhum resultado." : emptyMessage || "Sem registros."}
              </Text>
            </View>
          ) : (
            filtered.map((row, idx) => (
              <View key={String(row.id || row.codigo || idx)} style={[styles.row, idx % 2 === 1 && { backgroundColor: colors.bg }]}>
                {columns.map((c) => (
                  <View
                    key={c.key}
                    style={[
                      styles.cellWrap,
                      c.width ? { width: c.width as any, flex: undefined } : null,
                    ]}
                  >
                    {c.render ? (
                      c.render(row)
                    ) : (
                      <Text style={styles.cellText} numberOfLines={2}>
                        {row[c.key] === undefined || row[c.key] === null ? "—" : String(row[c.key])}
                      </Text>
                    )}
                  </View>
                ))}
              </View>
            ))
          )}
        </ScrollView>

        {/* Paginação */}
        <View style={styles.pager}>
          <Text style={styles.pagerInfo}>
            {meta.total_records ? `${data.length} de ${meta.total_records}` : `${data.length} itens`}
            {meta.total_pages && meta.total_pages > 1 ? `  ·  Pág. ${meta.current_page}/${meta.total_pages}` : ""}
          </Text>
          {meta.total_pages && meta.total_pages > 1 ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                testID="entity-prev"
                disabled={page <= 1}
                onPress={() => load(page - 1)}
                style={[styles.pagerBtn, page <= 1 && { opacity: 0.4 }]}
              >
                <Ionicons name="chevron-back" size={16} color={colors.textPrimary} />
              </Pressable>
              <Pressable
                testID="entity-next"
                disabled={meta.total_pages ? page >= meta.total_pages : true}
                onPress={() => load(page + 1)}
                style={[styles.pagerBtn, meta.total_pages && page >= meta.total_pages && { opacity: 0.4 }]}
              >
                <Ionicons name="chevron-forward" size={16} color={colors.textPrimary} />
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: "row", gap: 12, marginBottom: spacing.md, alignItems: "center" },
  searchBox: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.white, borderRadius: radii.pill, paddingHorizontal: spacing.md, height: 40, borderWidth: 1, borderColor: colors.divider },
  searchInput: { flex: 1, fontSize: fontSize.body, color: colors.textPrimary, outlineWidth: 0 } as any,
  toolBtn: { flexDirection: "row", gap: 6, alignItems: "center", paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.primary },
  toolBtnText: { color: colors.primary, fontWeight: "700" },
  notice: { flexDirection: "row", gap: 8, alignItems: "center", padding: spacing.md, borderRadius: radii.md, marginBottom: spacing.md },
  card: { backgroundColor: colors.white, borderRadius: radii.md, overflow: "hidden", ...shadow.card },
  row: { flexDirection: "row", paddingHorizontal: spacing.md, paddingVertical: spacing.md, borderBottomWidth: 1, borderColor: colors.divider, alignItems: "center", gap: 12 },
  headerRow: { backgroundColor: "#F1F5F9", borderBottomWidth: 2 },
  cellHeader: { fontWeight: "800", color: colors.textSecondary, fontSize: 12, textTransform: "uppercase", flex: 1 },
  cellWrap: { flex: 1 },
  cellText: { color: colors.textPrimary, fontSize: fontSize.small },
  center: { alignItems: "center", padding: 48 },
  pager: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: spacing.md, borderTopWidth: 1, borderColor: colors.divider, backgroundColor: colors.bg },
  pagerInfo: { color: colors.textSecondary, fontSize: fontSize.small },
  pagerBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.white, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.divider },
});
