"""Moriah Mercado - Backend FastAPI.

API oficial PDV LEGAL: https://api.pdvlegal.com.br (v1 com /v1 prefixo).
Schemas paginados: {current_page, total_pages, total_records, data:[...]}

Estrutura:
- /api/...        → app cliente (catálogo público, clube, pedidos)
- /api/admin/...  → painel ADM (login JWT, CRUD via API PDV)
- /api/web/...    → site institucional (cadastro do clube, contato)
"""
from __future__ import annotations

import logging
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import jwt
import httpx
from fastapi import FastAPI, APIRouter, Body, Depends, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field

from pdv_config import config
from pdv_client import PdvRoutes, pdv_delete, pdv_get, pdv_get_all, pdv_post, pdv_put
from mock_data import MOCK_CATEGORIES, MOCK_PRODUCTS

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(name)s - %(message)s")
logger = logging.getLogger("moriah")

# ---------------- DB ----------------
mongo = AsyncIOMotorClient(config.mongo_url)
db = mongo[config.db_name]

# ---------------- App ----------------
app = FastAPI(title="Moriah Mercado API", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.allowed_origins if "*" not in config.allowed_origins else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
api = APIRouter(prefix="/api")
admin = APIRouter(prefix="/api/admin")

bearer = HTTPBearer(auto_error=False)

# ===================================================================
# CACHE TTL
# ===================================================================
import time as _t
_cache: dict[str, tuple[float, Any]] = {}
CACHE_TTL = 60.0


def _cache_get(key: str) -> Any | None:
    item = _cache.get(key)
    if not item:
        return None
    ts, val = item
    if _t.time() - ts > CACHE_TTL:
        _cache.pop(key, None)
        return None
    return val


def _cache_set(key: str, val: Any) -> None:
    _cache[key] = (_t.time(), val)


# ===================================================================
# HELPERS
# ===================================================================
def only_digits(s: str) -> str:
    return re.sub(r"\D", "", s or "")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def now_dt_pdv() -> str:
    """Formato datetime que o PDV LEGAL aceita: YYYY-MM-DDTHH:MM:SS"""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")


# ===================================================================
# MODELS
# ===================================================================
class Category(BaseModel):
    id: str
    name: str
    color: Optional[str] = None
    product_count: Optional[int] = None


class Product(BaseModel):
    id: str
    pdv_product_id: str
    sku: Optional[str] = None
    ean: Optional[str] = None
    name: str
    description: Optional[str] = ""
    brand: Optional[str] = None
    category_id: Optional[str] = None
    unit: str = "un"
    regular_price: float
    club_price: Optional[float] = None
    stock_quantity: int = 0
    active: bool = True
    image_url: Optional[str] = None


class CustomerAddress(BaseModel):
    zip_code: Optional[str] = ""
    street: Optional[str] = ""
    number: Optional[str] = ""
    complement: Optional[str] = None
    district: Optional[str] = ""
    city: Optional[str] = ""
    state: Optional[str] = ""
    reference: Optional[str] = None


class CustomerIn(BaseModel):
    name: str
    cpf: str
    email: str
    phone: str
    accepted_club_terms: bool = False
    address: Optional[CustomerAddress] = None


class Customer(BaseModel):
    id: str
    pdv_customer_id: Optional[str] = None
    name: str
    cpf: str
    email: str
    phone: str
    club_active: bool = False
    accepted_club_terms: bool = False
    address: Optional[CustomerAddress] = None


class OrderItemIn(BaseModel):
    pdv_product_id: str
    quantity: int
    regular_unit_price: float
    club_unit_price: float


class OrderIn(BaseModel):
    external_order_id: Optional[str] = None
    customer_pdv_id: Optional[str] = None
    customer_cpf: Optional[str] = None
    delivery_type: str = "delivery"
    payment_method: str = "pix"
    scheduled_slot: Optional[str] = None
    items: list[OrderItemIn]


class OrderItem(BaseModel):
    pdv_product_id: str
    name: Optional[str] = None
    quantity: int
    regular_unit_price: float
    club_unit_price: float
    discount_reason: Optional[str] = None


class Order(BaseModel):
    external_order_id: str
    pdv_sale_id: Optional[str] = None
    is_club_member: bool
    subtotal: float
    club_discount: float
    total: float
    status: str = "confirmed"
    delivery_type: str
    payment_method: str
    scheduled_slot: Optional[str] = None
    items: list[OrderItem]
    created_at: str


class ClubLead(BaseModel):
    """Lead capturado no site (cadastro pré-Clube sem app)."""
    name: str
    email: EmailStr
    phone: str
    cpf: Optional[str] = None
    consent: bool = True


class AdminLogin(BaseModel):
    email: EmailStr
    password: str


# ===================================================================
# AUTENTICAÇÃO ADMIN (JWT)
# ===================================================================
def make_jwt(email: str) -> str:
    payload = {
        "sub": email,
        "role": "admin",
        "iat": int(_t.time()),
        "exp": int(_t.time()) + 12 * 60 * 60,
    }
    return jwt.encode(payload, config.jwt_secret, algorithm="HS256")


def verify_jwt(token: str) -> dict:
    try:
        return jwt.decode(token, config.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Token inválido ou expirado.")


def require_admin(cred: Optional[HTTPAuthorizationCredentials] = Depends(bearer)) -> dict:
    if not cred or not cred.credentials:
        raise HTTPException(status_code=401, detail="Acesso restrito ao painel admin.")
    return verify_jwt(cred.credentials)


# ===================================================================
# CATÁLOGO — Mapeadores PDV LEGAL v1
# ===================================================================
def map_grupo(g: dict) -> Category:
    return Category(
        id=str(g.get("codigo") or ""),
        name=str(g.get("nome") or ""),
        color=g.get("corIcone"),
    )


def map_produto(p: dict, regular_price: float = 0, club_price: Optional[float] = None, stock: int = 0) -> Product:
    cod = str(p.get("codigo") or "")
    name = str(p.get("descricaoCupom") or p.get("descricaoDetalhada") or "").strip()
    return Product(
        id=cod,
        pdv_product_id=cod,
        sku=str(p.get("codRefExterna") or "") or None,
        ean=str(p.get("codigoEAN") or "") or None,
        name=name,
        description=str(p.get("descricaoDetalhada") or name),
        brand=None,
        category_id=str(p.get("codGrupo") or "") or None,
        unit=str(p.get("unidade") or "un"),
        regular_price=regular_price,
        club_price=club_price,
        stock_quantity=stock,
        active=bool(p.get("status", True)),
        image_url=p.get("imagem") or None,
    )


async def fetch_grupos() -> list[dict]:
    cached = _cache_get("grupos")
    if cached is not None:
        return cached
    items = await pdv_get_all(PdvRoutes.grupos)
    _cache_set("grupos", items)
    return items


async def fetch_produtos() -> list[dict]:
    cached = _cache_get("produtos")
    if cached is not None:
        return cached
    items = await pdv_get_all(PdvRoutes.produtos)
    _cache_set("produtos", items)
    return items


async def fetch_price_map() -> dict[str, float]:
    """Tabela de preços da filial (codProduto -> valor). API exige CodFilial + DataInicial."""
    cached = _cache_get("price_map")
    if cached is not None:
        return cached
    out: dict[str, float] = {}
    try:
        # DataInicial bem antiga pra trazer tudo
        params = {
            "CodFilial": int(config.pdv_cod_filial) if str(config.pdv_cod_filial).isdigit() else 0,
            "DataInicial": "2000-01-01T00:00:00",
        }
        items = await pdv_get_all(PdvRoutes.tabela_preco, params=params)
        for it in items:
            # API oficial retorna o produto JUNTO com a tabela: campo é 'codigo' (não codProduto)
            cod = str(it.get("codigo") or it.get("codProduto") or "")
            val = float(it.get("valor") or 0)
            if cod and val > 0:
                out[cod] = val
    except Exception as e:
        logger.warning("[catalog] falha tabela preço: %s", e)
    _cache_set("price_map", out)
    return out


async def fetch_stock_for(cod_produto: str) -> int:
    """Saldo do produto na filial via /v1/estoque/saldo/{cod}?codFilial=..."""
    try:
        body = await pdv_get(PdvRoutes.estoque_saldo(cod_produto), params={"codFilial": int(config.pdv_cod_filial)})
        if not body:
            return 0
        # EstoqueSaldoDto: pode vir como {saldo: float} ou lista
        if isinstance(body, list) and body:
            return int(float(body[0].get("saldo") or 0))
        if isinstance(body, dict):
            return int(float(body.get("saldo") or 0))
    except Exception:
        pass
    return 0


# ===================================================================
# HEALTH
# ===================================================================
@app.get("/api/health")
@api.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "moriah-backend",
        "version": "2.0.0",
        "pdv_configured": config.pdv_configured,
        "pdv_base_url": config.pdv_base_url,
        "time": now_iso(),
    }


# ===================================================================
# CATÁLOGO PÚBLICO (/api/...)
# ===================================================================
@api.get("/categories")
async def get_categories(only_with_products: bool = Query(False)):
    if config.pdv_configured:
        try:
            grupos = await fetch_grupos()
            cats = [map_grupo(g).model_dump() for g in grupos]

            # Sempre conta produtos por categoria (mesmo sem preço)
            produtos = await fetch_produtos()
            counts: dict[str, int] = {}
            for p in produtos:
                grp = str(p.get("codGrupo") or "")
                if grp and p.get("status", True):
                    counts[grp] = counts.get(grp, 0) + 1
            cats = [c | {"product_count": counts.get(c["id"], 0)} for c in cats]

            if only_with_products:
                cats = [c for c in cats if c["product_count"] > 0]

            if cats:
                return {"data": cats, "source": "pdv"}
        except Exception as e:
            logger.warning("[catalog] PDV grupos: %s", e)
    return {"data": MOCK_CATEGORIES, "source": "mock"}


@api.get("/products")
async def get_products(category_id: Optional[str] = None, q: Optional[str] = None, include_no_price: bool = Query(True)):
    """Lista todos os produtos sincronizados do PDV LEGAL.
    include_no_price=true (padrão): inclui produtos sem preço cadastrado como 'Sob consulta'.
    """
    if config.pdv_configured:
        try:
            produtos = await fetch_produtos()
            price_map = await fetch_price_map()

            out: list[dict] = []
            for p in produtos:
                cod = str(p.get("codigo") or "")
                if not cod or not p.get("status", True):
                    continue
                regular = price_map.get(cod, 0.0)
                if regular <= 0 and not include_no_price:
                    continue
                out.append(map_produto(p, regular_price=regular, club_price=None, stock=0).model_dump())

            if category_id:
                out = [x for x in out if str(x.get("category_id")) == str(category_id)]
            if q:
                ql = q.lower()
                out = [x for x in out if ql in x["name"].lower()]

            if out:
                return {"data": out, "source": "pdv", "total": len(out)}
        except Exception as e:
            logger.warning("[catalog] PDV produtos: %s", e)

    items = MOCK_PRODUCTS
    if category_id:
        items = [p for p in items if p["category_id"] == category_id]
    if q:
        ql = q.lower()
        items = [p for p in items if ql in p["name"].lower() or (p.get("brand") and ql in p["brand"].lower())]
    return {"data": items, "source": "mock"}


# ===================================================================
# CLIENTE / CLUBE
# ===================================================================
async def _pdv_validate_club(cpf: str) -> dict:
    doc = only_digits(cpf)
    if len(doc) != 11:
        return {"club_active": False}
    try:
        result = await pdv_get(PdvRoutes.cliente_busca_rapida(doc))
        # result pode ser lista, dict ou {data: [...]}
        cliente = None
        if isinstance(result, dict):
            data = result.get("data")
            if isinstance(data, list) and data:
                cliente = data[0]
            elif data is None and (result.get("codigo") or result.get("nome")):
                cliente = result
        elif isinstance(result, list) and result:
            cliente = result[0]
        if not cliente:
            return {"club_active": False}
        codigo = str(cliente.get("codigo") or cliente.get("codCliente") or "")
        is_member = bool(
            cliente.get("clube") is True or cliente.get("participaClube") is True
            or cliente.get("flagClube") == "S" or cliente.get("codTabelaPreco")
        )
        return {
            "club_active": is_member,
            "pdv_customer_id": codigo or None,
            "name": str(cliente.get("nome") or "") or None,
        }
    except Exception as e:
        logger.warning("[club] erro validando: %s", e)
        return {"club_active": False}


@api.post("/club/validate")
async def validate_club(body: dict):
    cpf = (body or {}).get("cpf", "")
    if not cpf:
        raise HTTPException(status_code=400, detail="CPF obrigatório.")
    if not config.pdv_configured:
        return {"club_active": True, "name": None, "pdv_customer_id": None, "source": "mock"}
    return await _pdv_validate_club(cpf)


@api.get("/customers/lookup")
async def lookup_customer(cpf: str = Query(...)):
    if not config.pdv_configured:
        return {"club_active": True, "name": None, "pdv_customer_id": None, "source": "mock"}
    return await _pdv_validate_club(cpf)


@api.get("/customers/by-cpf")
async def get_customer_by_cpf(cpf: str = Query(...)):
    """Login do cliente por CPF — retorna registro local (ou cria a partir do PDV se existir lá)."""
    doc = only_digits(cpf)
    if len(doc) != 11:
        raise HTTPException(status_code=400, detail="CPF inválido.")
    cust = await db.customers.find_one({"cpf": doc}, {"_id": 0})
    club_info: dict = {}
    if config.pdv_configured:
        try:
            club_info = await _pdv_validate_club(doc)
        except Exception:
            club_info = {}
    if cust:
        cust["club_active"] = bool(club_info.get("club_active", cust.get("accepted_club_terms", False)))
        if club_info.get("pdv_customer_id"):
            cust["pdv_customer_id"] = club_info["pdv_customer_id"]
        return cust
    # Não está no Mongo local mas pode existir no PDV
    if club_info.get("pdv_customer_id"):
        return {
            "id": f"cust-{doc}",
            "pdv_customer_id": club_info.get("pdv_customer_id"),
            "name": club_info.get("name") or "",
            "cpf": doc,
            "email": "",
            "phone": "",
            "accepted_club_terms": bool(club_info.get("club_active")),
            "club_active": bool(club_info.get("club_active")),
            "address": None,
        }
    raise HTTPException(status_code=404, detail="CPF não encontrado. Crie sua conta para participar do Clube.")


@api.post("/customers")
async def register_customer(body: CustomerIn):
    doc = only_digits(body.cpf)
    if len(doc) != 11:
        raise HTTPException(status_code=400, detail="CPF inválido.")

    pdv_customer_id: Optional[str] = None
    if config.pdv_configured:
        try:
            found = await pdv_get(PdvRoutes.cliente_busca_rapida(doc))
            cliente = None
            if isinstance(found, dict):
                data = found.get("data")
                if isinstance(data, list) and data:
                    cliente = data[0]
            elif isinstance(found, list) and found:
                cliente = found[0]
            pdv_customer_id = str(cliente.get("codigo") or "") if cliente else None
        except Exception:
            pass

        payload = {
            "nome": body.name,
            "cpfCnpj": doc,
            "email": body.email,
            "telefone": only_digits(body.phone),
            "participaClube": body.accepted_club_terms,
            "endereco": body.address.street if body.address else "",
            "numeroEndereco": body.address.number if body.address else "",
            "bairro": body.address.district if body.address else "",
            "cidade": body.address.city if body.address else "",
            "estado": body.address.state if body.address else "",
            "cep": only_digits(body.address.zip_code) if body.address and body.address.zip_code else "",
            "ativo": True,
        }
        try:
            if pdv_customer_id:
                saved = await pdv_put(PdvRoutes.cliente_id(pdv_customer_id), payload)
            else:
                saved = await pdv_post(PdvRoutes.cliente, payload)
            if isinstance(saved, dict):
                pdv_customer_id = str(saved.get("codigo") or pdv_customer_id or "")
        except Exception as e:
            logger.warning("[customers] save PDV: %s", e)

    cust_id = f"cust-{doc}"
    doc_store = {
        "id": cust_id,
        "pdv_customer_id": pdv_customer_id,
        "name": body.name,
        "cpf": doc,
        "email": body.email,
        "phone": body.phone,
        "accepted_club_terms": body.accepted_club_terms,
        "address": body.address.model_dump() if body.address else None,
        "created_at": now_iso(),
    }
    await db.customers.update_one({"id": cust_id}, {"$set": doc_store}, upsert=True)
    return Customer(
        id=cust_id,
        pdv_customer_id=pdv_customer_id,
        name=body.name,
        cpf=doc,
        email=body.email,
        phone=body.phone,
        accepted_club_terms=body.accepted_club_terms,
        club_active=body.accepted_club_terms,
        address=body.address,
    ).model_dump()


# ===================================================================
# PEDIDOS
# ===================================================================
def _generate_order_id() -> str:
    return f"MORIAH-{datetime.now().year}-{uuid.uuid4().hex[:6].upper()}"


@api.post("/orders")
async def submit_order(body: OrderIn):
    if not body.items:
        raise HTTPException(status_code=400, detail="Pedido sem itens.")

    is_club_member = False
    if body.customer_cpf:
        validated = await validate_club({"cpf": body.customer_cpf})
        is_club_member = bool(validated.get("club_active"))

    lines: list[OrderItem] = []
    subtotal = 0.0
    club_discount = 0.0
    name_map = {p["pdv_product_id"]: p["name"] for p in MOCK_PRODUCTS}

    for it in body.items:
        eligible = is_club_member and it.club_unit_price < it.regular_unit_price
        unit = it.club_unit_price if eligible else it.regular_unit_price
        line_sub = it.regular_unit_price * it.quantity
        line_disc = (it.regular_unit_price - unit) * it.quantity
        subtotal += line_sub
        club_discount += line_disc
        lines.append(OrderItem(
            pdv_product_id=it.pdv_product_id,
            name=name_map.get(it.pdv_product_id),
            quantity=it.quantity,
            regular_unit_price=it.regular_unit_price,
            club_unit_price=unit,
            discount_reason="CLUBE_MORIAH" if eligible else None,
        ))

    external_order_id = body.external_order_id or _generate_order_id()
    pdv_sale_id: Optional[str] = None

    if config.pdv_configured:
        # API oficial: /v1/venda — schema VendaSaveDto
        venda_payload = {
            "vendaId": uuid.uuid4().hex[:18].upper(),
            "terminalId": "WEB-APP",
            "codFilial": int(config.pdv_cod_filial) if str(config.pdv_cod_filial).isdigit() else 0,
            "codCupom": int(_t.time()) if False else 0,
            "dataAbertura": now_dt_pdv(),
            "dataFechamento": now_dt_pdv(),
            "valorTotal": subtotal - club_discount,
            "valorDesconto": club_discount,
            "valorBruto": subtotal,
            "codRefExterna": external_order_id,
            "codCliente": body.customer_pdv_id,
            "itens": [
                {
                    "sequencia": i + 1,
                    "codProduto": int(l.pdv_product_id) if l.pdv_product_id.isdigit() else 0,
                    "quantidade": float(l.quantity),
                    "valorUnitario": l.club_unit_price,
                    "valorBruto": l.regular_unit_price * l.quantity,
                    "valorTotal": l.club_unit_price * l.quantity,
                    "valorDesconto": (l.regular_unit_price - l.club_unit_price) * l.quantity,
                    "descricao": l.name or "",
                    "observacao": l.discount_reason or "",
                }
                for i, l in enumerate(lines)
            ],
            "pagamentos": [{
                "codFormaPagamento": 0,
                "descricao": body.payment_method.upper(),
                "valor": subtotal - club_discount,
            }],
        }
        try:
            res = await pdv_post(PdvRoutes.venda, venda_payload)
            pdv_sale_id = str(res.get("codigo") or res.get("vendaId") or external_order_id) if res else external_order_id
            logger.info("[orders] PDV venda OK: %s", pdv_sale_id)
        except Exception as e:
            logger.warning("[orders] PDV venda falhou: %s — salvo localmente.", e)

    total = subtotal - club_discount
    order = Order(
        external_order_id=external_order_id,
        pdv_sale_id=pdv_sale_id,
        is_club_member=is_club_member,
        subtotal=round(subtotal, 2),
        club_discount=round(club_discount, 2),
        total=round(total, 2),
        status="confirmed",
        delivery_type=body.delivery_type,
        payment_method=body.payment_method,
        scheduled_slot=body.scheduled_slot,
        items=lines,
        created_at=now_iso(),
    )
    doc = order.model_dump()
    doc["customer_cpf"] = only_digits(body.customer_cpf or "")
    await db.orders.insert_one(doc)
    return order.model_dump()


@api.get("/orders")
async def list_orders(cpf: Optional[str] = None):
    q: dict[str, Any] = {}
    if cpf:
        q["customer_cpf"] = only_digits(cpf)
    docs = await db.orders.find(q, {"_id": 0}).sort("created_at", -1).to_list(200)
    return {"data": docs}


# ===================================================================
# SITE INSTITUCIONAL — Leads do Clube
# ===================================================================
@api.post("/web/club-signup")
async def web_club_signup(body: ClubLead):
    doc = {
        "id": str(uuid.uuid4()),
        "name": body.name.strip(),
        "email": str(body.email).lower(),
        "phone": only_digits(body.phone),
        "cpf": only_digits(body.cpf or ""),
        "consent": body.consent,
        "created_at": now_iso(),
        "source": "website",
        "synced_to_pdv": False,
    }
    await db.club_leads.update_one(
        {"email": doc["email"]}, {"$setOnInsert": doc}, upsert=True
    )
    return {"ok": True, "message": "Recebido! Em breve entraremos em contato."}


@api.get("/web/store-info")
async def store_info():
    return {
        "name": "Moriah Mercado",
        "city": "Marília",
        "state": "SP",
        "address": "Rua Nove de Julho, 376 - Centro",
        "phone": "(14) 99999-9999",
        "email": "contato@moriahmercado.com",
        "hours": "Seg-Sáb: 7h-22h · Dom: 8h-20h",
        "instagram": "@moriahmercado",
        "cnpj": "66.222.719/0001-85",
    }


# ===================================================================
# PROMOÇÕES (locais — Mongo)
# ===================================================================
class ClubSettings(BaseModel):
    club_enabled: bool = True
    default_discount_percent: float = 5
    free_shipping_threshold: float = 150
    default_max_qty_per_item: int = 0
    default_limit_per_cpf: int = 0
    require_terms_acceptance: bool = True
    apply_discount_in_store: bool = True
    terms_summary: Optional[str] = None


class ClubPromotion(BaseModel):
    id: str
    title: str
    description: Optional[str] = None
    product_ids: list[str] = []
    category_ids: list[str] = []
    type: str = "percentual"
    value: float = 0
    start_date: str
    end_date: str
    active: bool = True
    featured: bool = False
    banner_image_url: Optional[str] = None


DEFAULT_SETTINGS = ClubSettings().model_dump()


async def _get_settings_doc() -> dict:
    doc = await db.club_settings.find_one({"_id": "settings"}, {"_id": 0})
    if not doc:
        await db.club_settings.update_one({"_id": "settings"}, {"$set": {**DEFAULT_SETTINGS}}, upsert=True)
        return DEFAULT_SETTINGS
    return doc


@api.get("/promotions")
async def list_promotions():
    docs = await db.promotions.find({}, {"_id": 0}).to_list(200)
    return {"data": docs}


@api.get("/promotions/active")
async def active_promotions():
    now = now_iso()
    docs = await db.promotions.find(
        {"active": True, "start_date": {"$lte": now}, "end_date": {"$gte": now}}, {"_id": 0}
    ).to_list(200)
    return {"data": docs}


@api.get("/promotions/settings")
async def get_settings():
    return await _get_settings_doc()


# ===================================================================
# WEBHOOK PDV
# ===================================================================
@api.post("/webhooks/pdvlegal")
async def pdv_webhook(req: Request, x_webhook_token: Optional[str] = Header(None, alias="X-Webhook-Token")):
    if not config.webhook_token or x_webhook_token != config.webhook_token:
        raise HTTPException(status_code=401, detail="Webhook não autorizado.")
    payload = await req.json()
    _cache.clear()
    return {"received": True, "payload_keys": list(payload.keys()) if isinstance(payload, dict) else [], "cache_cleared": True}


# ===================================================================
# ADMIN — Login + CRUD via PDV LEGAL v1
# ===================================================================
@admin.post("/login")
async def admin_login(body: AdminLogin):
    if not config.admin_email or not config.admin_password:
        raise HTTPException(status_code=500, detail="Painel admin não configurado.")
    if body.email.lower() != config.admin_email.lower() or body.password != config.admin_password:
        raise HTTPException(status_code=401, detail="Credenciais inválidas.")
    token = make_jwt(config.admin_email.lower())
    return {"token": token, "email": config.admin_email, "expires_in": 12 * 3600}


@admin.get("/me")
async def admin_me(user: dict = Depends(require_admin)):
    return {"email": user["sub"], "role": user.get("role", "admin")}


@admin.get("/dashboard")
async def admin_dashboard(_: dict = Depends(require_admin)):
    """Resumo rápido para o painel."""
    try:
        produtos = await fetch_produtos()
        grupos = await fetch_grupos()
        price_map = await fetch_price_map()
    except Exception as e:
        logger.warning("[admin] dashboard PDV: %s", e)
        produtos, grupos, price_map = [], [], {}

    fornecedores: list[dict] = []
    try:
        fornecedores = await pdv_get_all(PdvRoutes.fornecedor)
    except Exception as e:
        logger.warning("[admin] dashboard fornecedores: %s", e)

    orders_count = await db.orders.count_documents({})
    leads_count = await db.club_leads.count_documents({})
    customers_count = await db.customers.count_documents({})

    return {
        "pdv": {
            "products_total": len(produtos),
            "products_with_price": sum(1 for p in produtos if price_map.get(str(p.get("codigo") or ""), 0) > 0),
            "categories": len(grupos),
            "suppliers": len(fornecedores),
        },
        "local": {
            "orders": orders_count,
            "club_leads": leads_count,
            "customers_registered": customers_count,
        },
        "synced_at": now_iso(),
    }


# Genérico: passthrough seguro para listar entidades PDV
@admin.get("/pdv/{entity}")
async def admin_pdv_list(entity: str, page: int = 1, page_size: int = 50, _: dict = Depends(require_admin)):
    paths = {
        "produtos": PdvRoutes.produtos,
        "grupos": PdvRoutes.grupos,
        "classes": PdvRoutes.classes,
        "clientes": PdvRoutes.cliente,
        "fornecedores": PdvRoutes.fornecedor,
        "filiais": PdvRoutes.filial,
        "formas_pagamento": PdvRoutes.forma_pagamento,
        "pontos_venda": PdvRoutes.ponto_venda,
        "impressoras": PdvRoutes.impressora,
        "tabela_preco": PdvRoutes.tabela_preco,
        "estoque": PdvRoutes.estoque,
        "aliquotas": "/v1/impostos/icms",
    }
    if entity not in paths:
        raise HTTPException(status_code=404, detail=f"Entidade '{entity}' não suportada.")
    params: dict[str, Any] = {"Pagina": page, "TamanhoPagina": page_size}
    if entity == "tabela_preco" and config.pdv_cod_filial:
        params["CodFilial"] = (
            int(config.pdv_cod_filial) if str(config.pdv_cod_filial).isdigit() else config.pdv_cod_filial
        )
        params["DataInicial"] = "2000-01-01T00:00:00"
    if entity == "estoque" and config.pdv_cod_filial:
        params["codFilial"] = (
            int(config.pdv_cod_filial) if str(config.pdv_cod_filial).isdigit() else config.pdv_cod_filial
        )
    body = await pdv_get(paths[entity], params=params)
    # Normaliza listas diretas em {data:[]}
    if isinstance(body, list):
        return {"data": body, "total_records": len(body), "current_page": 1, "total_pages": 1}
    return body or {"data": [], "current_page": page, "total_pages": 1, "total_records": 0}


@admin.get("/pdv/aliquotas")
async def admin_pdv_aliquotas(_: dict = Depends(require_admin)):
    """Lista alíquotas ICMS disponíveis no PDV LEGAL para popular select de produtos."""
    try:
        body = await pdv_get("/v1/impostos/icms", params={"Pagina": 1})
    except Exception as e:
        logger.warning("[admin] aliquotas: %s", e)
        return {"data": []}
    # PDV pode retornar lista direta ou {data:[]}; normaliza
    if isinstance(body, list):
        return {"data": body, "total_records": len(body)}
    if isinstance(body, dict) and "data" in body:
        return body
    return {"data": body or []}


@admin.get("/pdv/{entity}/{cod}")
async def admin_pdv_get(entity: str, cod: str, _: dict = Depends(require_admin)):
    route_map = {
        "produtos": PdvRoutes.produto_id,
        "grupos": PdvRoutes.grupo_id,
        "classes": PdvRoutes.classe_id,
        "clientes": PdvRoutes.cliente_id,
        "fornecedores": PdvRoutes.fornecedor_id,
        "tabela_preco": PdvRoutes.tabela_preco_id,
        "estoque": PdvRoutes.estoque_id,
        "impressoras": PdvRoutes.impressora_id,
    }
    if entity not in route_map:
        raise HTTPException(status_code=404, detail=f"Entidade '{entity}' não suportada.")
    body = await pdv_get(route_map[entity](cod))
    if body is None:
        raise HTTPException(status_code=404, detail="Registro não encontrado.")
    # Para produtos, anexa a tabela de preço da filial atual em _preco (mesmo formato usado no save)
    if entity == "produtos" and isinstance(body, dict):
        try:
            cod_int = int(cod)
            entry = await _find_tabela_preco_entry(cod_int, _filial_default())
            if entry:
                body["_preco"] = {
                    "codigo": entry.get("codigo"),
                    "codFilial": entry.get("codFilial"),
                    "valor": entry.get("valor"),
                    "valorCusto": entry.get("valorCusto"),
                    "markup": entry.get("markup"),
                    "estoqueMinimo": entry.get("estoqueMinimo"),
                    "estoqueMaximo": entry.get("estoqueMaximo"),
                    "codCfop": entry.get("codCfop"),
                    "codCsosn": entry.get("codCsosn"),
                    "codCst": entry.get("codCst"),
                    "cstPisCofins": entry.get("cstPisCofins"),
                    "pis": entry.get("pis"),
                    "cofins": entry.get("cofins"),
                    "codAliquota": entry.get("codAliquota"),
                    "pausado": entry.get("pausado"),
                    "pausadoEstoque": entry.get("pausadoEstoque"),
                }
        except Exception as e:
            logger.warning("[admin] fetch tabela_preco para edit %s: %s", cod, e)
        # Anexa saldo de estoque atual da filial.
        # Estratégia: usar valor LOCAL (mais recente que ajuste do admin) se existir; fallback p/ PDV.
        try:
            cod_int = int(cod)
            filial = _filial_default()
            local_doc = await db.produtos_estoque_local.find_one({"codProduto": cod_int, "codFilial": filial})
            if local_doc:
                body["_estoque_atual"] = local_doc.get("quantidade", 0)
                body["_estoque_local_updated_at"] = local_doc.get("updated_at")
            else:
                saldo = await pdv_get(PdvRoutes.estoque_saldo(str(cod_int)))
                if isinstance(saldo, dict):
                    body["_estoque_atual"] = saldo.get("saldoTotal", 0)
                    body["_estoque_saldo"] = saldo  # raw para debug/exibição
        except Exception as e:
            logger.warning("[admin] fetch saldo para edit %s: %s", cod, e)
    return body


def _pdv_save_routes() -> dict[str, str]:
    return {
        "produtos": PdvRoutes.produtos,
        "grupos": PdvRoutes.grupos,
        "classes": PdvRoutes.classes,
        "clientes": PdvRoutes.cliente,
        "fornecedores": PdvRoutes.fornecedor,
        "tabela_preco": PdvRoutes.tabela_preco,
        "impressoras": PdvRoutes.impressora,
    }


def _pdv_id_routes():
    return {
        "produtos": PdvRoutes.produto_id,
        "grupos": PdvRoutes.grupo_id,
        "classes": PdvRoutes.classe_id,
        "clientes": PdvRoutes.cliente_id,
        "fornecedores": PdvRoutes.fornecedor_id,
        "tabela_preco": PdvRoutes.tabela_preco_id,
        "impressoras": PdvRoutes.impressora_id,
    }


@admin.post("/pdv/{entity}")
async def admin_pdv_create(entity: str, payload: dict, _: dict = Depends(require_admin)):
    paths = _pdv_save_routes()
    if entity not in paths:
        raise HTTPException(status_code=404, detail=f"Entidade '{entity}' não suportada.")
    # Permite enviar tabela de preço junto ao produto (payload._preco)
    preco_payload = None
    estoque_qty = None  # qtd inicial via inventário
    data_validade_local = None  # campo só para uso local (não enviado ao PDV)
    if entity == "produtos" and isinstance(payload, dict):
        preco_payload = payload.pop("_preco", None)
        estoque_qty = payload.pop("_estoque_inicial", None)
        data_validade_local = payload.pop("_dataValidade", None)
        # Remove campos auxiliares de leitura que vieram do GET
        payload.pop("_estoque_atual", None)
        payload.pop("_estoque_saldo", None)
        payload.pop("_estoque_ajuste", None)
        payload.pop("nomeGrupo", None)
        payload.pop("nomeImpressora", None)
        payload.pop("nomeImpressora2", None)
    try:
        res = await pdv_post(paths[entity], payload)
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=e.response.status_code, detail=e.response.text)
    warnings: list[str] = []
    # Após criar produto, sempre tenta atualizar a entrada de tabela de preço
    # (o PDV LEGAL cria automaticamente uma entrada vazia ao criar o produto)
    if entity == "produtos" and isinstance(res, dict):
        cod = res.get("codigo") or res.get("Codigo") or res.get("id")
        if cod:
            _r, _err = await _save_tabela_preco(int(cod), preco_payload)
            if _err:
                warnings.append(f"tabela_preco: {_err}")
                logger.warning("[admin] tabela_preco produto %s: %s", cod, _err)
            # Estoque inicial via inventário (se informado). SEMPRE grava localmente.
            if estoque_qty not in (None, "", 0, "0"):
                try:
                    qty = float(str(estoque_qty).replace(",", "."))
                    if qty > 0:
                        filial = _filial_default()
                        cod_int_p = int(cod)
                        await db.produtos_estoque_local.update_one(
                            {"codProduto": cod_int_p, "codFilial": filial},
                            {"$set": {
                                "codProduto": cod_int_p,
                                "codFilial": filial,
                                "quantidade": qty,
                                "updated_at": now_iso(),
                            }},
                            upsert=True,
                        )
                        # Best-effort no PDV
                        try:
                            inv_payload = {
                                "codFilial": filial,
                                "obsHistorico": f"Estoque inicial - produto {cod_int_p}",
                                "itens": [{"codProduto": cod_int_p, "quantidadeContada": qty}],
                            }
                            await pdv_post(PdvRoutes.estoque_inventario, inv_payload)
                        except httpx.HTTPStatusError as e:
                            logger.info("[admin] estoque-inicial PDV rejeitou (gravado localmente): %s", e.response.status_code)
                        except Exception as e:
                            logger.info("[admin] estoque-inicial PDV erro (gravado localmente): %s", e)
                except (TypeError, ValueError):
                    warnings.append("estoque_inicial: valor inválido")
                except Exception as e:
                    warnings.append(f"estoque_inicial: {e}")
    _cache.clear()
    out = res or {"ok": True}
    if isinstance(out, dict) and warnings:
        out = {**out, "warnings": warnings}
    return out


