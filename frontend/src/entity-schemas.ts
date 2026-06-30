// Schemas dos formulários de cada entidade do PDV LEGAL
// Refletem os Save DTOs reais (ProdutoSaveDto, ClienteSaveDto, etc.) da API v1
import type { EntitySchema } from "@/src/entity-form";

const ORIGEM_OPTS = [
  { value: "0", label: "0 - Nacional" },
  { value: "1", label: "1 - Estrangeira (Imp. direta)" },
  { value: "2", label: "2 - Estrangeira (Mercado int.)" },
  { value: "3", label: "3 - Nacional > 40% imp." },
  { value: "4", label: "4 - Nacional c/ proc. básicos" },
  { value: "5", label: "5 - Nacional < 40% imp." },
  { value: "6", label: "6 - Estrangeira (s/ similar nac.)" },
  { value: "7", label: "7 - Estrangeira (Merc. int. s/ similar)" },
  { value: "8", label: "8 - Nacional c/ conteúdo importado > 70%" },
];

const TIPO_BAIXA_OPTS = [
  { value: 0, label: "0 - Unidade simples" },
  { value: 1, label: "1 - Fardo c/ unidades" },
  { value: 2, label: "2 - Composição" },
];

const UF_OPTS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"].map((u)=>({value:u,label:u}));

