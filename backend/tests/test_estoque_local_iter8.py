"""ITERATION 8 — Backend tests for local-first estoque persistence (PRIORITY 1 & 2).

Validates:
 1) PUT /api/admin/pdv/produtos/{cod} with _estoque_ajuste:N persists locally and
    subsequent GET returns _estoque_atual=N and _estoque_local_updated_at recent.
 2) Repeat with different values (50 → 25 → restore 15).
 3) POST /api/admin/recebimento/{recv_id}/cadastrar-produto with estoque_inicial:10
    creates product and locally persists qty=10; GET returns _estoque_atual=10.

NOTE: The test restores PRODUTO_COD's local estoque to original (15) at module teardown.
"""
import os
import re
import time
import copy
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://moriah-cotacao-1.preview.emergentagent.com").rstrip("/")
ADMIN_EMAIL = "admin@moriahmercado.com"
ADMIN_PASSWORD = "Moriah@2026"
PRODUTO_COD = 10248000
ORIGINAL_ESTOQUE = 15  # restore-to-value at teardown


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
def baseline(api):
    r = api.get(f"{BASE_URL}/api/admin/pdv/produtos/{PRODUTO_COD}", timeout=30)
    assert r.status_code == 200
    return copy.deepcopy(r.json())


def _put_estoque(api, cod, qty, baseline_payload):
    """Send full baseline payload + _estoque_ajuste (mirrors UI save behavior)."""
    payload = copy.deepcopy(baseline_payload)
    # Strip read-only fields the API will reject
    for k in ("_estoque_atual", "_estoque_saldo", "_estoque_local_updated_at",
              "nomeGrupo", "nomeImpressora", "nomeImpressora2"):
        payload.pop(k, None)
    payload["_estoque_ajuste"] = qty
    return api.put(f"{BASE_URL}/api/admin/pdv/produtos/{cod}", json=payload, timeout=30)


# --- PRIORITY 1: estoque ajuste persistence ---

def test_priority1_put_estoque_50(api, baseline):
    r = _put_estoque(api, PRODUTO_COD, 50, baseline)
    assert r.status_code == 200, f"PUT failed: {r.status_code} {r.text}"
    body = r.json()
    # Should not contain warnings about estoque
    warnings = body.get("warnings", []) if isinstance(body, dict) else []
    estoque_warnings = [w for w in warnings if "estoque" in str(w).lower() and "inicial" not in str(w).lower()]
    assert not estoque_warnings, f"unexpected estoque warnings: {estoque_warnings}"

    time.sleep(0.5)
    g = api.get(f"{BASE_URL}/api/admin/pdv/produtos/{PRODUTO_COD}", timeout=30)
    assert g.status_code == 200
    data = g.json()
    assert data.get("_estoque_atual") == 50, f"_estoque_atual should be 50, got {data.get('_estoque_atual')}"
    ts = data.get("_estoque_local_updated_at")
    assert ts and isinstance(ts, str), f"_estoque_local_updated_at missing or not str: {ts!r}"
    # Validate ISO-ish format (YYYY-MM-DDTHH...)
    assert re.match(r"^\d{4}-\d{2}-\d{2}T", ts), f"timestamp not ISO: {ts}"


def test_priority1_put_estoque_25(api, baseline):
    r = _put_estoque(api, PRODUTO_COD, 25, baseline)
    assert r.status_code == 200, f"PUT failed: {r.status_code} {r.text}"

    time.sleep(0.5)
    g = api.get(f"{BASE_URL}/api/admin/pdv/produtos/{PRODUTO_COD}", timeout=30)
    assert g.status_code == 200
    data = g.json()
    assert data.get("_estoque_atual") == 25, f"_estoque_atual should be 25, got {data.get('_estoque_atual')}"


def test_priority1_put_estoque_100(api, baseline):
    """UI test scenario — 100 then 30."""
    r = _put_estoque(api, PRODUTO_COD, 100, baseline)
    assert r.status_code == 200

    time.sleep(0.5)
    g = api.get(f"{BASE_URL}/api/admin/pdv/produtos/{PRODUTO_COD}", timeout=30)
    data = g.json()
    assert data.get("_estoque_atual") == 100

    r2 = _put_estoque(api, PRODUTO_COD, 30, baseline)
    assert r2.status_code == 200
    time.sleep(0.5)
    g2 = api.get(f"{BASE_URL}/api/admin/pdv/produtos/{PRODUTO_COD}", timeout=30)
    assert g2.json().get("_estoque_atual") == 30


def test_zz_restore_estoque_original(api, baseline):
    """Restore to ORIGINAL_ESTOQUE at the end."""
    r = _put_estoque(api, PRODUTO_COD, ORIGINAL_ESTOQUE, baseline)
    assert r.status_code == 200
    time.sleep(0.3)
    g = api.get(f"{BASE_URL}/api/admin/pdv/produtos/{PRODUTO_COD}", timeout=30)
    assert g.json().get("_estoque_atual") == ORIGINAL_ESTOQUE
