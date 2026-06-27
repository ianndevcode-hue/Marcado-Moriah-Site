import React from "react";
import { AdminShell } from "@/src/admin-shell";
import { EntityList } from "@/src/entity-list";

export default function AdminFornecedores() {
  return (
    <AdminShell title="Fornecedores">
      <EntityList
        entity="fornecedores"
        searchKeys={["razaoSocial", "nomeFantasia", "cnpjCpf"]}
        columns={[
          { key: "codigo", label: "Cód.", width: 90 },
          { key: "razaoSocial", label: "Razão Social" },
          { key: "nomeFantasia", label: "Nome Fantasia" },
          { key: "cnpjCpf", label: "CNPJ/CPF", width: 160 },
          { key: "telefone", label: "Telefone", width: 130 },
        ]}
      />
    </AdminShell>
  );
}
