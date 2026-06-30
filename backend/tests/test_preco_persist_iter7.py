"""ITERATION 7 — Backend test for _save_tabela_preco fix.

Validates that editing a product preserves _preco fields (valor, markup, valorCusto)
via PUT to /v1/tabelapreco (now using merge with existing record + Simples Nacional defaults).

CRITICAL: This test restores product 10248000 to its original state at the end.
"""
import os
import copy
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://moriah-cotacao-1.preview.emergentagent.com").rstrip("/")
ADMIN_EMAIL = "admin@moriahmercado.com"
ADMIN_PASSWORD = "Moriah@2026"
PRODUTO_COD = 10248000


@pytest.fixture(scope="module")
def api():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    r = s.post(f"{BASE_URL}/api/admin/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=30)
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text}"
    token = r.json()["token"]
    s.headers.update({"Authorization": f"Bearer {token}"})
    return s


@pytest.fixture(scope="module")
def original_payload(api):
    """Capture original product state for restoration at module teardown."""
    r = api.get(f"{BASE_URL}/api/admin/pdv/produtos/{PRODUTO_COD}", timeout=30)
    assert r.status_code == 200, f"GET failed: {r.status_code} {r.text}"
    data = r.json()
    assert data.get("codigo") == PRODUTO_COD
    return copy.deepcopy(data)


def test_get_produto_returns_preco_block(original_payload):
    """Validate baseline: GET returns _preco with valorCusto/markup."""
    assert "_preco" in original_payload, "_preco block missing in GET response"
    preco = original_payload["_preco"]
    print(f"\nBaseline _preco: valor={preco.get('valor')} valorCusto={preco.get('valorCusto')} markup={preco.get('markup')}")
    assert "valor" in preco
    assert "valorCusto" in preco
    assert "markup" in preco


def test_put_produto_with_modified_preco_persists(api, original_payload):
    """The CORE test of iter7 fix: PUT with modified _preco must return ok=true,
    no tabela_preco warning, and GET subsequently shows new values persisted."""
    payload = copy.deepcopy(original_payload)
    # Modify the _preco block to test values
    payload["_preco"]["valor"] = 12.34
    payload["_preco"]["markup"] = 50
    payload["_preco"]["valorCusto"] = 8.0

    r = api.put(f"{BASE_URL}/api/admin/pdv/produtos/{PRODUTO_COD}", json=payload, timeout=60)
    print(f"\nPUT status={r.status_code} body={r.text[:500]}")
    assert r.status_code == 200, f"PUT failed: {r.status_code} {r.text}"
    body = r.json()
    assert body.get("ok") is True, f"PUT did not return ok=true. body={body}"

    # CRITICAL: must NOT contain a warning about tabela_preco failure
    warnings = body.get("warnings") or []
    tabela_warning_present = any(("tabela" in str(w).lower() and "preco" in str(w).lower()) or "pis" in str(w).lower() or "cofins" in str(w).lower() for w in warnings)
    assert not tabela_warning_present, f"tabela_preco/PIS/COFINS warning present after PUT: {warnings}"

    # GET to verify persistence
    g = api.get(f"{BASE_URL}/api/admin/pdv/produtos/{PRODUTO_COD}", timeout=30)
    assert g.status_code == 200, f"GET after PUT failed: {g.status_code} {g.text}"
    new_data = g.json()
    new_preco = new_data.get("_preco", {})
    print(f"\nAfter PUT _preco: valor={new_preco.get('valor')} valorCusto={new_preco.get('valorCusto')} markup={new_preco.get('markup')}")
    # Float comparison tolerant
    assert abs(float(new_preco.get("valor", 0)) - 12.34) < 0.01, f"valor not persisted, got {new_preco.get('valor')}"
    assert abs(float(new_preco.get("valorCusto", 0)) - 8.0) < 0.01, f"valorCusto not persisted, got {new_preco.get('valorCusto')}"
    assert abs(float(new_preco.get("markup", 0)) - 50) < 0.5, f"markup not persisted, got {new_preco.get('markup')}"


def test_restore_produto_original_state(api, original_payload):
    """Restore product 10248000 to its original state."""
    # Use original payload to put everything back
    r = api.put(f"{BASE_URL}/api/admin/pdv/produtos/{PRODUTO_COD}", json=original_payload, timeout=60)
    print(f"\nRESTORE PUT status={r.status_code}")
    assert r.status_code == 200, f"Restore PUT failed: {r.status_code} {r.text}"

    # Verify restoration
    g = api.get(f"{BASE_URL}/api/admin/pdv/produtos/{PRODUTO_COD}", timeout=30)
    assert g.status_code == 200
    restored = g.json()
    orig_preco = original_payload.get("_preco", {})
    restored_preco = restored.get("_preco", {})
    print(f"\nRestored _preco: valor={restored_preco.get('valor')} valorCusto={restored_preco.get('valorCusto')} markup={restored_preco.get('markup')}")
    # Tolerant comparison vs original
    assert abs(float(restored_preco.get("valorCusto", 0)) - float(orig_preco.get("valorCusto", 0))) < 0.01, \
        f"valorCusto not restored. orig={orig_preco.get('valorCusto')} got={restored_preco.get('valorCusto')}"
    assert abs(float(restored_preco.get("markup", 0)) - float(orig_preco.get("markup", 0))) < 0.5, \
        f"markup not restored. orig={orig_preco.get('markup')} got={restored_preco.get('markup')}"