export const PRODUTO_SCHEMA: EntitySchema = {
  entity: "produtos",
  title: "Produto",
  fields: [
    // ---- Identificação ----
    { group: "Identificação", key: "descricaoCupom", label: "Descrição no Cupom", type: "text", required: true, placeholder: "Ex: ARROZ TIPO 1 5KG" },
    { group: "Identificação", key: "descricaoDetalhada", label: "Descrição Detalhada", type: "textarea", placeholder: "Descrição completa para gestão interna" },
    { group: "Identificação", key: "codigoEAN", label: "EAN (Código de Barras)", type: "text", placeholder: "7891234567890" },
    {
      group: "Identificação", key: "codGrupo", label: "Grupo", type: "entity-select", required: true,
      entityRef: { entity: "grupos", valueKey: "codigo", labelKey: "nome" },
      helper: "Selecione o grupo de produtos cadastrado no PDV LEGAL",
    },
    { group: "Identificação", key: "codigoVenda", label: "Cód. Venda Interno", type: "int" },
    {
      group: "Identificação", key: "codigoFornecedor", label: "Fornecedor", type: "entity-select",
      entityRef: { entity: "fornecedores", valueKey: "codigo", labelKey: "nome", fallbackLabelKey: "razaoSocial" },
    },
    {
      group: "Identificação", key: "codigoImpressora", label: "Impressora / KDS (Mockup)", type: "entity-select",
      entityRef: { entity: "impressoras", valueKey: "codigo", labelKey: "nome" },
      helper: "Impressora principal usada na cozinha/balcão",
    },
    { group: "Identificação", key: "imagem", label: "Imagem do Produto", type: "image", width: 100 },
    { group: "Identificação", key: "status", label: "Ativo", type: "bool", helper: "Desativa via soft delete" },
    { group: "Identificação", key: "favorito", label: "Favorito (atalho PDV)", type: "bool" },
    // ---- Unidade / Estoque ----
    { group: "Unidade e Estoque", key: "unidade", label: "Unidade de Venda", type: "text", placeholder: "UN, KG, L, CX, PCT...", required: true },
    { group: "Unidade e Estoque", key: "unidadeCompra", label: "Unidade de Compra", type: "text", placeholder: "FD, CX..." },
    { group: "Unidade e Estoque", key: "fatorUnidade", label: "Fator Compra → Venda", type: "number", helper: "Quantas unidades de venda em 1 unidade de compra" },
    { group: "Unidade e Estoque", key: "estoqueMinimo", label: "Estoque Mínimo", type: "number" },
    { group: "Unidade e Estoque", key: "localEstoque", label: "Local Estoque", type: "text", placeholder: "Prateleira A1" },
    { group: "Unidade e Estoque", key: "tipoBaixaEstoque", label: "Tipo Baixa Estoque", type: "select", options: TIPO_BAIXA_OPTS },
    { group: "Unidade e Estoque", key: "baixaEstoque", label: "Baixa estoque ao vender", type: "bool" },
    { group: "Unidade e Estoque", key: "fracionado", label: "Vendido fracionado", type: "bool" },
    { group: "Unidade e Estoque", key: "balanca", label: "Vendido em balança", type: "bool" },
    { group: "Unidade e Estoque", key: "balancaEtiquetadora", label: "Balança c/ etiqueta", type: "bool" },
    { group: "Unidade e Estoque", key: "chamaQuantidade", label: "Pede quantidade no PDV", type: "bool" },
    { group: "Unidade e Estoque", key: "chamaModificadores", label: "Pede modificadores no PDV", type: "bool" },
    { group: "Unidade e Estoque", key: "diasValidade", label: "Dias de Validade", type: "int", helper: "Quantidade de dias entre o recebimento e o vencimento. Pode ser preenchido pela data abaixo." },
    { group: "Unidade e Estoque", key: "_dataValidade", label: "Data de Vencimento (calcula dias automaticamente)", type: "date", helper: "Selecione a data e o campo 'Dias de Validade' é recalculado." },
    // ---- Tributário ----
    { group: "Tributário (Produto)", key: "codigoNCM", label: "NCM", type: "text", placeholder: "10063011" },
    { group: "Tributário (Produto)", key: "codigoCest", label: "CEST", type: "text", placeholder: "1700100" },
    { group: "Tributário (Produto)", key: "origem", label: "Origem", type: "select", options: ORIGEM_OPTS },
    { group: "Tributário (Produto)", key: "eServico", label: "É serviço", type: "bool" },
    // ---- Preço / Custo / Tributos Filial (tabela_preco) ----
    { group: "Preço e Tributos (filial atual)", key: "_preco.valor", label: "Preço de Venda (R$)", type: "money" },
    { group: "Preço e Tributos (filial atual)", key: "_preco.valorCusto", label: "Preço de Custo (R$)", type: "money" },
    { group: "Preço e Tributos (filial atual)", key: "_preco.markup", label: "Markup (%)", type: "number" },
    { group: "Preço e Tributos (filial atual)", key: "_preco.estoqueMinimo", label: "Estoque Min. (filial)", type: "number" },
    { group: "Preço e Tributos (filial atual)", key: "_preco.estoqueMaximo", label: "Estoque Máx. (filial)", type: "number" },
    { group: "Preço e Tributos (filial atual)", key: "_preco.codCfop", label: "CFOP", type: "text", placeholder: "5102" },
    { group: "Preço e Tributos (filial atual)", key: "_preco.codCsosn", label: "CSOSN", type: "text", placeholder: "102" },
    { group: "Preço e Tributos (filial atual)", key: "_preco.codCst", label: "CST", type: "text", placeholder: "00" },
    { group: "Preço e Tributos (filial atual)", key: "_preco.cstPisCofins", label: "CST PIS/COFINS", type: "text", placeholder: "01" },
    { group: "Preço e Tributos (filial atual)", key: "_preco.pis", label: "PIS (%)", type: "number" },
    { group: "Preço e Tributos (filial atual)", key: "_preco.cofins", label: "COFINS (%)", type: "number" },
    {
      group: "Preço e Tributos (filial atual)", key: "_preco.codAliquota", label: "Alíquota ICMS",
      type: "entity-select",
      entityRef: { entity: "aliquotas", valueKey: "codigo", labelKey: "nome", pageSize: 500 },
      helper: "Default: 24 - Não Tributado (recomendado para mercado/básico)",
    },
    { group: "Preço e Tributos (filial atual)", key: "_preco.pausado", label: "Preço pausado", type: "bool" },
    { group: "Preço e Tributos (filial atual)", key: "_preco.pausadoEstoque", label: "Estoque pausado", type: "bool" },
    // ---- Estoque atual (filial atual) — usa /v1/estoque/inventario ----
    { group: "Estoque (filial atual)", key: "_estoque_inicial", label: "Estoque INICIAL (somente novo produto)", type: "number", helper: "Quantidade inicial. Será registrada via inventário no PDV ao salvar um produto novo." },
    { group: "Estoque (filial atual)", key: "_estoque_ajuste", label: "Ajustar Estoque ATUAL para (edição)", type: "number", helper: "Use SOMENTE na edição para forçar uma contagem física. PDV recalcula a diferença automaticamente. Deixe em branco para não alterar." },
    // ---- PDV / Opções ----
    { group: "Opções PDV", key: "permiteDesconto", label: "Permite desconto", type: "bool" },
    { group: "Opções PDV", key: "incideAcrescimo", label: "Incide acréscimo", type: "bool" },
    { group: "Opções PDV", key: "mostraPrecoVenda", label: "Mostra preço no cupom", type: "bool" },
    { group: "Opções PDV", key: "vendaParaMaiores", label: "Venda só p/ maiores 18", type: "bool" },
    { group: "Opções PDV", key: "permiteEdicaoVenda", label: "Permite edição no PDV", type: "bool" },
    { group: "Opções PDV", key: "autoAtendimento", label: "Disponível no auto-atendimento", type: "bool" },
  ],
};

