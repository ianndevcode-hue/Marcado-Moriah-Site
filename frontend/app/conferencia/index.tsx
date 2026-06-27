// Mobile: tela de Conferência Cega para funcionários
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { employeeApi, loadEmployeeToken, Recebimento } from "@/src/employee-api";
import { formatBRL } from "@/src/api";

export default function ConferenciaIndex() {
  const router = useRouter();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [items, setItems] = useState<Recebimento[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [me, setMe] = useState<{ email: string } | null>(null);

  const fetchList = useCallback(async () => {
    try {
      setErr(null);
      const r = await employeeApi.listRecebimentos();
      setItems(r.data || []);
    } catch (e: any) {
      setErr(e?.message || "Falha ao carregar recebimentos.");
      if ((e?.message || "").includes("Sess\u00e3o expirada") || (e?.message || "").includes("401")) {
        setAuthed(false);
        setMe(null);
      }
    }
  }, []);

  const refreshSession = useCallback(async () => {
    const t = await loadEmployeeToken();
    if (!t) {
      setAuthed(false);
      return;
    }
    try {
      const m = await employeeApi.me();
      setMe({ email: m.email });
      setAuthed(true);
      await fetchList();
    } catch {
      setAuthed(false);
      setMe(null);
    }
  }, [fetchList]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  useFocusEffect(
    useCallback(() => {
      if (authed) fetchList();
    }, [authed, fetchList]),
  );

  const onLogin = async () => {
    if (!email.trim() || !password) {
      setErr("Informe email e senha.");
      return;
    }
    setLoading(true);
    setErr(null);
    try {
      const r = await employeeApi.login(email.trim().toLowerCase(), password);
      setMe({ email: r.email });
      setAuthed(true);
      setPassword("");
      await fetchList();
    } catch (e: any) {
      setErr(e?.message || "Falha no login.");
    } finally {
      setLoading(false);
    }
  };

  const onLogout = async () => {
    await employeeApi.logout();
    setAuthed(false);
    setMe(null);
    setItems([]);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchList();
    setRefreshing(false);
  };

  if (authed === null) {
    return (
      <SafeAreaView style={styles.safe}>
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 80 }} />
      </SafeAreaView>
    );
  }

  if (!authed) {
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <Stack.Screen options={{ title: "Acesso Funcionário" }} />
        <View style={styles.loginCard}>
          <View style={styles.lockIcon}>
            <Ionicons name="shield-checkmark" size={28} color={colors.white} />
          </View>
          <Text style={styles.loginTitle}>Acesso restrito</Text>
          <Text style={styles.loginSub}>
            Use suas credenciais de funcionário para acessar a conferência cega de recebimento.
          </Text>

          <Text style={styles.label}>Email</Text>
          <TextInput
            testID="emp-login-email"
            value={email}
            onChangeText={setEmail}
            placeholder="funcionario@moriahmercado.com"
            placeholderTextColor={colors.textHint}
            autoCapitalize="none"
            keyboardType="email-address"
            style={styles.input}
          />

          <Text style={styles.label}>Senha</Text>
          <TextInput
            testID="emp-login-pwd"
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            placeholderTextColor={colors.textHint}
            secureTextEntry
            style={styles.input}
          />

          {err && (
            <View style={styles.errBox}>
              <Ionicons name="warning-outline" size={16} color={colors.savings} />
              <Text style={{ color: colors.savings, flex: 1, fontSize: fontSize.small }}>{err}</Text>
            </View>
          )}

          <Pressable
            testID="emp-login-btn"
            onPress={loading ? undefined : onLogin}
            style={[styles.btn, loading && { opacity: 0.5 }]}
          >
            <Ionicons name="log-in-outline" size={18} color={colors.white} />
            <Text style={styles.btnText}>{loading ? "Entrando..." : "Entrar"}</Text>
          </Pressable>

          <Pressable onPress={() => router.back()} style={{ marginTop: 8 }}>
            <Text style={{ color: colors.textSecondary, textAlign: "center" }}>Voltar</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Bem-vindo</Text>
          <Text style={styles.headerSub}>{me?.email}</Text>
        </View>
        <Pressable testID="emp-logout" onPress={onLogout} style={styles.logoutBtn}>
          <Ionicons name="log-out-outline" size={16} color={colors.savings} />
          <Text style={{ color: colors.savings, fontWeight: "700", fontSize: 12 }}>Sair</Text>
        </Pressable>
      </View>

      {err ? (
        <View style={[styles.errBox, { marginHorizontal: spacing.lg, marginTop: spacing.md }]}>
          <Ionicons name="warning-outline" size={16} color={colors.savings} />
          <Text style={{ color: colors.savings, flex: 1, fontSize: fontSize.small }}>{err}</Text>
        </View>
      ) : null}

      {items.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="file-tray-outline" size={48} color={colors.textHint} />
          <Text style={styles.emptyTitle}>Nenhum recebimento pendente</Text>
          <Text style={styles.emptySub}>
            Os recebimentos enviados pelo administrador via XML NF-e aparecerão aqui para conferência.
          </Text>
          <Pressable onPress={onRefresh} style={styles.refreshBtn}>
            <Ionicons name="refresh" size={16} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: "700" }}>Atualizar</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(it) => it.id}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          renderItem={({ item }) => (
            <Pressable
              testID={`emp-recv-${item.id}`}
              onPress={() => router.push(`/conferencia/${item.id}`)}
              style={[styles.recvCard, item.status === "conferido" && { opacity: 0.7 }]}
            >
              <View style={[styles.statusDot, statusColor(item.status)]} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.recvTitle} numberOfLines={1}>NF-e {item.numero || "—"} · {item.nome_emit || "Fornecedor"}</Text>
                <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                  <Text style={styles.recvMeta}>{item.itens?.length || 0} itens</Text>
                  {item.valor_total ? <Text style={styles.recvMeta}>· {formatBRL(item.valor_total)}</Text> : null}
                  <Text style={[styles.recvMeta, { color: statusTextColor(item.status), fontWeight: "700" }]}>
                    · {statusLabel(item.status)}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textHint} />
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

