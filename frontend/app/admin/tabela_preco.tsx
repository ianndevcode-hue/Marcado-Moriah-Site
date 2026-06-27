import React from "react";
import { Text } from "react-native";
import { AdminShell } from "@/src/admin-shell";
import { EntityList } from "@/src/entity-list";
import { formatBRL } from "@/src/api";
import { colors } from "@/src/theme";

export default function AdminTabelaPreco() {
  return (
    <AdminShell title="Tabela de Preço">
      <EntityList
        entity="tabela_preco"
        searchKeys={["descrCupom", "codigo"]}
        columns={[
          { key: "codigo", label: "Cód. Prod.", width: 100 },
          { key: "descrCupom", label: "Produto" },
          { key: "unidade", label: "Unid.", width: 60 },
          {
            key: "valor",
            label: "Preço",
            width: 110,
            render: (r) => (
              <Text style={{ fontWeight: "800", color: r.valor > 0 ? colors.primaryDark : colors.textHint }}>
                {r.valor > 0 ? formatBRL(r.valor) : "Sem preço"}
              </Text>
            ),
          },
          {
            key: "valorPromo",
            label: "Promo",
            width: 110,
            render: (r) =>
              r.valorPromo > 0 ? (
                <Text style={{ fontWeight: "700", color: colors.savings }}>{formatBRL(r.valorPromo)}</Text>
              ) : (
                <Text style={{ color: colors.textHint }}>—</Text>
              ),
          },
        ]}
      />
    </AdminShell>
  );
}
