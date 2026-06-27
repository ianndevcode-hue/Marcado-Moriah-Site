import { Stack } from "expo-router";
import { colors } from "@/src/theme";

export default function ConferenciaLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.primary },
        headerTintColor: colors.white,
        headerTitleStyle: { fontWeight: "800" },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Conferência de Recebimento" }} />
      <Stack.Screen name="[id]" options={{ title: "Conferência Cega" }} />
    </Stack>
  );
}
