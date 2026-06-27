import React from "react";
import { View, Text } from "react-native";
import { AdminShell } from "@/src/admin-shell";
import { EntityList } from "@/src/entity-list";

export default function AdminGrupos() {
  return (
    <AdminShell title="Grupos de Produtos">
      <EntityList
        entity="grupos"
        searchKeys={["nome"]}
        columns={[
          { key: "codigo", label: "Código", width: 90 },
          { key: "nome", label: "Nome" },
          {
            key: "corIcone",
            label: "Cor",
            width: 80,
            render: (r) =>
              r.corIcone ? (
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: `#${r.corIcone}` }} />
              ) : (
                <Text>—</Text>
              ),
          },
          { key: "ordem", label: "Ordem", width: 80 },
          { key: "totalProdutos", label: "Produtos", width: 100 },
        ]}
      />
    </AdminShell>
  );
}
