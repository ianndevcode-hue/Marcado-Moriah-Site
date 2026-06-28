// Shell do painel admin com sidebar (desktop) / drawer (mobile) — usado em todas as telas /admin/*
import React, { ReactNode, useEffect, useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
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
  const isTablet = width >= 768 && width < 1024;
  const [user, setUser] = useState<{ email: string } | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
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

  const navigateTo = (path: string) => {
    setDrawerOpen(false);
    router.push(path as any);
  };

  const NavList = ({ compact = false }: { compact?: boolean }) => (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 12, gap: 4 }}>
      {NAV.map((item) => {
        const active = currentPath.includes(`/admin/${item.key}`) || (item.key === "dashboard" && currentPath.endsWith("/admin/dashboard"));
        return (
          <Pressable
            key={item.key}
            testID={`admin-nav-${item.key}`}
            onPress={() => navigateTo(item.path)}
            style={[styles.navItem, active && styles.navItemActive, compact && styles.navItemCompact]}
          >
            <Ionicons
              name={item.icon}
              size={18}
              color={active ? colors.white : colors.textSecondary}
            />
            {!compact && (
              <Text style={[styles.navLabel, active && { color: colors.white, fontWeight: "700" }]}>
                {item.label}
              </Text>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );

  const UserFoot = ({ compact = false }: { compact?: boolean }) => user ? (
    <View style={[styles.userBox, compact && { paddingHorizontal: 4, justifyContent: "center" }]}>
      <View style={styles.userAvatar}>
        <Text style={styles.userAvatarText}>{user.email.charAt(0).toUpperCase()}</Text>
      </View>
      {!compact && (
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={styles.userEmail}>{user.email}</Text>
          <Text style={styles.userRole}>Admin</Text>
        </View>
      )}
      <Pressable testID="admin-logout" onPress={logout} hitSlop={8}>
        <Ionicons name="log-out-outline" size={20} color={colors.savings} />
      </Pressable>
    </View>
  ) : null;

  return (
    <View style={styles.root}>
      {/* Sidebar Desktop */}
      {isDesktop && (
        <View style={styles.sidebar}>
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
          <NavList />
          <View style={styles.sidebarFoot}><UserFoot /></View>
        </View>
      )}

      {/* Sidebar Tablet (rail estreita) */}
      {isTablet && (
        <View style={[styles.sidebar, { width: 72 }]}>
          <View style={[styles.sidebarHead, { padding: 12, justifyContent: "center" }]}>
            <Image
              source={require("../assets/images/moriah_logo.png")}
              style={{ width: 32, height: 26 }}
              resizeMode="contain"
            />
          </View>
          <NavList compact />
          <View style={styles.sidebarFoot}><UserFoot compact /></View>
        </View>
      )}

      {/* Drawer Mobile */}
      {!isDesktop && !isTablet && (
        <Modal visible={drawerOpen} transparent animationType="fade" onRequestClose={() => setDrawerOpen(false)}>
          <Pressable style={styles.drawerOverlay} onPress={() => setDrawerOpen(false)}>
            <Pressable style={styles.drawerPanel} onPress={(e) => e.stopPropagation?.()}>
              <View style={styles.sidebarHead}>
                <Image
                  source={require("../assets/images/moriah_logo.png")}
                  style={{ width: 36, height: 28 }}
                  resizeMode="contain"
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.sidebarBrand}>Moriah ADM</Text>
                  <Text style={styles.sidebarSub}>Painel Administrativo</Text>
                </View>
                <Pressable testID="admin-drawer-close" onPress={() => setDrawerOpen(false)} hitSlop={8}>
                  <Ionicons name="close" size={24} color={colors.textSecondary} />
                </Pressable>
              </View>
              <NavList />
              <View style={styles.sidebarFoot}><UserFoot /></View>
            </Pressable>
          </Pressable>
        </Modal>
      )}

      {/* Main */}
      <View style={styles.main}>
        <View style={[styles.topbar, !isDesktop && { paddingHorizontal: spacing.md }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, flex: 1 }}>
            {!isDesktop && !isTablet && (
              <Pressable
                testID="admin-drawer-open"
                onPress={() => setDrawerOpen(true)}
                style={styles.hamburger}
                hitSlop={8}
              >
                <Ionicons name="menu" size={24} color={colors.primary} />
              </Pressable>
            )}
            <Text style={styles.pageTitle} numberOfLines={1}>{title}</Text>
          </View>
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: isDesktop ? spacing.lg : spacing.md, paddingBottom: 80 }}>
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
  navItemCompact: { marginHorizontal: 8, paddingHorizontal: 10, justifyContent: "center" },
  navItemActive: { backgroundColor: colors.primary },
  navLabel: { fontSize: fontSize.body, color: colors.textPrimary, fontWeight: "500" },
  sidebarFoot: { padding: 12, borderTopWidth: 1, borderColor: colors.divider },
  userBox: { flexDirection: "row", alignItems: "center", gap: 10, padding: 8, borderRadius: radii.md, backgroundColor: colors.bg },
  userAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  userAvatarText: { color: colors.white, fontWeight: "800" },
  userEmail: { fontSize: 12, color: colors.textPrimary, fontWeight: "600" },
  userRole: { fontSize: 10, color: colors.textSecondary },

  drawerOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", flexDirection: "row" },
  drawerPanel: { width: 280, maxWidth: "85%", backgroundColor: colors.white, flexDirection: "column", height: "100%" } as any,
  hamburger: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.primary, alignItems: "center", justifyContent: "center" },

  main: { flex: 1, minWidth: 0 },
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
});

export const ADMIN_NAV = NAV;
