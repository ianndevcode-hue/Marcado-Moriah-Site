"""Fase 2 - Recebimento por XML NF-e + Conferência cega de estoque.

Faz parse de NF-e (modelo 55) brasileiro e detecta automaticamente:
- Quantidade comercial (qCom) e unidade comercial (uCom)
- Quantidade tributável (qTrib) e unidade tributável (uTrib)
- Fator de conversão (caixa/fardo -> unidade)
- EAN comercial e EAN tributável

Conferência cega: o conferente digita o que recebeu SEM ver o pedido.
O sistema compara depois e mostra divergências.
"""
from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from typing import Any


NS = {"nfe": "http://www.portalfiscal.inf.br/nfe"}


def _txt(el, path: str, default: str = "") -> str:
    if el is None:
        return default
    n = el.find(path, NS)
    return (n.text or "").strip() if n is not None and n.text else default


def _num(el, path: str, default: float = 0.0) -> float:
    val = _txt(el, path)
    try:
        return float(val) if val else default
    except ValueError:
        return default


def parse_nfe_xml(xml_content: str) -> dict[str, Any]:
    """Faz parse de uma NF-e e retorna estrutura normalizada.

    Saída:
    {
      header: {chave, numero, serie, dh_emi, cnpj_emit, nome_emit, valor_total},
      itens: [
        {
          n, descricao, ncm, cfop, ean_com, qtd_com, un_com, vlr_unit_com, vlr_total,
          ean_trib, qtd_trib, un_trib, vlr_unit_trib,
          fator_conversao,   # qCom / qTrib -- se >1 indica fardo
          tipo_embalagem,    # "unitario" | "fardo" | "caixa" | "duvida"
          qtd_unidades_total # qtd_com * fator_conversao quando fardo
        }, ...
      ]
    }
    """
    try:
        root = ET.fromstring(xml_content)
    except ET.ParseError as e:
        raise ValueError(f"XML inválido: {e}")

    # Pode estar dentro de nfeProc ou direto NFe
    inf = root.find(".//nfe:infNFe", NS)
    if inf is None:
        raise ValueError("XML não parece uma NF-e (infNFe não encontrado)")

    ide = inf.find("nfe:ide", NS)
    emit = inf.find("nfe:emit", NS)
    total = inf.find("nfe:total/nfe:ICMSTot", NS)

    chave = inf.get("Id", "").replace("NFe", "")
    ender = emit.find("nfe:enderEmit", NS) if emit is not None else None
    header = {
        "chave": chave,
        "numero": _txt(ide, "nfe:nNF"),
        "serie": _txt(ide, "nfe:serie"),
        "dh_emissao": _txt(ide, "nfe:dhEmi") or _txt(ide, "nfe:dEmi"),
        "cnpj_emit": _txt(emit, "nfe:CNPJ") or _txt(emit, "nfe:CPF"),
        "nome_emit": _txt(emit, "nfe:xNome"),
        "fantasia_emit": _txt(emit, "nfe:xFant"),
        "ie_emit": _txt(emit, "nfe:IE"),
        "im_emit": _txt(emit, "nfe:IM"),
        "crt_emit": _txt(emit, "nfe:CRT"),
        # Endereço do emitente
        "endereco_emit": {
            "logradouro": _txt(ender, "nfe:xLgr"),
            "numero": _txt(ender, "nfe:nro"),
            "complemento": _txt(ender, "nfe:xCpl"),
            "bairro": _txt(ender, "nfe:xBairro"),
            "cod_municipio": _txt(ender, "nfe:cMun"),
            "municipio": _txt(ender, "nfe:xMun"),
            "uf": _txt(ender, "nfe:UF"),
            "cep": _txt(ender, "nfe:CEP"),
            "telefone": _txt(ender, "nfe:fone"),
        },
        "valor_total": _num(total, "nfe:vNF"),
        "valor_produtos": _num(total, "nfe:vProd"),
        "valor_desconto": _num(total, "nfe:vDesc"),
    }

    itens: list[dict[str, Any]] = []
    for det in inf.findall("nfe:det", NS):
        n = det.get("nItem", "")
        prod = det.find("nfe:prod", NS)
        if prod is None:
            continue
        qCom = _num(prod, "nfe:qCom")
        qTrib = _num(prod, "nfe:qTrib") or qCom
        uCom = _txt(prod, "nfe:uCom").upper()
        uTrib = _txt(prod, "nfe:uTrib").upper()
        ean_com = _txt(prod, "nfe:cEAN")
        ean_trib = _txt(prod, "nfe:cEANTrib")
        if ean_com.upper() == "SEM GTIN":
            ean_com = ""
        if ean_trib.upper() == "SEM GTIN":
            ean_trib = ""

        fator = (qTrib / qCom) if qCom > 0 else 1.0
        # Detecta tipo de embalagem
        tipo_embalagem = detectar_embalagem(uCom, uTrib, fator, _txt(prod, "nfe:xProd"))
        qtd_unidades_total = qCom * fator if fator > 1 else qCom

        itens.append({
            "n": n,
            "codigo_fornec": _txt(prod, "nfe:cProd"),
            "descricao": _txt(prod, "nfe:xProd"),
            "ncm": _txt(prod, "nfe:NCM"),
            "cest": _txt(prod, "nfe:CEST"),
            "cfop": _txt(prod, "nfe:CFOP"),
            "ean_com": ean_com,
            "qtd_com": qCom,
            "un_com": uCom,
            "valor_unit_com": _num(prod, "nfe:vUnCom"),
            "valor_total": _num(prod, "nfe:vProd"),
            "ean_trib": ean_trib,
            "qtd_trib": qTrib,
            "un_trib": uTrib,
            "valor_unit_trib": _num(prod, "nfe:vUnTrib"),
            "fator_conversao": fator,
            "tipo_embalagem": tipo_embalagem,
            "qtd_unidades_total": qtd_unidades_total,
            "duvida_unitario": fator <= 1 and uCom != uTrib,  # marca quando precisa perguntar
        })

    return {"header": header, "itens": itens, "total_itens": len(itens)}


