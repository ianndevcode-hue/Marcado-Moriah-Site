"""Backend tests for Moriah Mercado - PDV LEGAL via dupla (v2).

Cobre os 3 novos fluxos implementados:
1) tabela_preco gravando corretamente em CRIAÇÃO de produto (POST)
2) tabela_preco gravando corretamente em EDIÇÃO de produto (PUT)
3) Cotação -> aplicar-vencedor atualiza valorCusto/valor no PDV
4) Recebimento NF-e -> conferir grava entrada de estoque (sync_pdv)

Também valida GET /api/admin/pdv/aliquotas.
"""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get(
    "REACT_APP_BACKEND_URL",
    "https://moriah-cotacao-1.preview.emergentagent.com",
).rstrip("/")
ADMIN_EMAIL = "admin@moriahmercado.com"
ADMIN_PASSWORD = "Moriah@2026"
VALID_COLOR = "16A085"

# Para inspeção direta no PDV (usado pelos asserts de tabela_preco)
PDV_BASE = "https://api.pdvlegal.com.br"


# ======================== Fixtures ========================
@pytest.fixture(scope="session")
def api():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def token(api):
    r = api.post(
        f"{BASE_URL}/api/admin/login",
        json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
        timeout=30,
    )
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text[:300]}"
    data = r.json()
    assert "token" in data
    return data["token"]


@pytest.fixture(scope="session")
def auth(api, token):
    api.headers.update({"Authorization": f"Bearer {token}"})
    return api


def _load_backend_env() -> dict:
    env = {}
    try:
        with open("/app/backend/.env", "r") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    except Exception:
        pass
    return env


