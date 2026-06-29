"""Backend tests - NF-e XML parse/save + fornecedor-from-xml endpoint.

Iteration 4: tests for new feature 'Cadastro de fornecedores reais no PDV'
- /api/admin/recebimento/xml/parse must return endereco_emit + fornecedor_match
- /api/admin/recebimento/xml/save must persist both fields
- /api/admin/recebimento/{id}/fornecedor-from-xml must be authenticated & follow flow
"""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://moriah-cotacao-1.preview.emergentagent.com").rstrip("/")
ADMIN_EMAIL = "admin@moriahmercado.com"
ADMIN_PASSWORD = "Moriah@2026"

XML_PATH = "/tmp/test_nfe.xml"


@pytest.fixture(scope="module")
def xml_content() -> str:
    with open(XML_PATH, "r", encoding="utf-8") as fh:
        return fh.read()


@pytest.fixture(scope="module")
def api():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def admin_token(api) -> str:
    r = api.post(f"{BASE_URL}/api/admin/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=15)
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text}"
    data = r.json()
    assert "token" in data
    return data["token"]


@pytest.fixture(scope="module")
def auth_api(api, admin_token):
    api.headers.update({"Authorization": f"Bearer {admin_token}"})
    return api


# ----------------- Health -----------------
def test_health(api):
    r = api.get(f"{BASE_URL}/api/health", timeout=10)
    assert r.status_code == 200
    j = r.json()
    assert j.get("status") == "ok"


# ----------------- Auth required -----------------
def test_xml_parse_requires_auth(api, xml_content):
    # Use a fresh session w/o auth
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    r = s.post(f"{BASE_URL}/api/admin/recebimento/xml/parse", json={"xml": xml_content}, timeout=20)
    assert r.status_code in (401, 403), f"expected auth-required, got {r.status_code}"


def test_fornecedor_from_xml_requires_auth(api):
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    r = s.post(f"{BASE_URL}/api/admin/recebimento/any-id/fornecedor-from-xml", json={}, timeout=15)
    assert r.status_code in (401, 403)


# ----------------- XML parse: header structure -----------------
def test_xml_parse_returns_endereco_emit_and_fornecedor_match(auth_api, xml_content):
    r = auth_api.post(f"{BASE_URL}/api/admin/recebimento/xml/parse", json={"xml": xml_content}, timeout=60)
    assert r.status_code == 200, f"parse failed: {r.status_code} {r.text[:500]}"
    j = r.json()
    assert "header" in j
    header = j["header"]
    # CNPJ + emit
    assert header.get("cnpj_emit") == "11444777000161"
    assert "FORNECEDOR TESTE MORIAH" in (header.get("nome_emit") or "")
    # endereco_emit (new feature)
    ender = header.get("endereco_emit")
    assert isinstance(ender, dict), "endereco_emit must be dict"
    assert ender.get("logradouro") == "RUA DAS FLORES"
    assert ender.get("numero") == "100"
    assert ender.get("bairro") == "CENTRO"
    assert ender.get("municipio") == "SAO PAULO"
    assert ender.get("uf") == "SP"
    assert ender.get("cep") == "01310100"
    assert ender.get("telefone") == "1140028922"
    # fornecedor_match (new feature) - present when PDV is configured
    # Should be False/None for a fake CNPJ that doesn't exist in PDV
    fm = header.get("fornecedor_match")
    assert fm is not None, "fornecedor_match must be present"
    assert "found" in fm
    assert isinstance(fm.get("found"), bool)
    # itens
    assert isinstance(j.get("itens"), list)
    assert j.get("total_itens", 0) >= 1


# ----------------- XML save: persist new fields -----------------
@pytest.fixture(scope="module")
def saved_recv(auth_api, xml_content):
    parsed = auth_api.post(f"{BASE_URL}/api/admin/recebimento/xml/parse", json={"xml": xml_content}, timeout=60).json()
    r = auth_api.post(f"{BASE_URL}/api/admin/recebimento/xml/save", json={"parsed": parsed}, timeout=30)
    assert r.status_code == 200, f"save failed: {r.status_code} {r.text[:500]}"
    return r.json()


def test_xml_save_persists_endereco_and_fornecedor_match(saved_recv):
    assert "id" in saved_recv
    assert saved_recv.get("cnpj_emit") == "11444777000161"
    # endereco_emit persisted
    ender = saved_recv.get("endereco_emit")
    assert isinstance(ender, dict)
    assert ender.get("logradouro") == "RUA DAS FLORES"
    assert ender.get("cep") == "01310100"
    assert ender.get("uf") == "SP"
    # fornecedor_match persisted
    fm = saved_recv.get("fornecedor_match")
    assert isinstance(fm, dict)
    assert "found" in fm


def test_xml_save_persists_in_mongo_verifiable_via_get(auth_api, saved_recv):
    # GET to confirm persistence
    rid = saved_recv["id"]
    r = auth_api.get(f"{BASE_URL}/api/admin/recebimento/{rid}", timeout=15)
    assert r.status_code == 200
    doc = r.json()
    assert doc.get("endereco_emit", {}).get("logradouro") == "RUA DAS FLORES"
    assert "fornecedor_match" in doc


# ----------------- fornecedor-from-xml endpoint -----------------
def test_fornecedor_from_xml_endpoint_exists_and_follows_flow(auth_api, saved_recv):
    rid = saved_recv["id"]
    r = auth_api.post(
        f"{BASE_URL}/api/admin/recebimento/{rid}/fornecedor-from-xml",
        json={},
        timeout=60,
    )
    # Expected outcomes:
    # 200 = already_exists OR successfully created
    # 502 = PDV LEGAL rejected the fake CNPJ (acceptable)
    # 400 = PDV not configured (should not happen here)
    assert r.status_code in (200, 502), f"unexpected status {r.status_code}: {r.text[:400]}"
    if r.status_code == 200:
        j = r.json()
        assert "already_exists" in j
        # if already_exists True, codigo must be present
        if j.get("already_exists"):
            assert j.get("codigo") is not None


def test_fornecedor_from_xml_404_when_recv_missing(auth_api):
    r = auth_api.post(
        f"{BASE_URL}/api/admin/recebimento/nonexistent-id-xyz/fornecedor-from-xml",
        json={},
        timeout=20,
    )
    assert r.status_code == 404


# ----------------- Regression -----------------
def test_admin_me(auth_api):
    r = auth_api.get(f"{BASE_URL}/api/admin/me", timeout=10)
    assert r.status_code == 200
    j = r.json()
    assert j.get("email") == ADMIN_EMAIL


def test_admin_login_wrong_password(api):
    r = api.post(f"{BASE_URL}/api/admin/login", json={"email": ADMIN_EMAIL, "password": "wrong"}, timeout=10)
    assert r.status_code == 401


def test_list_products(api):
    r = api.get(f"{BASE_URL}/api/products", timeout=30)
    assert r.status_code == 200
    j = r.json()
    assert "data" in j


def test_admin_pdv_fornecedores(auth_api):
    r = auth_api.get(f"{BASE_URL}/api/admin/pdv/fornecedores", timeout=30)
    assert r.status_code == 200
    j = r.json()
    assert "data" in j or isinstance(j, dict)
