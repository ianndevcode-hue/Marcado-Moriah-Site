# Moriah Mercado - PRD

## Original Problem Statement
Continue o Site Moriah Mercado.

CONTEXTO: Site full-stack FastAPI + MongoDB + integração PDV LEGAL API.

JÁ ESTÁ PRONTO E TESTADO (não precisa criar nada novo):
- Login cliente por CPF (/login)
- Cadastro cliente (/register)
- Site institucional (/site)
- Painel admin completo (/admin)
- Sistema de cotação multi-fornecedor (/admin/cotacoes, /cotacao/[token])
- Conferência cega NF-e individual/conjunto (/admin/recebimento, /conferencia)

TAREFA: Apenas DEPLOYAR a versão WEB para gerar URL pública estável
do site institucional, painel admin, cotação pública e conferência.

## Stack
- Frontend: Expo Router 6 + React Native Web (yarn start → expo start --web --port 3000)
- Backend: FastAPI + Motor (MongoDB async) on port 8001 (uvicorn via supervisor)
- Database: MongoDB local
- Integração: PDV LEGAL API v1 (https://api.pdvlegal.com.br)

## Public URL
https://moriah-cotacao-1.preview.emergentagent.com

## Routes (Frontend)
| Route | Description |
|-------|-------------|
| `/` | Redirects to /site |
| `/site` | Site institucional do Clube Moriah |
| `/admin/login` | Login do painel administrativo |
| `/admin/dashboard` | Dashboard com dados do PDV LEGAL |
| `/admin/produtos` | Gestão de produtos |
| `/admin/cotacoes` | Sistema de cotação multi-fornecedor |
| `/admin/recebimento` | Conferência cega de NF-e |
| `/cotacao/{token}` | Página pública para fornecedor responder cotação |
| `/conferencia` | App de conferência para funcionários |

## Deploy Setup (Web, 27 Jan 2026)
- Imported moriah-web-export.zip (Expo Router web app + FastAPI backend)
- Configured /app/backend/.env with real PDV LEGAL credentials, JWT, admin email/password
- Configured /app/frontend/.env with REACT_APP_BACKEND_URL + EXPO_PUBLIC_BACKEND_URL
- Slimmed backend requirements.txt (removed unused litellm/emergentintegrations causing conflicts)
- Updated package.json: `expo start --web --port 3000` to bind Expo dev server to port 3000 (supervisor)
- Installed missing deps: react-native-worklets@0.5.1, expo-splash-screen@~31.0.13
- Resolved @react-navigation/native version mismatch (root 7.1.8 → 7.3.4) that caused
  "Couldn't find a LinkingContext context" runtime error on web

## Verified Endpoints
- `GET /api/health` → `{"status":"ok","pdv_configured":true,...}` ✅
- `POST /api/admin/login` (admin@moriahmercado.com / Moriah@2026) → JWT token ✅
- Frontend `/site`, `/admin/login`, `/conferencia`, `/cotacao/{token}` all render ✅

## Backlog (P1/P2)
- P1: Add admin password hashing (currently plain comparison via env)
- P1: Restrict ALLOWED_ORIGINS in production (currently *)
- P2: Add backend health check for MongoDB connectivity
- P2: Add `expo export --platform web` static build serving via nginx for production
