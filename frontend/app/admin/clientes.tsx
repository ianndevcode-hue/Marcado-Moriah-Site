import React from "react";
import { AdminShell } from "@/src/admin-shell";
import { EntityList } from "@/src/entity-list";

export default function AdminClientes() {
  return (
    <AdminShell title="Clientes">
      <EntityList
        entity="clientes"
        searchKeys={["nome", "cpfCnpj", "email"]}
        columns={[
          { key: "codigo", label: "Cód.", width: 90 },
          { key: "nome", label: "Nome" },
          { key: "cpfCnpj", label: "CPF/CNPJ", width: 160 },
          { key: "telefone", label: "Telefone", width: 130 },
          { key: "email", label: "Email", width: 220 },
        ]}
      />
    </AdminShell>
  );
}