export const CLIENTE_SCHEMA: EntitySchema = {
  entity: "clientes",
  title: "Cliente",
  fields: [
    { group: "Dados Básicos", key: "nome", label: "Nome / Apelido", type: "text", required: true },
    { group: "Dados Básicos", key: "razaoSocial", label: "Razão Social", type: "text" },
    { group: "Dados Básicos", key: "cpfCnpj", label: "CPF / CNPJ", type: "cnpj", required: true },
    { group: "Dados Básicos", key: "rg", label: "RG / IE", type: "text" },
    { group: "Dados Básicos", key: "incMunicipal", label: "Insc. Municipal", type: "text" },
    { group: "Contato", key: "telefone", label: "Telefone 1", type: "phone", placeholder: "(14) 90000-0000" },
    { group: "Contato", key: "telefone2", label: "Telefone 2", type: "phone" },
    { group: "Contato", key: "telefoneComercial", label: "Telefone Comercial", type: "phone" },
    { group: "Contato", key: "email", label: "E-mail", type: "text" },
    { group: "Contato", key: "emailCobranca", label: "E-mail Cobrança", type: "text" },
    { group: "Contato", key: "contato", label: "Nome do Contato", type: "text" },
    {
      group: "Endereço", key: "cep", label: "CEP", type: "cep",
      cepAutoFill: { endereco: "endereco", bairro: "bairro", cidade: "cidade", estado: "estado", complemento: "complemento", codMunicipio: "codMunicipio" },
    },
    { group: "Endereço", key: "endereco", label: "Logradouro", type: "text", width: 64 },
    { group: "Endereço", key: "numeroEndereco", label: "Número", type: "text", width: 30 },
    { group: "Endereço", key: "complemento", label: "Complemento", type: "text" },
    { group: "Endereço", key: "bairro", label: "Bairro", type: "text" },
    { group: "Endereço", key: "cidade", label: "Cidade", type: "text" },
    { group: "Endereço", key: "estado", label: "UF", type: "select", options: UF_OPTS },
    { group: "Endereço", key: "codMunicipio", label: "Cód. Município (IBGE)", type: "int" },
    { group: "Endereço", key: "enderecoEntrega", label: "Endereço de Entrega", type: "textarea" },
    { group: "Conta Assinada", key: "contaAssinadaEnabled", label: "Habilitar Conta Assinada", type: "bool" },
    { group: "Conta Assinada", key: "contaAssinadaLimite", label: "Limite (R$)", type: "money" },
    { group: "Conta Assinada", key: "contaAssinadaExpira", label: "Expira em (YYYY-MM-DD)", type: "text" },
    { group: "Outros", key: "lojaId", label: "ID Loja PDV", type: "int" },
    { group: "Outros", key: "codReferencia", label: "Cód. Referência Externa", type: "text" },
    { group: "Outros", key: "identregaDelivery", label: "ID Entrega Delivery", type: "int" },
    { group: "Outros", key: "observacao", label: "Observação", type: "textarea" },
  ],
};

