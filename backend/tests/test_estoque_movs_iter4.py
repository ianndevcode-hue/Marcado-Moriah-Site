"""Iteration 4 backend tests:
- GET /api/admin/estoque/movimentacoes returns {data, total}
- POST /api/admin/estoque/saida -> 502 with pt-BR detail when PDV 500 (or 200 if PDV OK)
- POST /api/admin/pdv/produtos with _preco and _estoque_inicial
"""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://moriah-cotacao-1.preview.emergentagent.com").rstrip("/")
ADMIN_EMAIL = "admin@moriahmercado.com"
ADMIN_PASSWORD = "Moriah@2026"


@pytest.fixture(scope="module")
def auth():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    r = s.post(f"{BASE_URL}/api/admin/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=30)
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text}"
    token = r.json()["token"]
    s.headers.update({"Authorization": f"Bearer {token}"})
    return s


def test_estoque_movimentacoes_endpoint(auth):
    r = auth.get(f"{BASE_URL}/api/admin/estoque/movimentacoes?limit=20", timeout=30)
    assert r.status_code == 200, f"{r.status_code} {r.text[:300]}"
    body = r.json()
    assert "data" in body
    assert "total" in body
    assert isinstance(body["data"], list)
    if body["data"]:
        sample = body["data"][0]
        assert "op" in sample
        assert "payload" in sample
        assert "created_at" in sample
        # mongo _id deve estar excluído
        assert "_id" not in sample


def test_estoque_saida_pt_br_error_and_movs_log(auth):
    """POST /saida com PDV indisponível deve retornar 502 com mensagem pt-BR e gravar log."""
    payload = {
        "codClassificacao": 5,
        "obsHistorico": f"TEST_AUTO_{int(time.time())}",
        "itens": [{"codProduto": 10248000, "quantidade": 1, "valorUnitario": 0}],
    }
    r = auth.post(f"{BASE_URL}/api/admin/estoque/saida", json=payload, timeout=60)
    # acceptable: 200 (PDV ok) or 502 (PDV 500 traduzido)
    if r.status_code == 200:
        pytest.skip("PDV LEGAL aceitou saida; nao foi possivel testar branch 502.")
    assert r.status_code in (502, 400, 422), f"esperado 502/4xx amigavel; got {r.status_code} {r.text[:300]}"
    if r.status_code == 502:
        ctype = (r.headers.get("content-type") or "").lower()
        if "application/json" in ctype:
            body = r.json()
            detail = body.get("detail", "")
            assert "PDV LEGAL" in detail or "PDV" in detail, f"mensagem nao em pt-BR: {detail}"
            assert "erro interno" in detail.lower() or "configurad" in detail.lower()
        else:
            # PROXY/CDN substituiu o body JSON do backend por uma pagina HTML generica de 502.
            # Frontend nao recebera a mensagem amigavel pt-BR.
            pytest.fail(
                "BUG INFRA: Backend retorna 502 JSON com pt-BR localmente, mas o proxy publico "
                "(Cloudflare/Emergent ingress) substitui por uma pagina HTML generica '502 Bad Gateway'. "
                "Solucao: usar status 400/422/409 (4xx) ou 200 com {ok:false,error} para que a mensagem "
                "amigavel chegue ao frontend. Content-Type recebido: " + ctype
            )

    # Verify falha foi logada em movimentacoes
    rm = auth.get(f"{BASE_URL}/api/admin/estoque/movimentacoes?limit=20", timeout=30)
    assert rm.status_code == 200
    movs = rm.json().get("data", [])
    # busca o doc recém criado pela obsHistorico do payload
    found = next((m for m in movs if (m.get("payload") or {}).get("obsHistorico") == payload["obsHistorico"]), None)
    assert found is not None, "movimentacao falhada deveria estar logada"
    assert found.get("op") == "saida"
    if r.status_code >= 500:
        assert found.get("error"), "log de falha deve ter campo 'error' preenchido"
        assert found.get("result") in (None, {}), "result deve ser None em falha"


def test_create_produto_with_preco_and_estoque_inicial(auth):
    """Criar produto novo c/ _preco e _estoque_inicial. Aceitavel warning 'estoque_inicial: PDV xxx'."""
    # busca um grupo existente
    rg = auth.get(f"{BASE_URL}/api/admin/pdv/grupos?page=1&page_size=5", timeout=30)
    assert rg.status_code == 200
    grupos = rg.json().get("data") or []
    cod_grupo = None
    for g in grupos:
        cod_grupo = g.get("codigo") or g.get("Codigo")
        if cod_grupo:
            break
    if not cod_grupo:
        pytest.skip("Sem grupos disponiveis para teste")

    payload = {
        "descricaoCupom": f"TST_AUTO_PRC_{int(time.time())}"[:30],
        "descricaoDetalhada": "Test auto preco estoque inicial",
        "unidade": "UN",
        "codGrupo": int(cod_grupo) if str(cod_grupo).isdigit() else cod_grupo,
        "codigoNCM": "21069090",
        "status": True,
        "eServico": False,
        "baixaEstoque": True,
        "permiteDesconto": True,
        "mostraPrecoVenda": True,
        "origem": "0",
        "fatorUnidade": 1.0,
        "tipoBaixaEstoque": 0,
        "fracionado": False,
        "balanca": False,
        "_preco": {"valorCusto": 10, "valor": 15, "codAliquota": 24},
        "_estoque_inicial": 5,
    }
    r = auth.post(f"{BASE_URL}/api/admin/pdv/produtos", json=payload, timeout=60)
    assert r.status_code == 200, f"create produto: {r.status_code} {r.text[:400]}"
    body = r.json()
    cod = body.get("codigo") or body.get("Codigo") or body.get("id")
    assert cod, f"produto criado sem codigo: {body}"

    # warnings sao aceitaveis
    warnings = body.get("warnings") or []
    print(f"PRODUTO criado cod={cod} warnings={warnings}")

    # cleanup
    try:
        auth.delete(f"{BASE_URL}/api/admin/pdv/produtos/{cod}", timeout=30)
    except Exception:
        pass
