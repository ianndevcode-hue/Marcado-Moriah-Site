// Shell do painel admin com sidebar — usado em todas as telas /admin/*
import React, { ReactNode, useEffect, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Redirect, useRouter, useSegments } from "expo-router";
import { colors, fontSize, radii, spacing } from "@/src/theme";
import { adminApi, getAdminToken, setAdminToken } from "@/src/admin-api";

type NavKey =
  | "dashboard"
  | "produtos"
  | "grupos"
  | "classes"
  | "clientes"
  | "fornecedores"
  | "tabela_preco"
  | "estoque"
  | "filiais"
  | "leads"
  | "settings";

const NAV: Array<{ key: NavKey; label: string; icon: any; path: string }> = [
  { key: "dashboard", label: "Dashboard", icon: "stats-chart-outline", path: "/admin/dashboard" },
  { key: "produtos", label: "Produtos", icon: "pricetag-outline", path: "/admin/produtos" },
  { key: "grupos", label: "Grupos", icon: "albums-outline", path: "/admin/grupos" },
  { key: "classes", label: "Classes", icon: "layers-outline", path: "/admin/classes" },
  { key: "tabela_preco", label: "Tabela de Preço", icon: "cash-outline", path: "/admin/tabela_preco" },
  { key: "estoque", label: "Estoque", icon: "cube-outline", path: "/admin/estoque" },
  { key: "recebimento", label: "Recebimento NF-e", icon: "document-text-outline", path: "/admin/recebimento" },
  { key: "cotacoes", label: "Cotações", icon: "calculator-outline", path: "/admin/cotacoes" },
  { key: "fornecedores", label: "Fornecedores", icon: "business-outline", path: "/admin/fornecedores" },
  { key: "clientes", label: "Clientes", icon: "people-outline", path: "/admin/clientes" },
  { key: "impressoras", label: "Impressoras / KDS", icon: "print-outline", path: "/admin/impressoras" } as any,
  { key: "filiais", label: "Filiais", icon: "storefront-outline", path: "/admin/filiais" },
  { key: "leads", label: "Leads do Site", icon: "mail-outline", path: "/admin/leads" },
  { key: "settings", label: "Configurações", icon: "settings-outline", path: "/admin/settings" },
];

export function AdminShell({ children, title }: { children: ReactNode; title: string }) {
  const router = useRouter();
  const segments = useSegments();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const [user, setUser] = useState<{ email: string } | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const hasToken = !!getAdminToken();

  useEffect(() => {
    if (!hasToken) return;
    adminApi
      .me()
      .then((u) => {
        setUser({ email: u.email });
        setAuthReady(true);
      })
      .catch(() => {
        setAdminToken(null);
        setAuthReady(true);
      });
  }, [hasToken]);

  // Não bate em router.replace dentro de useEffect — usa Redirect em renderização
  if (!hasToken) {
    return <Redirect href="/admin/login" />;
  }

  const currentPath = "/" + segments.join("/");
  const logout = () => {
    setAdminToken(null);
    router.replace("/admin/login");
  };

  return (
    <View style={styles.root}>
      {/* Sidebar */}
      <View style={[styles.sidebar, !isDesktop && styles.sidebarMobile]}>
        <View style={styles.sidebarHead}>
          <Image
            source={require("../assets/images/moriah_logo.png")}
            style={{ width: 36, height: 28 }}
            resizeMode="contain"
          />
          <View>
            <Text style={styles.sidebarBrand}>Moriah ADM</Text>
            <Text style={styles.sidebarSub}>Painel Administrativo</Text>
          </View>
        </View>

        {isDesktop && (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 12, gap: 4 }}>
            {NAV.map((item) => {
              const active = currentPath.includes(`/admin/${item.key}`) || (item.key === "dashboard" && currentPath.endsWith("/admin/dashboard"));
              return (
                <Pressable
                  key={item.key}
                  testID={`admin-nav-${item.key}`}
                  onPress={() => router.push(item.path as any)}
                  style={[styles.navItem, active && styles.navItemActive]}
                >
                  <Ionicons
                    name={item.icon}
                    size={18}
                    color={active ? colors.white : colors.textSecondary}
                  />
                  <Text style={[styles.navLabel, active && { color: colors.white, fontWeight: "700" }]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <View style={styles.sidebarFoot}>
          {user && (
            <View style={styles.userBox}>
              <View style={styles.userAvatar}>
                <Text style={styles.userAvatarText}>
                  {user.email.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.userEmail}>{user.email}</Text>
                <Text style={styles.userRole}>Admin</Text>
              </View>
              <Pressable testID="admin-logout" onPress={logout}>
                <Ionicons name="log-out-outline" size={20} color={colors.savings} />
              </Pressable>
            </View>
          )}
        </View>
      </View>

      {/* Main */}
      <View style={styles.main}>
        <View style={styles.topbar}>
          <Text style={styles.pageTitle}>{title}</Text>
          {!isDesktop && (
            <Pressable
              testID="admin-nav-back"
              onPress={() => router.push("/admin/dashboard")}
              style={styles.topbarBtn}
            >
              <Ionicons name="grid-outline" size={18} color={colors.primary} />
              <Text style={{ color: colors.primary, fontWeight: "700" }}>Menu</Text>
            </Pressable>
          )}
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 80 }}>
          {children}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, flexDirection: "row" },
  sidebar: {
    width: 260,
    backgroundColor: colors.white,
    borderRightWidth: 1,
    borderColor: colors.divider,
    flexDirection: "column",
  },
  sidebarMobile: { width: 72 },
  sidebarHead: {
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
    borderColor: colors.divider,
  },
  sidebarBrand: { fontSize: fontSize.title, fontWeight: "900", color: colors.primaryDark },
  sidebarSub: { fontSize: 10, color: colors.textSecondary },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.md,
  },
  navItemActive: { backgroundColor: colors.primary },
  navLabel: { fontSize: fontSize.body, color: colors.textPrimary, fontWeight: "500" },
  sidebarFoot: { padding: 12, borderTopWidth: 1, borderColor: colors.divider },
  userBox: { flexDirection: "row", alignItems: "center", gap: 10, padding: 8, borderRadius: radii.md, backgroundColor: colors.bg },
  userAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  userAvatarText: { color: colors.white, fontWeight: "800" },
  userEmail: { fontSize: 12, color: colors.textPrimary, fontWeight: "600" },
  userRole: { fontSize: 10, color: colors.textSecondary },

  main: { flex: 1 },
  topbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing.lg,
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderColor: colors.divider,
  },
  pageTitle: { fontSize: fontSize.h1, fontWeight: "900", color: colors.textPrimary },
  topbarBtn: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
});

export const ADMIN_NAV = NAV;
