// Site institucional Moriah Mercado — versão refeita, bonita e funcional
import React, { useEffect, useRef, useState } from "react";
import {
  Image,
  Linking,
  Modal,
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
import { api as productsApi, formatBRL, formatCPF, formatPhone } from "@/src/api";
import { publicApi } from "@/src/admin-api";

const STORE_HOURS = "Seg-Sáb: 7h às 22h · Dom: 8h às 20h";
const ADDRESS = "Rua Nove de Julho, 376 - Centro, Marília/SP";
const PHONE = "(14) 99999-9999";
const INSTAGRAM_URL = "https://instagram.com/moriahmercado";
const WHATSAPP_URL = `https://wa.me/55${PHONE.replace(/\D/g, "")}`;
const MAP_EMBED = "https://maps.google.com/maps?q=Rua%20Nove%20de%20Julho%2C%20376%20Mar%C3%ADlia&t=&z=15&ie=UTF8&iwloc=&output=embed";

type Section = "inicio" | "ofertas" | "categorias" | "clube" | "sobre" | "contato";

const scrollIntoView = (id: string) => {
  if (Platform.OS === "web" && typeof document !== "undefined") {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
};

export default function SiteHome() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isTablet = width >= 720 && width < 1024;
  const isMobile = width < 720;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);

  useEffect(() => {
    productsApi.products({}).then((r: any) => setProducts(Array.isArray(r) ? r : (r?.data || []))).catch(() => {});
    productsApi.categories().then((r: any) => setCategories(Array.isArray(r) ? r : (r?.data || []))).catch(() => {});
  }, []);

  const goTo = (s: Section) => {
    setDrawerOpen(false);
    scrollIntoView(s);
  };

  return (
    <View style={styles.root}>
      {/* ============ NAV ============ */}
      <View style={[styles.nav, isDesktop && styles.navDesktop]}>
        <Pressable style={styles.brand} onPress={() => goTo("inicio")}>
          <Image source={require("../assets/images/moriah_logo.png")} style={{ width: 44, height: 34, resizeMode: "contain" }} />
          <Text style={styles.brandText}>Moriah Mercado</Text>
        </Pressable>
        {isDesktop && (
          <View style={styles.navLinks}>
            <NavBtn label="Início" onPress={() => goTo("inicio")} />
            <NavBtn label="Ofertas" onPress={() => goTo("ofertas")} />
            <NavBtn label="Categorias" onPress={() => goTo("categorias")} />
            <NavBtn label="Clube" onPress={() => goTo("clube")} />
            <NavBtn label="Sobre" onPress={() => goTo("sobre")} />
            <NavBtn label="Contato" onPress={() => goTo("contato")} />
          </View>
        )}
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          {!isMobile && (
            <Pressable testID="nav-login" onPress={() => router.push("/login")} style={styles.navBtn}>
              <Ionicons name="person-circle-outline" size={16} color={colors.primary} />
              <Text style={styles.navBtnText}>Entrar</Text>
            </Pressable>
          )}
          <Pressable testID="nav-club-cta" onPress={() => goTo("clube")} style={[styles.navBtn, styles.navBtnPrimary]}>
            <Ionicons name="ribbon-outline" size={16} color={colors.white} />
            <Text style={[styles.navBtnText, { color: colors.white }]}>{isMobile ? "Clube" : "Entrar no Clube"}</Text>
          </Pressable>
          {!isDesktop && (
            <Pressable testID="nav-burger" onPress={() => setDrawerOpen(true)} style={styles.burger} hitSlop={6}>
              <Ionicons name="menu" size={24} color={colors.primaryDark} />
            </Pressable>
          )}
        </View>
      </View>

      {/* ============ MOBILE DRAWER ============ */}
      <Modal visible={drawerOpen} transparent animationType="fade" onRequestClose={() => setDrawerOpen(false)}>
        <Pressable style={styles.drawerOverlay} onPress={() => setDrawerOpen(false)}>
          <Pressable style={styles.drawerPanel} onPress={(e: any) => e.stopPropagation?.()}>
            <View style={[styles.nav, { borderBottomWidth: 1, paddingHorizontal: spacing.lg }]}>
              <View style={styles.brand}>
                <Image source={require("../assets/images/moriah_logo.png")} style={{ width: 36, height: 28, resizeMode: "contain" }} />
                <Text style={styles.brandText}>Moriah</Text>
              </View>
              <Pressable testID="drawer-close" onPress={() => setDrawerOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: 6 }}>
              {[
                ["inicio", "home-outline", "Início"],
                ["ofertas", "pricetags-outline", "Ofertas em destaque"],
                ["categorias", "grid-outline", "Categorias"],
                ["clube", "ribbon-outline", "Clube Moriah"],
                ["sobre", "information-circle-outline", "Sobre nós"],
                ["contato", "call-outline", "Contato"],
              ].map(([s, ic, l]) => (
                <Pressable
                  key={s}
                  testID={`drawer-${s}`}
                  onPress={() => goTo(s as Section)}
                  style={styles.drawerItem}
                >
                  <Ionicons name={ic as any} size={20} color={colors.primaryDark} />
                  <Text style={styles.drawerLabel}>{l}</Text>
                </Pressable>
              ))}
              <View style={{ height: 12 }} />
              <Pressable testID="drawer-login" onPress={() => { setDrawerOpen(false); router.push("/login"); }} style={[styles.drawerItem, { backgroundColor: colors.bg }]}>
                <Ionicons name="person-circle-outline" size={20} color={colors.primary} />
                <Text style={[styles.drawerLabel, { color: colors.primary, fontWeight: "800" }]}>Entrar com CPF</Text>
              </Pressable>
              <Pressable testID="drawer-admin" onPress={() => { setDrawerOpen(false); router.push("/admin/login"); }} style={styles.drawerItem}>
                <Ionicons name="lock-closed-outline" size={20} color={colors.textSecondary} />
                <Text style={[styles.drawerLabel, { fontSize: 13, color: colors.textSecondary }]}>Acesso administrativo</Text>
              </Pressable>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 0 }}>
        {/* ============ HERO ============ */}
        <View nativeID="inicio" style={[styles.hero, isDesktop && styles.heroDesktop]}>
          <View style={styles.heroAccent} />
          <View style={{ flex: 1, gap: 18, maxWidth: 620, zIndex: 1 }}>
            <View style={styles.heroChip}>
              <Ionicons name="ribbon" size={14} color={colors.primaryDark} />
              <Text style={styles.heroChipText}>Clube Moriah · Economia para a família</Text>
            </View>
            <Text style={[styles.heroTitle, isMobile && { fontSize: 34, lineHeight: 40 }]}>
              O mercado da sua família,{"\n"}com <Text style={{ color: colors.primary }}>preço de membro</Text>.
            </Text>
            <Text style={styles.heroSub}>
              Há mais de 20 anos no coração de Marília. Cadastre seu CPF gratuitamente e leve mais por menos em centenas de produtos todo dia.
            </Text>
            <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
              <Pressable testID="hero-cta-club" onPress={() => goTo("clube")} style={styles.ctaPrimary}>
                <Ionicons name="person-add" size={18} color={colors.white} />
                <Text style={styles.ctaPrimaryText}>Entrar no Clube — É grátis</Text>
              </Pressable>
              <Pressable testID="hero-cta-ofertas" onPress={() => goTo("ofertas")} style={styles.ctaSecondary}>
                <Ionicons name="pricetags-outline" size={18} color={colors.primary} />
                <Text style={styles.ctaSecondaryText}>Ver ofertas</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", gap: 28, marginTop: 12, flexWrap: "wrap" }}>
              <Stat n="+10mil" l="clientes ativos" />
              <Stat n={String(products.length || "+500")} l="produtos no clube" />
              <Stat n="20" l="anos em Marília" />
            </View>
          </View>
          {isDesktop && (
            <View style={{ flex: 1, alignItems: "center", maxWidth: 500, zIndex: 1 }}>
              <View style={styles.heroImageWrap}>
                <Image source={{ uri: "https://images.unsplash.com/photo-1542838132-92c53300491e?w=900" }} style={styles.heroImage} />
                <View style={styles.heroBadge}>
                  <View style={styles.heroBadgeIcon}>
                    <Ionicons name="pricetag" size={20} color={colors.white} />
                  </View>
                  <View>
                    <Text style={styles.heroBadgeTitle}>Até 30% OFF</Text>
                    <Text style={styles.heroBadgeSub}>para sócios do clube</Text>
                  </View>
                </View>
                <View style={styles.heroBadge2}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                  <Text style={{ fontWeight: "800", color: colors.textPrimary, fontSize: 13 }}>Cadastro 100% gratuito</Text>
                </View>
              </View>
            </View>
          )}
        </View>

        {/* ============ TRUST BAR ============ */}
        <View style={[styles.trustBar, !isDesktop && { flexDirection: "column", gap: 12 }]}>
          {[
            ["shield-checkmark-outline", "Loja física + App"],
            ["wallet-outline", "Sem mensalidade"],
            ["happy-outline", "Atendimento humano"],
            ["leaf-outline", "Produtos frescos"],
          ].map(([ic, t], i) => (
            <View key={i} style={styles.trustItem}>
              <Ionicons name={ic as any} size={20} color={colors.primaryDark} />
              <Text style={styles.trustText}>{t}</Text>
            </View>
          ))}
        </View>

        {/* ============ OFERTAS / PRODUTOS ============ */}
        <View nativeID="ofertas" style={styles.section}>
          <View style={{ alignItems: "center", maxWidth: 720, gap: 6 }}>
            <View style={styles.sectionChip}><Text style={styles.sectionChipText}>OFERTAS DA SEMANA</Text></View>
            <Text style={styles.sectionTitle}>Os produtos que sua família mais gosta</Text>
            <Text style={styles.sectionSub}>Catálogo atualizado direto do nosso sistema. Cadastre-se no Clube para preços especiais.</Text>
          </View>
          <View style={[styles.productsGrid, { maxWidth: 1200 }]}>
            {products.slice(0, isDesktop ? 8 : (isTablet ? 6 : 4)).map((p) => (
              <ProductCard key={p.id} product={p} onClick={() => goTo("clube")} />
            ))}
          </View>
          {products.length > 0 && (
            <Pressable testID="ofertas-cta-club" onPress={() => goTo("clube")} style={styles.ctaPrimary}>
              <Ionicons name="ribbon" size={18} color={colors.white} />
              <Text style={styles.ctaPrimaryText}>Ativar Clube e ver todos os preços</Text>
            </Pressable>
          )}
        </View>

        {/* ============ CATEGORIAS ============ */}
        {categories.length > 0 && (
          <View nativeID="categorias" style={[styles.section, { backgroundColor: colors.white }]}>
            <View style={{ alignItems: "center", maxWidth: 720, gap: 6 }}>
              <View style={styles.sectionChip}><Text style={styles.sectionChipText}>CATEGORIAS</Text></View>
              <Text style={styles.sectionTitle}>Encontre o que precisa</Text>
              <Text style={styles.sectionSub}>{categories.length > 12 ? `${categories.length} categorias disponíveis em loja e no app — veja as ${Math.min(12, categories.length)} mais populares abaixo.` : `${categories.length} categorias disponíveis em loja e no app.`}</Text>
            </View>
            <View style={[styles.catGrid, { maxWidth: 1200 }]}>
              {categories.slice(0, 12).map((c) => (
                <Pressable key={c.id} style={styles.catItem} testID={`cat-${c.id}`} onPress={() => goTo("clube")}>
                  <View style={[styles.catCircle, { backgroundColor: c.color ? `#${c.color}22` : colors.primaryLight }]}>
                    <Ionicons name="basket-outline" size={26} color={c.color ? `#${c.color}` : colors.primaryDark} />
                  </View>
                  <Text style={styles.catName} numberOfLines={2}>{c.name}</Text>
                  {c.product_count ? <Text style={styles.catCount}>{c.product_count} itens</Text> : null}
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* ============ BENEFÍCIOS ============ */}
        <View style={styles.section}>
          <View style={{ alignItems: "center", maxWidth: 720, gap: 6 }}>
            <View style={styles.sectionChip}><Text style={styles.sectionChipText}>POR QUE SE CADASTRAR?</Text></View>
            <Text style={styles.sectionTitle}>Vantagens reais, sem letra miúda</Text>
            <Text style={styles.sectionSub}>O Clube Moriah é simples: você se cadastra, economiza. Sem ponto, sem letra miúda, sem mensalidade.</Text>
          </View>
          <View style={[styles.benefitsGrid, { maxWidth: 1200 }]}>
            {[
              { icon: "pricetag-outline", t: "Preços exclusivos", d: "Descontos em itens essenciais do dia a dia, atualizados todo dia." },
              { icon: "ribbon-outline", t: "Sem mensalidade", d: "100% gratuito. Funciona na loja física e no app." },
              { icon: "logo-whatsapp", t: "Ofertas no WhatsApp", d: "Aviso antes de qualquer ofertão para você não perder." },
              { icon: "cash-outline", t: "Economia média R$ 150/mês", d: "Famílias do Clube economizam significativo na cesta básica." },
              { icon: "leaf-outline", t: "Produtos frescos", d: "FLV (frutas, legumes e verduras) selecionados todo dia." },
              { icon: "people-outline", t: "Atendimento humano", d: "Time pronto pra ajudar pessoalmente ou no WhatsApp." },
            ].map((b, idx) => (
              <View
                key={idx}
                style={[
                  styles.benefitCard,
                  isDesktop && { flexBasis: "31%" },
                  isTablet && !isDesktop && { flexBasis: "47%" },
                ]}
              >
                <View style={styles.benefitIcon}><Ionicons name={b.icon as any} size={22} color={colors.primaryDark} /></View>
                <Text style={styles.benefitTitle}>{b.t}</Text>
                <Text style={styles.benefitDesc}>{b.d}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* ============ COMO FUNCIONA ============ */}
        <View style={[styles.section, { backgroundColor: colors.primaryLight }]}>
          <View style={{ alignItems: "center", maxWidth: 720, gap: 6 }}>
            <View style={styles.sectionChip}><Text style={styles.sectionChipText}>COMO FUNCIONA</Text></View>
            <Text style={styles.sectionTitle}>Em 3 passos simples</Text>
          </View>
          <View style={[styles.stepsRow, !isDesktop && { flexDirection: "column" }]}>
            {[
              { n: "1", t: "Cadastre-se", d: "Informe nome, e-mail e CPF. Leva menos de 1 minuto.", ic: "create-outline" },
              { n: "2", t: "Identifique-se no caixa", d: "Diga o CPF ao operador ou use o app antes de pagar.", ic: "card-outline" },
              { n: "3", t: "Economize sempre", d: "Aproveite descontos automáticos em produtos selecionados.", ic: "happy-outline" },
            ].map((s) => (
              <View key={s.n} style={styles.stepCard}>
                <View style={styles.stepNum}><Text style={styles.stepNumText}>{s.n}</Text></View>
                <Ionicons name={s.ic as any} size={28} color={colors.primaryDark} style={{ marginTop: 6 }} />
                <Text style={styles.stepTitle}>{s.t}</Text>
                <Text style={styles.stepDesc}>{s.d}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* ============ CLUB SIGNUP ============ */}
        <View nativeID="clube" style={[styles.section, { backgroundColor: colors.white }]}>
          <View style={[styles.signupCard, isDesktop && { flexDirection: "row", gap: 40, alignItems: "stretch" }]}>
            <View style={{ flex: 1, gap: 14, justifyContent: "center" }}>
              <View style={styles.sectionChip}><Text style={styles.sectionChipText}>CLUBE MORIAH</Text></View>
              <Text style={styles.signupTitle}>Cadastre-se grátis{"\n"}e ative seus descontos</Text>
              <Text style={styles.signupSub}>
                Sem mensalidade, sem letra miúda. Use seu CPF na loja física ou no app pra ativar os descontos automaticamente.
              </Text>
              {[
                "Desconto imediato na próxima compra",
                "Ofertas semanais por WhatsApp",
                "Vale na loja e no app",
                "Cancele quando quiser",
              ].map((b, i) => (
                <View key={i} style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                  <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
                  <Text style={styles.signupBullet}>{b}</Text>
                </View>
              ))}
            </View>
            <View style={{ flex: 1, minWidth: 280 }}>
              <ClubSignupForm router={router} />
            </View>
          </View>
        </View>

        {/* ============ DEPOIMENTOS ============ */}
        <View style={styles.section}>
          <View style={{ alignItems: "center", maxWidth: 720, gap: 6 }}>
            <View style={styles.sectionChip}><Text style={styles.sectionChipText}>QUEM JÁ É MEMBRO</Text></View>
            <Text style={styles.sectionTitle}>Famílias de Marília confiam no Moriah</Text>
          </View>
          <View style={[styles.testimonialsGrid, { maxWidth: 1200 }]}>
            {[
              { n: "Maria H.", b: "Cliente há 8 anos", q: "Economizo no mínimo R$ 200/mês com o Clube. Vale demais!", a: "MH" },
              { n: "Carlos S.", b: "Cliente há 5 anos", q: "Atendimento de bairro mesmo, conhecem a gente pelo nome.", a: "CS" },
              { n: "Ana P.", b: "Cliente há 3 anos", q: "FLV sempre fresco, e os preços do clube fazem diferença na cesta básica.", a: "AP" },
            ].map((t, i) => (
              <View
                key={i}
                style={[
                  styles.testimonialCard,
                  isDesktop && { flexBasis: "32%" },
                  isTablet && !isDesktop && { flexBasis: "47%" },
                ]}
              >
                <View style={{ flexDirection: "row", gap: 4 }}>
                  {[...Array(5)].map((_, k) => <Ionicons key={k} name="star" size={14} color="#F5A623" />)}
                </View>
                <Text style={styles.testimonialQuote}>“{t.q}”</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6 }}>
                  <View style={styles.avatar}><Text style={styles.avatarText}>{t.a}</Text></View>
                  <View>
                    <Text style={{ fontWeight: "800", color: colors.textPrimary }}>{t.n}</Text>
                    <Text style={{ fontSize: 11, color: colors.textSecondary }}>{t.b}</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* ============ SOBRE / VISITAR ============ */}
        <View nativeID="sobre" style={[styles.section, { backgroundColor: colors.primaryDark, gap: spacing.lg }]}>
          <View style={[isDesktop ? { flexDirection: "row", gap: 48, alignItems: "center", maxWidth: 1200, width: "100%" } : { gap: 24, width: "100%" }]}>
            <View style={{ flex: 1, gap: 12 }}>
              <View style={[styles.sectionChip, { backgroundColor: "rgba(255,255,255,0.18)" }]}>
                <Text style={[styles.sectionChipText, { color: colors.white }]}>SOBRE NÓS</Text>
              </View>
              <Text style={[styles.sectionTitle, { color: colors.white, textAlign: "left" }]}>
                20 anos cuidando da família mariliense
              </Text>
              <Text style={{ color: colors.white, opacity: 0.9, fontSize: fontSize.body, lineHeight: 24 }}>
                Somos um mercado de bairro com cara de família. Nossos clientes não são números, são vizinhos.
                Cada produto na prateleira foi escolhido pensando em quem vai consumir — porque você merece o melhor.
              </Text>
              <View style={{ flexDirection: "row", gap: 24, marginTop: 12, flexWrap: "wrap" }}>
                <Stat n="20" l="anos em Marília" white />
                <Stat n="+500" l="produtos no clube" white />
                <Stat n="+10mil" l="famílias atendidas" white />
              </View>
            </View>
            <View style={{ flex: 1, minWidth: 280, height: 320, borderRadius: radii.lg, overflow: "hidden", backgroundColor: colors.white }}>
              {Platform.OS === "web" ? (
                // eslint-disable-next-line react/no-unknown-property
                <iframe src={MAP_EMBED} style={{ width: "100%", height: "100%", border: 0 } as any} title="Localização Moriah Mercado" />
              ) : (
                <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name="location" size={48} color={colors.primary} />
                  <Text>{ADDRESS}</Text>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* ============ FOOTER / CONTATO ============ */}
        <View nativeID="contato" style={styles.footer}>
          <View style={[styles.footerInner, isDesktop && { flexDirection: "row", gap: 48 }]}>
            <View style={{ flex: 1, gap: 10 }}>
              <View style={styles.brand}>
                <Image source={require("../assets/images/moriah_logo.png")} style={{ width: 44, height: 34, resizeMode: "contain" }} />
                <Text style={[styles.brandText, { color: colors.white }]}>Moriah Mercado</Text>
              </View>
              <Text style={styles.footerText}>O mercado da família mariliense desde 2005. Preço justo, atendimento humano, produtos frescos.</Text>
              <View style={{ flexDirection: "row", gap: 10, marginTop: 6 }}>
                <Pressable testID="footer-ig" onPress={() => Linking.openURL(INSTAGRAM_URL)} style={styles.socialBtn}>
                  <Ionicons name="logo-instagram" size={20} color={colors.white} />
                </Pressable>
                <Pressable testID="footer-wa" onPress={() => Linking.openURL(WHATSAPP_URL)} style={styles.socialBtn}>
                  <Ionicons name="logo-whatsapp" size={20} color={colors.white} />
                </Pressable>
                <Pressable testID="footer-tel" onPress={() => Linking.openURL(`tel:${PHONE.replace(/\D/g, "")}`)} style={styles.socialBtn}>
                  <Ionicons name="call" size={20} color={colors.white} />
                </Pressable>
              </View>
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              <Text style={styles.footerHeading}>Atendimento</Text>
              <FooterLine icon="location-outline" text={ADDRESS} />
              <FooterLine icon="time-outline" text={STORE_HOURS} />
              <FooterLine
                icon="call-outline"
                text={PHONE}
                onPress={() => Linking.openURL(`tel:${PHONE.replace(/\D/g, "")}`)}
              />
              <FooterLine
                icon="mail-outline"
                text="contato@moriahmercado.com"
                onPress={() => Linking.openURL("mailto:contato@moriahmercado.com")}
              />
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              <Text style={styles.footerHeading}>Navegação</Text>
              <FooterLink text="Início" onPress={() => goTo("inicio")} />
              <FooterLink text="Ofertas" onPress={() => goTo("ofertas")} />
              <FooterLink text="Clube Moriah" onPress={() => goTo("clube")} />
              <FooterLink text="Sobre nós" onPress={() => goTo("sobre")} />
              <FooterLink text="Entrar com CPF" onPress={() => router.push("/login")} />
              <FooterLink text="Acesso administrativo" onPress={() => router.push("/admin/login")} />
            </View>
          </View>
          <Text style={styles.copyright}>© 2026 Moriah Mercado · CNPJ 66.222.719/0001-85 · Feito com ❤ em Marília</Text>
        </View>
      </ScrollView>

      {/* ============ WHATSAPP FLOATING ============ */}
      <Pressable
        testID="wa-float"
        onPress={() => Linking.openURL(WHATSAPP_URL)}
        style={styles.waFloat}
      >
        <Ionicons name="logo-whatsapp" size={28} color={colors.white} />
      </Pressable>
    </View>
  );
}

// ============ Subcomponentes ============
function NavBtn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} testID={`nav-${label.toLowerCase()}`}>
      <Text style={styles.navLink}>{label}</Text>
    </Pressable>
  );
}

function Stat({ n, l, white }: { n: string; l: string; white?: boolean }) {
  return (
    <View>
      <Text style={[styles.statNumber, white && { color: colors.white }]}>{n}</Text>
      <Text style={[styles.statLabel, white && { color: "rgba(255,255,255,0.8)" }]}>{l}</Text>
    </View>
  );
}

function FooterLine({ icon, text, onPress }: { icon: any; text: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Ionicons name={icon} size={14} color={colors.white} />
      <Text style={[styles.footerText, onPress && { textDecorationLine: "underline" }]}>{text}</Text>
    </Pressable>
  );
}

function FooterLink({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress}>
      <Text style={[styles.footerText, { textDecorationLine: "underline" }]}>{text}</Text>
    </Pressable>
  );
}

function ProductCard({ product, onClick }: { product: any; onClick: () => void }) {
  const price = product.regular_price || product.club_price || 0;
  return (
    <Pressable onPress={onClick} testID={`product-${product.id}`} style={styles.productCard}>
      <View style={styles.productImgWrap}>
        {product.image_url ? (
          <Image source={{ uri: product.image_url }} style={styles.productImg} />
        ) : (
          <View style={[styles.productImg, { alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryLight }]}>
            <Ionicons name="basket-outline" size={40} color={colors.primaryDark} />
          </View>
        )}
        {product.club_price && product.club_price < (product.regular_price || Infinity) ? (
          <View style={styles.productBadge}><Text style={styles.productBadgeText}>CLUBE</Text></View>
        ) : null}
      </View>
      <Text style={styles.productName} numberOfLines={2}>{product.name}</Text>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        {price > 0 ? (
          <>
            {product.club_price && product.club_price < product.regular_price ? (
              <>
                <Text style={styles.productPriceClub}>{formatBRL(product.club_price)}</Text>
                <Text style={styles.productPriceOld}>{formatBRL(product.regular_price)}</Text>
              </>
            ) : (
              <Text style={styles.productPrice}>{formatBRL(price)}</Text>
            )}
          </>
        ) : (
          <Text style={styles.productPriceHint}>Cadastre-se para ver preço</Text>
        )}
      </View>
      <Text style={styles.productUnit}>{product.unit || "UN"}</Text>
    </Pressable>
  );
}

function ClubSignupForm({ router }: { router: any }) {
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
      <View style={[styles.formCard, { alignItems: "center", gap: 14, justifyContent: "center", minHeight: 380 }]}>
        <View style={styles.checkBig}><Ionicons name="checkmark" size={44} color={colors.white} /></View>
        <Text style={styles.formTitle}>Você está no Clube! 🎉</Text>
        <Text style={[styles.formSub, { textAlign: "center" }]}>
          Seu cadastro foi recebido. Vamos te avisar via WhatsApp quando o desconto estiver ativo. {"\n"}
          Bora aproveitar agora?
        </Text>
        <Pressable testID="form-go-login" onPress={() => router.push("/login")} style={styles.ctaPrimary}>
          <Text style={styles.ctaPrimaryText}>Entrar com CPF</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.formCard}>
      <Text style={styles.formTitle}>Cadastro rápido</Text>
      <Text style={styles.formSub}>Leva menos de 1 minuto</Text>
      <TextInput testID="club-form-name" placeholder="Seu nome completo" placeholderTextColor={colors.textHint} value={name} onChangeText={setName} style={styles.input} />
      <TextInput testID="club-form-email" placeholder="seu@email.com" placeholderTextColor={colors.textHint} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" style={styles.input} />
      <TextInput testID="club-form-phone" placeholder="(00) 00000-0000" placeholderTextColor={colors.textHint} value={formatPhone(phone)} onChangeText={(t) => setPhone(t.replace(/\D/g, "").slice(0, 11))} keyboardType="phone-pad" style={styles.input} />
      <TextInput testID="club-form-cpf" placeholder="CPF (opcional)" placeholderTextColor={colors.textHint} value={formatCPF(cpf)} onChangeText={(t) => setCpf(t.replace(/\D/g, "").slice(0, 11))} keyboardType="number-pad" style={styles.input} />
      {err ? <Text style={styles.errText}>{err}</Text> : null}
      <Pressable testID="club-form-submit" onPress={busy ? undefined : submit} style={[styles.ctaPrimary, busy && { opacity: 0.6 }, { justifyContent: "center" }]}>
        <Text style={styles.ctaPrimaryText}>{busy ? "Enviando..." : "Quero o desconto"}</Text>
      </Pressable>
      <Text style={styles.legalText}>Ao continuar, você concorda em receber comunicações do Moriah Mercado.</Text>
    </View>
  );
}

// ============ Styles ============
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  nav: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.white, borderBottomWidth: 1, borderColor: colors.divider,
    gap: 12, position: "sticky" as any, top: 0, zIndex: 50,
  },
  navDesktop: { paddingHorizontal: 64 },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandText: { fontSize: fontSize.heading, fontWeight: "900", color: colors.primaryDark },
  navLinks: { flexDirection: "row", gap: 28 },
  navLink: { color: colors.textPrimary, fontWeight: "600", fontSize: fontSize.body },
  navBtn: { flexDirection: "row", gap: 6, alignItems: "center", paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.primary },
  navBtnPrimary: { backgroundColor: colors.primary },
  navBtnText: { color: colors.primary, fontWeight: "700" },
  burger: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: colors.primary },

  drawerOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  drawerPanel: { width: "85%", maxWidth: 360, backgroundColor: colors.white, height: "100%", alignSelf: "flex-end" },
  drawerItem: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 14, paddingVertical: 14, borderRadius: radii.md },
  drawerLabel: { fontSize: fontSize.body, color: colors.textPrimary, fontWeight: "600" },

  hero: { padding: spacing.xl, paddingVertical: 64, gap: spacing.xl, backgroundColor: colors.primaryLight, position: "relative", overflow: "hidden" } as any,
  heroDesktop: { paddingHorizontal: 64, paddingVertical: 88, flexDirection: "row", alignItems: "center", minHeight: 580 } as any,
  heroAccent: { position: "absolute" as any, top: -100, right: -100, width: 400, height: 400, borderRadius: 200, backgroundColor: colors.primary, opacity: 0.08 } as any,
  heroChip: { flexDirection: "row", gap: 6, alignItems: "center", alignSelf: "flex-start", backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.pill, ...shadow.card },
  heroChipText: { color: colors.primaryDark, fontWeight: "800", fontSize: 12 },
  heroTitle: { fontSize: 52, fontWeight: "900", color: colors.textPrimary, lineHeight: 58, letterSpacing: -0.5 } as any,
  heroSub: { fontSize: fontSize.title, color: colors.textSecondary, lineHeight: 28 },
  ctaPrimary: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.primary, paddingHorizontal: 24, paddingVertical: 16, borderRadius: radii.pill, alignSelf: "flex-start", ...shadow.card },
  ctaPrimaryText: { color: colors.white, fontWeight: "800", fontSize: fontSize.body },
  ctaSecondary: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 24, paddingVertical: 16, borderRadius: radii.pill, borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.white, alignSelf: "flex-start" },
  ctaSecondaryText: { color: colors.primary, fontWeight: "800", fontSize: fontSize.body },
  statNumber: { fontSize: fontSize.h2, fontWeight: "900", color: colors.primaryDark },
  statLabel: { fontSize: fontSize.small, color: colors.textSecondary, marginTop: 2 },

  heroImageWrap: { position: "relative", borderRadius: 28, overflow: "visible", width: "100%" } as any,
  heroImage: { width: "100%", height: 420, resizeMode: "cover", borderRadius: 28 } as any,
  heroBadge: { position: "absolute" as any, bottom: -16, left: 20, backgroundColor: colors.white, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radii.lg, flexDirection: "row", gap: 10, alignItems: "center", ...shadow.floating } as any,
  heroBadgeIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  heroBadgeTitle: { fontWeight: "900", color: colors.primaryDark, fontSize: fontSize.body },
  heroBadgeSub: { fontSize: 11, color: colors.textSecondary },
  heroBadge2: { position: "absolute" as any, top: 20, right: -16, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radii.pill, flexDirection: "row", gap: 8, alignItems: "center", ...shadow.floating } as any,

  trustBar: { flexDirection: "row", justifyContent: "space-around", alignItems: "center", padding: spacing.lg, backgroundColor: colors.white, borderBottomWidth: 1, borderColor: colors.divider },
  trustItem: { flexDirection: "row", gap: 8, alignItems: "center" },
  trustText: { fontWeight: "700", color: colors.textPrimary, fontSize: 13 },

  section: { paddingHorizontal: spacing.xl, paddingVertical: 64, gap: spacing.xl, alignItems: "center" },
  sectionChip: { backgroundColor: colors.primaryLight, paddingHorizontal: 14, paddingVertical: 6, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.primary, alignSelf: "center" },
  sectionChipText: { color: colors.primaryDark, fontWeight: "800", fontSize: 11, letterSpacing: 1 },
  sectionTitle: { fontSize: 36, fontWeight: "900", color: colors.textPrimary, textAlign: "center", letterSpacing: -0.5 } as any,
  sectionSub: { fontSize: fontSize.title, color: colors.textSecondary, textAlign: "center", lineHeight: 26 },

  productsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 16, justifyContent: "center", width: "100%" },
  productCard: { backgroundColor: colors.white, borderRadius: radii.lg, padding: 12, gap: 8, width: 220, ...shadow.card },
  productImgWrap: { position: "relative", borderRadius: radii.md, overflow: "hidden", aspectRatio: 1, backgroundColor: colors.bg } as any,
  productImg: { width: "100%", height: "100%", resizeMode: "contain", backgroundColor: colors.white } as any,
  productBadge: { position: "absolute" as any, top: 8, right: 8, backgroundColor: colors.savings, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 } as any,
  productBadgeText: { color: colors.white, fontWeight: "900", fontSize: 10, letterSpacing: 0.5 },
  productName: { color: colors.textPrimary, fontWeight: "600", fontSize: 13, lineHeight: 18, minHeight: 36 },
  productPrice: { color: colors.textPrimary, fontWeight: "900", fontSize: fontSize.title },
  productPriceClub: { color: colors.savings, fontWeight: "900", fontSize: fontSize.title },
  productPriceOld: { color: colors.textHint, fontSize: 13, textDecorationLine: "line-through" },
  productPriceHint: { color: colors.primary, fontSize: 12, fontWeight: "700" },
  productUnit: { color: colors.textSecondary, fontSize: 11 },

  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 16, justifyContent: "center", width: "100%" },
  catItem: { width: 140, gap: 8, alignItems: "center", padding: spacing.md, borderRadius: radii.lg, backgroundColor: colors.white, ...shadow.card },
  catCircle: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  catName: { textAlign: "center", fontWeight: "700", color: colors.textPrimary, fontSize: 13 },
  catCount: { textAlign: "center", color: colors.textSecondary, fontSize: 11 },

  benefitsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 20, width: "100%", justifyContent: "center" },
  benefitCard: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: radii.lg, gap: 12, flexBasis: "100%", ...shadow.card },
  benefitIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  benefitTitle: { fontSize: fontSize.title, fontWeight: "800", color: colors.textPrimary },
  benefitDesc: { color: colors.textSecondary, lineHeight: 22 },

  stepsRow: { flexDirection: "row", gap: 24, maxWidth: 1200, width: "100%", justifyContent: "center" },
  stepCard: { flex: 1, minWidth: 240, backgroundColor: colors.white, padding: spacing.lg, borderRadius: radii.lg, gap: 8, alignItems: "flex-start", ...shadow.card },
  stepNum: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  stepNumText: { color: colors.white, fontWeight: "900", fontSize: 18 },
  stepTitle: { fontSize: fontSize.title, fontWeight: "800", color: colors.textPrimary, marginTop: 4 },
  stepDesc: { color: colors.textSecondary, lineHeight: 22 },

  testimonialsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 20, width: "100%", justifyContent: "center" },
  testimonialCard: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: radii.lg, gap: 8, flexBasis: "100%", ...shadow.card },
  testimonialQuote: { color: colors.textPrimary, fontStyle: "italic", lineHeight: 22, fontSize: 15 },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.white, fontWeight: "800" },

  signupCard: { backgroundColor: colors.bg, padding: spacing.xl, borderRadius: radii.lg, maxWidth: 1200, width: "100%", ...shadow.card },
  signupTitle: { fontSize: 36, fontWeight: "900", color: colors.textPrimary, lineHeight: 42, letterSpacing: -0.5 } as any,
  signupSub: { color: colors.textSecondary, fontSize: fontSize.body, lineHeight: 24 },
  signupBullet: { color: colors.textPrimary, fontSize: fontSize.body, fontWeight: "600" },

  formCard: { gap: 12, backgroundColor: colors.white, padding: spacing.xl, borderRadius: radii.lg, ...shadow.card },
  formTitle: { fontSize: fontSize.heading, fontWeight: "900", color: colors.textPrimary },
  formSub: { color: colors.textSecondary, fontSize: 13 },
  input: { backgroundColor: colors.bg, borderRadius: radii.md, borderWidth: 1, borderColor: colors.divider, paddingHorizontal: spacing.md, paddingVertical: 14, fontSize: fontSize.body, color: colors.textPrimary, outlineWidth: 0 } as any,
  errText: { color: colors.savings, fontSize: fontSize.small },
  legalText: { color: colors.textHint, fontSize: 11, textAlign: "center", marginTop: 4 },
  checkBig: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },

  footer: { backgroundColor: "#0e2a1c", paddingHorizontal: spacing.xl, paddingVertical: 64, gap: 32 },
  footerInner: { gap: 32 },
  footerHeading: { color: colors.white, fontWeight: "800", marginBottom: 4, fontSize: fontSize.body },
  footerText: { color: colors.white, opacity: 0.85, fontSize: fontSize.small, lineHeight: 22 },
  socialBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" },
  copyright: { color: colors.white, opacity: 0.6, textAlign: "center", fontSize: 12, paddingTop: 24, borderTopWidth: 1, borderColor: "rgba(255,255,255,0.15)" },

  waFloat: { position: "absolute" as any, bottom: 24, right: 24, width: 56, height: 56, borderRadius: 28, backgroundColor: "#25D366", alignItems: "center", justifyContent: "center", ...shadow.floating, zIndex: 100 } as any,
});
