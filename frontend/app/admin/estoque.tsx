import React from "react";
import { AdminShell } from "@/src/admin-shell";
import { EntityList } from "@/src/entity-list";

export default function AdminEstoque() {
  return (
    <AdminShell title="Estoque">
      <EntityList
        entity="estoque"
        searchKeys={["descricao", "codProduto"]}
        columns={[
          { key: "codProduto", label: "Cód. Prod.", width: 100 },
          { key: "descricao", label: "Produto" },
          { key: "unidade", label: "Unid.", width: 60 },
          { key: "saldoAtual", label: "Saldo", width: 90 },
          { key: "saldoMinimo", label: "Mínimo", width: 90 },
        ]}
      />
    </AdminShell>
  );
}
