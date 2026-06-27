# Moriah Mercado - PRD

## Original Problem Statement (Atualizado)
Continue o Site Moriah Mercado. Sistema full-stack FastAPI + MongoDB + integração PDV LEGAL.

### Última iteração (27 Jan 2026)
**Pedido**: API de via dupla (salvar e gravar) para que cadastros no painel ADM (produtos, clientes, fornecedores, grupos, classes, estoque) sejam automaticamente refletidos no PDV LEGAL. Cadastro/edição de produtos com TODOS os campos (imagens, mockup impressoras, tributários). Estoque com ajustes gravados no PDV. Na revisão de NF-e, permitir cadastrar produtos no PDV diretamente, com decisão de lote/individual e estocavel/venda.

## Stack
- Frontend: Expo Router 6 + React Native Web
- Backend: FastAPI + Motor (MongoDB async)
- Database: MongoDB local
- Integração: PDV LEGAL API v1 (https://api.pdvlegal.com.br)

## URLs
- Preview: https://moriah-cotacao-1.preview.emergentagent.com
- Produção: https://moriah-cotacao-1.emergent.host

## Endpoints Backend (PDV via dupla)

### CRUD genérico
- `GET/POST/PUT/DELETE /api/admin/pdv/{entity}` onde entity ∈ {produtos, clientes, fornecedores, grupos, classes, impressoras, tabela_preco}
- POST/PUT em `produtos` aceita campo opcional `_preco` (TabelaPrecoSaveDto) que cria/atualiza tabela de preço da filial no mesmo fluxo
- Encaminha direto para `/v1/{entidade}` do PDV LEGAL

### Estoque
- `POST /api/admin/estoque/{op}` onde op ∈ {entrada, saida, devolucao, inventario}
- Payload: `{codFilial?, dataLancamento?, obsHistorico?, codClassificacao?, codFornecedor?, desconto?, acrescimo?, itens[{codProduto, quantidade, valorUnitario}]}`
- Defaults: codClassificacao entrada=1 (compra), saida=5 (perda), devolucao=13 (ajuste)
- `GET /api/admin/estoque/saldo/{cod}` → consulta saldo

### Recebimento NF-e (auto-cadastro)
- `POST /api/admin/recebimento/xml/parse` → parser NF-e + match por EAN
- `POST /api/admin/recebimento/xml/save` → persiste no Mongo (também auto-saved após parse)
- `POST /api/admin/recebimento/{id}/cadastrar-produto` → cria produto no PDV LEGAL a partir do item, com decisão lote/individual + estocavel/venda + tabela de preço opcional, e atualiza pdv_match

## Frontend (telas com CRUD completo)
- `/admin/produtos` → lista + form completo (ProdutoSaveDto + TabelaPrecoSaveDto): descrição cupom/detalhada, EAN, NCM, CEST, unidade, fator unidade, fornecedor, impressora (mockup KDS), tributos (CFOP/CSOSN/CST/PIS/COFINS), origem, imagem (upload base64), opções (fracionado, balança, baixa estoque, etc.)
- `/admin/clientes`, `/admin/fornecedores` → form completo ClienteSaveDto / FornecedorSaveDto (endereço, contato, conta assinada, IBGE)
- `/admin/grupos`, `/admin/classes` → form com cor/imagem
- `/admin/impressoras` (NOVA) → CRUD impressoras / KDS
- `/admin/estoque` → 4 cards (Entrada/Saída/Devolução/Inventário) + modal com classificação picker + Itens dinâmicos + Saldo lookup
- `/admin/recebimento` → revisão XML com botão "**Cadastrar no PDV**" por item não encontrado: modal completo com decisão individual/conjunto, unidades por fardo, estocável/venda, descrição cupom/detalhada, EAN, grupo (pills), fornecedor (pills), impressora (pills), unidade, NCM, CEST, origem, preço/custo/markup, CFOP, CSOSN, CST, PIS/COFINS

## Verificado (27 Jan 2026)
- ✅ POST `/api/admin/pdv/grupos` cria grupo no PDV (testado: cod=447059)
- ✅ DELETE `/api/admin/pdv/grupos/{cod}` remove
- ✅ POST `/api/admin/pdv/produtos` com `_preco` cria produto + tabela de preço (testado: cod=10244927)
- ✅ POST `/api/admin/estoque/entrada` aceita (precisa codFornecedor>0)
- ✅ GET `/api/admin/estoque/saldo/{cod}` retorna saldo por filial
- ⚠️ PDV LEGAL retorna 500 em `/v1/estoque/saida|devolucao|inventario` para alguns produtos — **bug do servidor PDV LEGAL**, nosso backend repassa o erro corretamente
- ✅ Testing agent: 20/23 cenários OK (3 skipped são bug upstream PDV)

## Backlog
- P1: Hash bcrypt para admin password (hoje plain via env)
- P1: Restringir ALLOWED_ORIGINS em prod
- P2: Adicionar Pydantic models para validar payloads de estoque
- P2: Modularizar server.py (1590 linhas) em admin_pdv.py, admin_estoque.py, admin_recebimento.py
- P2: Cap em pdv_get_all (max_pages=50)
- P2: Tratar 500 do PDV com mensagem amigável "PDV LEGAL indisponível" em vez de repassar texto interno
- P3: Investigar com suporte PDV LEGAL os 500 em estoque/saida/devolucao/inventario
