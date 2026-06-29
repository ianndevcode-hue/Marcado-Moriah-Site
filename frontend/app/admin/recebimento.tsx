// Recebimento NF-e — Upload XML + Parsing + Decisões + Conferência cega
import React, { useMemo, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AdminShell } from "@/src/admin-shell";
import { getAdminToken } from "@/src/admin-api";
import { colors, fontSize, radii, shadow, spacing } from "@/src/theme";
import { formatBRL, API_BASE } from "@/src/api";
import { CadastrarProdutoModal } from "@/src/cadastrar-produto-modal";
import { CadastrarFornecedorModal } from "@/src/cadastrar-fornecedor-modal";

type Step = "upload" | "review" | "decisoes" | "blind" | "compare";

type Decisao = {
  decisao: "individual" | "conjunto";
  unidades_por_fardo: string;
  vende_em: "unidade" | "fardo";
  estoca_em: "unidade" | "fardo";
};

const adminFetch = async (path: string, init: RequestInit = {}) => {
  const headers: any = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${getAdminToken() || ""}`,
    ...(init.headers || {}),
  };
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const text = await res.text();
  let j: any = {};
  try { j = text ? JSON.parse(text) : {}; } catch { j = { detail: text }; }
  if (!res.ok) throw new Error(j.detail || `HTTP ${res.status}`);
  return j;
};

const itemKey = (it: any, idx: number) =>
  String(it?.pdv_match?.codigo || it?.codigo_fornec || it?.ean_com || idx);

export default function AdminRecebimento() {
  const [step, setStep] = useState<Step>("upload");
  const [xml, setXml] = useState("");
  const [parsed, setParsed] = useState<any>(null);
  const [recvId, setRecvId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [conferido, setConferido] = useState<Record<string, string>>({});
  const [conferente, setConferente] = useState("");
  const [relatorio, setRelatorio] = useState<any>(null);
  const [decisoes, setDecisoes] = useState<Record<string, Decisao>>({});
  const [cadastrarItem, setCadastrarItem] = useState<any | null>(null);
  const [cadastrarFornecedor, setCadastrarFornecedor] = useState<boolean>(false);

  // Itens que precisam de decisão (qty > 1 OR detectado como fardo OR duvida)
  const itensComDecisao = useMemo(() => {
    if (!parsed) return [];
    return (parsed.itens || []).filter((it: any) => {
      const qty = Number(it.qtd_com || 0);
      return qty > 1 || it.tipo_embalagem === "fardo" || it.tipo_embalagem === "caixa" || it.tipo_embalagem === "duvida";
    });
  }, [parsed]);

  const onParse = async () => {
    setErr(null);
    setBusy(true);
    try {
      const j = await adminFetch(`/admin/recebimento/xml/parse`, {
        method: "POST",
        body: JSON.stringify({ xml }),
      });
      setParsed(j);
      // Pré-popula decisões com base na heurística do parser
      const initDec: Record<string, Decisao> = {};
      (j.itens || []).forEach((it: any, idx: number) => {
        const k = itemKey(it, idx);
        const isFardo = it.tipo_embalagem === "fardo" || it.tipo_embalagem === "caixa";
        initDec[k] = {
          decisao: isFardo ? "conjunto" : "individual",
          unidades_por_fardo: isFardo ? String(Math.round(it.fator_conversao || 1)) : "1",
          vende_em: "unidade",
          estoca_em: isFardo ? "fardo" : "unidade",
        };
      });
      setDecisoes(initDec);
      // Auto-save no MongoDB para já permitir cadastrar produtos no PDV durante a revisão
      try {
        const saved = await adminFetch(`/admin/recebimento/xml/save`, {
          method: "POST",
          body: JSON.stringify({ parsed: j }),
        });
        setRecvId(saved.id);
      } catch (e) {
        // se falhar, continua só com parsed
      }
      setStep("review");
    } catch (e: any) {
      setErr(e?.message || "Falha ao processar XML.");
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File) => {
    const text = await file.text();
    setXml(text);
  };

  const onSave = async () => {
    setBusy(true);
    try {
      // Se ainda não houve recebimento criado, cria agora
      if (!recvId) {
        const j = await adminFetch(`/admin/recebimento/xml/save`, {
          method: "POST",
          body: JSON.stringify({ parsed }),
        });
        setRecvId(j.id);
      }
      // Se houver itens com decisão pendente, vai para a tela de decisões
      if (itensComDecisao.length > 0) {
        setStep("decisoes");
      } else {
        setStep("blind");
      }
    } catch (e: any) {
      setErr(e?.message || "Falha ao salvar.");
    } finally {
      setBusy(false);
    }
  };

  const onSaveDecisoes = async () => {
    if (!recvId) return;
    setBusy(true);
    try {
      const payload = {
        decisoes: (parsed?.itens || []).map((it: any, idx: number) => {
          const k = itemKey(it, idx);
          const d = decisoes[k];
          return {
            codigo: k,
            decisao: d?.decisao || "individual",
            unidades_por_fardo: d?.decisao === "conjunto" ? parseInt(d?.unidades_por_fardo || "1", 10) || 1 : 1,
            vende_em: d?.vende_em || "unidade",
            estoca_em: d?.estoca_em || "unidade",
          };
        }),
      };
      const j = await adminFetch(`/admin/recebimento/${recvId}/decisoes`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      // Atualiza o parsed com os novos qtd_unidades_total
      setParsed((p: any) => p ? { ...p, itens: j.itens } : p);
      setStep("blind");
    } catch (e: any) {
      setErr(e?.message || "Falha ao salvar decisões.");
    } finally {
      setBusy(false);
    }
  };

  const onConferir = async () => {
    if (!recvId) return;
    setBusy(true);
    try {
      const conf: any[] = [];
      Object.entries(conferido).forEach(([key, v]) => {
        if (!v) return;
        const qty = parseFloat(v);
        if (!(qty > 0)) return;
        const d = decisoes[key];
        const isConjunto = d?.decisao === "conjunto";
        const upf = isConjunto ? parseInt(d?.unidades_por_fardo || "1", 10) || 1 : 1;
        // Se está contando fardos, multiplica para virar unidades (consistente com qtd_unidades_total no backend)
        const qtyUnidades = isConjunto && d?.estoca_em === "fardo" ? qty * upf : qty;
        conf.push({ codigo: key, qtd: qtyUnidades });
      });
      const j = await adminFetch(`/admin/recebimento/${recvId}/conferir`, {
        method: "POST",
        body: JSON.stringify({ conferido: conf, conferente, sync_pdv: true }),
      });
      // Backend agora retorna {relatorio, sync_pdv}; compat com versão antiga (retorna só relatorio)
      const rel = j?.relatorio || j;
      const sync = j?.sync_pdv || null;
      setRelatorio({ ...rel, sync_pdv: sync });
      setStep("compare");
    } catch (e: any) {
      setErr(e?.message || "Falha");
    } finally {
      setBusy(false);
    }
  };

  const setDec = (k: string, patch: Partial<Decisao>) => {
    setDecisoes((d) => ({ ...d, [k]: { ...d[k], ...patch } }));
  };

  const bulkSet = (decisao: "individual" | "conjunto") => {
    setDecisoes((cur) => {
      const next: Record<string, Decisao> = { ...cur };
      itensComDecisao.forEach((it: any, idx: number) => {
        const k = itemKey(it, idx);
        const fator = Math.max(1, Math.round(it.fator_conversao || 1));
        next[k] = {
          decisao,
          unidades_por_fardo: decisao === "conjunto" ? String(fator) : "1",
          vende_em: cur[k]?.vende_em || "unidade",
          estoca_em: decisao === "conjunto" ? "fardo" : "unidade",
        };
      });
      return next;
    });
  };

  return (
    <AdminShell title="Recebimento NF-e + Conferência Cega">
      {/* Stepper */}
      <View style={styles.stepper}>
        {[
          { k: "upload", l: "Upload XML" },
          { k: "review", l: "Revisar Itens" },
          { k: "decisoes", l: "Individual/Conjunto" },
          { k: "blind", l: "Conferência Cega" },
          { k: "compare", l: "Resultado" },
        ].map((s, i) => (
          <View key={s.k} style={styles.stepRow}>
            <View style={[styles.stepCircle, step === s.k && styles.stepActive]}>
              <Text style={[styles.stepNum, step === s.k && { color: colors.white }]}>{i + 1}</Text>
            </View>
            <Text style={[styles.stepLabel, step === s.k && { fontWeight: "800", color: colors.primaryDark }]}>{s.l}</Text>
            {i < 4 && <View style={styles.stepLine} />}
          </View>
        ))}
      </View>

      {err ? (
        <View style={styles.errBox}>
          <Ionicons name="warning-outline" size={18} color={colors.savings} />
          <Text style={{ color: colors.savings, flex: 1 }}>{err}</Text>
        </View>
      ) : null}

      {step === "upload" && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Envie o XML da NF-e do fornecedor</Text>
          <Text style={styles.cardSub}>Modelo 55 (NF-e). O sistema vai detectar fardos/caixas automaticamente.</Text>

          {Platform.OS === "web" && (
            <View style={styles.uploadBox}>
              <Ionicons name="cloud-upload-outline" size={42} color={colors.primary} />
              <Text style={{ color: colors.textPrimary, fontWeight: "700", marginTop: 8 }}>
                Selecione o arquivo XML
              </Text>
              <input
                type="file"
                accept=".xml,text/xml"
                onChange={(e: any) => {
                  const f = e.target.files?.[0];
                  if (f) onFile(f);
                }}
                style={{ marginTop: 12 }}
                data-testid="recv-file-input"
              />
            </View>
          )}

          <Text style={[styles.cardSub, { marginTop: 12 }]}>Ou cole o XML aqui:</Text>
          <TextInput
            testID="recv-xml-textarea"
            value={xml}
            onChangeText={setXml}
            multiline
            placeholder="<?xml version='1.0'?>..."
            placeholderTextColor={colors.textHint}
            style={styles.textarea}
          />
          <Pressable
            testID="recv-parse-btn"
            onPress={busy || !xml ? undefined : onParse}
            style={[styles.btn, (busy || !xml) && { opacity: 0.5 }]}
          >
            <Ionicons name="document-text" size={18} color={colors.white} />
            <Text style={styles.btnText}>{busy ? "Processando..." : "Processar NF-e"}</Text>
          </Pressable>
        </View>
      )}

      {step === "review" && parsed && (
        <View style={{ gap: spacing.md }}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>NF-e Nº {parsed.header.numero} · Série {parsed.header.serie}</Text>
            <View style={styles.kvRow}>
              <Text style={styles.k}>Emitente</Text>
              <Text style={styles.v}>{parsed.header.nome_emit}</Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={styles.k}>CNPJ</Text>
              <Text style={styles.v}>{parsed.header.cnpj_emit}</Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={styles.k}>Valor Total</Text>
              <Text style={[styles.v, { color: colors.primaryDark, fontWeight: "800" }]}>{formatBRL(parsed.header.valor_total)}</Text>
            </View>
          </View>

          {/* Banner Fornecedor */}
          {parsed.header?.fornecedor_match?.found ? (
            <View style={styles.okBanner}>
              <Ionicons name="checkmark-circle" size={20} color={colors.success} />
              <Text style={{ flex: 1, color: colors.textPrimary, fontWeight: "600" }}>
                Fornecedor já cadastrado no PDV (cód {parsed.header.fornecedor_match.codigo}
                {parsed.header.fornecedor_match.nome ? ` · ${parsed.header.fornecedor_match.nome}` : ""})
              </Text>
            </View>
          ) : (
            <View style={styles.warnBannerOrange}>
              <Ionicons name="warning" size={20} color={colors.savings} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.textPrimary, fontWeight: "700" }}>
                  Fornecedor não está cadastrado no PDV
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
                  Cadastre agora para vincular esta NF-e e as próximas automaticamente.
                </Text>
              </View>
              {recvId ? (
                <Pressable
                  testID="cadastrar-fornecedor-banner-btn"
                  onPress={() => setCadastrarFornecedor(true)}
                  style={styles.bannerBtn}
                >
                  <Ionicons name="add-circle" size={16} color="#fff" />
                  <Text style={{ color: "#fff", fontWeight: "800", fontSize: 13 }}>Cadastrar no PDV</Text>
                </Pressable>
              ) : null}
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Itens ({parsed.itens.length})</Text>
            {parsed.itens.map((it: any) => (
              <View key={it.n} style={styles.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName} numberOfLines={2}>{it.n}. {it.descricao}</Text>
                  <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                    <Tag color={it.tipo_embalagem === "fardo" ? colors.accent : (it.tipo_embalagem === "duvida" ? colors.savings : colors.primary)}>
                      {it.tipo_embalagem.toUpperCase()}
                    </Tag>
                    {it.fator_conversao > 1 && (
                      <Tag color={colors.primaryDark}>{it.qtd_com}× {it.un_com} = {it.qtd_unidades_total} {it.un_trib}</Tag>
                    )}
                    {it.ean_com && <Tag color={colors.textSecondary}>EAN: {it.ean_com}</Tag>}
                    {it.pdv_match?.found ? (
                      <Tag color={colors.success}>✓ PDV cód {it.pdv_match.codigo}</Tag>
                    ) : (
                      <Tag color={colors.savings}>Não encontrado no PDV</Tag>
                    )}
                  </View>
                </View>
                <View style={{ alignItems: "flex-end", gap: 6 }}>
                  <Text style={styles.itemTotal}>{formatBRL(it.valor_total)}</Text>
                  <Text style={styles.itemUnit}>{formatBRL(it.valor_unit_trib)}/{it.un_trib}</Text>
                  {!it.pdv_match?.found && recvId ? (
                    <Pressable
                      testID={`cadastrar-pdv-${it.n}`}
                      onPress={() => setCadastrarItem(it)}
                      style={styles.cadBtn}
                    >
                      <Ionicons name="add-circle" size={14} color="#fff" />
                      <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12 }}>Cadastrar no PDV</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ))}
          </View>

          <View style={{ flexDirection: "row", gap: 12 }}>
            <Pressable testID="recv-back" onPress={() => setStep("upload")} style={[styles.btnOutline]}>
              <Text style={styles.btnOutlineText}>Voltar</Text>
            </Pressable>
            <Pressable testID="recv-save-btn" onPress={busy ? undefined : onSave} style={[styles.btn, { flex: 1 }, busy && { opacity: 0.5 }]}>
              <Ionicons name="checkmark-circle" size={18} color={colors.white} />
              <Text style={styles.btnText}>
                {busy
                  ? "Salvando..."
                  : itensComDecisao.length > 0
                  ? `Próximo: marcar individual/conjunto (${itensComDecisao.length}) →`
                  : "Iniciar Conferência Cega →"}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {step === "decisoes" && parsed && (
        <View style={{ gap: spacing.md }}>
          <View style={styles.warnBanner}>
            <Ionicons name="bulb-outline" size={20} color={colors.accent} />
            <Text style={{ color: colors.textPrimary, flex: 1, fontWeight: "600" }}>
              Marque cada item como <Text style={{ fontWeight: "800" }}>individual</Text> ou{" "}
              <Text style={{ fontWeight: "800" }}>conjunto (fardo)</Text>. Itens em fardo precisam informar quantas unidades cabem.
            </Text>
          </View>

          <View style={styles.bulkBar}>
            <Text style={{ color: colors.textSecondary, fontWeight: "700" }}>Aplicar em lote:</Text>
            <Pressable testID="dec-bulk-individual" onPress={() => bulkSet("individual")} style={styles.bulkBtn}>
              <Ionicons name="cube-outline" size={14} color={colors.primaryDark} />
              <Text style={styles.bulkBtnText}>Tudo Individual</Text>
            </Pressable>
            <Pressable testID="dec-bulk-conjunto" onPress={() => bulkSet("conjunto")} style={styles.bulkBtn}>
              <Ionicons name="apps-outline" size={14} color={colors.primaryDark} />
              <Text style={styles.bulkBtnText}>Tudo Conjunto</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Itens que precisam de decisão ({itensComDecisao.length})</Text>
            {itensComDecisao.length === 0 && (
              <Text style={{ color: colors.textSecondary }}>
                Nenhum item ambíguo. Todos serão tratados como individuais.
              </Text>
            )}
            {itensComDecisao.map((it: any, idx: number) => {
              const k = itemKey(it, idx);
              const d = decisoes[k] || {
                decisao: "individual",
                unidades_por_fardo: "1",
                vende_em: "unidade",
                estoca_em: "unidade",
              };
              const isConjunto = d.decisao === "conjunto";
              return (
                <View key={k} style={styles.decRow}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.itemName} numberOfLines={2}>{it.descricao}</Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                      <Tag color={colors.textSecondary}>{Number(it.qtd_com)} {it.un_com}</Tag>
                      {it.tipo_embalagem === "fardo" && <Tag color={colors.accent}>Sugestão: FARDO</Tag>}
                      {it.tipo_embalagem === "duvida" && <Tag color={colors.savings}>NF não confiável</Tag>}
                      {it.fator_conversao > 1 && (
                        <Tag color={colors.primaryDark}>NF: 1 {it.un_com} = {Math.round(it.fator_conversao)} {it.un_trib}</Tag>
                      )}
                    </View>
                  </View>

                  <View style={styles.decControls}>
                    <View style={styles.toggleRow}>
                      <Pressable
                        testID={`dec-ind-${idx}`}
                        onPress={() => setDec(k, { decisao: "individual", unidades_por_fardo: "1", estoca_em: "unidade" })}
                        style={[styles.togglePill, !isConjunto && styles.togglePillActive]}
                      >
                        <Ionicons name="cube-outline" size={14} color={!isConjunto ? colors.white : colors.textSecondary} />
                        <Text style={[styles.toggleText, !isConjunto && { color: colors.white }]}>Individual</Text>
                      </Pressable>
                      <Pressable
                        testID={`dec-conj-${idx}`}
                        onPress={() => setDec(k, {
                          decisao: "conjunto",
                          unidades_por_fardo: d.unidades_por_fardo === "1" ? String(Math.max(2, Math.round(it.fator_conversao || 2))) : d.unidades_por_fardo,
                          estoca_em: "fardo",
                        })}
                        style={[styles.togglePill, isConjunto && styles.togglePillActive]}
                      >
                        <Ionicons name="apps-outline" size={14} color={isConjunto ? colors.white : colors.textSecondary} />
                        <Text style={[styles.toggleText, isConjunto && { color: colors.white }]}>Conjunto/Fardo</Text>
                      </Pressable>
                    </View>

                    {isConjunto && (
                      <View style={styles.upfRow}>
                        <Text style={styles.labelSmall}>Unid. por fardo:</Text>
                        <TextInput
                          testID={`dec-upf-${idx}`}
                          value={d.unidades_por_fardo}
                          onChangeText={(v) => setDec(k, { unidades_por_fardo: v.replace(/[^0-9]/g, "") })}
                          keyboardType="numeric"
                          placeholder="12"
                          placeholderTextColor={colors.textHint}
                          style={styles.upfInput}
                        />
                      </View>
                    )}

                    <View style={styles.salesRow}>
                      <Text style={styles.labelSmall}>Vende em:</Text>
                      <View style={{ flexDirection: "row", gap: 4 }}>
                        <Pressable
                          onPress={() => setDec(k, { vende_em: "unidade" })}
                          style={[styles.chip, d.vende_em === "unidade" && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, d.vende_em === "unidade" && { color: colors.white }]}>Unidade</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => setDec(k, { vende_em: "fardo" })}
                          style={[styles.chip, d.vende_em === "fardo" && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, d.vende_em === "fardo" && { color: colors.white }]}>Fardo</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>

          <View style={{ flexDirection: "row", gap: 12 }}>
            <Pressable onPress={() => setStep("review")} style={styles.btnOutline}>
              <Text style={styles.btnOutlineText}>Voltar</Text>
            </Pressable>
            <Pressable
              testID="recv-decisoes-save"
              onPress={busy ? undefined : onSaveDecisoes}
              style={[styles.btn, { flex: 1 }, busy && { opacity: 0.5 }]}
            >
              <Ionicons name="checkmark-done" size={18} color={colors.white} />
              <Text style={styles.btnText}>{busy ? "Salvando..." : "Salvar decisões e iniciar conferência →"}</Text>
            </Pressable>
          </View>
        </View>
      )}

      {step === "blind" && parsed && (
        <View style={styles.card}>
          <View style={styles.warnBanner}>
            <Ionicons name="eye-off" size={20} color={colors.accent} />
            <Text style={{ color: colors.textPrimary, flex: 1, fontWeight: "600" }}>
              CONFERÊNCIA CEGA: digite a quantidade <Text style={{ fontWeight: "800" }}>real</Text> que VOCÊ contou de cada item, sem olhar a NF-e.
              Para itens em conjunto, informe a unidade indicada (fardo ou unidade conforme decidido).
            </Text>
          </View>
          <View style={{ marginTop: spacing.md, gap: 6 }}>
            <Text style={styles.label}>Nome do conferente</Text>
            <TextInput
              testID="conf-name"
              value={conferente}
              onChangeText={setConferente}
              placeholder="Funcionário do estoque"
              placeholderTextColor={colors.textHint}
              style={styles.input}
            />
          </View>

          {parsed.itens.map((it: any, idx: number) => {
            const k = itemKey(it, idx);
            const d = decisoes[k];
            const isConjunto = d?.decisao === "conjunto";
            const upf = isConjunto ? parseInt(d?.unidades_por_fardo || "1", 10) : 1;
            const unidadeContagem = isConjunto && (d?.estoca_em === "fardo")
              ? `fardo${upf > 1 ? ` (×${upf} ${it.un_trib})` : ""}`
              : (it.un_trib || "un");
            return (
              <View key={k} style={styles.blindRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName} numberOfLines={2}>{it.descricao}</Text>
                  <Text style={styles.itemUnit}>
                    Esperado: oculto · {isConjunto ? "CONJUNTO" : "INDIVIDUAL"} · Cód: {it.pdv_match?.codigo || it.codigo_fornec} · EAN: {it.ean_com || "—"}
                  </Text>
                </View>
                <TextInput
                  testID={`conf-qty-${idx}`}
                  value={conferido[k] || ""}
                  onChangeText={(v) => setConferido((c) => ({ ...c, [k]: v.replace(/[^\d.]/g, "") }))}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={colors.textHint}
                  style={styles.qtyInput}
                />
                <Text style={styles.qtyUnit}>{unidadeContagem}</Text>
              </View>
            );
          })}

          <View style={{ flexDirection: "row", gap: 12, marginTop: spacing.md }}>
            <Pressable
              onPress={() => setStep(itensComDecisao.length > 0 ? "decisoes" : "review")}
              style={styles.btnOutline}
            >
              <Text style={styles.btnOutlineText}>Voltar</Text>
            </Pressable>
            <Pressable
              testID="recv-conferir-btn"
              onPress={busy ? undefined : onConferir}
              style={[styles.btn, { flex: 1 }, busy && { opacity: 0.5 }]}
            >
              <Ionicons name="checkmark-done-circle" size={18} color={colors.white} />
              <Text style={styles.btnText}>{busy ? "Comparando..." : "Comparar com NF-e"}</Text>
            </Pressable>
          </View>
        </View>
      )}

      {step === "compare" && relatorio && (
        <View style={{ gap: spacing.md }}>
          <View style={[styles.card, { backgroundColor: relatorio.resumo.acertos_pct === 100 ? colors.primaryLight : "#FEF7E0" }]}>
            <Text style={styles.cardTitle}>
              {relatorio.resumo.acertos_pct === 100 ? "✓ Conferência 100% OK!" : "⚠️ Divergências encontradas"}
            </Text>
            <View style={[styles.kvRow]}>
              <Text style={styles.k}>OK</Text>
              <Text style={[styles.v, { color: colors.primaryDark, fontWeight: "800" }]}>{relatorio.resumo.ok} itens</Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={styles.k}>Divergentes</Text>
              <Text style={[styles.v, { color: colors.accent, fontWeight: "800" }]}>{relatorio.resumo.divergentes}</Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={styles.k}>Faltando</Text>
              <Text style={[styles.v, { color: colors.savings, fontWeight: "800" }]}>{relatorio.resumo.faltando}</Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={styles.k}>Não esperados</Text>
              <Text style={[styles.v, { color: colors.accent, fontWeight: "800" }]}>{relatorio.resumo.nao_esperados}</Text>
            </View>
          </View>

          {/* Resultado da sincronização com o PDV LEGAL */}
          {relatorio.sync_pdv && relatorio.sync_pdv.attempted ? (
            <View style={[styles.card, { backgroundColor: relatorio.sync_pdv.ok ? "#E8F6EB" : "#FEF2F2" }]}>
              <Text style={styles.cardTitle}>
                {relatorio.sync_pdv.ok ? "✓ Estoque sincronizado no PDV LEGAL" : "⚠️ Falha ao sincronizar estoque no PDV LEGAL"}
              </Text>
              {relatorio.sync_pdv.ok ? (
                <>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    Entrada de estoque (compra) gravada · {relatorio.sync_pdv.itens_count} itens
                  </Text>
                  {relatorio.sync_pdv.cod_fornecedor ? (
                    <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                      Fornecedor vinculado: cód {relatorio.sync_pdv.cod_fornecedor}
                    </Text>
                  ) : (
                    <Text style={{ color: colors.accent, fontSize: 12 }}>
                      ⚠ Fornecedor não encontrado pelo CNPJ — entrada gravada sem vínculo. Cadastre o fornecedor no PDV para próxima vez.
                    </Text>
                  )}
                </>
              ) : (
                <Text style={{ color: colors.savings, fontSize: 12 }}>{relatorio.sync_pdv.error || "Erro desconhecido"}</Text>
              )}
            </View>
          ) : null}

          {relatorio.divergentes.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Divergências de quantidade</Text>
              {relatorio.divergentes.map((d: any, i: number) => (
                <View key={i} style={styles.itemRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName} numberOfLines={1}>{d.descricao || d.codigo}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={{ color: colors.textSecondary, fontSize: 12 }}>NF: {d.qtd_esperada} · Contado: {d.qtd_conferida}</Text>
                    <Text style={{ color: d.diferenca > 0 ? colors.accent : colors.savings, fontWeight: "800" }}>
                      {d.diferenca > 0 ? "+" : ""}{d.diferenca}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {relatorio.faltando.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Itens NÃO entregues (constam na NF mas não recebidos)</Text>
              {relatorio.faltando.map((f: any, i: number) => (
                <View key={i} style={styles.itemRow}>
                  <Text style={styles.itemName} numberOfLines={1}>{f.descricao || f.codigo}</Text>
                  <Text style={{ color: colors.savings, fontWeight: "800" }}>{f.qtd_esperada} {f.un_trib || ""}</Text>
                </View>
              ))}
            </View>
          )}

          <Pressable
            testID="recv-new"
            onPress={() => {
              setXml(""); setParsed(null); setRecvId(null); setConferido({}); setRelatorio(null); setDecisoes({}); setStep("upload");
            }}
            style={styles.btn}
          >
            <Ionicons name="add-circle-outline" size={18} color={colors.white} />
            <Text style={styles.btnText}>Novo recebimento</Text>
          </Pressable>
        </View>
      )}

      {/* Modal cadastrar fornecedor no PDV via XML */}
      {cadastrarFornecedor && recvId && parsed?.header ? (
        <CadastrarFornecedorModal
          open={cadastrarFornecedor}
          onClose={() => setCadastrarFornecedor(false)}
          recvId={recvId}
          header={parsed.header}
          onSaved={(codigo, nome) => {
            setParsed((prev: any) => prev ? {
              ...prev,
              header: {
                ...prev.header,
                fornecedor_match: { found: true, codigo: String(codigo), nome },
              },
            } : prev);
            setCadastrarFornecedor(false);
          }}
        />
      ) : null}

      {/* Modal cadastrar produto no PDV */}
      {cadastrarItem && recvId ? (
        <CadastrarProdutoModal
          open={!!cadastrarItem}
          onClose={() => setCadastrarItem(null)}
          recvId={recvId}
          item={cadastrarItem}
          onSaved={(codigo) => {
            // Atualiza o item parsed localmente como "found"
            setParsed((prev: any) => prev ? {
              ...prev,
              itens: prev.itens.map((x: any) => x.n === cadastrarItem.n ? {
                ...x,
                pdv_match: { found: true, codigo: String(codigo), descricao: x.descricao, unidade: x.un_com },
              } : x),
            } : prev);
            setCadastrarItem(null);
          }}
        />
      ) : null}
    </AdminShell>
  );
}

function Tag({ children, color }: { children: any; color: string }) {
  return (
    <View style={{ backgroundColor: color + "20", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 }}>
      <Text style={{ color, fontSize: 11, fontWeight: "700" }}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: "row", alignItems: "center", marginBottom: spacing.lg, flexWrap: "wrap", gap: 8 },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.white, borderWidth: 2, borderColor: colors.divider, alignItems: "center", justifyContent: "center" },
  stepActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  stepNum: { fontWeight: "800", color: colors.textSecondary },
  stepLabel: { color: colors.textSecondary, fontWeight: "600", fontSize: 12 },
  stepLine: { width: 24, height: 2, backgroundColor: colors.divider },

  card: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: radii.md, gap: 10, ...shadow.card },
  cardTitle: { fontSize: fontSize.title, fontWeight: "800", color: colors.textPrimary },
  cardSub: { color: colors.textSecondary, fontSize: fontSize.small },

  uploadBox: { padding: 32, backgroundColor: colors.bg, borderRadius: radii.md, alignItems: "center", borderStyle: "dashed", borderWidth: 2, borderColor: colors.divider },

  textarea: { backgroundColor: colors.bg, borderRadius: radii.md, padding: spacing.md, minHeight: 120, fontSize: 12, fontFamily: "monospace" as any, color: colors.textPrimary },

  btn: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: colors.primary, paddingHorizontal: 20, paddingVertical: 12, borderRadius: radii.md, justifyContent: "center" },
  btnText: { color: colors.white, fontWeight: "700" },
  btnOutline: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.divider, alignItems: "center", justifyContent: "center" },
  btnOutlineText: { color: colors.textSecondary, fontWeight: "700" },

  kvRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  k: { color: colors.textSecondary },
  v: { color: colors.textPrimary, fontWeight: "600" },

  itemRow: { flexDirection: "row", paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.divider, gap: 8, alignItems: "center" },
  itemName: { color: colors.textPrimary, fontWeight: "600" },
  itemTotal: { color: colors.textPrimary, fontWeight: "800" },
  itemUnit: { color: colors.textSecondary, fontSize: 11 },
  cadBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.pill },

  blindRow: { flexDirection: "row", paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.divider, gap: 12, alignItems: "center" },
  qtyInput: { width: 80, backgroundColor: colors.white, borderRadius: radii.md, borderWidth: 2, borderColor: colors.primary, paddingHorizontal: 10, paddingVertical: 10, fontSize: 18, fontWeight: "800", color: colors.primaryDark, textAlign: "center" },
  qtyUnit: { color: colors.textSecondary, width: 40, fontWeight: "700" },

  label: { color: colors.textSecondary, fontWeight: "600", fontSize: fontSize.small },
  input: { backgroundColor: colors.white, borderRadius: radii.md, borderWidth: 1, borderColor: colors.divider, paddingHorizontal: 12, paddingVertical: 10 },

  warnBanner: { flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: "#FEF7E0", padding: spacing.md, borderRadius: radii.md, borderLeftWidth: 4, borderLeftColor: colors.accent },
  warnBannerOrange: { flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: "#FEF2F2", padding: spacing.md, borderRadius: radii.md, borderLeftWidth: 4, borderLeftColor: colors.savings, flexWrap: "wrap" },
  okBanner: { flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: "#E8F6EB", padding: spacing.md, borderRadius: radii.md, borderLeftWidth: 4, borderLeftColor: colors.success },
  bannerBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: radii.pill },
  errBox: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: "#FEF2F2", padding: spacing.md, borderRadius: radii.md, marginBottom: spacing.md },

  // Decisões individual/conjunto
  bulkBar: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.white, padding: spacing.md, borderRadius: radii.md, ...shadow.card, flexWrap: "wrap" },
  bulkBtn: { flexDirection: "row", gap: 6, alignItems: "center", paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.primaryDark, backgroundColor: colors.primaryLight },
  bulkBtnText: { color: colors.primaryDark, fontWeight: "800", fontSize: 12 },
  decRow: { flexDirection: "row", gap: 12, paddingVertical: spacing.md, borderTopWidth: 1, borderColor: colors.divider, alignItems: "flex-start", flexWrap: "wrap" },
  decControls: { gap: 8, minWidth: 280 },
  toggleRow: { flexDirection: "row", gap: 6 },
  togglePill: { flexDirection: "row", gap: 6, alignItems: "center", paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.divider, backgroundColor: colors.white },
  togglePillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  toggleText: { color: colors.textSecondary, fontWeight: "700", fontSize: 12 },
  upfRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  upfInput: { width: 70, backgroundColor: colors.white, borderRadius: radii.md, borderWidth: 2, borderColor: colors.accent, paddingHorizontal: 10, paddingVertical: 6, fontSize: 16, fontWeight: "800", color: colors.textPrimary, textAlign: "center" },
  salesRow: { flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" },
  labelSmall: { color: colors.textSecondary, fontSize: 11, fontWeight: "700" },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.divider, backgroundColor: colors.white },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 11, color: colors.textSecondary, fontWeight: "700" },
});