function statusLabel(s: string) {
  if (s === "conferido") return "Concluída";
  if (s === "decisoes_aplicadas") return "Pronto p/ conferir";
  return "Aguardando conferência";
}
function statusColor(s: string) {
  if (s === "conferido") return { backgroundColor: colors.success };
  if (s === "decisoes_aplicadas") return { backgroundColor: colors.primary };
  return { backgroundColor: colors.accent };
}
function statusTextColor(s: string) {
  if (s === "conferido") return colors.success;
  if (s === "decisoes_aplicadas") return colors.primaryDark;
  return colors.accent;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    backgroundColor: colors.white,
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: 1,
    borderColor: colors.divider,
  },
  headerTitle: { fontSize: fontSize.title, fontWeight: "800", color: colors.textPrimary },
  headerSub: { fontSize: fontSize.small, color: colors.textSecondary },
  logoutBtn: { flexDirection: "row", gap: 4, alignItems: "center", paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.savings },

  loginCard: { backgroundColor: colors.white, margin: spacing.lg, padding: spacing.lg, borderRadius: radii.md, gap: spacing.sm, ...shadow.card },
  lockIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  loginTitle: { fontSize: fontSize.heading, fontWeight: "800", color: colors.textPrimary, textAlign: "center" },
  loginSub: { color: colors.textSecondary, textAlign: "center", marginBottom: spacing.md, lineHeight: 20 },
  label: { color: colors.textSecondary, fontWeight: "600", fontSize: fontSize.small, marginTop: 6 },
  input: { backgroundColor: colors.white, borderRadius: radii.md, borderWidth: 1, borderColor: colors.divider, paddingHorizontal: 12, paddingVertical: 12, fontSize: fontSize.body, color: colors.textPrimary },
  errBox: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: "#FEF2F2", padding: spacing.sm, borderRadius: radii.md },
  btn: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, paddingVertical: 14, borderRadius: radii.md, marginTop: spacing.md },
  btnText: { color: colors.white, fontWeight: "800", fontSize: fontSize.body },

  empty: { flex: 1, justifyContent: "center", alignItems: "center", padding: spacing.xl, gap: 8 },
  emptyTitle: { fontSize: fontSize.title, fontWeight: "800", color: colors.textPrimary, marginTop: 12 },
  emptySub: { color: colors.textSecondary, textAlign: "center", maxWidth: 320, lineHeight: 20 },
  refreshBtn: { flexDirection: "row", gap: 6, alignItems: "center", paddingHorizontal: 16, paddingVertical: 10, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.primary, marginTop: spacing.md },

  recvCard: { backgroundColor: colors.white, padding: spacing.md, borderRadius: radii.md, flexDirection: "row", alignItems: "center", gap: 12, ...shadow.card },
  recvTitle: { fontSize: fontSize.body, fontWeight: "700", color: colors.textPrimary },
  recvMeta: { fontSize: 12, color: colors.textSecondary },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
});
