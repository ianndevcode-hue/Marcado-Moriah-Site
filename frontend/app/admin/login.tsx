// Login do painel admin
import React, { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { adminApi, getAdminToken } from "@/src/admin-api";

export default function AdminLogin() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (getAdminToken()) router.replace("/admin/dashboard");
  }, [router]);

  const submit = async () => {
    setErr(null);
    if (!email || !password) return setErr("Informe email e senha.");
    try {
      setBusy(true);
      await adminApi.login(email.trim(), password);
      router.replace("/admin/dashboard");
    } catch (e: any) {
      setErr(e?.message || "Falha no login.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.root, !isDesktop && { flexDirection: "column" }]}>
      {isDesktop ? (
        <View style={styles.bgLeft}>
          <Image
            source={require("../../assets/images/moriah_logo.png")}
            style={{ width: 240, height: 185, resizeMode: "contain" }}
          />
          <Text style={styles.bgTitle}>Painel Administrativo</Text>
          <Text style={styles.bgSub}>Gerencie produtos, estoque, clientes e cotações.</Text>
          <View style={{ gap: 8, marginTop: 24 }}>
            <View style={styles.bgFeature}><Ionicons name="checkmark-circle" size={18} color={colors.white} /><Text style={styles.bgFeatureText}>Integração ao vivo com PDV LEGAL</Text></View>
            <View style={styles.bgFeature}><Ionicons name="checkmark-circle" size={18} color={colors.white} /><Text style={styles.bgFeatureText}>CRUD completo de produtos e clientes</Text></View>
            <View style={styles.bgFeature}><Ionicons name="checkmark-circle" size={18} color={colors.white} /><Text style={styles.bgFeatureText}>Leads do Clube em tempo real</Text></View>
          </View>
        </View>
      ) : (
        // Cabeçalho compacto no mobile (sem painel lateral cheio)
        <View style={styles.mobHeader}>
          <Image
            source={require("../../assets/images/moriah_logo.png")}
            style={{ width: 96, height: 74, resizeMode: "contain" }}
          />
          <Text style={[styles.bgTitle, { fontSize: fontSize.h1, textAlign: "center" }]}>Painel Administrativo</Text>
          <Text style={[styles.bgSub, { textAlign: "center", fontSize: fontSize.small }]}>Gestão completa do mercado.</Text>
        </View>
      )}

      <View style={styles.formSide}>
        <View style={styles.card}>
          <Image
            source={require("../../assets/images/moriah_logo.png")}
            style={{ width: 60, height: 46, resizeMode: "contain", alignSelf: "center" }}
          />
          <Text style={styles.title}>Entrar</Text>
          <Text style={styles.sub}>Acesse com sua conta de administrador</Text>

          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              testID="admin-login-email"
              value={email}
              onChangeText={setEmail}
              placeholder="admin@moriahmercado.com"
              placeholderTextColor={colors.textHint}
              keyboardType="email-address"
              autoCapitalize="none"
              style={styles.input}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Senha</Text>
            <View style={styles.passwordWrap}>
              <TextInput
                testID="admin-login-password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!show}
                placeholder="••••••••"
                placeholderTextColor={colors.textHint}
                style={[styles.input, { flex: 1, borderWidth: 0 }]}
                onSubmitEditing={submit}
              />
              <Pressable onPress={() => setShow((s) => !s)} testID="admin-login-toggle-pw">
                <Ionicons name={show ? "eye-off" : "eye"} size={20} color={colors.textSecondary} style={{ paddingHorizontal: 12 }} />
              </Pressable>
            </View>
          </View>

          {err ? (
            <View style={styles.errBox}>
              <Ionicons name="warning-outline" size={18} color={colors.savings} />
              <Text style={{ color: colors.savings, flex: 1 }}>{err}</Text>
            </View>
          ) : null}

          <Pressable
            testID="admin-login-submit"
            onPress={busy ? undefined : submit}
            style={[styles.btn, busy && { opacity: 0.6 }]}
          >
            <Text style={styles.btnText}>{busy ? "Entrando..." : "Entrar no painel"}</Text>
          </Pressable>

          <Pressable testID="admin-back-site" onPress={() => router.push("/site")}>
            <Text style={styles.link}>← Voltar ao site</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: "row", backgroundColor: colors.bg },
  bgLeft: {
    flex: 1,
    backgroundColor: colors.primary,
    padding: 64,
    justifyContent: "center",
    gap: 16,
    display: "flex" as any,
  },
  mobHeader: { backgroundColor: colors.primary, padding: spacing.lg, paddingTop: 32, alignItems: "center", gap: 8 },
  bgTitle: { fontSize: 32, fontWeight: "900", color: colors.white },
  bgSub: { color: colors.white, opacity: 0.9, fontSize: fontSize.title },
  bgFeature: { flexDirection: "row", gap: 8, alignItems: "center" },
  bgFeatureText: { color: colors.white, fontSize: fontSize.body },
  formSide: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg },
  card: { backgroundColor: colors.white, padding: 32, borderRadius: radii.lg, gap: 12, width: "100%", maxWidth: 420, ...shadow.card },
  title: { fontSize: fontSize.h1, fontWeight: "900", color: colors.textPrimary, textAlign: "center", marginTop: 8 },
  sub: { color: colors.textSecondary, textAlign: "center", marginBottom: 8 },
  label: { color: colors.textSecondary, fontWeight: "600", fontSize: fontSize.small },
  input: { backgroundColor: colors.white, borderRadius: radii.md, borderWidth: 1, borderColor: colors.divider, paddingHorizontal: spacing.md, paddingVertical: 12, fontSize: fontSize.body, color: colors.textPrimary },
  passwordWrap: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: colors.divider, borderRadius: radii.md, backgroundColor: colors.white },
  btn: { backgroundColor: colors.primary, padding: 14, borderRadius: radii.md, alignItems: "center", marginTop: 6 },
  btnText: { color: colors.white, fontWeight: "800", fontSize: fontSize.body },
  errBox: { flexDirection: "row", gap: 8, backgroundColor: "#FEF2F2", padding: spacing.md, borderRadius: radii.md, alignItems: "center" },
  link: { color: colors.primary, textAlign: "center", fontWeight: "600", marginTop: 4 },
});
