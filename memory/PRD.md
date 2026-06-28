# Moriah Mercado - PRD

## Original Problem Statement
Sistema full-stack FastAPI + MongoDB + integração via dupla com PDV LEGAL.
Painel ADM com cadastros (produtos/clientes/fornecedores/grupos/classes/impressoras/estoque), cotações multi-fornecedor e conferência cega de NF-e. Tudo sincronizado bidirecionalmente com PDV LEGAL.

### Última iteração (28 Jan 2026, 13:36 UTC)
**Pedido**: deixar tudo responsivo + limpar dados de teste do admin e PDV LEGAL.

## Stack
- Frontend: Expo Router 6 + React Native Web (responsivo mobile/tablet/desktop)
- Backend: FastAPI + Motor (MongoDB async)
- Database: MongoDB local
- Integração: PDV LEGAL API v1

## URLs
- Preview: https://moriah-cotacao-1.preview.emergentagent.com
- Produção: https://moriah-cotacao-1.emergent.host

## Responsividade (28 Jan 2026)
- **AdminShell**: drawer lateral (mobile <768), rail compacto 72px (tablet 768–1023), sidebar completa 260px (desktop ≥1024). Hamburger menu no topo no mobile abre overlay com nav completa.
- **EntityList**: tabela horizontal no desktop, cards verticais com labels uppercase no mobile. Botões "Editar / Remover" full-width no mobile.
- **EntityForm**: modal compacto centralizado no desktop; tela cheia (100% w/h) no mobile com scroll vertical e botão "Salvar" full-width.
- **Estoque**: 4 cards de operação em grid 2x2 no mobile (flexBasis 47%) / 4 colunas no desktop. Modal fullscreen no mobile.
- **CadastrarProdutoModal** (recebimento): mesmo padrão — fullscreen mobile com scroll.
- **Site público**: hero, benefícios e signup já tinham breakpoints `isDesktop`/`isTablet`. Validado em 414×896 (iPhone 11).

## Limpeza de Dados Teste (28 Jan 2026)
- **PDV LEGAL**: 24 produtos (DEBUG/TESTE/EDIT TEST/VERIF/DELETE) e 1 grupo (GRUPO TESTE PAINEL) removidos via soft-delete.
- **MongoDB**: 4 cotações e 8 recebimentos de testes automatizados removidos.
- **Snapshot final**: 75 alíquotas, 13 grupos, 67 produtos no PDV; 0 cotações/recebimentos no Mongo.

## Endpoints Backend (Sincronização Via Dupla)

### CRUD Produtos (com tabela_preco)
- `POST /api/admin/pdv/produtos` body inclui `_preco` opcional → cria produto + tabela_preco (POST→PUT fallback)
- `PUT /api/admin/pdv/produtos/{cod}` body inclui `_preco` opcional → PUT→POST fallback (usa `_find_tabela_preco_entry` para descobrir `codigo` da entrada)
- `_save_tabela_preco(cod_produto, user_preco, prefer_put)` com defaults seguros (codAliquota=24, CFOP=5102, CSOSN=102, cstPisCofins=01)

### Estoque
- `POST /api/admin/estoque/{entrada|saida|devolucao|inventario}` com classificações válidas
- `GET /api/admin/estoque/saldo/{cod_produto}`

### Recebimento NF-e (auto-sync estoque após conferir)
- `POST /api/admin/recebimento/xml/parse|save|conferir|cadastrar-produto`
- Conferir com `sync_pdv=true` (default) grava /v1/estoque/entrada vinculado ao codFornecedor

### Cotações (aplicar vencedor)
- `POST /api/admin/cotacoes/{id}/aplicar-vencedor` atualiza valorCusto (e opcionalmente valor com markup) de cada produto

### Aliquotas
- `GET /api/admin/pdv/aliquotas` → 75 alíquotas ICMS para popular select

## Validações
- ✅ Backend testing_agent_v3 iteration_2: 8/8 PASSED + 27/28 dos antigos
- ✅ Frontend responsive verificado em 414×896 (mobile), 1568×800 (desktop)
- ✅ Dados de teste removidos de PDV LEGAL e Mongo

## Backlog
- P1: Modularizar server.py (1916 linhas)
- P1: Hash bcrypt admin password; restringir ALLOWED_ORIGINS
- P2: Cache de fornecedor por CNPJ em conferir
- P2: Pydantic models para validar payloads
- P3: Adicionar Dashboard de Margem (top 10 produtos low markup, histórico custos, alerta NF-e mais cara que cotação)