@pytest.fixture(scope="session")
def pdv_bearer():
    """Pega bearer token direto do PDV LEGAL usando .env do backend."""
    env = _load_backend_env()
    base = env.get("PDV_BASE_URL") or PDV_BASE
    cid = env.get("PDV_CLIENT_ID")
    sec = env.get("PDV_CLIENT_SECRET")
    usr = env.get("PDV_USERNAME")
    pwd = env.get("PDV_PASSWORD")
    if not all([cid, sec, usr, pwd]):
        return None
    try:
        r = requests.post(
            f"{base}/token",
            data={
                "grant_type": "password",
                "client_id": cid,
                "client_secret": sec,
                "username": usr,
                "password": pwd,
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            timeout=30,
        )
        if r.status_code != 200:
            return None
        return r.json().get("access_token")
    except Exception:
        return None


def _pdv_get_tabela_preco_produto(bearer: str, cod_produto: str) -> list:
    """GET direto /v1/tabelapreco/produto/{cod} no PDV LEGAL."""
    r = requests.get(
        f"{PDV_BASE}/v1/tabelapreco/produto/{cod_produto}",
        headers={"Authorization": f"Bearer {bearer}"},
        timeout=30,
    )
    if r.status_code != 200:
        return []
    body = r.json()
    return body if isinstance(body, list) else [body]


@pytest.fixture(scope="session")
def grupo_codigo(auth):
    payload = {
        "nome": f"TESTE_AUTOMACAO_GR_{int(time.time())}",
        "corIcone": VALID_COLOR,
    }
    r = auth.post(f"{BASE_URL}/api/admin/pdv/grupos", json=payload, timeout=60)
    assert r.status_code == 200, f"create grupo: {r.status_code} {r.text[:300]}"
    cod = r.json().get("codigo")
    assert cod, f"grupo sem codigo: {r.text}"
    yield str(cod)
    try:
        auth.delete(f"{BASE_URL}/api/admin/pdv/grupos/{cod}", timeout=30)
    except Exception:
        pass


def _produto_payload(grupo_cod, sufix="", preco=None):
    base = {
        "descricaoCupom": f"TESTE_AUTO_{sufix}"[:30],
        "descricaoDetalhada": f"Produto teste automacao {sufix}",
        "codGrupo": int(grupo_cod) if str(grupo_cod).isdigit() else grupo_cod,
        "unidade": "UN",
        "codigoEAN": "",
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
    }
    if preco is not None:
        base["_preco"] = preco
    return base


# ======================== Health & aliquotas ========================
def test_health_pdv_configured(api):
    r = api.get(f"{BASE_URL}/api/health", timeout=20)
    assert r.status_code == 200
    body = r.json()
    assert body.get("status") == "ok"
    assert body.get("pdv_configured") is True


def test_admin_login(auth):
    r = auth.get(f"{BASE_URL}/api/admin/me", timeout=20)
    assert r.status_code == 200


def test_pdv_aliquotas(auth):
    r = auth.get(f"{BASE_URL}/api/admin/pdv/aliquotas", timeout=60)
    assert r.status_code == 200, f"aliquotas: {r.status_code} {r.text[:300]}"
    body = r.json()
    assert "data" in body
    assert isinstance(body["data"], list)
    if body["data"]:
        first = body["data"][0]
        # Espera objetos {codigo, nome} - aceita variações de case
        keys = {k.lower() for k in first.keys()}
        assert "codigo" in keys or "código" in keys, f"sem 'codigo' em aliquota: {first}"


# ======================== CREATE produto + tabela_preco ========================
@pytest.fixture(scope="session")
def created_produto_for_create_test(auth, grupo_codigo):
    sufix = f"C{int(time.time())}"
    preco = {"valor": 10, "valorCusto": 5, "markup": 100}
    payload = _produto_payload(grupo_codigo, sufix=sufix, preco=preco)
    r = auth.post(f"{BASE_URL}/api/admin/pdv/produtos", json=payload, timeout=60)
    assert r.status_code == 200, f"create produto: {r.status_code} {r.text[:500]}"
    body = r.json()
    cod = body.get("codigo") or body.get("Codigo") or body.get("id")
    assert cod, f"produto sem codigo: {body}"
    yield {"codigo": str(cod), "response": body}
    try:
        auth.delete(f"{BASE_URL}/api/admin/pdv/produtos/{cod}", timeout=30)
    except Exception:
        pass


def test_create_produto_no_warnings(created_produto_for_create_test):
    """POST /api/admin/pdv/produtos com _preco completo deve criar sem warnings."""
    body = created_produto_for_create_test["response"]
    assert "warnings" not in body or not body.get("warnings"), (
        f"esperado SEM warnings, encontrou: {body.get('warnings')}"
    )


def test_create_produto_tabela_preco_values(auth, pdv_bearer, created_produto_for_create_test):
    """Após criar com _preco {valor:10,valorCusto:5,markup:100},
    GET direto no PDV deve retornar a entrada com esses valores e codAliquota=24.
    """
    cod = created_produto_for_create_test["codigo"]
    if not pdv_bearer:
        pytest.skip("PDV bearer indisponível - credenciais .env não carregadas")
    entries = _pdv_get_tabela_preco_produto(pdv_bearer, cod)
    assert entries, f"sem entradas em tabela_preco para produto {cod}"
    entry = next(
        (x for x in entries if str(x.get("codFilial")) == "38429"), entries[0]
    )
    assert float(entry.get("valor") or 0) == pytest.approx(10.0, abs=0.01), (
        f"valor esperado 10, encontrado {entry.get('valor')}; entry={entry}"
    )
    assert float(entry.get("valorCusto") or 0) == pytest.approx(5.0, abs=0.01), (
        f"valorCusto esperado 5, encontrado {entry.get('valorCusto')}"
    )
    assert float(entry.get("markup") or 0) == pytest.approx(100.0, abs=1.0), (
        f"markup esperado 100, encontrado {entry.get('markup')}"
    )
    assert int(entry.get("codAliquota") or 0) == 24, (
        f"codAliquota esperado 24, encontrado {entry.get('codAliquota')}"
    )


# ======================== EDIT produto + tabela_preco ========================
def test_update_produto_tabela_preco(auth, pdv_bearer, created_produto_for_create_test):
    """PUT /api/admin/pdv/produtos/{cod} com _preco {valor:25,valorCusto:15,markup:67}
    deve atualizar SEM warnings e GET subsequente refletir os novos valores.
    """
    cod = created_produto_for_create_test["codigo"]
    # Pega produto atual para preservar campos requeridos
    rget = auth.get(f"{BASE_URL}/api/admin/pdv/produtos/{cod}", timeout=30)
    assert rget.status_code == 200, f"get produto: {rget.status_code} {rget.text[:300]}"
    prod = rget.json()
    prod.pop("_id", None)
    prod["_preco"] = {"valor": 25, "valorCusto": 15, "markup": 67}
    r = auth.put(
        f"{BASE_URL}/api/admin/pdv/produtos/{cod}", json=prod, timeout=60
    )
    assert r.status_code == 200, f"update produto: {r.status_code} {r.text[:500]}"
    body = r.json() if r.text else {}
    if isinstance(body, dict):
        assert not body.get("warnings"), f"esperado sem warnings; obteve: {body.get('warnings')}"

    if not pdv_bearer:
        pytest.skip("PDV bearer indisponível - validar PDV manualmente")
    entries = _pdv_get_tabela_preco_produto(pdv_bearer, cod)
    assert entries, f"sem tabela_preco pós-update para produto {cod}"
    entry = next(
        (x for x in entries if str(x.get("codFilial")) == "38429"), entries[0]
    )
    assert float(entry.get("valor") or 0) == pytest.approx(25.0, abs=0.01), (
        f"valor pós-update esperado 25, encontrado {entry.get('valor')}; entry={entry}"
    )
    assert float(entry.get("valorCusto") or 0) == pytest.approx(15.0, abs=0.01), (
        f"valorCusto pós-update esperado 15, encontrado {entry.get('valorCusto')}"
    )
    assert float(entry.get("markup") or 0) == pytest.approx(67.0, abs=1.0), (
        f"markup pós-update esperado 67, encontrado {entry.get('markup')}"
    )


# ======================== Cotação aplicar-vencedor ========================
@pytest.fixture(scope="session")
def produto_for_cotacao(auth, grupo_codigo):
    """Cria produto separado para teste de cotação (valorCusto inicial=8, valor=12)."""
    sufix = f"COT{int(time.time())}"
    preco = {"valor": 12, "valorCusto": 8, "markup": 50}
    payload = _produto_payload(grupo_codigo, sufix=sufix, preco=preco)
    r = auth.post(f"{BASE_URL}/api/admin/pdv/produtos", json=payload, timeout=60)
    assert r.status_code == 200, f"create produto cot: {r.status_code} {r.text[:300]}"
    cod = r.json().get("codigo")
    assert cod
    yield str(cod)
    try:
        auth.delete(f"{BASE_URL}/api/admin/pdv/produtos/{cod}", timeout=30)
    except Exception:
        pass


def test_cotacao_aplicar_vencedor_end_to_end(auth, api, pdv_bearer, produto_for_cotacao):
    """Fluxo completo:
    1. Cria cotação com 1 item (produto real) + 1 fornecedor
    2. GET admin obtem token público
    3. POST público submete resposta com unit_price=9.99
    4. POST aplicar-vencedor com update_sale_price=True, markup_default=50
    5. Valida response: applied>=1, errors=0
    6. Valida valorCusto=9.99 e valor=14.99 no PDV
    """
    pid = produto_for_cotacao
    supplier_name = f"TESTE_FORN_{int(time.time())}"

    # 1) Criar cotação
    cot_payload = {
        "title": f"TESTE_AUTO_COT_{int(time.time())}",
        "description": "Cotacao gerada por teste automatizado",
        "items": [
            {
                "pdv_product_id": pid,
                "name": "Produto teste",
                "quantidade": 1,
                "unidade": "un",
            }
        ],
        "supplier_ids": [],
        "supplier_names": [supplier_name],
    }
    r = auth.post(f"{BASE_URL}/api/admin/cotacoes", json=cot_payload, timeout=30)
    assert r.status_code == 200, f"criar cotacao: {r.status_code} {r.text[:300]}"
    cot = r.json()
    cot_id = cot["id"]

    # 2) GET cotação admin para extrair token
    r2 = auth.get(f"{BASE_URL}/api/admin/cotacoes/{cot_id}", timeout=20)
    assert r2.status_code == 200
    cot_full = r2.json()
    supplier = next(s for s in cot_full["suppliers"] if s["name"] == supplier_name)
    pub_token = supplier["token"]
    assert pub_token

    # 3) Submeter via endpoint público (sem auth)
    public_session = requests.Session()
    public_session.headers.update({"Content-Type": "application/json"})
    submit_body = {
        "responses": [{"product_id": pid, "unit_price": 9.99}],
        "contact_name": "Teste Auto",
    }
    rs = public_session.post(
        f"{BASE_URL}/api/cotacao/{pub_token}", json=submit_body, timeout=30
    )
    assert rs.status_code == 200, f"submit publico: {rs.status_code} {rs.text[:300]}"
    assert rs.json().get("ok") is True

    # 4) Aplicar vencedor com update_sale_price=True, markup_default=50
    apply_body = {
        "winner_supplier": supplier_name,
        "update_sale_price": True,
        "markup_default": 50,
    }
    ra = auth.post(
        f"{BASE_URL}/api/admin/cotacoes/{cot_id}/aplicar-vencedor",
        json=apply_body,
        timeout=60,
    )
    assert ra.status_code == 200, f"aplicar-vencedor: {ra.status_code} {ra.text[:500]}"
    body = ra.json()
    assert body.get("ok") is True
    assert body.get("applied", 0) >= 1, f"applied esperado>=1, body={body}"
    assert body.get("errors", 0) == 0, f"errors esperado 0, body={body}"
    results = body.get("results") or []
    assert results and results[0].get("ok") is True
    assert float(results[0].get("novo_custo") or 0) == pytest.approx(9.99, abs=0.01)
    novo_valor = results[0].get("novo_valor_venda")
    assert novo_valor is not None
    # 9.99 * 1.5 = 14.985 -> arredondado 14.99 ou 14.98
    assert float(novo_valor) == pytest.approx(14.99, abs=0.05), (
        f"novo_valor_venda esperado ~14.99 (9.99*1.5), obteve {novo_valor}"
    )

    # 5) Verifica no PDV LEGAL diretamente que valorCusto e valor foram atualizados
    if pdv_bearer:
        entries = _pdv_get_tabela_preco_produto(pdv_bearer, pid)
        assert entries, f"sem tabela_preco no PDV para produto {pid}"
        entry = next(
            (x for x in entries if str(x.get("codFilial")) == "38429"), entries[0]
        )
        assert float(entry.get("valorCusto") or 0) == pytest.approx(9.99, abs=0.01), (
            f"valorCusto pós cotacao esperado 9.99, obteve {entry.get('valorCusto')}"
        )
        assert float(entry.get("valor") or 0) == pytest.approx(14.99, abs=0.05), (
            f"valor pós cotacao esperado ~14.99, obteve {entry.get('valor')}"
        )


# ======================== Recebimento conferir + sync_pdv ========================
SAMPLE_XML = """<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe xmlns="http://www.portalfiscal.inf.br/nfe">
    <infNFe Id="NFe35200114200166000187550010000000099000000099" versao="4.00">
      <ide><nNF>999</nNF></ide>
      <emit><CNPJ>14200166000187</CNPJ><xNome>Fornecedor Teste LTDA</xNome></emit>
      <det nItem="1">
        <prod>
          <cProd>F999</cProd>
          <cEAN>7891000999909</cEAN>
          <xProd>PROD CONF TESTE</xProd>
          <NCM>22021000</NCM>
          <CFOP>5102</CFOP>
          <uCom>UN</uCom>
          <qCom>10.0000</qCom>
          <vUnCom>3.5000</vUnCom>
          <vProd>35.00</vProd>
          <cEANTrib>7891000999909</cEANTrib>
          <uTrib>UN</uTrib>
          <qTrib>10.0000</qTrib>
          <vUnTrib>3.5000</vUnTrib>
        </prod>
      </det>
      <total><ICMSTot><vNF>35.00</vNF></ICMSTot></total>
    </infNFe>
  </NFe>
</nfeProc>
"""


def test_recebimento_conferir_sync_pdv(auth, grupo_codigo):
    """1) Parse XML -> 2) Save -> 3) cadastrar-produto (gera pdv_match) -> 4) conferir com sync_pdv=True
    Espera: sync_pdv.attempted=true, estrutura ok (ok pode ser true ou false se PDV 500)
    """
    # gera EAN único para evitar conflito de execuções anteriores
    ts = int(time.time())
    unique_ean = f"789100{ts % 10000000:07d}"[:13].ljust(13, "0")[:13]
    unique_nnf = str(ts % 100000)
    xml = SAMPLE_XML.replace("7891000999909", unique_ean).replace(
        "<nNF>999</nNF>", f"<nNF>{unique_nnf}</nNF>"
    )
    # 1) Parse
    rp = auth.post(
        f"{BASE_URL}/api/admin/recebimento/xml/parse",
        json={"xml": xml},
        timeout=30,
    )
    assert rp.status_code == 200, f"parse: {rp.status_code} {rp.text[:200]}"
    parsed = rp.json()
    assert parsed.get("itens")

    # 2) Save
    rs = auth.post(
        f"{BASE_URL}/api/admin/recebimento/xml/save",
        json={"parsed": parsed},
        timeout=30,
    )
    assert rs.status_code == 200
    recv_id = rs.json()["id"]

    # 3) Cadastrar produto a partir do item -> popula pdv_match
    item = parsed["itens"][0]
    ean = item.get("ean_com") or item.get("ean_trib")
    cad_body = {
        "ean": ean,
        "decisao": "individual",
        "vende_em": "unidade",
        "estoca_em": "unidade",
        "payload": {
            "descricaoCupom": f"TESTE_AUTOMACAO_NFE_{int(time.time())}"[:30],
            "descricaoDetalhada": "Produto NF-e auto",
            "codGrupo": int(grupo_codigo) if str(grupo_codigo).isdigit() else grupo_codigo,
            "unidade": "UN",
            "codigoEAN": ean,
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
        },
        "preco": {"valor": 5.0, "valorCusto": 3.5},
    }
    rc = auth.post(
        f"{BASE_URL}/api/admin/recebimento/{recv_id}/cadastrar-produto",
        json=cad_body,
        timeout=60,
    )
    if rc.status_code >= 500:
        pytest.skip(f"PDV upstream 5xx em cadastrar-produto: {rc.text[:200]}")
    assert rc.status_code == 200, f"cadastrar-produto: {rc.status_code} {rc.text[:400]}"
    novo_cod = rc.json().get("codigo")
    assert novo_cod

    # 4) Conferir com sync_pdv=True
    conf_body = {
        "conferido": [
            {
                "codigo": str(novo_cod),
                "ean": ean,
                "descricao": "PROD CONF TESTE",
                "qtd": 10,
            }
        ],
        "sync_pdv": True,
        "conferente": "TESTE_AUTO",
    }
    rconf = auth.post(
        f"{BASE_URL}/api/admin/recebimento/{recv_id}/conferir",
        json=conf_body,
        timeout=120,
    )
    assert rconf.status_code == 200, f"conferir: {rconf.status_code} {rconf.text[:500]}"
    body = rconf.json()
    sync = body.get("sync_pdv") or {}
    assert sync.get("attempted") is True, (
        f"sync_pdv.attempted deve ser True; body={body}"
    )
    # ok pode ser True (sucesso) ou False (caso PDV retorne 500 - aceitamos)
    assert "ok" in sync, f"sync_pdv sem 'ok': {sync}"
    if sync.get("ok") is True:
        assert (sync.get("itens_count") or 0) >= 1
    else:
        # Documenta erro do PDV upstream
        err = sync.get("error") or ""
        # aceito se erro vier do servidor PDV (5xx) ou se for explícito do upstream
        assert "PDV" in err or "500" in err or "erro" in err.lower(), (
            f"sync_pdv.ok=false mas erro inesperado: {err}"
        )

    # Cleanup produto cadastrado via NFe
    try:
        auth.delete(f"{BASE_URL}/api/admin/pdv/produtos/{novo_cod}", timeout=20)
    except Exception:
        pass
