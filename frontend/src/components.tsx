// Componentes reutilizáveis
import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { Product, formatBRL } from "@/src/api";
import { useStore } from "@/src/store";

const PLACEHOLDER = "https://images.unsplash.com/photo-1604719312566-8912e9227c6a?w=400";

export function MoriahLogo({ size = 36, variant = "green" }: { size?: number; variant?: "green" | "white" }) {
  const src =
    variant === "white"
      ? require("../assets/images/moriah_logo_white.png")
      : require("../assets/images/moriah_logo.png");
  return (
    <Image
      source={src}
      style={{ width: size, height: size * (603 / 783), resizeMode: "contain" }}
      accessibilityLabel="Moriah Mercado"
    />
  );
}

export function MoriahBrandMark({ size = 56 }: { size?: number }) {
  // Logo branca centralizada num círculo verde — usado em destaques
  return (
    <View style={[markStyles.wrap, { width: size, height: size, borderRadius: size / 2 }]}>
      <Image
        source={require("../assets/images/moriah_logo_white.png")}
        style={{ width: size * 0.78, height: size * 0.78 * (603 / 783), resizeMode: "contain" }}
      />
    </View>
  );
}

const markStyles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
});

export function PriceBlock({ product, compact = false }: { product: Product; compact?: boolean }) {
  const { isClubMember } = useStore();
  const hasClub = product.club_price != null && product.club_price < product.regular_price;
  const effective = isClubMember && hasClub ? product.club_price! : product.regular_price;
  const noPrice = !product.regular_price || product.regular_price <= 0;

  if (noPrice) {
    return (
      <View>
        <Text style={[priceStyles.price, compact && { fontSize: 14 }, { color: colors.textSecondary, fontWeight: "700" }]}>
          Sob consulta
        </Text>
        <Text style={{ fontSize: 10, color: colors.textHint }}>Pergunte na loja</Text>
      </View>
    );
  }

  return (
    <View>
      {hasClub && (
        <Text testID="product-regular-price" style={[priceStyles.regular, compact && { fontSize: 11 }]}>
          {formatBRL(product.regular_price)}
        </Text>
      )}
      <Text testID="product-effective-price" style={[priceStyles.price, compact && { fontSize: 16 }]}>
        {formatBRL(effective)}
      </Text>
      {hasClub && (
        <View style={priceStyles.clubTag}>
          <Ionicons name="pricetag" size={10} color={colors.primaryDark} />
          <Text style={priceStyles.clubText}>
            {isClubMember ? "Preço Clube" : `Sócios: ${formatBRL(product.club_price!)}`}
          </Text>
        </View>
      )}
    </View>
  );
}
const priceStyles = StyleSheet.create({
  regular: {
    fontSize: 12,
    color: colors.textSecondary,
    textDecorationLine: "line-through",
  },
  price: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.textPrimary,
  },
  clubTag: {
    marginTop: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.sm,
    alignSelf: "flex-start",
  },
  clubText: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.primaryDark,
  },
});