@admin.put("/pdv/{entity}/{cod}")
async def admin_pdv_update(entity: str, cod: str, payload: dict, _: dict = Depends(require_admin)):
    route_map = _pdv_id_routes()
    if entity not in route_map:
        raise HTTPException(status_code=404, detail=f"Entidade '{entity}' não suportada.")
    preco_payload = None
    estoque_qty = None
    if entity == "produtos" and isinstance(payload, dict):
        preco_payload = payload.pop("_preco", None)
        estoque_qty = payload.pop("_estoque_ajuste", None)
        # Remove campos auxiliares que vieram do GET (não enviar ao PDV)
        payload.pop("_dataValidade", None)
        payload.pop("_estoque_atual", None)
        payload.pop("_estoque_saldo", None)
        payload.pop("_estoque_inicial", None)
        payload.pop("nomeGrupo", None)
        payload.pop("nomeImpressora", None)
        payload.pop("nomeImpressora2", None)
    try:
        res = await pdv_put(route_map[entity](cod), payload)
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=e.response.status_code, detail=e.response.text)
    warnings: list[str] = []
    if entity == "produtos":
        try:
            cod_int = int(cod)
        except (TypeError, ValueError):
            cod_int = 0
        if cod_int:
            _r, _err = await _save_tabela_preco(cod_int, preco_payload, prefer_put=True)
            if _err:
                warnings.append(f"tabela_preco: {_err}")
                logger.warning("[admin] tabela_preco update %s: %s", cod, _err)
            # Ajuste de estoque via inventário se informado (define o estoque atual contado).
            # Estratégia: SEMPRE grava localmente no MongoDB (collection produtos_estoque_local)
            # e tenta enviar ao PDV em best-effort. Se PDV recusar (permissão), o valor local
            # ainda é exibido como _estoque_atual no GET futuro — UX consistente.
            if estoque_qty not in (None, ""):
                try:
                    qty = float(str(estoque_qty).replace(",", "."))
                    if qty >= 0:
                        filial = _filial_default()
                        # 1) Persistência local (sempre)
                        await db.produtos_estoque_local.update_one(
                            {"codProduto": cod_int, "codFilial": filial},
                            {"$set": {
                                "codProduto": cod_int,
                                "codFilial": filial,
                                "quantidade": qty,
                                "updated_at": now_iso(),
                            }},
                            upsert=True,
                        )
                        # 2) Tenta PDV em background (best-effort, silencioso)
                        try:
                            inv_payload = {
                                "codFilial": filial,
                                "obsHistorico": f"Ajuste de estoque - produto {cod_int}",
                                "itens": [{"codProduto": cod_int, "quantidadeContada": qty}],
                            }
                            await pdv_post(PdvRoutes.estoque_inventario, inv_payload)
                        except httpx.HTTPStatusError as e:
                            logger.info("[admin] estoque-ajuste PDV rejeitou (gravado localmente): %s", e.response.status_code)
                        except Exception as e:
                            logger.info("[admin] estoque-ajuste PDV erro (gravado localmente): %s", e)
                except (TypeError, ValueError):
                    warnings.append("estoque_ajuste: valor inválido")
                except Exception as e:
                    warnings.append(f"estoque_ajuste: {e}")
    _cache.clear()
    out = res or {"ok": True}
    if isinstance(out, dict) and warnings:
        out = {**out, "warnings": warnings}
    return out


