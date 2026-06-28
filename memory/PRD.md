# Moriah Mercado - PRD

## Original Problem Statement
Sistema full-stack FastAPI + MongoDB + integração via dupla com PDV LEGAL.

### Última iteração (28 Jan 2026)
**Pedido**: garantir gravação na EDIÇÃO de produtos (não só criação), e estender sincronização para COTAÇÕES (aplicar vencedor no PDV LEGAL) e RECEBIMENTOS NF-e (após conferir, gravar entrada de estoque automaticamente).

## Stack
- Frontend: Expo Router 6 + React Native Web
- Backend: FastAPI + Motor (MongoDB async)
- Database: MongoDB local
- Integração: PDV LEGAL API v1

## URLs
- Preview: https://moriah-cotacao-1.preview.emergentagent.com
- Produção: https://moriah-cotacao-1.emergent.host

## Endpoints Backend (Sincronização Via Dupla)

### CRUD Produtos (com tabela_preco)
- `POST /api/admin/pdv/produtos` body inclui `_preco` opcional → cria produto + tabela_preco (POST→PUT fallback)
- `PUT /api/admin/pdv/produtos/{cod}` body inclui `_preco` opcional → busca entry via GET `/v1/tabelapreco/produto/{cod}` para descobrir o `codigo` da entrada, depois PUT→POST fallback
- `_save_tabela_preco(cod_produto, user_preco, prefer_put)`: helper genérico que monta TabelaPrecoSaveDto completo com defaults seguros (codAliquota=24, CFOP=5102, CSOSN=102, cstPisCofins=01) e tenta gravar
- Response retorna `warnings: []` quando há falhas parciais

### Estoque
- `POST /api/admin/estoque/{entrada|saida|devolucao|inventario}` com classificações válidas
- `GET /api/admin/estoque/saldo/{cod_produto}`

### Recebimento NF-e (auto-sync estoque após conferir)
- `POST /api/admin/recebimento/xml/parse` → parser NF-e
- `POST /api/admin/recebimento/xml/save` → persiste em Mongo
- `POST /api/admin/recebimento/{id}/cadastrar-produto` → cria produto no PDV a partir de item NF-e
- `POST /api/admin/recebimento/{id}/conferir` body inclui `sync_pdv:true` (default) → após comparação cega, AUTOMATICAMENTE:
  - Busca `codFornecedor` no PDV pelo CNPJ do emit da NF-e
  - Mapeia `codProduto` via `pdv_match.codigo` de cada item conferido
  - POST `/v1/estoque/entrada` com classificação 1 (Compra), itens conferidos e codFornecedor vinculado
  - Retorna `{relatorio, sync_pdv: {attempted, ok, itens_count, cod_fornecedor, error?}}`

### Cotações (aplicar vencedor)
- `POST /api/admin/cotacoes/{id}/aplicar-vencedor` body:
  ```json
  {
    "winner_supplier": "Distribuidor X",
    "item_overrides": {"<product_id>": "Fornecedor Y"},
    "update_sale_price": true,
    "markup_default": 30
  }
  ```
  Para cada item, busca preço atual no PDV, atualiza `valorCusto` com preço da cotação vencedora, opcionalmente recalcula `valor` (preço venda) usando markup. Retorna `{applied, skipped, errors, results: []}`. Marca cotação como `status: "aplicada"`.

### Aliquotas
- `GET /api/admin/pdv/aliquotas` → lista 75 alíquotas ICMS para popular select (`{codigo, nome}`)

## Frontend
- Schema produto com **entity-select pesquisável** para: Grupo, Fornecedor, Impressora/KDS, Alíquota ICMS (busca dinâmica)
- `/admin/cotacao/[id]` → novo painel "Aplicar vencedor no PDV LEGAL" com seleção de fornecedor, toggle "Recalcular preço de venda" e markup default
- `/admin/recebimento` → após conferir, mostra card "✓ Estoque sincronizado no PDV LEGAL" com itens_count e cod_fornecedor (ou erro se falhar)

## Validações (28 Jan 2026 - testing_agent_v3 iteration_2)
- ✅ POST `/api/admin/pdv/produtos` com `_preco{valor:10,valorCusto:5,markup:100}` → grava entry no PDV com codAliquota=24
- ✅ PUT `/api/admin/pdv/produtos/{cod}` com `_preco{valor:25,valorCusto:15,markup:67}` → atualiza entry SEM warnings (bug do PUT corrigido)
- ✅ Cotação aplicar vencedor: valorCusto vira 9.99 e valor=9.99*1.5=14.99 no PDV
- ✅ Recebimento conferir com sync_pdv=true: grava `/v1/estoque/entrada` com classificação Compra e codFornecedor vinculado
- ✅ GET `/api/admin/pdv/aliquotas` retorna 75 alíquotas
- **Suite test_pdv_dupla_v2.py: 8/8 PASSED**, total 35/35 testes relevantes OK

## Backlog
- P1: Hash bcrypt admin password; restringir ALLOWED_ORIGINS em prod
- P1: **Modularizar server.py** (1916 linhas) em admin_pdv.py / admin_estoque.py / admin_recebimento.py / cotacoes.py
- P2: Adicionar GET `/api/admin/pdv/tabela_preco/produto/{cod}` (proxy) para facilitar inspeção no frontend
- P2: Refatorar `cotacao_aplicar_vencedor` para reaproveitar `_find_tabela_preco_entry` (atualmente duplica lógica)
- P2: Cache de fornecedor por CNPJ em `admin_recv_conferir` (atualmente carrega TODOS via pdv_get_all)
- P2: Pydantic models para validar payloads de `/pdv/produtos` (atualmente aceita dict cru)
- P3: Documentar comportamento quando EAN do conferido ≠ EAN da NF-e (valorUnitario fica 0)
