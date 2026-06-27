"""Cliente PDV LEGAL — API oficial v1 (https://api.pdvlegal.com.br/index.html).

Documentação Swagger pública. As rotas seguem padrão REST com prefixo /v1/.
Schemas estão em https://api.pdvlegal.com.br/swagger/v1/swagger.json
Token expira em ~12h, é renovado automaticamente. Em 401, força refresh e repete.
"""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Any, Optional

import httpx

from pdv_config import config

logger = logging.getLogger("pdv")

# ---------------- Token service ----------------
_token_cache: Optional[dict] = None
_token_lock = asyncio.Lock()
SAFETY_MARGIN = 5 * 60


async def _request_new_token() -> str:
    if not config.pdv_configured:
        raise RuntimeError("PDV LEGAL não configurado.")
    url = f"{config.pdv_base_url}/token"
    data = {
        "grant_type": "password",
        "client_id": config.pdv_client_id,
        "client_secret": config.pdv_client_secret,
        "username": config.pdv_username,
        "password": config.pdv_password,
    }
    async with httpx.AsyncClient(timeout=20.0) as cli:
        r = await cli.post(
            url, data=data,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        r.raise_for_status()
        body = r.json()
    expires_in = int(body.get("expires_in") or 12 * 60 * 60)
    global _token_cache
    _token_cache = {
        "access_token": body["access_token"],
        "expires_at": time.time() + expires_in,
    }
    logger.info("PDV LEGAL token obtido (exp=%ss)", expires_in)
    return _token_cache["access_token"]


async def get_token() -> str:
    global _token_cache
    if _token_cache and time.time() < _token_cache["expires_at"] - SAFETY_MARGIN:
        return _token_cache["access_token"]
    async with _token_lock:
        if _token_cache and time.time() < _token_cache["expires_at"] - SAFETY_MARGIN:
            return _token_cache["access_token"]
        return await _request_new_token()


async def refresh_token() -> str:
    global _token_cache
    _token_cache = None
    return await get_token()


# ---------------- Rotas oficiais (Swagger /v1/) ----------------
class PdvRoutes:
    # Catálogo
    produtos = "/v1/produtos"
    produto_id = staticmethod(lambda cod: f"/v1/produtos/{cod}")
    grupos = "/v1/grupoprodutos"
    grupo_id = staticmethod(lambda cod: f"/v1/grupoprodutos/{cod}")
    classes = "/v1/classesprodutos"
    classe_id = staticmethod(lambda cod: f"/v1/classesprodutos/{cod}")
    modificador = staticmethod(lambda filial, dt: f"/v1/modificador/{filial}/{dt}")

    # Tabela de preços
    tabela_preco = "/v1/tabelapreco"
    tabela_preco_id = staticmethod(lambda cod: f"/v1/tabelapreco/{cod}")
    tabela_preco_produto = staticmethod(lambda cod: f"/v1/tabelapreco/produto/{cod}")

    # Estoque
    estoque_saldo = staticmethod(lambda cod: f"/v1/estoque/saldo/{cod}")
    estoque = "/v1/estoque"
    estoque_id = staticmethod(lambda cod: f"/v1/estoque/{cod}")
    estoque_entrada = "/v1/estoque/entrada"
    estoque_saida = "/v1/estoque/saida"
    estoque_devolucao = "/v1/estoque/devolucao"
    estoque_inventario = "/v1/estoque/inventario"

    # Clientes
    cliente = "/v1/cliente"
    cliente_id = staticmethod(lambda cod: f"/v1/cliente/{cod}")
    cliente_busca_rapida = staticmethod(lambda busca: f"/v1/cliente/buscarapida/{busca}")

    # Fornecedores
    fornecedor = "/v1/fornecedor"
    fornecedor_id = staticmethod(lambda cod: f"/v1/fornecedor/{cod}")

    # Vendas
    venda = "/v1/venda"
    venda_cupom = staticmethod(lambda c: f"/v1/venda/cupom/{c}")

    # Impostos
    cfop = "/v1/impostos/cfop"
    csosn = "/v1/impostos/csosn"
    cst = "/v1/impostos/cst"
    pis_cofins = "/v1/impostos/piscofins"
    icms = "/v1/impostos/icms"
    unidademedida = "/v1/impostos/unidademedida"
    ncm = staticmethod(lambda cod: f"/v1/impostos/ncm/{cod}")
    cest = staticmethod(lambda cod: f"/v1/impostos/cest/{cod}")

    # Filial e demais
    filial = "/v1/filial"
    forma_pagamento = "/v1/formapagamentopdv"
    ponto_venda = "/v1/pontovenda"
    impressora = "/v1/impressora"
    impressora_id = staticmethod(lambda cod: f"/v1/impressora/{cod}")
    promocoes = "/v1/promocoes"
    xml_nota = "/v1/xmlnota"

    # Localidade
    cep = staticmethod(lambda c: f"/v1/localidade/endereco/{c}")
    cidades = staticmethod(lambda uf: f"/v1/localidade/cidades/{uf}")
    estados = "/v1/localidade/estados"


# ---------------- HTTP wrapper ----------------
async def _request(method: str, path: str, *, params=None, json=None, retried=False) -> Any:
    token = await get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
        "Content-Type": "application/json",
    }
    url = f"{config.pdv_base_url}{path}"
    async with httpx.AsyncClient(timeout=30.0) as cli:
        r = await cli.request(method, url, params=params, json=json, headers=headers)
    if r.status_code == 401 and not retried:
        await refresh_token()
        return await _request(method, path, params=params, json=json, retried=True)
    if r.status_code == 404:
        return None
    r.raise_for_status()
    if not r.content:
        return None
    try:
        return r.json()
    except Exception:
        return None


async def pdv_get(path: str, params: Optional[dict] = None) -> Any:
    return await _request("GET", path, params=params)


async def pdv_post(path: str, data: Optional[dict] = None) -> Any:
    return await _request("POST", path, json=data)


async def pdv_put(path: str, data: Optional[dict] = None) -> Any:
    return await _request("PUT", path, json=data)


async def pdv_delete(path: str) -> Any:
    return await _request("DELETE", path)


async def pdv_get_all(path: str, params: Optional[dict] = None, page_size: int = 200) -> list[dict]:
    """Lê todas as páginas de um endpoint paginado e retorna a lista completa de `data`."""
    page = 1
    out: list[dict] = []
    while True:
        p = dict(params or {})
        p["Pagina"] = page
        p["TamanhoPagina"] = page_size
        body = await pdv_get(path, params=p)
        if not body:
            break
        if isinstance(body, list):
            out.extend(body)
            break
        items = body.get("data") or []
        out.extend(items)
        total_pages = int(body.get("total_pages") or 1)
        if page >= total_pages:
            break
        page += 1
    return out