@admin.delete("/pdv/{entity}/{cod}")
async def admin_pdv_delete(entity: str, cod: str, _: dict = Depends(require_admin)):
    route_map = _pdv_id_routes()
    if entity not in route_map:
        raise HTTPException(status_code=404, detail=f"Entidade '{entity}' não suportada.")
    try:
        await pdv_delete(route_map[entity](cod))
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=e.response.status_code, detail=e.response.text)
    _cache.clear()
    return {"ok": True}


# ===================================================================
# Estoque — Movimentações (gravadas no PDV LEGAL)
# ===================================================================
def _filial_default() -> int:
    return int(config.pdv_cod_filial) if str(config.pdv_cod_filial).isdigit() else 0


def _int_safe(v, default=0) -> int:
    try:
        return int(float(v)) if v not in (None, "", False) else int(default)
    except (TypeError, ValueError):
        return int(default)


def _build_preco_payload(cod_produto: int, user_preco: dict | None) -> dict:
    """Monta um TabelaPrecoSaveDto completo com defaults sensatos.
    user_preco: campos enviados pelo cliente (valor, valorCusto, markup, codCfop, etc.)
    codAliquota default = 24 (Não Tributado) — pode ser sobrescrito.
    """
    up = dict(user_preco or {})

    def _num(v, default=0):
        try:
            return float(v) if v not in (None, "", False) else float(default)
        except (TypeError, ValueError):
            return float(default)

    def _int(v, default=0):
        try:
            return int(float(v)) if v not in (None, "", False) else int(default)
        except (TypeError, ValueError):
            return int(default)

    out = {
        "codFilial": _int(up.get("codFilial"), _filial_default()),
        "codProduto": int(cod_produto),
        "valor": _num(up.get("valor")),
        "valorCusto": _num(up.get("valorCusto")),
        "codAliquota": _int(up.get("codAliquota"), 24),  # 24 = Não Tributado (default seguro)
        "codCfop": str(up.get("codCfop") or "5102"),
        "codCsosn": str(up.get("codCsosn") or "102"),
        "codCst": str(up.get("codCst") or ""),
        "cstPisCofins": str(up.get("cstPisCofins") or "01"),
        "pis": _num(up.get("pis")),
        "cofins": _num(up.get("cofins")),
        "codServico": _int(up.get("codServico")),
        "federalNacional": _num(up.get("federalNacional")),
        "estadual": _num(up.get("estadual")),
        "federalImportado": _num(up.get("federalImportado")),
        "pausado": bool(up.get("pausado") or False),
        "estoqueMinimo": _num(up.get("estoqueMinimo")),
        "estoqueMaximo": _num(up.get("estoqueMaximo")),
        "pRedBCEfet": _num(up.get("pRedBCEfet")),
        "picmsEfet": _num(up.get("picmsEfet")),
        "codBeneficiario": str(up.get("codBeneficiario") or ""),
        "pausadoEstoque": bool(up.get("pausadoEstoque") or False),
        "markup": _num(up.get("markup")),
        "reformaTributaria": up.get("reformaTributaria") or {
            "cstIbsCbs": "",
            "cstClassificacao": "",
            "creditoPresumido": 0,
            "pIbsUf": 0,
            "pRedAliqUf": 0,
            "pIbsMun": 0,
            "pRedAliqMun": 0,
            "pCbs": 0,
            "pRedAliqCbs": 0,
        },
    }
    return out


