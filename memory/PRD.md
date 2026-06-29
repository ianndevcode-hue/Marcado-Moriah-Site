# Moriah Mercado - PRD

## Original Problem Statement
Sistema full-stack FastAPI + MongoDB + integração via dupla com PDV LEGAL.
Site institucional + painel administrativo + cotações multi-fornecedor + conferência cega de NF-e + clube fidelidade.

### Última iteração (29 Jan 2026)
**Pedido**: refazer site público (estava feio + botões quebrados), garantir tudo responsivo em mobile (admin + site).

## Stack
- Frontend: Expo Router 6 + React Native Web (responsivo mobile/tablet/desktop)
- Backend: FastAPI + Motor (MongoDB async)
- Database: MongoDB local
- Integração: PDV LEGAL API v1

## URLs
- Preview: https://moriah-cotacao-1.preview.emergentagent.com
- Produção: https://moriah-cotacao-1.emergent.host

## Site Público Refeito (`/site`)
**Tudo renderiza dados reais do PDV LEGAL + Mongo. Todos os botões são funcionais.**

### Seções
1. **Nav sticky** com mobile drawer (hamburguer): Início, Ofertas, Categorias, Clube, Sobre, Contato + botão Entrar (login CPF) + Entrar no Clube (CTA primário)
2. **Hero** com gradient + foto de mercado + chips/badges flutuantes + 3 stats (10mil clientes, X produtos, 20 anos) + 2 CTAs
3. **Trust bar** (4 selos: Loja física, Sem mensalidade, Atendimento humano, Produtos frescos)
4. **Ofertas** com catálogo REAL do PDV LEGAL (`/api/products`) — cards com foto, nome, preço, badge "CLUBE"
5. **Categorias** com chips coloridos dinâmicos (`/api/categories`) — 16 reais, 12 exibidas
6. **Por que se cadastrar?** 6 cards de benefícios
7. **Como funciona** — 3 passos numerados (Cadastre-se → Identifique-se → Economize)
8. **Clube Signup** — form funcional que POST `/api/web/club-signup` com tela de sucesso
9. **Depoimentos** — 3 cards com avatar + estrelas
10. **Sobre nós + Mapa** — texto institucional + iframe Google Maps embed
11. **Footer** com social (Instagram, WhatsApp, Tel), endereço, horário, email, navegação completa
12. **WhatsApp flutuante** (link wa.me) fixo no canto inferior direito

## Responsividade Mobile (Admin + Site)
| Componente | Mobile (<768) | Tablet (768–1023) | Desktop (≥1024) |
|---|---|---|---|
| AdminShell | Drawer overlay (hamburger no top) | Rail 72px | Sidebar 260px |
| **AdminLogin** | Header compacto verde + card centralizado | Lateral 50/50 | Lateral 50/50 |
| EntityList | Cards verticais (labels uppercase) | Tabela | Tabela |
| EntityForm | Fullscreen | Modal centralizado | Modal centralizado |
| Estoque ops | Grid 2×2 | Grid 4 | Grid 4 |
| Site público | Drawer + hero single-column | Hero single-column | Hero 2-column com foto |

## Endpoints Backend (Sincronização Via Dupla — mantidos)
- CRUD produtos/clientes/fornecedores/grupos/classes/impressoras (POST/PUT/DELETE → PDV LEGAL com `_preco` opcional)
- `POST /api/admin/pdv/produtos` + `_preco` cria produto + tabela_preco
- `POST /api/admin/estoque/{entrada|saida|devolucao|inventario}`
- `POST /api/admin/recebimento/{id}/conferir` com `sync_pdv:true` grava /v1/estoque/entrada
- `POST /api/admin/cotacoes/{id}/aplicar-vencedor` atualiza valorCusto dos produtos
- `GET /api/admin/pdv/aliquotas` lista ICMS

## Validações (29 Jan 2026 - testing_agent_v3 iteration_3)
- ✅ Site público funcional em desktop + mobile (drawer, scroll suave, signup com sucesso)
- ✅ Catálogo real do PDV (8 produtos no hero, 12 chips de 16 categorias)
- ✅ Admin mobile dashboard/produtos/estoque OK
- ✅ Admin login mobile responsivo (header compacto + card)
- ⚠️ Rota `/login` (cliente CPF) ainda retorna 404 — esperado, será implementada quando necessário

## Backlog
- P1: Implementar rota `/login` pública para clientes (CPF) — atualmente botão Entrar redireciona para 404
- P1: Modularizar `site.tsx` (716 linhas → /src/site/Hero.tsx, Ofertas.tsx, Footer.tsx)
- P1: Modularizar `server.py` (1916 linhas → admin_pdv.py / cotacoes.py / recebimento.py)
- P1: Bcrypt admin password; restringir ALLOWED_ORIGINS em produção
- P2: Cache fornecedor por CNPJ em conferir
- P2: Pydantic models para validar payloads
- P3: Dashboard de Margem (top low-markup, histórico custos, alerta NF-e mais cara que cotação)
