// Site institucional Moriah Mercado — versão web responsiva
// Acesso via /site (separado do app delivery em /(tabs)/)
import React, { useEffect, useState } from "react";
import {
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { publicApi } from "@/src/admin-api";
import { formatCPF, formatPhone } from "@/src/api";

const STORE_HOURS = "Seg-Sáb: 7h às 22h · Dom: 8h às 20h";
const ADDRESS = "Rua Nove de Julho, 376 - Centro, Marília/SP";
const PHONE = "(14) 99999-9999";

export default function SiteHome() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;
  const isTablet = width >= 600;

  return (
    <ScrollView style={styles.root} contentContainerStyle={{ paddingBottom: 0 }}>
      {/* NAV */}
      <View style={[styles.nav, isDesktop && styles.navDesktop]}>
        <View style={styles.brand}>
          <Image
            source={require("../assets/images/moriah_logo.png")}
            style={{ width: 44, height: 34, resizeMode: "contain" }}
          />
          <Text style={styles.brandText}>Mercado Moriah</Text>
        </View>
        <View style={[styles.navLinks, !isDesktop && { display: "none" }]}>
          <NavLink label="Início" />
          <NavLink label="Clube" />
          <NavLink label="Ofertas" />
          <NavLink label="Sobre" />
          <NavLink label="Contato" />
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            testID="site-nav-app"
            onPress={() => router.push("/(tabs)/")}
            style={styles.navBtn}
          >
            <Ionicons name="phone-portrait-outline" size={16} color={colors.primary} />
            <Text style={styles.navBtnText}>Abrir App</Text>
          </Pressable>
          <Pressable
            testID="site-nav-admin"
            onPress={() => router.push("/admin/login")}
            style={[styles.navBtn, { backgroundColor: colors.primary }]}
          >
            <Ionicons name="lock-closed-outline" size={16} color={colors.white} />
            <Text style={[styles.navBtnText, { color: colors.white }]}>ADM</Text>
          </Pressable>
        </View>
      </View>

      {/* HERO */}
      <View style={[styles.hero, isDesktop && styles.heroDesktop]}>
        <View style={{ flex: 1, gap: 16, maxWidth: 600 }}>
          <View style={styles.heroChip}>
            <Ionicons name="ribbon" size={14} color={colors.primaryDark} />
            <Text style={styles.heroChipText}>Clube Moriah · Economia para a família</Text>
          </View>
          <Text style={[styles.heroTitle, !isDesktop && { fontSize: 32 }]}>
            O mercado da sua família,{"\n"}com preço de membro.
          </Text>
          <Text style={styles.heroSub}>
            Há mais de 20 anos no coração de Marília. Cadastre seu CPF gratuitamente e leve mais por menos em centenas de produtos todo dia.
          </Text>
          <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
            <Pressable
              testID="hero-cta-club"
              onPress={() => {
                if (Platform.OS === "web" && typeof document !== "undefined") {
                  document.getElementById("club-signup")?.scrollIntoView({ behavior: "smooth" });
                }
              }}
              style={styles.ctaPrimary}
            >
              <Ionicons name="person-add" size={18} color={colors.white} />
              <Text style={styles.ctaPrimaryText}>Entrar no Clube grátis</Text>
            </Pressable>
            <Pressable
              testID="hero-cta-app"
              onPress={() => router.push("/(tabs)/")}
              style={styles.ctaSecondary}
            >
              <Ionicons name="phone-portrait-outline" size={18} color={colors.primary} />
              <Text style={styles.ctaSecondaryText}>Baixar o App</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: "row", gap: 24, marginTop: 12 }}>
            <Stat n="+10mil" l="clientes ativos" />
            <Stat n="+500" l="produtos no clube" />
            <Stat n="20" l="anos em Marília" />
          </View>
        </View>
        <View style={{ flex: 1, alignItems: "center", maxWidth: 500 }}>
          <View style={styles.heroImageWrap}>
            <Image
              source={{ uri: "https://images.unsplash.com/photo-1542838132-92c53300491e?w=900" }}
              style={styles.heroImage}
            />
            <View style={styles.heroBadge}>
              <Ionicons name="pricetag" size={18} color={colors.primaryDark} />
              <View>
                <Text style={styles.heroBadgeTitle}>Até 30% OFF</Text>
                <Text style={styles.heroBadgeSub}>para sócios do clube</Text>
              </View>
            </View>
          </View>
        </View>
      </View>

      {/* BENEFITS */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Por que ser membro do Clube Moriah?</Text>
        <Text style={styles.sectionSub}>Vantagens reais para quem faz compras todo mês.</Text>
        <View style={[styles.grid, isDesktop && { gap: 24 }]}>
          {[
            { icon: "pricetag-outline" as any, t: "Preços exclusivos", d: "Descontos em itens essenciais do dia a dia." },
            { icon: "ribbon-outline" as any, t: "Sem mensalidade", d: "100% gratuito. Use loja física e app." },
            { icon: "gift-outline" as any, t: "Promoções relâmpago", d: "Avisos por WhatsApp em ofertas especiais." },
            { icon: "cash-outline" as any, t: "Economia média de R$ 150/mês", d: "Famílias do Clube economizam significativo." },
            { icon: "phone-portrait-outline" as any, t: "App para comprar de casa", d: "Pegue agora seu pedido na loja ou receba." },
            { icon: "storefront-outline" as any, t: "Vale na loja física", d: "Mesmo benefício pessoalmente no caixa." },
          ].map((b) => (
            <View
              key={b.t}
              style={[
                styles.benefitCard,
                isDesktop && { flexBasis: "31%", flexGrow: 0 },
                isTablet && !isDesktop && { flexBasis: "47%", flexGrow: 0 },
              ]}
            >
              <View style={styles.benefitIcon}>
                <Ionicons name={b.icon} size={24} color={colors.primaryDark} />
              </View>
              <Text style={styles.benefitTitle}>{b.t}</Text>
              <Text style={styles.benefitDesc}>{b.d}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* PROMOS BANNER */}
      <View style={styles.promoBanner}>
        <View style={{ flex: 1 }}>
          <Text style={styles.promoTitle}>Ofertas da semana</Text>
          <Text style={styles.promoSub}>Veja os destaques de hoje no app — atualizados todo dia.</Text>
        </View>
        <Pressable
          testID="promo-banner-cta"
          onPress={() => router.push("/(tabs)/")}
          style={styles.promoBtn}
        >
          <Text style={styles.promoBtnText}>Ver ofertas →</Text>
        </Pressable>
      </View>

      {/* CLUB SIGNUP */}
      <View
        nativeID="club-signup"
        style={styles.section}
      >
        <View style={[styles.signupCard, isDesktop && { flexDirection: "row", gap: 32, alignItems: "center" }]}>
          <View style={{ flex: 1, gap: 12 }}>
            <Text style={styles.signupTitle}>Quero entrar no Clube</Text>
            <Text style={styles.signupSub}>
              Deixe seus dados e ative o Clube Moriah em menos de 1 minuto. Sem custo.
            </Text>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
              <Text style={styles.signupBullet}>Desconto imediato na próxima compra</Text>
            </View>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
              <Text style={styles.signupBullet}>Receba ofertas no WhatsApp</Text>
            </View>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
              <Text style={styles.signupBullet}>Cancele quando quiser</Text>
            </View>
          </View>
          <View style={{ flex: 1, minWidth: 280 }}>
            <ClubSignupForm />
          </View>
        </View>
      </View>

      {/* FOOTER */}
      <View style={styles.footer}>
        <View style={[styles.footerInner, isDesktop && { flexDirection: "row", gap: 48 }]}>
          <View style={{ flex: 1, gap: 8 }}>
            <View style={styles.brand}>
              <Image
                source={require("../assets/images/moriah_logo.png")}
                style={{ width: 44, height: 34, resizeMode: "contain" }}
              />
              <Text style={[styles.brandText, { color: colors.white }]}>Mercado Moriah</Text>
            </View>
            <Text style={styles.footerText}>O mercado da família mariliense desde 2005.</Text>
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={styles.footerHeading}>Atendimento</Text>
            <FooterLine icon="location-outline" text={ADDRESS} />
            <FooterLine icon="time-outline" text={STORE_HOURS} />
            <FooterLine
              icon="call-outline"
              text={PHONE}
              onPress={() => Linking.openURL(`tel:${PHONE.replace(/\D/g, "")}`)}
            />
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={styles.footerHeading}>Redes</Text>
            <FooterLine
              icon="logo-instagram"
              text="@moriahmercado"
              onPress={() => Linking.openURL("https://instagram.com/moriahmercado")}
            />
            <FooterLine
              icon="logo-whatsapp"
              text="WhatsApp do Moriah"
              onPress={() => Linking.openURL(`https://wa.me/55${PHONE.replace(/\D/g, "")}`)}
            />
          </View>
        </View>
        <Text style={styles.copyright}>© 2026 Moriah Mercado · CNPJ 66.222.719/0001-85</Text>
      </View>
    </ScrollView>
  );
}

function NavLink({ label }: { label: string }) {
  return (
    <Pressable>
      <Text style={styles.navLink}>{label}</Text>
    </Pressable>
  );
}

function Stat({ n, l }: { n: string; l: string }) {
  return (
    <View>
      <Text style={styles.statNumber}>{n}</Text>
      <Text style={styles.statLabel}>{l}</Text>
    </View>
  );
}

function FooterLine({ icon, text, onPress }: { icon: any; text: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Ionicons name={icon} size={14} color={colors.white} />
      <Text style={[styles.footerText, onPress && { textDecorationLine: "underline" }]}>{text}</Text>
    </Pressable>
  );
}

function ClubSignupForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [cpf, setCpf] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setErr(null);
    if (!name.trim()) return setErr("Informe seu nome.");
    if (!email.includes("@")) return setErr("Email inválido.");
    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length < 10) return setErr("Telefone inválido.");
    try {
      setBusy(true);
      await publicApi.clubSignup({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: cleanPhone,
        cpf: cpf.replace(/\D/g, ""),
      });
      setDone(true);
    } catch (e: any) {
      setErr(e?.message || "Falha ao enviar.");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <View style={[styles.formCard, { alignItems: "center", gap: 12 }]}>
        <View style={styles.checkBig}>
          <Ionicons name="checkmark" size={40} color={colors.white} />
        </View>
        <Text style={styles.formTitle}>Recebido!</Text>
        <Text style={styles.formSub}>
          Entraremos em contato em até 24h para ativar seu Clube.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.formCard}>
      <Text style={styles.formTitle}>Cadastro grátis</Text>
      <TextInput
        testID="club-form-name"
        placeholder="Nome completo"
        placeholderTextColor={colors.textHint}
        value={name}
        onChangeText={setName}
        style={styles.input}
      />
      <TextInput
        testID="club-form-email"
        placeholder="seu@email.com"
        placeholderTextColor={colors.textHint}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        style={styles.input}
      />
      <TextInput
        testID="club-form-phone"
        placeholder="(00) 00000-0000"
        placeholderTextColor={colors.textHint}
        value={formatPhone(phone)}
        onChangeText={(t) => setPhone(t.replace(/\D/g, "").slice(0, 11))}
        keyboardType="phone-pad"
        style={styles.input}
      />
      <TextInput
        testID="club-form-cpf"
        placeholder="CPF (opcional)"
        placeholderTextColor={colors.textHint}
        value={formatCPF(cpf)}
        onChangeText={(t) => setCpf(t.replace(/\D/g, "").slice(0, 11))}
        keyboardType="number-pad"
        style={styles.input}
      />
      {err ? <Text style={styles.errText}>{err}</Text> : null}
      <Pressable
        testID="club-form-submit"
        onPress={busy ? undefined : submit}
        style={[styles.ctaPrimary, busy && { opacity: 0.6 }]}
      >
        <Text style={styles.ctaPrimaryText}>{busy ? "Enviando..." : "Quero o desconto"}</Text>
      </Pressable>
      <Text style={styles.legalText}>
        Ao continuar, você concorda em receber comunicações do Moriah Mercado.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderColor: colors.divider,
    flexWrap: "wrap",
    gap: 12,
  },
  navDesktop: { paddingHorizontal: 64 },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  brandText: { fontSize: fontSize.heading, fontWeight: "800", color: colors.primaryDark },
  navLinks: { flexDirection: "row", gap: 24 },
  navLink: { color: colors.textPrimary, fontWeight: "600", fontSize: fontSize.body },
  navBtn: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  navBtnText: { color: colors.primary, fontWeight: "700" },

  hero: {
    padding: spacing.xl,
    gap: spacing.xl,
    backgroundColor: colors.primaryLight,
  },
  heroDesktop: { paddingHorizontal: 64, paddingVertical: 80, flexDirection: "row", alignItems: "center" },
  heroChip: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  heroChipText: { color: colors.primaryDark, fontWeight: "700", fontSize: 12 },
  heroTitle: { fontSize: 44, fontWeight: "900", color: colors.textPrimary, lineHeight: 50 },
  heroSub: { fontSize: fontSize.title, color: colors.textSecondary, lineHeight: 26 },
  ctaPrimary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: radii.pill,
  },
  ctaPrimaryText: { color: colors.white, fontWeight: "800", fontSize: fontSize.body },
  ctaSecondary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  ctaSecondaryText: { color: colors.primary, fontWeight: "800", fontSize: fontSize.body },
  statNumber: { fontSize: fontSize.h2, fontWeight: "900", color: colors.primaryDark },
  statLabel: { fontSize: fontSize.small, color: colors.textSecondary, marginTop: 2 },

  heroImageWrap: { position: "relative", borderRadius: 32, overflow: "hidden", ...shadow.floating },
  heroImage: { width: "100%", height: 360, resizeMode: "cover" },
  heroBadge: {
    position: "absolute", bottom: 20, left: 20,
    backgroundColor: colors.white,
    paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: radii.lg,
    flexDirection: "row", gap: 10, alignItems: "center",
    ...shadow.card,
  },
  heroBadgeTitle: { fontWeight: "900", color: colors.primaryDark, fontSize: fontSize.body },
  heroBadgeSub: { fontSize: 11, color: colors.textSecondary },

  section: { padding: spacing.xl, paddingHorizontal: 24, gap: spacing.lg, alignItems: "center" },
  sectionTitle: { fontSize: fontSize.h1, fontWeight: "900", color: colors.textPrimary, textAlign: "center" },
  sectionSub: { fontSize: fontSize.body, color: colors.textSecondary, textAlign: "center", marginBottom: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 16, width: "100%", maxWidth: 1100, justifyContent: "center" },
  benefitCard: {
    backgroundColor: colors.white,
    padding: spacing.lg,
    borderRadius: radii.lg,
    gap: 8,
    flexBasis: "100%",
    ...shadow.card,
  },
  benefitIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  benefitTitle: { fontSize: fontSize.title, fontWeight: "800", color: colors.textPrimary },
  benefitDesc: { color: colors.textSecondary, lineHeight: 20 },

  promoBanner: {
    margin: spacing.xl,
    backgroundColor: colors.primary,
    padding: spacing.xl,
    borderRadius: radii.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    flexWrap: "wrap",
  },
  promoTitle: { color: colors.white, fontWeight: "900", fontSize: fontSize.h1 },
  promoSub: { color: colors.white, opacity: 0.9, fontSize: fontSize.body, marginTop: 4 },
  promoBtn: { backgroundColor: colors.white, paddingHorizontal: 24, paddingVertical: 14, borderRadius: radii.pill },
  promoBtnText: { color: colors.primary, fontWeight: "800" },

  signupCard: {
    backgroundColor: colors.white,
    padding: spacing.xl,
    borderRadius: radii.lg,
    maxWidth: 1100,
    width: "100%",
    ...shadow.card,
  },
  signupTitle: { fontSize: fontSize.h1, fontWeight: "900", color: colors.textPrimary },
  signupSub: { color: colors.textSecondary, fontSize: fontSize.body, lineHeight: 22 },
  signupBullet: { color: colors.textPrimary, fontSize: fontSize.body },

  formCard: { gap: 10, backgroundColor: colors.bg, padding: spacing.lg, borderRadius: radii.md },
  formTitle: { fontSize: fontSize.title, fontWeight: "800", color: colors.textPrimary, marginBottom: 4 },
  formSub: { color: colors.textSecondary, textAlign: "center" },
  input: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.divider,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: fontSize.body,
    color: colors.textPrimary,
  },
  errText: { color: colors.savings, fontSize: fontSize.small },
  legalText: { color: colors.textHint, fontSize: 11, textAlign: "center", marginTop: 4 },
  checkBig: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },

  footer: {
    backgroundColor: colors.primaryDark,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    gap: 16,
  },
  footerInner: { gap: 16 },
  footerHeading: { color: colors.white, fontWeight: "800", marginBottom: 6 },
  footerText: { color: colors.white, opacity: 0.85, fontSize: fontSize.small },
  copyright: { color: colors.white, opacity: 0.7, textAlign: "center", fontSize: 12, paddingTop: 16, borderTopWidth: 1, borderColor: "rgba(255,255,255,0.15)" },
});