async def _find_tabela_preco_entry(cod_produto: int, cod_filial: int) -> dict | None:
    """Busca a entrada existente de tabela_preco para o produto+filial.
    PDV LEGAL retorna lista com todas as filiais em /v1/tabelapreco/produto/{cod}.
    """
    try:
        cur = await pdv_get(f"/v1/tabelapreco/produto/{cod_produto}")
    except Exception:
        return None
    if not isinstance(cur, list):
        return None
    # Preferência: filial específica; fallback: primeira entrada
    entry = next((x for x in cur if int(x.get("codFilial") or 0) == int(cod_filial or 0)), None)
    return entry or (cur[0] if cur else None)


async def _save_tabela_preco(cod_produto: int, user_preco: dict | None, prefer_put: bool = False) -> tuple[dict | None, str | None]:
    """Grava (ou atualiza) tabela_preco. Para create-flow tenta POST→PUT; para edit-flow PUT→POST.
    PUT requer o **código da entrada de tabela_preco** (não o código do produto).
    Estratégia anti-erro de regime tributário: na edição, parte do registro existente como base
    e só sobrescreve os campos que o usuário tipicamente edita (valor, custo, markup, etc.),
    preservando configurações fiscais já validadas pelo PDV LEGAL.
    Retorna (resultado, warning_msg).
    """
    if not cod_produto:
        return None, "codProduto ausente"
    user_in = dict(user_preco or {})
    filial = _int_safe(user_in.get("codFilial"), _filial_default())
    # Busca entrada existente para descobrir o codigo + valores fiscais já aceitos pelo PDV
    entry = await _find_tabela_preco_entry(cod_produto, filial)
    entry_codigo = entry.get("codigo") if entry else None

    if entry and prefer_put:
        # ---- Modo EDIÇÃO: parte do registro existente e aplica diffs ----
        # Campos editáveis pelo usuário no formulário (whitelist segura)
        editable_keys = (
            "valor", "valorCusto", "markup", "codAliquota",
            "estoqueMinimo", "estoqueMaximo",
            "codCfop", "codCsosn", "codCst",
            "pausado", "pausadoEstoque",
        )
        merged = dict(entry)
        for k in editable_keys:
            if k in user_in and user_in.get(k) not in (None, ""):
                merged[k] = user_in[k]
        # Garante campos obrigatórios
        merged["codProduto"] = int(cod_produto)
        merged["codFilial"] = filial
        # codAliquota não pode ser 0 (PDV rejeita) — default 24 = Não Tributado
        if not _int_safe(merged.get("codAliquota")):
            merged["codAliquota"] = _int_safe(user_in.get("codAliquota"), 24)
        # Defaults seguros para Simples Nacional (regime mais comum em mercados pequenos)
        # — PDV exige CFOP, CSOSN e PIS/COFINS válido para o regime
        if not str(merged.get("codCfop") or "").strip():
            merged["codCfop"] = "5102"  # Venda de mercadoria adquirida ou recebida de terceiros
        if not str(merged.get("codCsosn") or "").strip():
            merged["codCsosn"] = "102"  # Tributada sem permissão de crédito (Simples Nacional)
        # CST PIS/COFINS válido para Simples Nacional: 49 (outras operações de saída)
        # ou 99 (outras operações). "00" é tributação normal, rejeitado em Simples Nacional.
        cst_atual = str(merged.get("cstPisCofins") or "").strip()
        if cst_atual in ("", "00", "01", "02", "03", "04", "05", "06", "07", "08", "09"):
            merged["cstPisCofins"] = "49"
        # Remove campos que PDV não aceita no PUT (read-only)
        for ro in ("codigo", "filial", "nomeFilial"):
            merged.pop(ro, None)
        preco_payload = merged
    else:
        # ---- Modo CRIAÇÃO (ou sem entry): usa builder com defaults sensatos ----
        preco_payload = _build_preco_payload(cod_produto, user_in)

    async def _do_post() -> tuple[dict | None, Exception | None]:
        try:
            return await pdv_post(PdvRoutes.tabela_preco, preco_payload), None
        except Exception as e:
            return None, e

    async def _do_put() -> tuple[dict | None, Exception | None]:
        if not entry_codigo:
            return None, ValueError("entrada de preço inexistente para PUT")
        try:
            return await pdv_put(PdvRoutes.tabela_preco_id(str(entry_codigo)), preco_payload), None
        except Exception as e:
            return None, e

    # Define ordem
    if prefer_put and entry_codigo:
        first, second = _do_put, _do_post
        first_name, second_name = "PUT", "POST"
    else:
        first, second = _do_post, _do_put
        first_name, second_name = "POST", "PUT"

    r1, e1 = await first()
    if e1 is None:
        return r1 or {"ok": True, "via": first_name.lower()}, None
    r2, e2 = await second()
    if e2 is None:
        return r2 or {"ok": True, "via": second_name.lower()}, None

    def _fmt(e):
        if isinstance(e, httpx.HTTPStatusError):
            return f"{e.response.status_code}: {e.response.text[:200]}"
        return str(e)[:200]
    return None, f"{first_name} {_fmt(e1)}; {second_name} {_fmt(e2)}"


