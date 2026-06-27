import React from "react";
import { AdminShell } from "@/src/admin-shell";
import { EntityList } from "@/src/entity-list";

export default function AdminClasses() {
  return (
    <AdminShell title="Classes de Produtos">
      <EntityList
        entity="classes"
        searchKeys={["nome"]}
        columns={[
          { key: "codigo", label: "Código", width: 90 },
          { key: "nome", label: "Nome" },
          { key: "ordem", label: "Ordem", width: 80 },
        ]}
      />
    </AdminShell>
  );
}
