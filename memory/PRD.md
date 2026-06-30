# Moriah Mercado - PRD

## Original Problem Statement
Sistema full-stack FastAPI + MongoDB + integração via dupla com PDV LEGAL.
Site institucional + painel administrativo + cotações multi-fornecedor + conferência cega de NF-e + clube fidelidade.

## Stack
- Frontend: Expo Router 6 + React Native Web (responsivo mobile/tablet/desktop)
- Backend: FastAPI + Motor (MongoDB async)
- Database: MongoDB local
- Integração: PDV LEGAL API v1 (https://api.pdvlegal.com.br)

## URLs
- Preview: https://moriah-cotacao-1.preview.emergentagent.com
- Produção: https://moriah-cotacao-1.emergent.host

## Iteração mais recente — Edição com dados reais do PDV + Persistência (Feb 2026, iteration_6)

### Novas features
- ✅ **Editar produto agora puxa Markup/Custo/Venda atuais do PDV LEGAL** (tabela_preco da filial padrão) — backend `GET /api/admin/pdv/produtos/{cod}` anexa `_preco` completo + `_estoque_atual` (saldo da filial).
- ✅ **Banner "Estoque atual no PDV: X unidades"** exibido no topo do formulário de edição de produto.
- ✅ **Persistência de rascunho via localStorage** no EntityForm. Chave `entityform_draft_{entity}_{cod||new}`. Salvo automaticamente (debounce 500ms) a cada digitação. Restaurado ao reabrir o modal com banner amarelo "Rascunho não salvo restaurado" + botão **Descartar** (limpa localStorage e recarrega do PDV). Apagado automaticamente ao salvar com sucesso.

## Iteração anterior — Bug fixes + UX (Jan 2026, iteration_5)

### Bugs corrigidos
- ✅ Campos numéricos (preço, custo, markup, qty) **aceitam vírgula E ponto** sem perder texto digitado — novo `NumericField` mantém string local e usa `lastEmittedRef` para evitar atropelar a digitação quando o pai re-emite o mesmo valor.
- ✅ Auto-cálculo do **Preço de Venda** quando usuário digita custo + markup deixando preço vazio. `useEffect` recalcula sempre que `_preco.valorCusto` ou `_preco.markup` mudam; `userEditedValorRef` (useRef) bloqueia sobrescrita se o usuário editar manualmente o preço. Em edição, valor já existente é considerado "do usuário".
- ✅ Campos "Cód. Produto" e "Cód. Fornecedor" em `/admin/estoque` substituídos por **EntitySelect** com busca por nome (dropdown filtrável).
- ✅ Erro 500 opaco do PDV LEGAL → resposta amigável `HTTP 400 + JSON {detail: "O PDV LEGAL retornou erro interno..."}`. Status 400 (não 502) evita interceptação de 5xx pelo proxy/ingress (que devolvia HTML Cloudflare).
- ✅ Tentativas de movimentação fracassadas são gravadas em `db.estoque_movs` com `error` preenchido + `result=null`.

### Features novas
- ✅ Tabela **"Últimas movimentações"** em `/admin/estoque` (GET `/api/admin/estoque/movimentacoes`) — colunas: data, operação (badge colorido), observação, itens, status OK/Erro.
- ✅ Campos `_estoque_inicial` (criação) e `_estoque_ajuste` (edição) no PRODUTO_SCHEMA. Backend extrai e dispara POST `/v1/estoque/inventario` com `quantidadeContada` (warning se PDV falhar).
- ✅ Cadastro de fornecedor via XML NF-e — banner em `/admin/recebimento` quando emit CNPJ não está no PDV; modal pré-preenchido com dados do XML (endereco_emit completo); POST `/api/admin/recebimento/{id}/fornecedor-from-xml` cria no PDV.
- ✅ Máscara CNPJ/CPF (`XX.XXX.XXX/XXXX-XX`) + validação de dígitos (`isValidCnpj`, `isValidCpf`) — feedback ✓/✗ inline em verde/vermelho.
- ✅ Máscara CEP (`XXXXX-XXX`) + auto-preenchimento de endereço via **ViaCEP** (logradouro, bairro, cidade, UF, IBGE).
- ✅ Máscara de telefone (`(XX) XXXXX-XXXX`).
- ✅ NFE Parser extrai `endereco_emit` completo do XML (xLgr, nro, xCpl, xBairro, cMun, xMun, UF, CEP, fone).

### Limitação conhecida (externa)
⚠️ **PDV LEGAL atualmente retorna HTTP 500 para `/v1/estoque/entrada`, `/saida`, `/devolucao`, `/inventario`** — verificado direto na API deles via swagger + curl. Não é bug do app. Nosso código mostra mensagem amigável e loga a tentativa. Quando PDV restabelecer o serviço, o fluxo retoma sem mudanças.

## Endpoints Backend (resumo)
- `GET /api/admin/estoque/movimentacoes?limit=50` — histórico local de tentativas (NOVO)
- `POST /api/admin/estoque/{entrada|saida|devolucao|inventario}` — retorna 400 com mensagem pt-BR em caso de 500 do PDV
- `POST /api/admin/pdv/produtos` — aceita `_preco` e `_estoque_inicial` opcionais
- `PUT /api/admin/pdv/produtos/{cod}` — aceita `_preco` e `_estoque_ajuste`
- `POST /api/admin/recebimento/{id}/fornecedor-from-xml` — cria fornecedor via XML

## Backlog (P1)
- Modularizar `entity-form.tsx` (770 linhas) em `src/fields/{NumericField,CnpjField,CepField,PhoneField,EntitySelect}.tsx`
- Modularizar `server.py` (~2050 linhas) em routers separados
- TTL/rotação para `estoque_movs` (evitar crescimento descontrolado)
- Implementar rota `/login` pública (cliente CPF)
- Bcrypt admin password; restringir ALLOWED_ORIGINS em produção

## Backlog (P2)
- Cache fornecedor por CNPJ em conferir
- Pydantic models para validar payloads
- Dashboard de Margem (top low-markup, histórico custos)
- SEO URLs amigáveis e PWA manifest no site público
- Inverso do auto-cálculo (digitar valor + custo → markup)

## Validações (iteration_5)
- ✅ FIX #1 auto-cálculo: 10×50%=15 OK, 12,99×30%=16,89 OK, override manual preserva valor
- ✅ FIX #2 mensagem amigável 400 JSON via URL pública
- ✅ EntitySelect com busca em /admin/estoque (fornecedor + produto)
- ✅ Tabela movimentações com status OK/Erro
- ✅ NumericField vírgula/ponto sem perder texto
- ✅ CNPJ mask + validação, CEP auto-fill ViaCEP, banner XML supplier