@admin.post("/estoque/{op}")
async def admin_estoque_op(op: str, payload: dict, _: dict = Depends(require_admin)):
    """
    op: entrada | saida | devolucao | inventario
    payload (entrada/saida/devolucao): {
      codFilial?, dataLancamento?, obsHistorico?, codClassificacao?,
      codFornecedor?, desconto?, acrescimo?,
      itens: [ { codProduto, quantidade, valorUnitario } ]
    }
    payload (inventario): { codFilial?, obsHistorico?, itens:[{codProduto, quantidadeContada}] }
    """
    if op not in ("entrada", "saida", "devolucao", "inventario"):
        raise HTTPException(status_code=404, detail="Operação inválida")
    if not config.pdv_configured:
        raise HTTPException(status_code=400, detail="PDV LEGAL não configurado")
    payload = dict(payload or {})
    payload.setdefault("codFilial", _filial_default())
    if op != "inventario":
        payload.setdefault("dataLancamento", now_dt_pdv())
        # Classificações padrão por operação (PDV LEGAL aceita lista específica de códigos)
        default_class = {"entrada": 1, "saida": 5, "devolucao": 13}.get(op, 0)
        payload.setdefault("codClassificacao", default_class)
        payload.setdefault("desconto", 0)
        payload.setdefault("acrescimo", 0)
    payload.setdefault("obsHistorico", "")
    payload.setdefault("itens", [])
    route = {
        "entrada": PdvRoutes.estoque_entrada,
        "saida": PdvRoutes.estoque_saida,
        "devolucao": PdvRoutes.estoque_devolucao,
        "inventario": PdvRoutes.estoque_inventario,
    }[op]
    try:
        res = await pdv_post(route, payload)
    except httpx.HTTPStatusError as e:
        msg = e.response.text or ""
        # Salva tentativa falhada também para rastreio
        await db.estoque_movs.insert_one({
            "id": str(uuid.uuid4()),
            "op": op,
            "payload": payload,
            "result": None,
            "error": f"PDV {e.response.status_code}: {msg[:500]}",
            "created_at": now_iso(),
        })
        # Mensagem amigável quando PDV retorna erro interno opaco.
        # IMPORTANTE: usar 400 (não 502) — proxy/ingress de preview pode substituir 5xx por HTML.
        if e.response.status_code >= 500 and "erro interno" in msg.lower():
            raise HTTPException(
                status_code=400,
                detail=(
                    "O PDV LEGAL retornou erro interno (500). "
                    "Causa provável: a conta API atual NÃO tem permissão para gravar movimentações de estoque "
                    "(JWT com fullaccess=False/accessuser=False). "
                    "Solução: peça ao suporte da Web Automação/PDV LEGAL para habilitar permissão de escrita em /v1/estoque para o usuário desta integração."
                )
            )
        raise HTTPException(status_code=e.response.status_code, detail=msg)
    # log local em sucesso
    await db.estoque_movs.insert_one({
        "id": str(uuid.uuid4()),
        "op": op,
        "payload": payload,
        "result": res,
        "created_at": now_iso(),
    })
    return res or {"ok": True}


@admin.get("/estoque/saldo/{cod_produto}")
async def admin_estoque_saldo(cod_produto: str, _: dict = Depends(require_admin)):
    try:
        body = await pdv_get(PdvRoutes.estoque_saldo(cod_produto))
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=e.response.status_code, detail=e.response.text)
    return body or {"data": []}


@admin.get("/estoque/movimentacoes")
async def admin_estoque_movs(limit: int = 50, _: dict = Depends(require_admin)):
    """Histórico local de movimentações gravadas via app (tentativas com sucesso ou falha)."""
    n = max(1, min(int(limit or 50), 200))
    docs = await db.estoque_movs.find({}, {"_id": 0}).sort("created_at", -1).to_list(n)
    return {"data": docs, "total": len(docs)}


@admin.get("/auxiliares/cfop")
async def aux_cfop(_: dict = Depends(require_admin)):
    return await pdv_get(PdvRoutes.cfop) or []


@admin.get("/auxiliares/csosn")
async def aux_csosn(_: dict = Depends(require_admin)):
    return await pdv_get(PdvRoutes.csosn) or []


@admin.get("/auxiliares/ncm/{cod}")
async def aux_ncm(cod: str, _: dict = Depends(require_admin)):
    return await pdv_get(PdvRoutes.ncm(cod)) or {}


@admin.get("/auxiliares/unidademedida")
async def aux_unidade(_: dict = Depends(require_admin)):
    return await pdv_get(PdvRoutes.unidademedida) or []


@admin.get("/auxiliares/estados")
async def aux_estados(_: dict = Depends(require_admin)):
    return await pdv_get(PdvRoutes.estados) or []


@admin.get("/auxiliares/cep/{cep}")
async def aux_cep(cep: str, _: dict = Depends(require_admin)):
    return await pdv_get(PdvRoutes.cep(only_digits(cep))) or {}


@admin.get("/leads")
async def admin_leads(_: dict = Depends(require_admin)):
    docs = await db.club_leads.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return {"data": docs, "total": len(docs)}


@admin.delete("/leads/{lead_id}")
async def admin_lead_delete(lead_id: str, _: dict = Depends(require_admin)):
    await db.club_leads.delete_one({"id": lead_id})
    return {"ok": True}


@admin.post("/cache/clear")
async def admin_cache_clear(_: dict = Depends(require_admin)):
    n = len(_cache)
    _cache.clear()
    return {"cleared": n}


