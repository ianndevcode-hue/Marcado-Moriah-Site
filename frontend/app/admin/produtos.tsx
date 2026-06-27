import React from "react";
import { Text } from "react-native";
import { AdminShell } from "@/src/admin-shell";
import { EntityList } from "@/src/entity-list";
import { colors } from "@/src/theme";

export default function AdminProdutos() {
  return (
    <AdminShell title="Produtos">
      <EntityList
        entity="produtos"
        searchKeys={["descricaoCupom", "descricaoDetalhada", "codigoEAN"]}
        columns={[
          { key: "codigo", label: "Código", width: 100 },
          { key: "descricaoCupom", label: "Descrição (cupom)" },
          { key: "nomeGrupo", label: "Grupo", width: 140 },
          { key: "unidade", label: "Unid.", width: 60 },
          { key: "codigoEAN", label: "EAN", width: 130 },
          {
            key: "status",
            label: "Status",
            width: 80,
            render: (r) => (
              <Text style={{ color: r.status ? colors.primaryDark : colors.savings, fontWeight: "700" }}>
                {r.status ? "Ativo" : "Inativo"}
              </Text>
            ),
          },
        ]}
      />
    </AdminShell>
  );
}