PALAVRAS_FARDO = ["FARDO", "FD", "PACK", "PCT", "EMB", "CX", "CAIXA"]


def detectar_embalagem(u_com: str, u_trib: str, fator: float, descricao: str = "") -> str:
    """Heurística: identifica se é fardo/caixa ou unitário."""
    u = u_com.upper()
    ut = u_trib.upper()
    desc = (descricao or "").upper()

    # Sinal forte: fator > 1 e unidade comercial diferente da tributável
    if fator > 1 and u not in ("UN", "UND", "UNI", "PC", "PCS"):
        return "fardo"
    if fator > 1:
        return "fardo"

    # Palavras-chave na descrição
    if any(p in desc for p in PALAVRAS_FARDO):
        # Padrão: "12X500ML", "6X2L", "FD 10"
        if re.search(r"\d+\s*[X×]\s*\d+", desc):
            return "fardo"
        return "caixa"

    if u in ("UN", "UND", "UNI", "PC", "PCS", "PÇ", "PC"):
        return "unitario"

    if u in ("KG", "G", "L", "ML"):
        return "unitario"  # peso variável

    return "duvida"


# ============================================================
# Conferência cega
# ============================================================
def comparar_conferencia(
    esperado: list[dict],  # itens da NF-e ou pedido (codigo, ean, qtd)
    conferido: list[dict],  # itens digitados pelo conferente (codigo ou ean, qtd_unidades)
) -> dict[str, Any]:
    """Compara esperado vs conferido e devolve relatório de divergências."""
    # Index por código ou EAN
    esp_idx: dict[str, dict] = {}
    for item in esperado:
        key = str(item.get("codigo") or item.get("ean") or item.get("descricao") or "")
        if key:
            esp_idx[key] = item

    conf_idx: dict[str, dict] = {}
    for item in conferido:
        key = str(item.get("codigo") or item.get("ean") or item.get("descricao") or "")
        if key:
            conf_idx[key] = item

    ok = []
    divergentes = []
    nao_esperados = []
    faltando = []

    for key, esp in esp_idx.items():
        qtd_esp = float(esp.get("qtd") or 0)
        conf = conf_idx.get(key)
        if conf is None:
            faltando.append({**esp, "qtd_esperada": qtd_esp, "qtd_conferida": 0})
            continue
        qtd_conf = float(conf.get("qtd") or 0)
        if abs(qtd_esp - qtd_conf) < 0.001:
            ok.append({**esp, "qtd": qtd_esp})
        else:
            divergentes.append({
                **esp,
                "qtd_esperada": qtd_esp,
                "qtd_conferida": qtd_conf,
                "diferenca": qtd_conf - qtd_esp,
            })

    for key, conf in conf_idx.items():
        if key not in esp_idx:
            nao_esperados.append(conf)

    return {
        "ok": ok,
        "divergentes": divergentes,
        "faltando": faltando,
        "nao_esperados": nao_esperados,
        "resumo": {
            "total_esperado": len(esp_idx),
            "total_conferido": len(conf_idx),
            "ok": len(ok),
            "divergentes": len(divergentes),
            "faltando": len(faltando),
            "nao_esperados": len(nao_esperados),
            "acertos_pct": (len(ok) / len(esp_idx) * 100) if esp_idx else 0,
        },
    }