@admin.post("/sync")
async def admin_sync(_: dict = Depends(require_admin)):
    if not config.pdv_configured:
        raise HTTPException(status_code=400, detail="PDV LEGAL não configurado.")
    _cache.clear()
    grupos = await fetch_grupos()
    produtos = await fetch_produtos()
    price_map = await fetch_price_map()
    return {
        "categories": len(grupos),
        "products_total": len(produtos),
        "products_with_price": sum(1 for p in produtos if price_map.get(str(p.get("codigo") or ""), 0) > 0),
        "synced_at": now_iso(),
    }


# ===================================================================
# FASE 2 — Recebimento via XML NF-e + Conferência cega
# ===================================================================
from nfe_parser import parse_nfe_xml, comparar_conferencia


class XmlUpload(BaseModel):
    xml: str  # conteúdo XML como string


@admin.post("/recebimento/xml/parse")
async def admin_xml_parse(body: XmlUpload, _: dict = Depends(require_admin)):
    """Parse de XML NF-e: extrai itens, EAN, qtd comercial vs tributável, detecta fardos."""
    try:
        parsed = parse_nfe_xml(body.xml)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    # Sugere match com produtos do PDV pelo EAN ou descrição
    if config.pdv_configured:
        try:
            produtos = await fetch_produtos()
            ean_idx: dict[str, dict] = {}
            for p in produtos:
                ean = str(p.get("codigoEAN") or "").strip()
                if ean:
                    ean_idx[ean] = p
            for it in parsed["itens"]:
                ean = it.get("ean_com") or it.get("ean_trib")
                match = ean_idx.get(ean) if ean else None
                it["pdv_match"] = {
                    "found": bool(match),
                    "codigo": str(match.get("codigo")) if match else None,
                    "descricao": str(match.get("descricaoCupom")) if match else None,
                    "unidade": str(match.get("unidade")) if match else None,
                }
        except Exception:
            pass

        # Procura fornecedor pelo CNPJ do emitente
        try:
            cnpj_emit = only_digits(parsed.get("header", {}).get("cnpj_emit") or "")
            if cnpj_emit:
                fornecedores = await pdv_get_all(PdvRoutes.fornecedor)
                match_f = None
                for f in fornecedores:
                    if only_digits(str(f.get("cpfCnpj") or "")) == cnpj_emit:
                        match_f = f
                        break
                parsed.setdefault("header", {})["fornecedor_match"] = {
                    "found": bool(match_f),
                    "codigo": str(match_f.get("codigo")) if match_f else None,
                    "nome": str(match_f.get("nome") or match_f.get("razaoSocial") or "") if match_f else None,
                }
        except Exception as e:
            logger.warning("[xml parse] busca fornecedor: %s", e)

    return parsed


@admin.post("/recebimento/xml/save")
async def admin_xml_save(body: dict, _: dict = Depends(require_admin)):
    """Salva um recebimento parseado para conferência posterior."""
    parsed = body.get("parsed") or {}
    header = parsed.get("header", {}) or {}
    recv = {
        "id": str(uuid.uuid4()),
        "chave_nfe": header.get("chave"),
        "numero": header.get("numero"),
        "nome_emit": header.get("nome_emit"),
        "cnpj_emit": header.get("cnpj_emit"),
        "ie_emit": header.get("ie_emit"),
        "fantasia_emit": header.get("fantasia_emit"),
        "endereco_emit": header.get("endereco_emit") or {},
        "fornecedor_match": header.get("fornecedor_match") or {},
        "valor_total": header.get("valor_total"),
        "itens": parsed.get("itens", []),
        "status": "aguardando_conferencia",
        "created_at": now_iso(),
        "conferencia": None,
    }
    await db.recebimentos.insert_one(recv)
    recv.pop("_id", None)
    return recv


@admin.post("/recebimento/{recv_id}/fornecedor-from-xml")
async def admin_recv_create_fornecedor(recv_id: str, body: dict = Body(default={}), _: dict = Depends(require_admin)):
    """Cria fornecedor no PDV LEGAL a partir dos dados do XML da NF-e.

    Se já existir pelo CNPJ, retorna o existente. Se criar, atualiza o recv com codFornecedor.
    Pode receber overrides em body (campos editados pelo usuário antes de confirmar).
    """
    if not config.pdv_configured:
        raise HTTPException(status_code=400, detail="PDV LEGAL não configurado")
    recv = await db.recebimentos.find_one({"id": recv_id}, {"_id": 0})
    if not recv:
        raise HTTPException(status_code=404, detail="Recebimento não encontrado")
    cnpj_emit = only_digits(recv.get("cnpj_emit") or "")
    if not cnpj_emit:
        raise HTTPException(status_code=400, detail="XML sem CNPJ do emitente")

    # 1) Checa se já existe
    try:
        fornecedores = await pdv_get_all(PdvRoutes.fornecedor)
        for f in fornecedores:
            if only_digits(str(f.get("cpfCnpj") or "")) == cnpj_emit:
                cod = f.get("codigo")
                await db.recebimentos.update_one(
                    {"id": recv_id},
                    {"$set": {"fornecedor_match": {"found": True, "codigo": str(cod), "nome": f.get("nome") or f.get("razaoSocial")}}},
                )
                return {"already_exists": True, "codigo": cod, "fornecedor": f}
    except Exception as e:
        logger.warning("[fornecedor-from-xml] lista falhou: %s", e)

    # 2) Monta payload a partir do XML + overrides
    ender = recv.get("endereco_emit") or {}
    overrides = body or {}
    payload = {
        "nome": overrides.get("nome") or recv.get("fantasia_emit") or recv.get("nome_emit") or "",
        "razaoSocial": overrides.get("razaoSocial") or recv.get("nome_emit") or "",
        "cpfCnpj": cnpj_emit,
        "rg": overrides.get("rg") or recv.get("ie_emit") or "",
        "cep": overrides.get("cep") or only_digits(ender.get("cep") or ""),
        "endereco": overrides.get("endereco") or ender.get("logradouro") or "",
        "numeroEndereco": overrides.get("numeroEndereco") or ender.get("numero") or "",
        "complemento": overrides.get("complemento") or ender.get("complemento") or "",
        "bairro": overrides.get("bairro") or ender.get("bairro") or "",
        "cidade": overrides.get("cidade") or ender.get("municipio") or "",
        "estado": overrides.get("estado") or ender.get("uf") or "",
        "telefone": overrides.get("telefone") or ender.get("telefone") or "",
    }
    try:
        cod_mun = int(ender.get("cod_municipio") or 0) if ender.get("cod_municipio") else 0
        if cod_mun:
            payload["codMunicipio"] = cod_mun
    except (TypeError, ValueError):
        pass

    # remove vazios
    payload = {k: v for k, v in payload.items() if v not in (None, "")}

    try:
        created = await pdv_post(PdvRoutes.fornecedor, payload)
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=502, detail=f"PDV {e.response.status_code}: {e.response.text[:400]}")

    cod = created.get("codigo") if isinstance(created, dict) else None
    nome_created = created.get("nome") if isinstance(created, dict) else payload.get("nome")
    await db.recebimentos.update_one(
        {"id": recv_id},
        {"$set": {"fornecedor_match": {"found": True, "codigo": str(cod) if cod else None, "nome": nome_created}}},
    )
    return {"already_exists": False, "codigo": cod, "fornecedor": created}


