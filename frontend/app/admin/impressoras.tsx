import React from "react";
import { Text } from "react-native";
import { AdminShell } from "@/src/admin-shell";
import { EntityList } from "@/src/entity-list";
import { colors } from "@/src/theme";

export default function AdminImpressoras() {
  return (
    <AdminShell title="Impressoras / KDS">
      <EntityList
        entity="impressoras"
        searchKeys={["nome"]}
        columns={[
          { key: "codigo", label: "Código", width: 90 },
          { key: "nome", label: "Nome" },
          {
            key: "kds",
            label: "Tipo",
            width: 120,
            render: (r) => (
              <Text style={{ color: r.kds ? colors.primaryDark : colors.textSecondary, fontWeight: "700" }}>
                {r.kds ? "KDS (Display)" : "Impressora"}
              </Text>
            ),
          },
        ]}
      />
    </AdminShell>
  );
}