export function ProductCard({ product }: { product: Product }) {
  const router = useRouter();
  const { addToCart, getQty, setQuantity } = useStore();
  const qty = getQty(product.id);

  return (
    <Pressable
      testID={`product-card-${product.id}`}
      onPress={() => router.push(`/product/${product.id}`)}
      style={({ pressed }) => [cardStyles.card, pressed && { opacity: 0.85 }]}
    >
      <View style={cardStyles.imageWrap}>
        <Image source={{ uri: product.image_url || PLACEHOLDER }} style={cardStyles.image} />
        {product.club_price != null && product.club_price < product.regular_price && (
          <View style={cardStyles.badge}>
            <Text style={cardStyles.badgeText}>
              -{Math.round(((product.regular_price - product.club_price) / product.regular_price) * 100)}%
            </Text>
          </View>
        )}
      </View>
      <View style={{ padding: spacing.sm, gap: 2 }}>
        <Text numberOfLines={2} style={cardStyles.name}>{product.name}</Text>
        {product.brand ? <Text style={cardStyles.brand}>{product.brand}</Text> : null}
        <PriceBlock product={product} compact />
        <View style={{ marginTop: 6 }}>
          {qty > 0 ? (
            <View style={cardStyles.stepper}>
              <Pressable
                testID={`product-${product.id}-decrement`}
                onPress={() => setQuantity(product.id, qty - 1)}
                style={cardStyles.stepBtn}
              >
                <Ionicons name="remove" size={16} color={colors.white} />
              </Pressable>
              <Text style={cardStyles.stepQty}>{qty}</Text>
              <Pressable
                testID={`product-${product.id}-increment`}
                onPress={() => setQuantity(product.id, qty + 1)}
                style={cardStyles.stepBtn}
              >
                <Ionicons name="add" size={16} color={colors.white} />
              </Pressable>
            </View>
          ) : (
            <Pressable
              testID={`product-${product.id}-add`}
              onPress={() => addToCart(product, 1)}
              style={cardStyles.addBtn}
            >
              <Ionicons name="cart" size={14} color={colors.white} />
              <Text style={cardStyles.addText}>Adicionar</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    overflow: "hidden",
    ...shadow.card,
  },
  imageWrap: { position: "relative", backgroundColor: "#eef2f3" },
  image: { width: "100%", height: 130, resizeMode: "cover" },
  badge: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: colors.savings,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.sm,
  },
  badgeText: { color: colors.white, fontWeight: "800", fontSize: 11 },
  name: { fontSize: 13, fontWeight: "600", color: colors.textPrimary, minHeight: 36 },
  brand: { fontSize: 11, color: colors.textSecondary },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: colors.primary,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  addText: { color: colors.white, fontSize: 13, fontWeight: "700" },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.primary,
    borderRadius: radii.sm,
    paddingHorizontal: 4,
    height: 32,
  },
  stepBtn: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  stepQty: { color: colors.white, fontWeight: "800", fontSize: 14 },
});

export function CategoryChip({
  label,
  active,
  onPress,
  testID,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  testID?: string;
}) {
  return (
    <Pressable testID={testID} onPress={onPress} style={[chipStyles.chip, active && chipStyles.chipActive]}>
      <Text style={[chipStyles.text, active && chipStyles.textActive]}>{label}</Text>
    </Pressable>
  );
}
const chipStyles = StyleSheet.create({
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.divider,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  chipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  text: { color: colors.textSecondary, fontWeight: "600", fontSize: 13 },
  textActive: { color: colors.primaryDark },
});

export function EmptyState({ icon = "cart-outline", title, subtitle }: { icon?: any; title: string; subtitle?: string }) {
  return (
    <View style={emptyStyles.wrap}>
      <View style={emptyStyles.iconWrap}>
        <Ionicons name={icon} size={48} color={colors.primary} />
      </View>
      <Text style={emptyStyles.title}>{title}</Text>
      {subtitle ? <Text style={emptyStyles.sub}>{subtitle}</Text> : null}
    </View>
  );
}
const emptyStyles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.sm },
  iconWrap: {
    width: 96, height: 96, borderRadius: 48,
    backgroundColor: colors.primaryLight,
    alignItems: "center", justifyContent: "center",
  },
  title: { fontSize: fontSize.title, fontWeight: "700", color: colors.textPrimary, textAlign: "center" },
  sub: { fontSize: fontSize.small, color: colors.textSecondary, textAlign: "center" },
});

export function PrimaryButton({
  title,
  onPress,
  testID,
  icon,
  disabled,
  style,
}: {
  title: string;
  onPress?: () => void;
  testID?: string;
  icon?: any;
  disabled?: boolean;
  style?: any;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [
        btnStyles.btn,
        disabled && { opacity: 0.5 },
        pressed && !disabled && { opacity: 0.85 },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={18} color={colors.white} /> : null}
      <Text style={btnStyles.text}>{title}</Text>
    </Pressable>
  );
}
const btnStyles = StyleSheet.create({
  btn: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 14,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { color: colors.white, fontWeight: "800", fontSize: fontSize.body },
});