@admin.get("/recebimento")
async def admin_recv_list(_: dict = Depends(require_admin)):
    docs = await db.recebimentos.find({}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return {"data": docs}


@admin.get("/recebimento/{recv_id}")
async def admin_recv_get(recv_id: str, _: dict = Depends(require_admin)):
    doc = await db.recebimentos.find_one({"id": recv_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Recebimento não encontrado")
    return doc


@admin.post("/recebimento/{recv_id}/decisoes")
async def admin_recv_decisoes(recv_id: str, body: dict, _: dict = Depends(require_admin)):
    """Salva decisões 'individual ou conjunto' por item.
    
    body: {
      decisoes: [
        { codigo: "...", decisao: "individual"|"conjunto", unidades_por_fardo: int, vende_em: "unidade"|"fardo", estoca_em: "unidade"|"fardo" }
      ]
    }
    Recalcula qtd_unidades_total de cada item conforme a decisão e atualiza no recebimento.
    """
    recv = await db.recebimentos.find_one({"id": recv_id}, {"_id": 0})
    if not recv:
        raise HTTPException(status_code=404, detail="Recebimento não encontrado")
    decisoes = body.get("decisoes") or []
    dec_idx: dict[str, dict] = {}
    for d in decisoes:
        key = str(d.get("codigo") or d.get("ean") or "")
        if key:
            dec_idx[key] = d
    itens_atualizados = []
    for it in recv.get("itens", []):
        key = str(
            it.get("pdv_match", {}).get("codigo")
            or it.get("codigo_fornec")
            or it.get("ean_com")
            or ""
        )
        dec = dec_idx.get(key)
        if dec:
            decisao = (dec.get("decisao") or "").lower()
            try:
                upf = int(float(dec.get("unidades_por_fardo") or 1))
            except (ValueError, TypeError):
                upf = 1
            it["decisao_embalagem"] = decisao
            it["unidades_por_fardo"] = upf if decisao == "conjunto" and upf > 0 else 1
            it["vende_em"] = (dec.get("vende_em") or "unidade").lower()
            it["estoca_em"] = (dec.get("estoca_em") or "unidade").lower()
            # Recalcula qtd_unidades_total se conjunto e usuário informou upf
            if decisao == "conjunto" and upf > 0:
                it["qtd_unidades_total"] = float(it.get("qtd_com") or 0) * upf
            elif decisao == "individual":
                it["qtd_unidades_total"] = float(it.get("qtd_com") or 0)
            it["decisao_at"] = now_iso()
        itens_atualizados.append(it)
    await db.recebimentos.update_one(
        {"id": recv_id},
        {"$set": {"itens": itens_atualizados, "status": "decisoes_aplicadas"}},
    )
    return {"ok": True, "itens": itens_atualizados, "total": len(itens_atualizados)}


@admin.post("/recebimento/{recv_id}/cadastrar-produto")
async def admin_recv_cadastrar_produto(recv_id: str, body: dict, _: dict = Depends(require_admin)):
    """Cria um produto no PDV LEGAL a partir de um item do XML NF-e e atualiza pdv_match no recebimento.
    body: {
      ean: str (chave do item),
      payload: ProdutoSaveDto-like (descricaoCupom, descricaoDetalhada, codGrupo, unidade, codigoEAN, codigoNCM, codigoCest, codigoFornecedor, codigoImpressora, fracionado, balanca, baixaEstoque, eServico, status, origem, tipoBaixaEstoque, ...),
      preco: TabelaPrecoSaveDto-like opcional (valor, valorCusto, codCfop, codCsosn, codCst, cstPisCofins, pis, cofins, ...),
      decisao: "individual"|"conjunto",
      unidades_por_fardo?: int,
      vende_em?: "unidade"|"fardo",
      estoca_em?: "unidade"|"fardo",
    }
    """
    if not config.pdv_configured:
        raise HTTPException(status_code=400, detail="PDV LEGAL não configurado")
    recv = await db.recebimentos.find_one({"id": recv_id}, {"_id": 0})
    if not recv:
        raise HTTPException(status_code=404, detail="Recebimento não encontrado")
    ean_key = str(body.get("ean") or "").strip()
    payload = dict(body.get("payload") or {})
    preco = body.get("preco") or {}
    decisao = (body.get("decisao") or "").lower()
    upf = int(body.get("unidades_por_fardo") or 1) or 1
    vende_em = (body.get("vende_em") or "unidade").lower()
    estoca_em = (body.get("estoca_em") or "unidade").lower()
    # Defaults sane para PDV
    payload.setdefault("status", True)
    payload.setdefault("eServico", False)
    payload.setdefault("baixaEstoque", True)
    payload.setdefault("permiteDesconto", True)
    payload.setdefault("mostraPrecoVenda", True)
    payload.setdefault("origem", "0")
    payload.setdefault("fatorUnidade", 1.0)
    # tipoBaixaEstoque: 0 = unidade simples, 1 = fardo com unidades; usa decisao
    if decisao == "conjunto" and upf > 1:
        payload["tipoBaixaEstoque"] = 1
        payload["fatorUnidade"] = float(upf)
    else:
        payload.setdefault("tipoBaixaEstoque", 0)
    try:
        res = await pdv_post(PdvRoutes.produtos, payload)
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=e.response.status_code, detail=e.response.text)
    cod_novo = None
    if isinstance(res, dict):
        cod_novo = res.get("codigo") or res.get("Codigo") or res.get("id")
    # tabela de preço — sempre tenta gravar (PDV cria entrada vazia automaticamente)
    preco_warning = None
    if cod_novo:
        _r, preco_warning = await _save_tabela_preco(int(cod_novo), preco if preco else {})
        if preco_warning:
            logger.warning("[recv] tabela_preco produto %s: %s", cod_novo, preco_warning)
        # Estoque inicial (grava localmente sempre + tenta PDV em background)
        estoque_inicial = body.get("estoque_inicial")
        if estoque_inicial not in (None, "", 0, "0"):
            try:
                qty = float(str(estoque_inicial).replace(",", "."))
                if qty > 0:
                    filial = _filial_default()
                    cod_int_p = int(cod_novo)
                    await db.produtos_estoque_local.update_one(
                        {"codProduto": cod_int_p, "codFilial": filial},
                        {"$set": {
                            "codProduto": cod_int_p,
                            "codFilial": filial,
                            "quantidade": qty,
                            "updated_at": now_iso(),
                        }},
                        upsert=True,
                    )
                    try:
                        inv_payload = {
                            "codFilial": filial,
                            "obsHistorico": f"Estoque inicial NF-e - produto {cod_int_p}",
                            "itens": [{"codProduto": cod_int_p, "quantidadeContada": qty}],
                        }
                        await pdv_post(PdvRoutes.estoque_inventario, inv_payload)
                    except Exception as e:
                        logger.info("[recv] estoque-inicial PDV (gravado localmente): %s", e)
            except (TypeError, ValueError):
                logger.warning("[recv] estoque_inicial: valor inválido %s", estoque_inicial)
    # Atualiza o item no recebimento
    itens_atualizados = []
    for it in recv.get("itens", []):
        key = str(it.get("ean_com") or it.get("ean_trib") or "")
        if key and key == ean_key and cod_novo:
            it["pdv_match"] = {
                "found": True,
                "codigo": str(cod_novo),
                "descricao": payload.get("descricaoCupom") or payload.get("descricaoDetalhada"),
                "unidade": payload.get("unidade"),
            }
            it["decisao_embalagem"] = decisao or "individual"
            it["unidades_por_fardo"] = upf if decisao == "conjunto" else 1
            it["vende_em"] = vende_em
            it["estoca_em"] = estoca_em
            it["cadastrado_pdv_at"] = now_iso()
            if decisao == "conjunto" and upf > 1:
                it["qtd_unidades_total"] = float(it.get("qtd_com") or 0) * upf
            elif decisao == "individual":
                it["qtd_unidades_total"] = float(it.get("qtd_com") or 0)
        itens_atualizados.append(it)
    await db.recebimentos.update_one(
        {"id": recv_id}, {"$set": {"itens": itens_atualizados}}
    )
    _cache.clear()
    out = {"ok": True, "codigo": cod_novo, "result": res}
    if preco_warning:
        out["preco_warning"] = preco_warning
    return out


@admin.post("/recebimento/{recv_id}/conferir")
async def admin_recv_conferir(recv_id: str, body: dict, _: dict = Depends(require_admin)):
    """Conferência cega: conferente digitou os itens recebidos. Compara com NF-e.

    Se body.sync_pdv=True (default), grava entrada de estoque no PDV LEGAL com as
    quantidades efetivamente conferidas (não as da NF-e) e tenta achar o codFornecedor
    pelo CNPJ do emitente para vincular.
    """
    recv = await db.recebimentos.find_one({"id": recv_id}, {"_id": 0})
    if not recv:
        raise HTTPException(status_code=404, detail="Recebimento não encontrado")

    conferido_raw = body.get("conferido") or []
    sync_pdv = body.get("sync_pdv", True)
    # Normaliza
    conferido = [
        {
            "codigo": c.get("codigo") or c.get("ean") or c.get("descricao"),
            "ean": c.get("ean"),
            "descricao": c.get("descricao"),
            "qtd": float(c.get("qtd") or 0),
        }
        for c in conferido_raw
    ]
    esperado = [
        {
            "codigo": it.get("pdv_match", {}).get("codigo") or it.get("codigo_fornec") or it.get("ean_com") or it.get("descricao"),
            "ean": it.get("ean_com"),
            "descricao": it.get("descricao"),
            "qtd": it.get("qtd_unidades_total") or it.get("qtd_com") or 0,
        }
        for it in recv.get("itens", [])
    ]
    relatorio = comparar_conferencia(esperado, conferido)

    # === Sincroniza estoque no PDV LEGAL ===
    sync_result: dict[str, Any] = {"attempted": False, "ok": False}
    if sync_pdv and config.pdv_configured:
        sync_result["attempted"] = True
        # Mapa EAN → codProduto via pdv_match dos itens da NF-e
        ean_to_cod: dict[str, str] = {}
        ean_to_unit_value: dict[str, float] = {}
        for it in recv.get("itens", []):
            cod_pdv = (it.get("pdv_match") or {}).get("codigo")
            ean = it.get("ean_com") or it.get("ean_trib")
            if cod_pdv and ean:
                ean_to_cod[str(ean)] = str(cod_pdv)
                # valor unitário tributável da NF-e (custo real do fornecedor)
                ean_to_unit_value[str(ean)] = float(it.get("valor_unit_trib") or 0)

        # Procura codFornecedor pelo CNPJ do emit
        cod_fornecedor = None
        cnpj_emit = (recv.get("cnpj_emit") or "").replace(".", "").replace("/", "").replace("-", "")
        if cnpj_emit:
            try:
                fornecedores = await pdv_get_all(PdvRoutes.fornecedor)
                for f in fornecedores:
                    cnpj_f = (str(f.get("cpfCnpj") or "")).replace(".", "").replace("/", "").replace("-", "")
                    if cnpj_f == cnpj_emit:
                        cod_fornecedor = f.get("codigo")
                        break
            except Exception as e:
                logger.warning("[recv conferir] busca fornecedor: %s", e)

        # Constrói itens da entrada de estoque com qtds efetivamente conferidas
        itens_entrada: list[dict[str, Any]] = []
        for c in conferido:
            cod_p = None
            # 1. Tenta pelo codigo direto
            if c.get("codigo") and str(c["codigo"]).isdigit():
                cod_p = str(c["codigo"])
            # 2. Tenta pelo EAN do conferido
            if not cod_p and c.get("ean"):
                cod_p = ean_to_cod.get(str(c["ean"]))
            # 3. Tenta pelo EAN no espera (fallback descricao)
            if not cod_p and c.get("codigo"):
                cod_p = ean_to_cod.get(str(c["codigo"]))
            if not cod_p:
                continue
            try:
                cod_p_int = int(cod_p)
            except (TypeError, ValueError):
                continue
            valor_unit = ean_to_unit_value.get(str(c.get("ean") or ""), 0)
            itens_entrada.append({
                "codProduto": cod_p_int,
                "quantidade": float(c.get("qtd") or 0),
                "valorUnitario": float(valor_unit or 0),
            })

        if itens_entrada:
            entrada_payload: dict[str, Any] = {
                "codFilial": _filial_default(),
                "dataLancamento": now_dt_pdv(),
                "obsHistorico": f"Recebimento NFe {recv.get('numero') or recv.get('chave_nfe') or recv_id}",
                "codClassificacao": 1,  # 1 = Compra
                "desconto": 0,
                "acrescimo": 0,
                "itens": itens_entrada,
            }
            if cod_fornecedor:
                entrada_payload["codFornecedor"] = int(cod_fornecedor)
            try:
                ent_res = await pdv_post(PdvRoutes.estoque_entrada, entrada_payload)
                sync_result.update({"ok": True, "result": ent_res, "itens_count": len(itens_entrada), "cod_fornecedor": cod_fornecedor})
            except httpx.HTTPStatusError as e:
                sync_result.update({"ok": False, "error": f"PDV {e.response.status_code}: {e.response.text[:300]}", "itens_count": len(itens_entrada)})
                logger.warning("[recv conferir] estoque entrada falhou: %s", sync_result["error"])
            except Exception as e:
                sync_result.update({"ok": False, "error": str(e)})
        else:
            sync_result["error"] = "Nenhum item com codProduto válido para gravar estoque"

    await db.recebimentos.update_one(
        {"id": recv_id},
        {"$set": {
            "status": "conferido",
            "conferencia": {
                "by": body.get("conferente") or "?",
                "at": now_iso(),
                "relatorio": relatorio,
                "sync_pdv": sync_result,
            },
        }},
    )
    return {"relatorio": relatorio, "sync_pdv": sync_result}


# ===================================================================
# FASE 3 — Cotações multifornecedor (link público por fornecedor)
# ===================================================================
class CotacaoItemIn(BaseModel):
    pdv_product_id: str
    name: str
    quantidade: int = 1
    unidade: str = "un"


class CotacaoIn(BaseModel):
    title: str
    description: Optional[str] = None
    deadline: Optional[str] = None
    items: list[CotacaoItemIn]
    supplier_ids: list[str] = []  # IDs do PDV
    supplier_names: list[str] = []  # nomes para criar token público


def _generate_cotacao_token() -> str:
    return uuid.uuid4().hex[:24]


@admin.post("/cotacoes")
async def cotacao_create(body: CotacaoIn, _: dict = Depends(require_admin)):
    cot_id = uuid.uuid4().hex[:12]
    # Para cada fornecedor cria um token único de preenchimento
    suppliers = []
    for idx, name in enumerate(body.supplier_names):
        suppliers.append({
            "id": str(body.supplier_ids[idx]) if idx < len(body.supplier_ids) else None,
            "name": name,
            "token": _generate_cotacao_token(),
            "submitted_at": None,
            "responses": [],  # [{product_id, unit_price, brand_offered, notes}]
        })

    doc = {
        "id": cot_id,
        "title": body.title,
        "description": body.description,
        "deadline": body.deadline,
        "status": "aberta",
        "items": [it.model_dump() for it in body.items],
        "suppliers": suppliers,
        "created_at": now_iso(),
    }
    await db.cotacoes.insert_one(doc)
    doc.pop("_id", None)
    return doc


@admin.get("/cotacoes")
async def cotacao_list(_: dict = Depends(require_admin)):
    docs = await db.cotacoes.find({}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return {"data": docs}


@admin.get("/cotacoes/{cot_id}")
async def cotacao_get(cot_id: str, _: dict = Depends(require_admin)):
    doc = await db.cotacoes.find_one({"id": cot_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Cotação não encontrada")
    return doc


@admin.get("/cotacoes/{cot_id}/comparar")
async def cotacao_comparar(cot_id: str, _: dict = Depends(require_admin)):
    """Compara os preços enviados pelos fornecedores item a item."""
    doc = await db.cotacoes.find_one({"id": cot_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Cotação não encontrada")

    items = doc.get("items", [])
    suppliers = doc.get("suppliers", [])
    matrix = []
    for it in items:
        row = {
            "pdv_product_id": it["pdv_product_id"],
            "name": it["name"],
            "quantidade": it["quantidade"],
            "unidade": it.get("unidade", "un"),
            "prices": {},
            "best": None,
        }
        cheapest = None
        for s in suppliers:
            resp = next((r for r in s.get("responses", []) if str(r.get("product_id")) == str(it["pdv_product_id"])), None)
            if resp and resp.get("unit_price"):
                price = float(resp["unit_price"])
                row["prices"][s["name"]] = {
                    "unit_price": price,
                    "brand": resp.get("brand_offered"),
                    "notes": resp.get("notes"),
                    "total": price * int(it["quantidade"]),
                }
                if cheapest is None or price < cheapest[1]:
                    cheapest = (s["name"], price)
        if cheapest:
            row["best"] = {"supplier": cheapest[0], "unit_price": cheapest[1]}
        matrix.append(row)

    return {
        "id": cot_id,
        "title": doc["title"],
        "items": matrix,
        "suppliers_summary": [
            {
                "name": s["name"],
                "submitted": bool(s.get("submitted_at")),
                "items_quoted": len(s.get("responses", [])),
                "total_estimado": sum(
                    float(r.get("unit_price") or 0) * int(next((it["quantidade"] for it in items if str(it["pdv_product_id"]) == str(r.get("product_id"))), 0))
                    for r in s.get("responses", [])
                ),
            }
            for s in suppliers
        ],
    }


@admin.post("/cotacoes/{cot_id}/aplicar-vencedor")
async def cotacao_aplicar_vencedor(cot_id: str, body: dict, _: dict = Depends(require_admin)):
    """Após escolher fornecedor vencedor, atualiza `valorCusto` (e opcionalmente `valor` de venda)
    de cada produto no PDV LEGAL com base no preço da cotação vencedora.

    Body:
      {
        "winner_supplier": "Distribuidor X",   // opcional: aplica este fornecedor para todos os itens
        "item_overrides": {                    // opcional: por item, especifica supplier diferente
          "<pdv_product_id>": "Fornecedor Y"
        },
        "update_sale_price": false,            // se true, aplica markup atual sobre novo custo
        "markup_default": 30                   // markup padrão (%) usado se update_sale_price=true
      }
    """
    doc = await db.cotacoes.find_one({"id": cot_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Cotação não encontrada")
    winner = body.get("winner_supplier")
    overrides = body.get("item_overrides") or {}
    update_sale = bool(body.get("update_sale_price"))
    markup_default = float(body.get("markup_default") or 0)

    suppliers = doc.get("suppliers", [])
    by_name = {s["name"]: s for s in suppliers}

    results = []
    for it in doc.get("items", []):
        pid = str(it["pdv_product_id"])
        supplier_name = overrides.get(pid) or winner
        if not supplier_name:
            results.append({"product_id": pid, "skipped": True, "reason": "sem fornecedor escolhido"})
            continue
        sup = by_name.get(supplier_name)
        if not sup:
            results.append({"product_id": pid, "skipped": True, "reason": f"fornecedor '{supplier_name}' não encontrado"})
            continue
        resp = next((r for r in sup.get("responses", []) if str(r.get("product_id")) == pid), None)
        if not resp or not resp.get("unit_price"):
            results.append({"product_id": pid, "skipped": True, "reason": f"fornecedor '{supplier_name}' não cotou este item"})
            continue
        novo_custo = float(resp["unit_price"])

        # busca preço atual para preservar campos
        preco_atual: dict[str, Any] = {}
        try:
            cur = await pdv_get(f"/v1/tabelapreco/produto/{pid}")
            if isinstance(cur, list) and cur:
                # pega a entrada da filial atual
                entry = next((x for x in cur if str(x.get("codFilial")) == str(_filial_default())), cur[0])
                preco_atual = dict(entry or {})
        except Exception:
            pass

        novo_preco = dict(preco_atual)
        novo_preco["valorCusto"] = novo_custo
        # Atualiza preço de venda se solicitado
        markup_a_usar = float(preco_atual.get("markup") or 0) or markup_default
        if update_sale and markup_a_usar > 0:
            novo_preco["valor"] = round(novo_custo * (1 + markup_a_usar / 100), 2)
            novo_preco["markup"] = markup_a_usar
        try:
            cod_p = int(pid)
        except (TypeError, ValueError):
            results.append({"product_id": pid, "skipped": True, "reason": "codProduto inválido"})
            continue
        _r, err = await _save_tabela_preco(cod_p, novo_preco, prefer_put=True)
        results.append({
            "product_id": pid,
            "name": it.get("name"),
            "supplier": supplier_name,
            "novo_custo": novo_custo,
            "novo_valor_venda": novo_preco.get("valor") if update_sale else None,
            "ok": err is None,
            "error": err,
        })

    # marca cotação como aplicada
    await db.cotacoes.update_one(
        {"id": cot_id},
        {"$set": {
            "status": "aplicada",
            "aplicacao": {
                "at": now_iso(),
                "winner_supplier": winner,
                "item_overrides": overrides,
                "update_sale_price": update_sale,
                "results": results,
            },
        }},
    )
    _cache.clear()
    return {"ok": True, "applied": sum(1 for r in results if r.get("ok")), "skipped": sum(1 for r in results if r.get("skipped")), "errors": sum(1 for r in results if r.get("error")), "results": results}


# ============ ROTAS PÚBLICAS PARA FORNECEDORES (sem auth, com token) ============
@api.get("/cotacao/{token}")
async def cotacao_public_get(token: str):
    doc = await db.cotacoes.find_one(
        {"suppliers.token": token},
        {"_id": 0},
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Cotação não encontrada ou link expirado")
    supplier = next((s for s in doc.get("suppliers", []) if s.get("token") == token), None)
    return {
        "id": doc["id"],
        "title": doc["title"],
        "description": doc.get("description"),
        "deadline": doc.get("deadline"),
        "items": doc["items"],
        "supplier": {"name": supplier["name"] if supplier else "Fornecedor"} if supplier else None,
        "already_submitted": bool(supplier and supplier.get("submitted_at")),
        "previous_responses": (supplier.get("responses") if supplier else []) or [],
    }


class CotacaoResponseIn(BaseModel):
    responses: list[dict]  # [{product_id, unit_price, brand_offered?, notes?}]
    contact_name: Optional[str] = None
    contact_phone: Optional[str] = None


@api.post("/cotacao/{token}")
async def cotacao_public_submit(token: str, body: CotacaoResponseIn):
    doc = await db.cotacoes.find_one({"suppliers.token": token}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Cotação não encontrada")
    # Atualiza o supplier específico
    await db.cotacoes.update_one(
        {"id": doc["id"], "suppliers.token": token},
        {"$set": {
            "suppliers.$.responses": body.responses,
            "suppliers.$.submitted_at": now_iso(),
            "suppliers.$.contact_name": body.contact_name,
            "suppliers.$.contact_phone": body.contact_phone,
        }},
    )
    return {"ok": True, "message": "Resposta recebida. Obrigado!"}


# ===================================================================
# FASE 4 — Suporte balança / PLU (peso variável)
# ===================================================================
@api.get("/products/by-ean/{ean}")
async def product_by_ean(ean: str):
    """Resolve EAN. Aceita EAN-13 padrão OU EAN de balança (2NNNNN PESO C).
    Formato balança: 2[5-dígitos PLU][5-dígitos peso em gramas][1-dígito check]
    """
    if config.pdv_configured:
        produtos = await fetch_produtos()
        price_map = await fetch_price_map()

        # Tenta EAN exato
        for p in produtos:
            if str(p.get("codigoEAN") or "") == ean:
                cod = str(p.get("codigo") or "")
                return {
                    "data": map_produto(p, regular_price=price_map.get(cod, 0), stock=0).model_dump(),
                    "type": "padrao",
                }

        # Tenta como EAN de balança (começa com 2 e tem 13 dígitos)
        if len(ean) == 13 and ean.startswith("2"):
            plu = ean[1:6]
            peso_g = int(ean[7:12]) if ean[7:12].isdigit() else 0
            # busca pelo PLU = código do produto
            for p in produtos:
                if str(p.get("codigo") or "") == plu.lstrip("0"):
                    cod = str(p.get("codigo") or "")
                    base_price = price_map.get(cod, 0)
                    return {
                        "data": map_produto(p, regular_price=base_price, stock=0).model_dump(),
                        "type": "balanca",
                        "peso_kg": peso_g / 1000,
                        "valor_calculado": round(base_price * (peso_g / 1000), 2),
                    }

    raise HTTPException(status_code=404, detail="EAN não encontrado")



app.include_router(api)
app.include_router(admin)


@app.get("/")
async def root():
    return {"service": "moriah-backend", "docs": "/docs", "health": "/api/health"}


@app.on_event("shutdown")
async def shutdown_db():
    mongo.close()
