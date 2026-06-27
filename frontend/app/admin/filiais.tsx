import React from "react";
import { AdminShell } from "@/src/admin-shell";
import { EntityList } from "@/src/entity-list";

export default function AdminFiliais() {
  return (
    <AdminShell title="Filiais">
      <EntityList
        entity="filiais"
        searchKeys={["nome", "razaoSocial", "cnpj"]}
        columns={[
          { key: "codigo", label: "Cód.", width: 90 },
          { key: "nome", label: "Nome" },
          { key: "razaoSocial", label: "Razão Social" },
          { key: "cnpj", label: "CNPJ", width: 160 },
          { key: "cidade", label: "Cidade", width: 140 },
          { key: "uf", label: "UF", width: 60 },
        ]}
      />
    </AdminShell>
  );
}