export const FORNECEDOR_SCHEMA: EntitySchema = {
  entity: "fornecedores",
  title: "Fornecedor",
  fields: [
    { group: "Dados Básicos", key: "nome", label: "Nome Fantasia", type: "text", required: true },
    { group: "Dados Básicos", key: "razaoSocial", label: "Razão Social", type: "text" },
    { group: "Dados Básicos", key: "cpfCnpj", label: "CPF / CNPJ", type: "cnpj", required: true, helper: "CNPJ é validado automaticamente" },
    { group: "Dados Básicos", key: "rg", label: "RG / IE", type: "text" },
    { group: "Dados Básicos", key: "incMunicipal", label: "Insc. Municipal", type: "text" },
    { group: "Contato", key: "telefone", label: "Telefone 1", type: "phone" },
    { group: "Contato", key: "telefone2", label: "Telefone 2", type: "phone" },
    { group: "Contato", key: "telefoneComercial", label: "Comercial", type: "phone" },
    { group: "Contato", key: "email", label: "E-mail", type: "text" },
    { group: "Contato", key: "emailCobranca", label: "E-mail Cobrança", type: "text" },
    { group: "Contato", key: "contato", label: "Nome do Contato", type: "text" },
    {
      group: "Endereço", key: "cep", label: "CEP", type: "cep",
      cepAutoFill: { endereco: "endereco", bairro: "bairro", cidade: "cidade", estado: "estado", complemento: "complemento", codMunicipio: "codMunicipio" },
    },
    { group: "Endereço", key: "endereco", label: "Logradouro", type: "text", width: 64 },
    { group: "Endereço", key: "numeroEndereco", label: "Número", type: "text", width: 30 },
    { group: "Endereço", key: "complemento", label: "Complemento", type: "text" },
    { group: "Endereço", key: "bairro", label: "Bairro", type: "text" },
    { group: "Endereço", key: "cidade", label: "Cidade", type: "text" },
    { group: "Endereço", key: "estado", label: "UF", type: "select", options: UF_OPTS },
    { group: "Endereço", key: "codMunicipio", label: "Cód. Município (IBGE)", type: "int" },
    { group: "Outros", key: "lojaId", label: "ID Loja PDV", type: "int" },
    { group: "Outros", key: "codReferencia", label: "Cód. Referência Externa", type: "text" },
    { group: "Outros", key: "observacao", label: "Observação", type: "textarea" },
  ],
};

export const GRUPO_SCHEMA: EntitySchema = {
  entity: "grupos",
  title: "Grupo de Produto",
  fields: [
    { group: "Grupo", key: "nome", label: "Nome do Grupo", type: "text", required: true },
    { group: "Grupo", key: "corIcone", label: "Cor (hex sem #)", type: "color", placeholder: "2E9E3F", helper: "Cor do ícone no PDV" },
    { group: "Grupo", key: "codReferencia", label: "Cód. Referência Externa", type: "int" },
  ],
};

export const CLASSE_SCHEMA: EntitySchema = {
  entity: "classes",
  title: "Classe de Produto",
  fields: [
    { group: "Classe", key: "nome", label: "Nome da Classe", type: "text", required: true },
    { group: "Classe", key: "cor", label: "Cor (hex sem #)", type: "color", placeholder: "F5A623" },
    { group: "Classe", key: "imagem", label: "Imagem", type: "image" },
  ],
};

export const IMPRESSORA_SCHEMA: EntitySchema = {
  entity: "impressoras",
  title: "Impressora",
  fields: [
    { group: "Impressora", key: "nome", label: "Nome / Identificação", type: "text", required: true, placeholder: "Cozinha 1" },
    { group: "Impressora", key: "kds", label: "É KDS (display de cozinha)", type: "bool" },
  ],
};

// Lookup helper
export const ENTITY_SCHEMAS: Record<string, EntitySchema> = {
  produtos: PRODUTO_SCHEMA,
  clientes: CLIENTE_SCHEMA,
  fornecedores: FORNECEDOR_SCHEMA,
  grupos: GRUPO_SCHEMA,
  classes: CLASSE_SCHEMA,
  impressoras: IMPRESSORA_SCHEMA,
};
