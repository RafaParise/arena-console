/* ==========================================================================
   ARENA - logica da interface
   JavaScript puro. Sem framework, sem build, sem internet.
   ========================================================================== */

"use strict";

// Uma fonte de verdade so. A tela inteira le daqui.
const estado = {
  jogos: [],
  plataformas: [],
  filtroPlataforma: "",
  busca: "",
  limite: 200,          // quantas linhas desenhar de uma vez
  config: null,
  efetivas: {},         // valores que realmente vao valer (perfil + avancado)
  perfis: {},
  recursos: [],
  gruposRecursos: [],
  jogoDoPlacar: null,
  jogoAberto: null,
  maquina: null,
  mapa: null,
  ouvindo: null,
  porPlataforma: {},
  jogoDaPartida: null,
  papelDaPartida: "hospedar",
  amigos: [],
  colegasOnline: [],
  filtroRapido: "todos",
  // "Só os que abrem aqui" (ideia do blueprint arena_realtime_ui.js, 14/11/2026): esconde os jogos cujo console
  // ainda não abre neste aparelho. Começa desligado a cada abertura: no laboratório, o próximo aluno vê tudo.
  soOsQueAbrem: false,
  jogoSelecionado: null,
};

let jogoConsoleEditando = null;


const PASSO_LIMITE = 200;

const $ = (seletor) => document.querySelector(seletor);
const apelidoAtual = () => (estado.config?.apelido || "").trim();

function formatarBytes(valor) {
  let tamanho = Number(valor) || 0;
  const unidades = ["B", "KB", "MB", "GB"];
  let indice = 0;
  while (tamanho >= 1024 && indice < unidades.length - 1) {
    tamanho /= 1024;
    indice += 1;
  }
  return `${tamanho.toFixed(indice ? 1 : 0).replace(".", ",")} ${unidades[indice]}`;
}

// Tamanho do jogo, que o servidor manda em MB: "4,3 MB", "120 KB", "4,9 GB"
// (antes: "4.3 MB" e "0 MB" nos jogos pequenos de Atari e Commodore).
function formatarMb(mb) {
  return formatarBytes((Number(mb) || 0) * 1024 * 1024);
}

// 11.8 -> "11,8" (a tela e' em portugues).
function numeroBr(valor) {
  return typeof valor === "number" ? valor.toLocaleString("pt-BR") : String(valor ?? "—");
}

// O processador e a memoria no topo: aparecem inteiros ou nao aparecem.
// Auditoria de 10/11/2026: em 1366x768 (o notebook da escola) com um apelido
// comprido no botao do perfil, sobravam 53 px e a tela mostrava "Ryzen _" e
// "11,_". A medida e' feita de verdade (mostra, mede e decide), porque o
// lugar depende do apelido de cada um; o detalhe continua em Ajustes ->
// Maquina. Mede de novo quando a janela ou a fileira de botoes muda.
function ajustarLeituraDoTopo() {
  const leitura = document.querySelector(".leitura");
  if (!leitura) return;
  leitura.classList.remove("leitura--sem-lugar");
  const cortado = [...leitura.querySelectorAll("dt, dd")].some(
    (item) => item.offsetParent !== null && item.scrollWidth > item.clientWidth + 1);
  leitura.classList.toggle("leitura--sem-lugar", cortado);
}

let leituraVigiada = false;
function vigiarLeituraDoTopo() {
  ajustarLeituraDoTopo();
  if (leituraVigiada) return;
  leituraVigiada = true;
  window.addEventListener("resize", ajustarLeituraDoTopo);
  const botoes = document.querySelector(".topo-acoes");
  if (botoes && "ResizeObserver" in window) new ResizeObserver(ajustarLeituraDoTopo).observe(botoes);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajustarLeituraDoTopo);
}

// "AMD Ryzen 5 5600G with Radeon Graphics" -> "Ryzen 5 5600G";
// "Intel Celeron N5100 @ 1.10GHz" -> "Celeron N5100";
// "13th Gen Intel Core i5-1345U" -> "Core i5-1345U".
function nomeCurtoDoProcessador(nome) {
  const curto = String(nome || "")
    .replace(/\s*@.*$/, "")
    .replace(/\s+with\s+.*graphics.*$/i, "")
    .replace(/\b\d+(st|nd|rd|th)\s+Gen\s+/i, "")
    .replace(/^(Intel|AMD)\s+/i, "")
    .replace(/\s+Processor\b/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return curto || String(nome || "");
}

function atualizarBotaoTema() {
  const botao = $("#btnTema");
  if (!botao || !estado.config) return;
  const escuro = estado.config.tema === "escuro";
  document.body.dataset.tema = escuro ? "escuro" : "claro";
  // Os fundos animados (galaxy-background.js, field-background.js) leem
  // isto para se desligar sozinhos no modo modesto -- computador fraco
  // nao precisa gastar quadro nenhum com decoracao.
  document.body.dataset.modoModesto = estado.config.modo_modesto ? "true" : "false";
  document.body.dataset.fundoAnimado = estado.config.fundo_animado || "automatico";
  botao.textContent = escuro ? "☀ Claro" : "☾ Escuro";
  botao.setAttribute("aria-label", escuro ? "Usar modo claro" : "Usar modo escuro");
}

// Descanso do fundo animado (11/11/2026): com a tela parada (ninguem mexe no
// mouse, no teclado nem toca a tela por 3 minutos), o fundo do "Automatico"
// para na cena parada e volta a se mexer no primeiro toque. Na sala, o ARENA
// fica muito tempo aberto no menu sem ninguem: o fundo era o unico gasto
// (5% de um nucleo do Ryzen, ~11% do Celeron, medido em 08/10/2026). Quem
// escolheu "Sempre" continua vendo o fundo animar.
const DESCANSO_DO_FUNDO_MS = 3 * 60 * 1000;
let relogioDoDescanso = null;
function acordarFundo() {
  if (document.body.dataset.descanso === "true") document.body.dataset.descanso = "false";
  clearTimeout(relogioDoDescanso);
  relogioDoDescanso = setTimeout(() => { document.body.dataset.descanso = "true"; }, DESCANSO_DO_FUNDO_MS);
}
for (const tipo of ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"]) {
  window.addEventListener(tipo, acordarFundo, { passive: true, capture: true });
}
acordarFundo();

// --------------------------------------------------------------------------
// Comunicacao com o servidor
// --------------------------------------------------------------------------

let respostaGuardada = false;
let temNativo = false;

async function pedir(rota, metodo = "GET", corpo = null) {
  const opcoes = { method: metodo, headers: { "Content-Type": "application/json" } };
  if (corpo) opcoes.body = JSON.stringify(corpo);

  let resposta;
  try {
    resposta = await fetch(rota, opcoes);
  } catch (falha) {
    perderContato();
    const erro = new Error(
      "O ARENA parou de responder. Espere uns segundos: ele costuma voltar sozinho. Se não voltar, " +
      comoAbrirDeNovo() + "."
    );
    erro.causa = falha;
    throw erro;
  }
  const dados = await resposta.json().catch(() => ({}));
  // O servidor nativo (Rust) entregou a resposta guardada da ultima abertura, porque o Python ainda carrega: a tela
  // mostra assim mesmo e pede de novo quando ele ficar pronto (iniciar, abaixo; docs/MIGRACAO-RUST.md).
  if (resposta.headers.get("X-Arena-Guardado") === "1") respostaGuardada = true;
  // Com o nativo na frente, a tela pode ouvir os avisos do servidor (ouvirOsAvisosDoServidor, abaixo).
  if (resposta.headers.get("X-Arena-Nativo") === "1") temNativo = true;

  if (!resposta.ok || dados.ok === false) {
    const erro = new Error(dados.erro || "O servidor não respondeu como esperado.");
    erro.status = resposta.status;          // quem chamou distingue "a rota nao existe" (404) de falha passageira
    erro.dados = dados;                     // e le o que mais o servidor mandou (o voltar_ao_jogo do celular)
    throw erro;
  }
  return dados;
}

// No celular nao ha F10, F2, Esc nem teclado: onde o texto manda apertar uma tecla, o celular tem outro jeito (o botao
// MENU ou SAIR do controle de toque, ou os dois analogicos apertados no controle de verdade). Pedido do Rafael, 25/10/2026.
function noCelular() {
  return estado.sistemaDoComputador === "android";
}

// O jeito de abrir o ARENA de novo: no computador, pelo ARENA.bat (a janela
// preta e' o servidor); no Android, pelo icone (item 14).
function comoAbrirDeNovo() {
  return estado.sistemaDoComputador === "android"
    ? "feche o ARENA na tela dos apps abertos e abra pelo ícone de novo"
    : "feche a janela preta e abra o ARENA.bat de novo";
}

// Servidor fora do ar: a tela espera e volta sozinha.
// Achado de 02/10/2026: o servidor caiu (o Windows fechou o Python, sem
// mensagem) e a tela ficava parada -- cada botao dizia "não está acessível"
// e o aluno fechava tudo e abria de novo. Agora o ARENA.bat reabre o
// servidor sozinho, e a tela pergunta a cada 2 s se ele voltou; quando
// volta, ela recarrega (catálogo, ajustes e recordes como estão agora).
let semServidorDesde = 0;

function perderContato() {
  if (semServidorDesde) return;
  semServidorDesde = Date.now();
  $("#semServidor").hidden = false;
  esperarServidorVoltar();
}

async function esperarServidorVoltar() {
  for (;;) {
    await new Promise((pronto) => setTimeout(pronto, 2000));
    const controle = new AbortController();
    const limite = setTimeout(() => controle.abort(), 3000);
    try {
      const resposta = await fetch("/api/estado", { signal: controle.signal, cache: "no-store" });
      if (resposta.ok) {
        location.reload();
        return;
      }
    } catch (falha) {
      // ainda fora do ar: tenta de novo daqui a 2 s
    } finally {
      clearTimeout(limite);
    }
    const segundos = Math.round((Date.now() - semServidorDesde) / 1000);
    $("#semServidorTempo").textContent = segundos >= 30
      ? ` Já são ${segundos} s. Se não voltar, ${comoAbrirDeNovo()}.`
      : "";
  }
}

// --------------------------------------------------------------------------
// Mensagens na tela
// --------------------------------------------------------------------------

let temporizadorRecado = null;

function recado(texto, erro = false, duracaoMs = 4500) {
  const caixa = $("#recado");
  caixa.textContent = texto;
  caixa.classList.toggle("recado--erro", erro);
  caixa.hidden = false;
  clearTimeout(temporizadorRecado);
  temporizadorRecado = setTimeout(() => { caixa.hidden = true; }, duracaoMs);
}

function aviso(texto, voltarAoJogo = false) {
  const caixa = $("#aviso");
  $("#avisoVoltarAoJogo").hidden = !voltarAoJogo;
  if (!texto) { caixa.hidden = true; return; }
  $("#avisoTexto").textContent = texto;
  caixa.hidden = false;
}

// No celular, o jogo que ficou aberto atras do ARENA (o aluno saiu pelo botao de inicio do aparelho) volta para a
// frente, para sair pelo SAIR sem perder o que nao foi salvo (08/11/2026, no Galaxy A12).
async function voltarAoJogo() {
  try {
    const dados = await pedir("/api/jogo/voltar", "POST", {});
    aviso("");
    if (dados.fechado) recado("O jogo já tinha fechado. Toque em Jogar de novo.");
  } catch (falha) {
    aviso(falha.message);
  }
}

// --------------------------------------------------------------------------
// Carregamento
// --------------------------------------------------------------------------

async function carregarEstado() {
  const dados = await pedir("/api/estado");

  estado.config = dados.config;
  atualizarBotaoTema();

  $("#versao").textContent = dados.versao ? "v" + dados.versao : "";

  // A chave que libera a rede. Sem ela nenhum colega alcanca ninguem.
  $("#chaveRede").setAttribute("aria-pressed",
    dados.config.permitir_rede ? "true" : "false");
  $("#ajudaRede").textContent = dados.config.permitir_rede
    ? "Ligado. Os colegas já podem te achar."
    : "Desligado, só este computador acessa.";
  $("#repasseEndereco").value = dados.config.repasse_proprio || "";

  $("#listaNivelGrafico").value = nivelDoGrafico(dados.config);
  explicarNivelGrafico();
  $("#listaEscalaTela").value = dados.config.escala_da_tela || "automatico";
  $("#faixaNitidez").value = Number.isInteger(dados.config.nitidez_da_escala) ? dados.config.nitidez_da_escala : 50;
  explicarNitidez();
  $("#listaFormatoImagem").value = dados.config.formato_da_imagem || "automatico";
  $("#listaBotoesNaTela").value = dados.config.botoes_na_tela || "automatico";
  $("#chaveVibrarCelular").setAttribute("aria-pressed", dados.config.vibrar_o_celular ? "true" : "false");
  $("#chaveVibrarAoTocar").setAttribute("aria-pressed", dados.config.vibrar_ao_tocar ? "true" : "false");
  explicarEscalaTela();
  explicarFormatoImagem();
  explicarBotoesNaTela();

  $("#chaveRpcn").setAttribute("aria-pressed",
    dados.config.rpcn_ativo ? "true" : "false");
  $("#chaveAjusteDesempenho").setAttribute("aria-pressed",
    dados.config.ajuste_pelo_desempenho === false ? "false" : "true");
  mostrarDesempenho(dados.desempenho || {});

  $("#listaPresetGrafico").value = dados.config.preset_grafico_externo || "automatico";
  atualizarExplicaPreset();
  $("#listaMotorPs2").value = dados.config.motor_ps2 || "automatico";
  $("#listaFundoAnimado").value = dados.config.fundo_animado || "automatico";
  explicarFundoAnimado();
  desenharRedePs2(dados.rede_ps2 || {});

  desenharEnderecos(dados.enderecos || []);
  estado.efetivas = dados.efetivas;
  estado.perfis = dados.perfis;
  estado.recursos = dados.recursos || [];
  estado.gruposRecursos = dados.grupos || [];

  const m = dados.maquina;
  estado.maquina = m;

  // Barra do topo: o essencial. O detalhe fica na aba Máquina. Nome curto
  // do processador (o completo fica no "title"): em 1366x768, "AMD Ryzen 5
  // 5600G with Radeon Graphics" quebrava em tres linhas e empurrava a tela.
  $("#lidoCpu").textContent = nomeCurtoDoProcessador(m.cpu);
  $("#lidoCpu").title = m.cpu;
  $("#lidoRam").textContent = `${numeroBr(m.ram_total_gb)} GB`;
  $("#lidoDriver").textContent = estado.efetivas.video_driver || m.driver_video;
  vigiarLeituraDoTopo();
  if (!estado.config.apelido) {
    $("#modalApelido").hidden = false;
    $("#campoApelidoInicial").focus();
  }

  // Aba Máquina
  $("#hwCpu").textContent = m.cpu;
  $("#hwNucleos").textContent = `${m.nucleos} núcleos lógicos`;
  $("#hwRam").textContent = `${numeroBr(m.ram_total_gb)} GB (${numeroBr(m.ram_livre_gb)} GB livres)`;
  $("#hwDisco").textContent = `${m.disco.descricao} · unidade ${m.disco.unidade}`;

  $("#hwEspaco").textContent = m.disco.livre_gb
    ? `${m.disco.livre_gb} GB livres de ${m.disco.total_gb} GB` +
      (m.disco.cabem_states ? ` · cabem uns ${m.disco.cabem_states} save states` : "")
    : "não consegui medir";

  $("#hwVelocidade").textContent = m.disco.escrita_mbs
    ? `${m.disco.escrita_mbs} MB por segundo`
    : "não consegui medir";

  $("#hwInternet").textContent = dados.internet
    ? "conectado — a cópia de segurança acontece sozinha"
    : "sem internet — tudo continua funcionando e sobe depois";
  $("#hwSistema").textContent = m.sistema;
  $("#hwMotor").textContent = estado.efetivas.video_driver || m.driver_video;
  mostrarDriverVideo(dados.driver_video);
  // O que o perfil muda de verdade: o modo econômico (rede e cópias de
  // segurança mais espaçadas). Nenhum console some da lista -- a frase
  // antiga ("consoles pesados ficam ocultos") não valia mais desde que o
  // selo "Pode travar" passou a avisar em vez de esconder.
  $("#hwPerfil").textContent = dados.economico
    ? "Econômico — rede e cópias de segurança mais espaçadas, para poupar a máquina"
    : "Normal — todos os consoles na lista, com o selo de cada um";
  $("#hwRuntime").textContent = m.runtime_ok
    ? "Visual C++ presente"
    : "Visual C++ AUSENTE — os jogos não vão abrir";
  $("#blocoRuntime").hidden = m.runtime_ok;

  // Capacidade MEDIDA: velocidade de um núcleo em "vezes o notebook mais
  // fraco da escola" e as instruções que decidem se um emulador abre. A nota
  // antiga contava núcleos e dava o mesmo 4 ao Celeron e ao Ryzen.
  const vel = (m.velocidade || {}).relativa_ao_alvo;
  const instr = m.instrucoes || {};
  if (typeof vel === "number") {
    const avx = instr.avx2 ? "AVX2" : instr.avx ? "AVX (sem AVX2)"
      : instr.avx === false ? "sem AVX (Xbox 360 não abre)" : "AVX não conferido";
    $("#hwCapacidade").textContent =
      `${vel.toLocaleString("pt-BR")}× o notebook mais fraco da escola, por núcleo · ${avx}`;
  } else {
    const nota = dados.capacidade.nota;
    $("#hwCapacidade").textContent =
      `${nota} de 5 — ${["", "muito modesta", "modesta", "boa", "forte", "muito forte"][nota]}`;
  }

  desenharControles(dados.controles || []);
  // A aba Controles so e' montada quando o aluno a abre (achado de
  // 01/10/2026: montar na abertura custava 8 pedidos ao servidor -- botoes
  // 3x, perfis de controle 3x, mapeamento 2x -- para uma aba escondida).
  estado.consolesBotoes = dados.consoles_botoes || [];
  if (estado.controlesMontados) montarAbaControles();
  desenharExternos(dados.externos || []);
  desenharJeitos();
  desenharBios(dados.bios_consoles || [], dados.bios_disponiveis || []);
  desenharCartoes(dados.memory_cards || []);
  desenharAcessorios(dados.acessorios || []);
  prepararAbrirBios(dados.bios_consoles || []);
  $("#relogioPc").textContent = new Date().toLocaleString("pt-BR");
  $("#pastaBios").textContent = dados.pastas.sistema;
  // O mesmo pen drive abre no Linux (item 13): lá o tipo de controle é
  // outro (udev ou sdl2), e a numeração dos botões do Xbox também.
  estado.sistemaDoComputador = dados.sistema_do_computador || "windows";
  // No Android (item 14), o que e' so do computador some (a escolha do
  // navegador, o tipo de controle: o RetroArch de la tem um so) e aparece a
  // pasta do ARENA no aparelho.
  if (estado.sistemaDoComputador === "android") {
    for (const elemento of document.querySelectorAll("[data-fora-do-android]")) elemento.hidden = true;
    for (const elemento of document.querySelectorAll("[data-so-android]")) elemento.hidden = false;
    falarDeAparelho();
    mostrarAparelho();          // so le se a aba Maquina estiver a vista; senao espera o aluno abrir
    mostrarArmazenamento();
    mostrarAndroid(dados.android || {});
    mostrarTelaInicial();
  }
  prepararTipoDeControle(dados.recursos || []);
  $("#listaDriverControleTopo").value = estado.efetivas.input_joypad_driver ||
    (estado.sistemaDoComputador === "windows" ? "xinput" : "udev");

  estado.amigos = estado.config.servidores || [];
  const codigo = $("#meuCodigoAmigo");
  if (codigo) codigo.textContent = dados.codigo_amigo || "—";
  estado.servidoresOnline = dados.servidores_online || [];
  desenharAmigos([]);
  preencherAmigosPartida();

  atualizarFotoPerfil(dados.tem_foto_perfil);

  $("#camSaves").textContent = dados.pastas.saves;
  $("#camCapturas").textContent = dados.pastas.capturas;
  $("#camJogos").textContent = dados.pastas.jogos;
  $("#camSistema").textContent = dados.pastas.sistema;

  // A descoberta local é automática; não expomos IP nem pedimos configuração.
  carregarColegas();
  // Confere os amigos salvos direto (TCP), sem esperar o vigia do servidor.
  procurarPartidas();

  $("#chaveDesempenho").setAttribute("aria-pressed",
    dados.config.modo_desempenho ? "true" : "false");
  $("#chaveUltra").setAttribute("aria-pressed",
    dados.config.ultra_desempenho ? "true" : "false");
  $("#chaveTravar").setAttribute("aria-pressed",
    dados.config.travar_teclas ? "true" : "false");
  $("#chaveContinuar").setAttribute("aria-pressed",
    dados.config.continuar_de_onde_parou ? "true" : "false");
  mostrarMfg(dados.mfg, dados.config);
  mostrarLossless(dados.lossless, dados.config);
  mostrarNavegadores(dados.navegadores, dados.config);
  desenharFechamentos(dados.fechamentos || []);

  $("#perfilApelido").textContent = dados.config.apelido || "(sem apelido)";
  mostrarApelido(dados.config.apelido);
  $("#perfilCodigo").textContent = dados.config.dispositivo_id || "—";
  $("#perfilRecordes").textContent = `${dados.pendentes} aguardando envio`;
  desenharPacotes(dados.pacotes || []);
  mostrarPendentes(dados.pendentes);
  $("#malaCaminho").textContent = dados.mala.caminho;
  $("#malaSituacao").textContent = dados.mala.existe
    ? "mala presente" : "nenhuma mala aqui ainda";

  if (!dados.runtime_ok) {
    aviso("Faltam as bibliotecas gráficas do Windows neste computador, então os " +
          "jogos não vão abrir. Vá em Ajustes → Máquina e clique no botão " +
          "para copiar. Não precisa de senha de administrador.");
  } else if (!dados.retroarch_presente) {
    aviso("Faltou o RetroArch. Coloque a pasta dele dentro da pasta do ARENA, " +
          "com o nome retroarch, e abra o ARENA de novo.");
  } else {
    aviso("");
  }

  desenharPerfis();
  desenharAvancado();
}

async function carregarCatalogo({ manterLimite = false } = {}) {
  const dados = await pedir("/api/catalogo");
  estado.plataformas = dados.plataformas;
  // A geracao desta lista (sobe a cada mudanca no servidor): o aviso de lista nova se compara com ela.
  estado.geracaoDoCatalogo = Number(dados.geracao) || 0;

  // O servidor manda a lista de plataformas e a lista de jogos separadas.
  // Aqui a gente cruza as duas uma unica vez, em vez de o servidor repetir
  // o estado da plataforma dentro de cada um dos jogos.
  estado.porPlataforma = {};
  for (const p of dados.plataformas) estado.porPlataforma[p.id] = p;
  desenharJeitos();
  estado.jogos = dados.jogos;
  // O jogo escolhido continua o mesmo, mas com os dados novos (a capa que acabou de chegar, por exemplo).
  const escolhido = estado.jogoSelecionado && estado.jogos.find((jogo) => jogo.id === estado.jogoSelecionado.id);
  estado.jogoSelecionado = escolhido || estado.jogos[0] || null;
  if (!manterLimite) estado.limite = PASSO_LIMITE;

  $("#lidoJogos").textContent = dados.total;
  $("#contaTodos").textContent = dados.total;

  desenharPlataformas();
  desenharJogos();
  desenharDetalhes();
}

// --------------------------------------------------------------------------
// Trilho de plataformas
// --------------------------------------------------------------------------

function desenharPlataformas() {
  const contagem = {};
  for (const jogo of estado.jogos) {
    contagem[jogo.plataforma] = (contagem[jogo.plataforma] || 0) + 1;
  }
  // Quantos favoritos ainda estao na lista (um jogo apagado ou movido sai da conta).
  const favoritos = new Set(estado.config.favoritos || []);
  $("#contaFavoritos").textContent = estado.jogos.filter((jogo) => favoritos.has(jogo.id)).length;

  // Plataformas com jogos primeiro; depois as vazias, para consulta.
  const ordenadas = [...estado.plataformas].sort((a, b) => {
    const diferenca = (contagem[b.id] || 0) - (contagem[a.id] || 0);
    return diferenca !== 0 ? diferenca : a.nome.localeCompare(b.nome, "pt-BR");
  });

  // Monta fora da tela e insere de uma vez: um unico redesenho.
  const lote = document.createDocumentFragment();

  for (const plataforma of ordenadas) {
    const item = document.createElement("li");
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "trilho-item";
    botao.dataset.plataforma = plataforma.id;
    botao.title = plataforma.motivo || plataforma.descricao;

    const sinal = document.createElement("span");
    sinal.className = `sinal sinal--${plataforma.estado}`;

    const nome = document.createElement("span");
    nome.className = "trilho-nome";
    nome.textContent = plataforma.nome;

    const conta = document.createElement("span");
    conta.className = "trilho-conta";
    conta.textContent = contagem[plataforma.id] || 0;

    // O console vira alvo para receber jogo arrastado.
    if (plataforma.id !== "indefinido") {
      botao.addEventListener("dragover", (evento) => {
        evento.preventDefault();
        evento.dataTransfer.dropEffect = "move";
        botao.classList.add("trilho-item--alvo");
      });
      botao.addEventListener("dragleave", () =>
        botao.classList.remove("trilho-item--alvo"));
      botao.addEventListener("drop", async (evento) => {
        evento.preventDefault();
        botao.classList.remove("trilho-item--alvo");
        await moverJogo(evento.dataTransfer.getData("text/plain"), plataforma.id);
      });
    }

    botao.append(sinal, nome, conta);
    item.append(botao);
    // Console sem jogo: no celular ele sai da faixa (estilo.css, auditoria 4).
    item.classList.toggle("trilho-vazio", !(contagem[plataforma.id] > 0));
    lote.append(item);
  }

  $("#listaPlataformas").replaceChildren(lote);
}

// --------------------------------------------------------------------------
// Lista de jogos
// --------------------------------------------------------------------------

// Tira acento e caixa alta para a busca achar "Pokemon" digitando "pokémon".
function normalizar(texto) {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Os filtros rapidos (Todos, Favoritos, Recentes) acima da grade; o Favoritos da lista de consoles usa o mesmo.
const BOTAO_DO_FILTRO = { todos: "btnTodosJogos", favoritos: "btnFavoritos", recentes: "btnRecentes" };
function marcarFiltroRapido(filtro) {
  estado.filtroRapido = filtro;
  for (const botao of document.querySelectorAll(".filtro-rapido"))
    botao.classList.toggle("ativo", botao.id === BOTAO_DO_FILTRO[filtro]);
}

function jogosVisiveis() {
  const busca = normalizar(estado.busca.trim());
  const plataforma = estado.filtroPlataforma;

  if (!busca && !plataforma && estado.filtroRapido === "todos" && !estado.soOsQueAbrem) return estado.jogos;

  return estado.jogos.filter((jogo) => {
    if (estado.soOsQueAbrem && (estado.porPlataforma[jogo.plataforma] || {}).estado !== "pronta") return false;
    if (estado.filtroRapido === "favoritos" &&
        !(estado.config.favoritos || []).includes(jogo.id)) return false;
    if (estado.filtroRapido === "recentes" &&
        !(estado.config.recentes || []).includes(jogo.id)) return false;
    if (plataforma && jogo.plataforma !== plataforma) return false;
    // 'ordenacao' ja vem do servidor sem acento e em minusculas: comparar
    // com ela evita normalizar 3000 titulos a cada tecla digitada. A sinopse (do gamelist.xml do Batocera/
    // EmulationStation) tambem vale: "encanador" acha o Mario. Ela e' normalizada uma vez so, na primeira busca.
    if (busca && !jogo.ordenacao.includes(busca) && !sinopseDaBusca(jogo).includes(busca)) return false;
    return true;
  });
}

function sinopseDaBusca(jogo) {
  if (!jogo.sinopse) return "";
  if (jogo._sinopseDaBusca === undefined) jogo._sinopseDaBusca = normalizar(jogo.sinopse);
  return jogo._sinopseDaBusca;
}

// Capa tipográfica local: funciona offline e dá identidade visual mesmo
// quando o aluno ainda não colocou artes na pasta do jogo.
function iniciaisDaCapa(titulo) {
  const palavras = String(titulo || "ARENA").trim().split(/\s+/).filter(Boolean);
  return (palavras.length === 1
    ? palavras[0].slice(0, 2)
    : palavras.slice(0, 2).map((palavra) => palavra[0]).join(""))
    .toUpperCase();
}

// Tipo de midia fisica por console, pra desenhar um molde parecido com o
// objeto de verdade (cartucho, jewel case de CD, caixa de DVD...) em vez
// de so um retangulo generico. Agrupado por TIPO, nao por console - um
// molde fiel por console seria trabalho de design grande demais; um por
// categoria da o suficiente pro aluno reconhecer o formato.
const MIDIA_POR_PLATAFORMA = {
  cartucho_h: [
    "nes", "snes", "megadrive", "sega32x", "n64", "sg1000", "atari2600",
    "atari5200", "atari7800", "jaguar", "intellivision", "colecovision",
    "odyssey2", "arcade", "c64", "msx", "vectrex", "neogeo", "amstrad",
    "vic20", "plus4", "c128", "atari800", "thomson",
  ],
  cartucho_v: [
    "gameboy", "gba", "virtualboy", "pokemini", "gamewatch", "ngp",
    "wonderswan", "nds", "lynx", "pcengine", "supervision",
  ],
  jewel_case: [
    "ps1", "ps3", "saturn", "dreamcast", "segacd", "threedo", "cdi", "pcfx",
    "scummvm", "dos", "amiga", "spectrum", "atarist", "zx81", "apple2", "pet",
  ],
  caixa_dvd: ["ps2", "gamecube", "wii", "pc"],
  caixa_xbox: ["xbox360"],
  // UMD: disco pequeno numa caixinha propria, nem CD nem cartucho.
  umd: ["psp"],
  // Sem mídia física de verdade (portátil digital, homebrew) - cartão
  // genérico.
  cartao: ["tic80", "wasm4", "lowresnx", "uzebox", "tamagotchi", "j2me", "chip8", "arduboy", "microw8",
           "vircon32"],
};

const TIPO_MIDIA_POR_ID = {};
for (const [tipo, ids] of Object.entries(MIDIA_POR_PLATAFORMA)) {
  for (const id of ids) TIPO_MIDIA_POR_ID[id] = tipo;
}

function tipoDeMidia(plataformaId) {
  return TIPO_MIDIA_POR_ID[plataformaId] || "cartao";
}

// <encaixe-da-capa> (10/11/2026, pedido do Rafael: "reconhecer o tamanho perfeito e redimensionar as capas para que
// fiquem perfeitamente dentro dos layouts"). Cada molde diz onde fica a etiqueta (a capa) dentro do objeto, em fracao
// do objeto: [cima, direita, baixo, esquerda], e a proporcao da capa enquanto ela nao chega (largura / altura).
const MOLDES = {
  cartucho_h: { etiqueta: [0.15, 0.07, 0.13, 0.07], capaPadrao: 1.2 },
  cartucho_v: { etiqueta: [0.10, 0.09, 0.20, 0.09], capaPadrao: 1.0 },
  jewel_case: { etiqueta: [0.025, 0.025, 0.025, 0.11], capaPadrao: 1.0 },
  caixa_dvd: { etiqueta: [0.02, 0.025, 0.02, 0.10], capaPadrao: 0.71 },
  caixa_xbox: { etiqueta: [0.02, 0.025, 0.02, 0.10], capaPadrao: 0.71 },
  umd: { etiqueta: [0.025, 0.03, 0.025, 0.10], capaPadrao: 0.58 },
  cartao: { etiqueta: [0.06, 0.06, 0.06, 0.06], capaPadrao: 0.75 },
};
const PROPORCAO_DA_VAGA = 3 / 4;   // a .jogo-cover (largura / altura), igual em todos os cards
const OCUPA_DA_VAGA = 0.9;         // o objeto ocupa ate 90% da vaga (o resto e' a sombra)

// Da ao objeto o formato que faz a etiqueta ter EXATAMENTE a proporcao da capa: a capa enche a etiqueta, sem sobra de
// fundo e sem corte. 'proporcaoDaCapa' = largura / altura da imagem (sem imagem: a do molde). Capa estreita ou larga
// demais (uma tira, uma foto panoramica) fica no limite de 0,45 a 2,2, para o objeto nao virar um palito.
function encaixarCapa(objeto, tipo, proporcaoDaCapa) {
  const molde = MOLDES[tipo] || MOLDES.cartao;
  const [cima, direita, baixo, esquerda] = molde.etiqueta;
  const capa = Math.min(2.2, Math.max(0.45, Number(proporcaoDaCapa) || molde.capaPadrao));
  // etiqueta: (L * (1 - esquerda - direita)) / (A * (1 - cima - baixo)) = capa  ->  L / A = objeto:
  const proporcaoDoObjeto = capa * (1 - cima - baixo) / (1 - esquerda - direita);
  let largura = OCUPA_DA_VAGA;
  let altura = OCUPA_DA_VAGA;
  if (proporcaoDoObjeto < PROPORCAO_DA_VAGA) largura = OCUPA_DA_VAGA * proporcaoDoObjeto / PROPORCAO_DA_VAGA;
  else altura = OCUPA_DA_VAGA * PROPORCAO_DA_VAGA / proporcaoDoObjeto;
  objeto.style.width = `${(largura * 100).toFixed(2)}%`;
  objeto.style.height = `${(altura * 100).toFixed(2)}%`;
  objeto.style.setProperty("--et-cima", `${cima * 100}%`);
  objeto.style.setProperty("--et-direita", `${direita * 100}%`);
  objeto.style.setProperty("--et-baixo", `${baixo * 100}%`);
  objeto.style.setProperty("--et-esquerda", `${esquerda * 100}%`);
}
// </encaixe-da-capa>

function classeDaCapa(plataforma) {
  return String(plataforma || "").toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "retro";
}

// Miniaturas das capas (achado de 01/10/2026): a lista pedia as capas em
// tamanho cheio -- 21 MB e ~130 MB de imagem na memoria so para abrir.
// Agora: so carrega a capa que esta perto da tela (loading="lazy"); pede a
// miniatura ao servidor (mini=280, ou 480 em tela de alta densidade, 4K);
// e, se ainda nao existe, este navegador mesmo reduz a capa e manda para o
// servidor guardar. Da segunda vez em diante, vem so a miniatura.
const LARGURA_MINIATURA = (window.devicePixelRatio || 1) >= 1.5 ? 480 : 280;
const filaMiniaturas = [];
let fazendoMiniatura = false;

function pedirMiniatura(imagem, arquivo) {
  // Ja e' pequena (ou ja e' a miniatura): nada a fazer.
  if (!arquivo || imagem.naturalWidth <= LARGURA_MINIATURA * 1.25) return;
  filaMiniaturas.push({ imagem, arquivo });
  if (!fazendoMiniatura) setTimeout(proximaMiniatura, 400);
  fazendoMiniatura = true;
}

async function proximaMiniatura() {
  const item = filaMiniaturas.shift();
  if (!item) { fazendoMiniatura = false; return; }
  try {
    const { imagem, arquivo } = item;
    const tela = document.createElement("canvas");
    tela.width = LARGURA_MINIATURA;
    tela.height = Math.max(1, Math.round(imagem.naturalHeight * LARGURA_MINIATURA / imagem.naturalWidth));
    const pincel = tela.getContext("2d");
    pincel.imageSmoothingQuality = "high";
    pincel.drawImage(imagem, 0, 0, tela.width, tela.height);
    await pedir("/api/capa/miniatura", "POST",
      { arquivo, largura: LARGURA_MINIATURA, imagem: tela.toDataURL("image/webp", 0.82) });
  } catch (falha) {
    // Sem miniatura, a capa cheia continua valendo: nada para o aluno ver.
  }
  setTimeout(proximaMiniatura, 30);
}

function prepararCapa(elemento, jogo, aoCarregar) {
  const iniciais = iniciaisDaCapa(jogo.titulo);
  elemento.textContent = iniciais;
  const urls = [...(jogo.capa_urls || [])];
  if (!urls.length) return;

  const imagem = document.createElement("img");
  imagem.className = "capa-imagem";
  imagem.alt = `Capa de ${jogo.titulo}`;
  imagem.loading = "lazy";
  imagem.decoding = "async";
  let indice = 0;
  let arquivoAtual = "";
  const tentar = () => {
    if (indice >= urls.length) {
      imagem.remove();
      return;
    }
    const url = urls[indice++];
    arquivoAtual = new URL(url, location.href).searchParams.get("arquivo") || "";
    imagem.src = `${url}&mini=${LARGURA_MINIATURA}`;
  };
  imagem.addEventListener("error", tentar);
  imagem.addEventListener("load", () => {
    if (aoCarregar && imagem.naturalWidth && imagem.naturalHeight) {
      aoCarregar(imagem.naturalWidth / imagem.naturalHeight);
    }
    pedirMiniatura(imagem, arquivoAtual);
  });
  elemento.append(imagem);
  tentar();
}

// "1 jogador", "até 2 jogadores", "até 5 jogadores" -- linguagem de aluno.
function textoJogadores(numero) {
  const n = Number(numero) || 2;
  return n <= 1 ? "1 jogador" : `até ${n} jogadores`;
}

function linhaDoJogo(jogo) {
  const plataforma = estado.porPlataforma[jogo.plataforma] || {};
  const disponivel = plataforma.estado === "pronta";

  const item = document.createElement("li");
  item.className = `jogo jogo--${plataforma.estado}` +
                   (disponivel ? "" : " jogo--indisponivel");
  item.dataset.jogo = jogo.id;
  item.classList.toggle("jogo--selecionado", estado.jogoSelecionado?.id === jogo.id);
  // Sem isto, quem usa só o teclado não consegue abrir o painel de detalhes.
  // (Sem role="button": o item tem botoes dentro, e botao dentro de botao quebra o leitor de tela; axe 25/10.)
  item.tabIndex = 0;
  item.title = `Ver detalhes de ${jogo.titulo}`;
  item.addEventListener("keydown", (evento) => {
    if (evento.target !== item) return;
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      selecionarJogo(jogo);
      abrirDetalhes();
    } else if ((evento.key === "f" || evento.key === "F") && !evento.ctrlKey && !evento.altKey && !evento.metaKey) {
      // F favorita o jogo em foco (14/11/2026); a lista se redesenha, e o foco volta ao mesmo jogo.
      evento.preventDefault();
      alternarFavorito(jogo).then(() => {
        document.querySelector(`.jogo[data-jogo="${CSS.escape(jogo.id)}"]`)?.focus();
      });
    }
  });

  // Arrastar a linha e soltar num console do lado esquerdo move o
  // arquivo de verdade para a pasta daquele console.
  item.draggable = true;
  item.addEventListener("dragstart", (evento) => {
    evento.dataTransfer.setData("text/plain", jogo.id);
    evento.dataTransfer.effectAllowed = "move";
    item.classList.add("jogo--arrastando");
  });
  item.addEventListener("dragend", () => {
    item.classList.remove("jogo--arrastando");
    for (const alvo of document.querySelectorAll(".trilho-item")) {
      alvo.classList.remove("trilho-item--alvo");
    }
  });

  const faixa = document.createElement("span");
  faixa.className = "jogo-faixa";

  const tipoMidia = tipoDeMidia(jogo.plataforma);
  // A vaga (sempre do mesmo tamanho) e, dentro dela, o objeto (cartucho, caixa...) no formato da capa.
  const capa = document.createElement("div");
  capa.className = `jogo-cover jogo-cover--placeholder capa-${classeDaCapa(jogo.plataforma_nome)}`;
  capa.setAttribute("aria-hidden", "true");
  capa.title = { cartucho_h: "Cartucho", cartucho_v: "Cartucho portátil",
                jewel_case: "Caixa de CD/Blu-ray", caixa_dvd: "Caixa de DVD",
                caixa_xbox: "Caixa de DVD (Xbox 360)", umd: "UMD",
                cartao: "Mídia digital" }[tipoMidia];

  const objeto = document.createElement("div");
  objeto.className = `midia midia--${tipoMidia}`;
  encaixarCapa(objeto, tipoMidia);
  const etiqueta = document.createElement("div");
  etiqueta.className = "midia-etiqueta";
  prepararCapa(etiqueta, jogo, (proporcao) => encaixarCapa(objeto, tipoMidia, proporcao));
  objeto.append(etiqueta);
  capa.append(objeto);

  const abrir = document.createElement("button");
  abrir.type = "button";
  abrir.className = "jogo-abrir";
  abrir.dataset.acao = "jogar";
  abrir.disabled = !disponivel;

  const favorito = document.createElement("button");
  favorito.type = "button";
  favorito.className = "jogo-favorito";
  favorito.dataset.acao = "favorito";
  const estaFavorito = (estado.config.favoritos || []).includes(jogo.id);
  favorito.textContent = estaFavorito ? "★" : "☆";
  favorito.title = estaFavorito ? "Remover dos favoritos" : "Adicionar aos favoritos";
  favorito.setAttribute("aria-label", favorito.title);

  const titulo = document.createElement("span");
  titulo.className = "jogo-titulo";
  titulo.textContent = jogo.titulo;

  const meta = document.createElement("span");
  meta.className = "jogo-meta";
  // Quantos jogam juntos: o número do arquivo do professor, já limitado
  // ao que o emulador deste console permite (servidor\jogadores.py).
  meta.textContent = `${jogo.plataforma_nome} · ${formatarMb(jogo.tamanho_mb)} · ${textoJogadores(jogo.jogadores_max)}`;

  abrir.append(titulo, meta);

  // Como este console vai rodar nesta máquina. A cor é a informação.
  if (plataforma.classe_rotulo) {
    const selo = document.createElement("span");
    selo.className = `desempenho desempenho--${plataforma.classe_cor}`;
    selo.textContent = plataforma.classe_rotulo;
    // O porquê, ao parar o mouse: "não abre" sem motivo não ajuda ninguém.
    if (plataforma.classe_detalhe) selo.title = plataforma.classe_detalhe;
    abrir.append(selo);
  }

  if (!disponivel && plataforma.motivo) {
    const motivo = document.createElement("span");
    motivo.className = "jogo-motivo";
    motivo.textContent = plataforma.motivo;
    abrir.append(motivo);
  }

  const origem = document.createElement("span");
  origem.className = "jogo-origem";
  origem.textContent = jogo.origem_rotulo;

  const corpo = document.createElement("div");
  corpo.className = "jogo-corpo";
  corpo.append(abrir, origem);

  // As acoes grandes ficam no painel de detalhes. O card serve para navegar
  // pela biblioteca e nao repete uma fileira de botoes pequenos em cada jogo.
  item.append(faixa, capa, favorito, corpo);
  return item;
}

function desenharDetalhes() {
  const jogo = estado.jogoSelecionado;
  const painel = $("#detalhesJogo");
  const jogarBotao = $("#btnJogarSelecionado");
  const multiplayerBotao = $("#btnMultiplayerSelecionado");
  const gerirBotao = $("#btnGerirSelecionado");
  const consoleBotao = $("#btnEscolherConsole");
  // Registrar pontos: so nos consoles que pedem placar (os de fantasia, onde a
  // turma faz os proprios jogos). A janela e a rota sempre existiram; o botao
  // nao existia nesta versao (auditoria 3, Fase 7) -- o ranking de pontos so
  // recebia o que vinha dos amigos.
  const placarBotao = $("#btnPlacarSelecionado");
  placarBotao.hidden = !(jogo && jogo.pede_placar);
  if (!jogo) {
    painel.classList.add("detalhes--vazio");
    jogarBotao.disabled = true;
    multiplayerBotao.disabled = true;
    $("#dicaMesmoComputador").hidden = true;
    gerirBotao.disabled = true;
    $("#btnFavoritarSelecionado").disabled = true;
    consoleBotao.hidden = true;
    $("#btnAtualizarCapa").disabled = true;
    $("#detalhesAviso").hidden = true;
    $("#detalhesRecomp").hidden = true;
    return;
  }
  $("#btnAtualizarCapa").disabled = false;
  const plataforma = estado.porPlataforma[jogo.plataforma] || {};
  painel.classList.remove("detalhes--vazio");
  desenharAvisosDoJogo(jogo);
  $("#detalhesTitulo").textContent = jogo.titulo;
  $("#detalhesConsole").textContent = jogo.plataforma_nome;
  // Jogo de varios discos (um cartao so, servidor\indexador.py): o aluno
  // precisa saber como trocar de disco sem sair do jogo.
  const discos = Array.isArray(jogo.discos) ? jogo.discos.length : 0;
  // A sinopse do gamelist.xml (quando o acervo veio do Batocera/EmulationStation): texto puro, com textContent.
  const dosDiscos = discos > 1
    ? `Jogo de ${discos} discos. Quando ele pedir o próximo, ${noCelular() ? "toque em MENU" : "aperte Esc"} e use ` +
      "Controle de disco: ejetar, escolher o disco e inserir — sem sair do jogo."
    : "";
  const descricao = $("#detalhesDescricao");
  descricao.textContent = [dosDiscos, jogo.sinopse || ""].filter(Boolean).join("\n\n") ||
    plataforma.descricao || "Jogo da biblioteca do ARENA.";
  descricao.classList.toggle("detalhes-descricao--sinopse", Boolean(jogo.sinopse));
  $("#detalhesPlataforma").textContent = jogo.plataforma_nome;
  $("#detalhesTamanho").textContent = formatarMb(jogo.tamanho_mb) + (discos > 1 ? ` · ${discos} discos` : "");
  $("#detalhesOrigem").textContent = jogo.origem_rotulo;
  $("#detalhesJogadores").textContent = textoJogadores(jogo.jogadores_max);
  const favorito = (estado.config.favoritos || []).includes(jogo.id);
  $("#btnFavoritarSelecionado").disabled = false;
  $("#btnFavoritarSelecionado").textContent = favorito ? "★ Tirar dos favoritos" : "☆ Favoritar";
  desenharFicha(jogo);
  if (detalhesAbertos()) mostrarTempoDeJogo(jogo);
  // A versao para PC deste jogo (servidor\recomps.py; 13/11/2026: sem pergunta no Jogar). Um botao so: baixar e
  // jogar por ela; ja baixada, trocar entre ela e o emulador. O Jogar agora abre pela que estiver escolhida.
  desenharRecompDoJogo(jogo);
  const capa = $("#detalhesCapa");
  capa.className = `detalhes-capa capa-${classeDaCapa(jogo.plataforma_nome)}`;
  prepararCapa(capa, jogo);
  jogarBotao.disabled = plataforma.estado !== "pronta";
  // Console sem jogo entre computadores: o botao continua ativo e abre a
  // explicacao de como jogar junto NO MESMO computador (pedido do Rafael).
  multiplayerBotao.disabled = plataforma.estado !== "pronta";
  // Sem partida em dois computadores: o botao fica apagado, mas continua
  // abrindo a explicacao de como jogar junto no mesmo computador.
  multiplayerBotao.classList.toggle("botao--esmaecido", soNoMesmoComputador(jogo));
  multiplayerBotao.title = soNoMesmoComputador(jogo)
    ? "Este jogo não tem partida em dois computadores. Clique para ver como jogar junto no mesmo computador."
    : (jogo.motivo_jogadores || "");
  // Como jogar a dois no mesmo computador, sempre a vista, embaixo do botao.
  const nJogadores = Number(jogo.jogadores_max) || 2;
  const dica = $("#dicaMesmoComputador");
  dica.hidden = nJogadores < 2;
  dica.textContent = `No mesmo computador (até ${nJogadores}): ligue os controles antes de ` +
    "abrir o jogo. O 1º controle é o jogador 1; o teclado é o próximo livre.";
  gerirBotao.disabled = plataforma.estado !== "pronta";
  consoleBotao.hidden = jogo.plataforma !== "indefinido";
}

async function abrirEscolhaConsole(jogo) {
  try {
    const dados = await pedir("/api/jogo?id=" + encodeURIComponent(jogo.id));
    const lista = $("#listaConsoleJogoModal");
    lista.replaceChildren();
    for (const console of dados.consoles || []) {
      const opcao = document.createElement("option");
      opcao.value = console.id;
      opcao.textContent = console.nome;
      if (console.id === dados.sugestao) opcao.selected = true;
      lista.append(opcao);
    }
    jogoConsoleEditando = jogo;
    $("#tituloConsoleJogo").textContent = `Escolha o console de ${jogo.titulo}`;
    $("#explicaConsoleJogo").textContent = dados.sugestao
      ? `O Arena suspeita de ${dados.consoles.find((c) => c.id === dados.sugestao)?.nome || "um console"}, mas você pode corrigir.`
      : "O Arena não conseguiu identificar automaticamente este arquivo.";
    $("#modalConsole").hidden = false;
  } catch (falha) {
    recado(falha.message, true);
  }
}

// --------------------------------------------------------------------------
// O painel do jogo como barra retratil (13/11/2026, pedido do Rafael: "nenhum botao ou recurso das versoes de pc deve
// ficar de fora das outras versoes, mas adaptado para o celular"). Desde 12/12/2026 vale em toda largura: na tela
// larga ele e' a pagina do jogo, que cobre a lista; na estreita (a mesma medida do estilo.css) entra pela direita.
// Abre ao tocar na capa, com o Enter ou pela alca "Jogo".
// --------------------------------------------------------------------------
const TELA_ESTREITA = "(max-width: 1050px)";
const telaEstreita = () => !!(window.matchMedia && matchMedia(TELA_ESTREITA).matches);
const detalhesAbertos = () => $("#detalhesJogo").classList.contains("detalhes--aberto");

function abrirDetalhes() {
  $("#detalhesJogo").classList.add("detalhes--aberto");
  // Na tela larga a pagina cobre a lista inteira: o Tab e o leitor de tela nao podem cair atras dela.
  $(".conteudo").inert = !telaEstreita();
  mostrarTempoDeJogo(estado.jogoSelecionado);
  $("#btnAbrirDetalhes").setAttribute("aria-expanded", "true");
  // O foco vai para dentro (quem usa teclado ou leitor de tela): o Jogar agora, ou o Fechar sem jogo escolhido.
  setTimeout(() => {
    const jogar = $("#btnJogarSelecionado");
    (jogar.disabled ? $("#btnFecharDetalhes") : jogar).focus();
  }, 60);
}

function fecharDetalhes({ devolverFoco = false } = {}) {
  if (!detalhesAbertos()) return;
  const focoDentro = $("#detalhesJogo").contains(document.activeElement);
  $("#detalhesJogo").classList.remove("detalhes--aberto");
  $(".conteudo").inert = false;
  $("#btnAbrirDetalhes").setAttribute("aria-expanded", "false");
  if (devolverFoco || focoDentro) {
    const cartao = document.querySelector("#listaJogos .jogo--selecionado .jogo-abrir");
    (cartao || $("#btnAbrirDetalhes")).focus();
  }
}

function selecionarJogo(jogo) {
  estado.jogoSelecionado = jogo;
  // A grade nao precisa ser recriada: recria-la faria cada imagem voltar
  // para o estado de carregamento e causaria o pisca das capas.
  for (const item of document.querySelectorAll("#listaJogos .jogo")) {
    item.classList.toggle("jogo--selecionado", item.dataset.jogo === jogo?.id);
  }
  desenharDetalhes();
}

// A ficha do console do jogo (launcher/fichas.js). Console sem ficha (os de fantasia, o PC): nada aparece.
function desenharFicha(jogo) {
  const ficha = FICHAS_DOS_CONSOLES[jogo.plataforma];
  $("#fichaDoConsole").hidden = !ficha;
  if (!ficha) return;
  $("#fichaTitulo").textContent = `Ficha do console: ${jogo.plataforma_nome}`;
  const linhas = ficha.flatMap((valor, i) => {
    if (!valor) return [];
    const linha = document.createElement("div");
    const rotulo = document.createElement("dt");
    const dado = document.createElement("dd");
    rotulo.textContent = ROTULOS_DA_FICHA[i];
    dado.textContent = valor;
    linha.append(rotulo, dado);
    return [linha];
  });
  $("#fichaDados").replaceChildren(...linhas);
}

// Quanto este aluno ja jogou: vem do banco, por isso so e' pedido quando a pagina do jogo abre.
async function mostrarTempoDeJogo(jogo) {
  $("#linhaTempoDeJogo").hidden = $("#linhaUltimaVez").hidden = true;
  if (!jogo) return;
  let jogado = null;
  try {
    jogado = (await pedir("/api/jogo?id=" + encodeURIComponent(jogo.id))).jogado;
  } catch { return; }       // a pagina vale sem isso
  // Enquanto a resposta vinha, a pessoa pode ter aberto outro jogo.
  if (!jogado || !jogado.vezes || estado.jogoSelecionado?.id !== jogo.id) return;
  $("#detalhesTempo").textContent =
    `${formatarTempo(jogado.segundos)} em ${jogado.vezes} ${jogado.vezes === 1 ? "vez" : "vezes"}`;
  $("#linhaTempoDeJogo").hidden = false;
  const ultima = new Date(jogado.ultima);
  if (!Number.isNaN(ultima.getTime())) {
    $("#detalhesUltima").textContent = ultima.toLocaleDateString("pt-BR");
    $("#linhaUltimaVez").hidden = false;
  }
}

// Os numeros da abertura: so sem busca e sem filtro, para nao tomar o lugar dos jogos.
function desenharNumeros() {
  const naLista = new Set(estado.jogos.map((jogo) => jogo.id));
  const quantos = (ids) => (ids || []).filter((id) => naLista.has(id)).length;
  $("#numeroJogos").textContent = numeroBr(estado.jogos.length);
  $("#numeroFavoritos").textContent = numeroBr(quantos(estado.config.favoritos));
  $("#numeroRecentes").textContent = numeroBr(quantos(estado.config.recentes));
  $("#numeroConsoles").textContent = numeroBr(new Set(estado.jogos.map((jogo) => jogo.plataforma)).size);
  $("#numerosDaBiblioteca").hidden = !estado.jogos.length || estado.busca.trim() !== "" ||
    Boolean(estado.filtroPlataforma) || estado.filtroRapido !== "todos" || Boolean(estado.soOsQueAbrem);
}

function desenharJogos() {
  const lista = $("#listaJogos");
  const vazio = $("#vazio");
  const visiveis = jogosVisiveis();
  const emLista = estado.config.jogos_em_lista === true;
  lista.classList.toggle("jogos--lista", emLista);
  $("#btnListaOuGrade").setAttribute("aria-pressed", String(emLista));
  desenharNumeros();

  $("#contaVisivel").textContent =
    visiveis.length === estado.jogos.length
      ? "" : `${visiveis.length} de ${estado.jogos.length}`;

  if (visiveis.length === 0) {
    lista.replaceChildren();
    lista.hidden = true;
    vazio.hidden = false;
    $("#btnMais").hidden = true;
    if (estado.jogos.length > 0 && estado.filtroRapido === "favoritos" && !(estado.config.favoritos || []).length) {
      $("#vazioTitulo").textContent = "Nenhum favorito ainda";
      $("#vazioTexto").textContent = "Toque na estrela ☆ de um jogo: ele aparece aqui, em Favoritos.";
    } else if (estado.jogos.length > 0 && estado.soOsQueAbrem) {
      $("#vazioTitulo").textContent = "Nenhum destes jogos abre neste aparelho ainda";
      $("#vazioTexto").textContent =
        "Toque em \"Só os que abrem aqui\" de novo para ver todos, com o que falta para cada um abrir.";
    } else if (estado.jogos.length > 0) {
      $("#vazioTitulo").textContent = "Nada encontrado com esse filtro";
      $("#vazioTexto").textContent =
        "Limpe a busca ou escolha Todos os jogos no lado esquerdo.";
    }
    return;
  }

  vazio.hidden = true;
  lista.hidden = false;

  // Desenha no maximo 'limite' linhas por vez. Com milhares de jogos num
  // pen drive, desenhar tudo de uma vez travaria a pagina por segundos.
  const lote = document.createDocumentFragment();
  const parcial = visiveis.slice(0, estado.limite);
  for (const jogo of parcial) lote.append(linhaDoJogo(jogo));
  lista.replaceChildren(lote);

  const faltam = visiveis.length - parcial.length;
  const botaoMais = $("#btnMais");
  botaoMais.hidden = faltam <= 0;
  botaoMais.textContent = `Mostrar mais ${Math.min(faltam, PASSO_LIMITE)}`;
}

// --------------------------------------------------------------------------
// Mover um jogo para a pasta de outro console
// --------------------------------------------------------------------------

// Avisos que o indexador acha olhando o arquivo: disco na pasta de outro
// console (com o botao de mover) e romset de fliperama que o emulador nao
// le. Achado de 01/10/2026: o servidor ja calculava o "disco na pasta
// errada" (o Dead Space 3 de PS3 na pasta do Xbox 360), mas a tela nunca
// mostrava -- o jogo so fechava sem explicar.
function desenharAvisosDoJogo(jogo) {
  const avisos = Array.isArray(jogo.avisos) ? jogo.avisos : [];
  $("#detalhesAviso").hidden = avisos.length === 0;
  $("#detalhesAvisoTexto").textContent = avisos.map((a) => a.texto).join(" ");
  const mover = avisos.find((a) => a.mover_para);
  const botao = $("#btnMoverSugerido");
  botao.hidden = !mover;
  botao.onclick = null;
  if (mover) {
    const destino = estado.porPlataforma[mover.mover_para];
    botao.textContent = `Mover para ${destino ? destino.nome : "a pasta certa"}`;
    botao.onclick = () => moverJogo(jogo.id, mover.mover_para);
  }
  // "Arrumar": o arquivo fora do lugar que so tem um jeito certo (pedido do
  // Rafael, 03/10/2026 -- o kinst.zip dentro da pasta do disco, o disco
  // solto...). Quem faz e' o servidor (servidor/arrumar.py), so no clique.
  const botoes = avisos.filter((a) => a.arrumar).map((a) => {
    const b = document.createElement("button");
    b.className = "botao";
    b.type = "button";
    b.textContent = a.arrumar.rotulo;
    b.addEventListener("click", () => arrumarJogo(jogo.id, a.arrumar.acao, b));
    return b;
  });
  $("#detalhesArrumar").replaceChildren(...botoes);
}

async function arrumarJogo(jogoId, acao, botao) {
  botao.disabled = true;
  try {
    let dados = await pedir("/api/jogo/arrumar", "POST", { jogo_id: jogoId, acao });
    recado(dados.mensagem);
    // Descompactar demora (um CD tem 700 MB): o servidor faz em segundo
    // plano e a tela mostra quanto ja foi.
    if (dados.tarefa) {
      const tarefa = encodeURIComponent(dados.tarefa);
      const texto = botao.textContent;
      for (;;) {
        await new Promise((pronto) => setTimeout(pronto, 1000));
        dados = await pedir(`/api/arrumar/progresso?tarefa=${tarefa}`);
        if (dados.estado !== "rodando") break;
        const parte = dados.total ? Math.floor((100 * dados.feito) / dados.total) : 0;
        botao.textContent = `Descompactando... ${parte}%`;
      }
      botao.textContent = texto;
      recado(dados.mensagem, dados.estado === "erro");
    }
    await carregarCatalogo();
  } catch (falha) {
    recado(falha.message, true);
  } finally {
    botao.disabled = false;
  }
}

// O Windows em "melhor desempenho" (animacoes desligadas) faz o navegador
// pedir menos movimento: no automatico, o fundo fica parado. Achado de
// 01/10/2026 -- era o motivo de "os fundos animados nao funcionam mais".
function explicarFundoAnimado() {
  const ajuda = $("#ajudaFundoAnimado");
  if (!ajuda) return;
  const pedeMenos = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const escolha = $("#listaFundoAnimado").value;
  if (escolha === "automatico" && pedeMenos) {
    ajuda.textContent = "As animações do Windows estão desligadas neste computador, então o " +
      "fundo fica parado. Escolha \"Sempre animado\" para ver o movimento.";
  } else if (escolha === "automatico" && estado.config && estado.config.modo_modesto) {
    ajuda.textContent = "Com o Gráfico igual ao console original ligado, o fundo fica parado " +
      "(não gasta nada). Escolha \"Sempre animado\" para ver o movimento.";
  } else {
    ajuda.textContent = "O céu (tema escuro) e o campo (tema claro) atrás da tela. Parado não gasta nada.";
  }
}

// --------------------------------------------------------------------------
// Perfil: quem sou eu (foto, apelido) e meus amigos -- tarefa 6 do Rafael.
// --------------------------------------------------------------------------

// O apelido aparece em tres lugares: no botao do topo, no campo de trocar e
// em "Jogando como".
function mostrarApelido(apelido) {
  $("#perfilMiniNome").textContent = apelido || "Perfil";
  const campo = $("#campoApelido");
  if (campo && document.activeElement !== campo) campo.value = apelido || "";
}

async function trocarApelido() {
  const valor = $("#campoApelido").value.trim();
  if (!valor) { recado("Escreva um apelido antes de salvar.", true); return; }
  await salvarConfig({ apelido: valor });
  // O servidor limpa o que nao pode ir para o arquivo do emulador (aspas,
  // por exemplo): vale o que ele guardou.
  const guardado = estado.config.apelido || valor;
  $("#perfilApelido").textContent = guardado;
  $("#campoApelido").value = guardado;
  mostrarApelido(guardado);
  recado(guardado === valor ? `Apelido trocado: ${guardado}.`
                            : `Apelido trocado: ${guardado} (sem aspas e barras, que o emulador não aceita).`);
}

async function moverJogo(jogoId, plataformaId) {
  const jogo = acharJogo(jogoId);
  if (!jogo) return;

  try {
    const dados = await pedir("/api/jogo/mover", "POST",
      { jogo_id: jogoId, plataforma: plataformaId });

    recado(dados.movido
      ? `${jogo.titulo} foi para a pasta ${dados.pasta}. Agora é ${dados.plataforma_nome}.`
      : `${jogo.titulo} já estava em ${dados.plataforma_nome}.`);

    await carregarCatalogo();
  } catch (falha) {
    recado(falha.message, true);
  }
}

// --------------------------------------------------------------------------
// Abrir jogo e registrar pontos
// --------------------------------------------------------------------------

const acharJogo = (id) => estado.jogos.find((jogo) => jogo.id === id);

async function jogar(jogo, jeito = "", lembrar = false) {
  const apelido = apelidoAtual();
  if (!apelido) {
    recado("Escolha seu apelido antes de jogar.", true);
    $("#campoApelidoInicial").focus();
    return;
  }
  try {
    const corpo = { jogo_id: jogo.id, apelido };
    if (jeito) Object.assign(corpo, { jeito, lembrar });
    const dados = await pedir("/api/jogar", "POST", corpo);
    // O console liga de mais de um jeito (o original, o livre, o emulador
    // de fora) e ninguem escolheu ainda: o servidor pergunta antes de abrir.
    if (dados.escolher_jeito) {
      perguntarJeito(jogo, dados);
      return;
    }
    // O jogo recompilado para PC ainda nao esta aqui: pergunta, baixa da
    // release oficial no GitHub (servidor\recomps.py) e abre em seguida.
    if (dados.baixar_recomp) {
      baixarRecompEJogar(jogo, dados.baixar_recomp, dados.jeito);
      return;
    }
    // A escolha lembrada ja aparece em Ajustes > Emuladores, sem recarregar.
    // A versao para PC (recomp:...) vale so para este jogo: o servidor nao a lembra para o console inteiro.
    if (jeito && lembrar && estado.config && !jeito.startsWith("recomp:")) {
      estado.config.jeito_de_abrir = { ...(estado.config.jeito_de_abrir || {}), [jogo.plataforma]: jeito };
      desenharJeitos();
    }
    marcarJogoAberto(jogo.id);
    const recentes = [jogo.id, ...(estado.config.recentes || []).filter((id) => id !== jogo.id)].slice(0, 20);
    salvarConfig({ recentes }).then(() => desenharJogos()).catch(() => {});
    // O aviso do servidor (ficha do fliperama, rede do PS2/Xbox 360) nao
    // aparecia jogando sozinho: so o Jogar Junto lia dados.aviso.
    const aviso = dados.aviso ? " " + dados.aviso : "";
    recado(`Abrindo ${jogo.titulo} pelo ${dados.emulador}. Aguarde uns segundos.` + aviso,
      false, aviso ? 9000 : 6000);
    mostrarFaixaTeclas();
    mostrarAlertaMaquina(dados.alerta_maquina);
  } catch (falha) {
    if (falha.dados && falha.dados.voltar_ao_jogo) {
      aviso(falha.message, true);
      $("#avisoVoltarAoJogo").focus();
      return;
    }
    recado(falha.message, true);
  }
}

// --------------------------------------------------------------------------
// O jeito de ligar o console (pedido do Rafael, 15/10/2026)
// --------------------------------------------------------------------------
// Quando o console liga de mais de um jeito -- com a BIOS original, com a
// BIOS livre que vem no ARENA ou num emulador de fora --, a janela mostra
// os jeitos que existem neste computador (o recomendado primeiro) e abre o
// jogo pelo que a pessoa clicar.

function perguntarJeito(jogo, dados) {
  const jeitos = dados.jeitos || [];
  $("#tituloJeito").textContent = `Como ligar o ${dados.console}?`;
  $("#jeitoExplica").textContent =
    `${jogo.titulo} pode abrir de ${jeitos.length} jeitos neste computador. ` +
    (jeitos.length === 2 ? "Os dois funcionam" : "Todos funcionam") +
    ": escolha um, e o jogo abre na hora.";
  const lote = document.createDocumentFragment();
  for (const j of jeitos) {
    const botao = document.createElement("button");
    botao.className = "perfil";
    botao.type = "button";
    botao.dataset.jeito = j.id;
    const nome = document.createElement("span");
    nome.className = "perfil-nome";
    nome.textContent = j.selo ? `${j.titulo} · ${j.selo}` : j.titulo;
    const resumo = document.createElement("span");
    resumo.className = "perfil-resumo";
    resumo.textContent = j.explica;
    botao.append(nome, resumo);
    botao.addEventListener("click", () => {
      $("#modalJeito").hidden = true;
      jogar(jogo, j.id, $("#lembrarJeito").checked);
    });
    lote.append(botao);
  }
  $("#listaJeitosModal").replaceChildren(lote);
  $("#modalJeito").hidden = false;
  const primeiro = $("#listaJeitosModal .perfil");
  if (primeiro) primeiro.focus();
}

// --------------------------------------------------------------------------
// O jogo recompilado para PC (12/11/2026, servidor\recomps.py)
// --------------------------------------------------------------------------
// O jogo de console que tambem existe como programa de PC de verdade (sem
// emulador): o ARENA baixa da release oficial de quem o fez, com a pessoa
// confirmando o tamanho e a licenca, mostra o andamento e abre com a copia
// do jogo que ja esta na biblioteca. Nada e' instalado no sistema.
async function baixarRecompEJogar(jogo, recomp, jeito) {
  const tamanho = recomp.tamanho ? ` (${recomp.tamanho})` : "";
  const licenca = recomp.licenca ? `, licença ${recomp.licenca}` : "";
  const pergunta = `Baixar a versão para PC de ${jogo.titulo}${tamanho}?\n\n` +
    `Ela usa o jogo que você já tem e fica na pasta do ARENA (nada é instalado no computador). ` +
    `Vem do site de quem fez (${recomp.repo}${licenca}).`;
  if (!window.confirm(pergunta)) return;
  try {
    await pedir("/api/recomp/instalar", "POST", { id: recomp.id });
    recado(`Baixando ${recomp.nome}...`, false, 3000);
    let andamento = {};
    let semResposta = 0;
    for (;;) {
      await new Promise((pronto) => setTimeout(pronto, 1000));
      try {
        andamento = await pedir(`/api/recomp/progresso?id=${encodeURIComponent(recomp.id)}`);
      } catch (falha) {
        if (++semResposta > 30) throw falha;
        continue;
      }
      if (andamento.estado !== "rodando") break;
      const parte = andamento.total ? ` ${Math.floor((100 * andamento.feito) / andamento.total)}%` : "";
      recado(`${andamento.mensagem || "Baixando..."}${parte}`, false, 2500);
    }
    if (andamento.estado === "erro") {
      recado(andamento.mensagem || "O download falhou.", true, 9000);
      return;
    }
    recado(`${recomp.nome} pronto. Abrindo...`, false, 3000);
    await carregarCatalogo();
    jogar(jogo, jeito);
  } catch (falha) {
    recado(falha.message, true);
  }
}

// --------------------------------------------------------------------------
// A versao para PC no painel do jogo (13/11/2026)
// --------------------------------------------------------------------------
function desenharRecompDoJogo(jogo) {
  const recomps = Array.isArray(jogo.recomps) ? jogo.recomps : [];
  const caixa = $("#detalhesRecomp");
  caixa.hidden = recomps.length === 0;
  if (!recomps.length) return;
  const emUso = recomps.find((r) => r.em_uso);
  const baixada = recomps.find((r) => r.instalado);
  const melhor = recomps[0];
  const botao = $("#btnRecompAcao");
  if (emUso) {
    $("#detalhesRecompTexto").textContent = `🕹️ Este jogo abre pela versão para PC (${emUso.nome}): sem emulador, com imagem melhor.`;
    botao.textContent = "Voltar a abrir pelo emulador";
    botao.onclick = () => usarRecomp(emUso.id, false);
  } else if (baixada) {
    $("#detalhesRecompTexto").textContent = `🕹️ A versão para PC (${baixada.nome}) já está no ARENA, mas está desligada.`;
    botao.textContent = "Abrir pela versão para PC";
    botao.onclick = () => usarRecomp(baixada.id, true);
  } else {
    const tamanho = melhor.tamanho ? ` (${melhor.tamanho})` : "";
    $("#detalhesRecompTexto").textContent =
      `🕹️ Este jogo tem uma versão feita para computador: roda sem emulador, com imagem melhor. Usa o jogo que você já tem.`;
    botao.textContent = `Baixar a versão para PC${tamanho}`;
    botao.onclick = () => jogar(jogo, `recomp:${melhor.id}`);
  }
}

async function usarRecomp(recompId, usar) {
  try {
    await pedir("/api/recomp/usar", "POST", { id: recompId, usar });
    recado(usar ? "Pronto: o Jogar agora abre pela versão para PC." : "Pronto: o Jogar agora abre pelo emulador.", false, 4000);
    await carregarCatalogo();
    if (!$("#gavetaEquipamentos").hidden) carregarEquipamentos();
  } catch (falha) {
    recado(falha.message, true);
  }
}

// --------------------------------------------------------------------------
// Equipamentos (13/11/2026): o que o ARENA tem, o que falta e o botao que resolve (servidor\equipamentos.py)
// --------------------------------------------------------------------------
// Estado sempre com icone E palavra: quem nao distingue cores (ou usa leitor de tela) entende igual.
const ESTADO_DO_EQUIPAMENTO = {
  pronto: ["✅", "Pronto"],
  falta: ["⬇️", "Falta"],
  opcional: ["➖", "Opcional"],
  pago: ["🛒", "Pago, não é obrigatório"],
};
let vigiaDosEquipamentos = null;
let ultimoDesenhoEquip = "";

function textoDoAndamento(andamento) {
  if (!andamento || !andamento.estado) return "";
  if (andamento.estado === "pronto") return "✅ Pronto.";
  if (andamento.estado === "erro") return `⚠️ ${andamento.mensagem || "Não deu certo. Toque de novo."}`;
  if (andamento.estado === "esperando") return "⏳ Na fila: começa logo.";
  const parte = andamento.total && andamento.feito ? ` (${Math.floor((100 * andamento.feito) / andamento.total)}%)` : "";
  return `⏳ ${andamento.mensagem || "Baixando..."}${parte}`;
}

function linhaDoEquipamento(item) {
  const li = document.createElement("li");
  li.className = `equip-item equip-item--${item.estado}`;
  const [icone, palavra] = ESTADO_DO_EQUIPAMENTO[item.estado] || ["", item.estado];
  const titulo = document.createElement("h3");
  titulo.className = "equip-nome";
  const simbolo = document.createElement("span");
  simbolo.className = "equip-icone";
  simbolo.setAttribute("aria-hidden", "true");
  simbolo.textContent = item.icone || "";
  titulo.append(simbolo, document.createTextNode(item.nome));
  const selo = document.createElement("span");
  selo.className = `equip-estado equip-estado--${item.estado}`;
  selo.textContent = `${icone} ${palavra}`;
  const paraQue = document.createElement("p");
  paraQue.className = "equip-para-que";
  paraQue.textContent = item.para_que;
  const detalhe = document.createElement("p");
  detalhe.className = "equip-detalhe";
  detalhe.textContent = item.detalhe || "";
  li.append(titulo, selo, paraQue, detalhe);

  const andando = textoDoAndamento(item.andamento);
  const rodando = item.andamento && ["rodando", "esperando"].includes(item.andamento.estado);
  if (andando) {
    const p = document.createElement("p");
    p.className = "equip-andamento";
    p.textContent = andando;
    li.append(p);
  }
  const acao = item.acao || {};
  if (acao.tipo === "baixar" && item.estado !== "pronto") {
    li.append(botaoDoEquipamento(rodando ? "Baixando..." : acao.rotulo || "Baixar", `equipar:${item.id}`,
                                 () => equiparItens([item.id]), rodando));
  } else if (acao.tipo === "loja") {
    li.append(botaoDoEquipamento(acao.rotulo || "Ver na loja", `loja:${item.id}`, abrirLojaDoLossless));
  } else if (acao.tipo === "conferir") {
    const caixa = document.createElement("div");
    caixa.className = "equip-internet";
    caixa.id = "caixaInternet";
    caixa.setAttribute("aria-live", "polite");
    if (estado.internet) caixa.append(...desenharInternet(estado.internet));
    li.append(botaoDoEquipamento(acao.rotulo || "Conferir", `conferir:${item.id}`, conferirInternet), caixa);
  } else if (acao.tipo === "admin") {
    // A unica coisa que pede administrador: o aviso fica escrito na linha E e' perguntado antes.
    const aviso = document.createElement("p");
    aviso.className = "equip-aviso-admin";
    aviso.textContent = "🔑 Pede permissão de administrador.";
    li.append(aviso, botaoDoEquipamento(acao.rotulo || "Instalar", `admin:${item.id}`,
                                        () => pedirAdministrador(item.id, acao.aviso)));
  }
  if (item.itens && item.itens.length) {
    const lista = document.createElement("ul");
    lista.className = "equip-subitens";
    for (const sub of item.itens) lista.append(linhaDaVersaoParaPC(sub));
    const gaveta = document.createElement("details");
    gaveta.className = "equip-detalhes";
    const resumo = document.createElement("summary");
    resumo.textContent = acao.rotulo || "Ver";
    gaveta.append(resumo, lista);
    gaveta.open = Boolean(estado.equipAberto && estado.equipAberto[item.id]);
    gaveta.addEventListener("toggle", () => {
      estado.equipAberto = { ...(estado.equipAberto || {}), [item.id]: gaveta.open };
    });
    li.append(gaveta);
  }
  return li;
}

function botaoDoEquipamento(rotulo, chave, aoClicar, desligado = false) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "botao botao--principal equip-botao";
  botao.textContent = rotulo;
  botao.dataset.chave = chave;
  botao.disabled = desligado;
  botao.addEventListener("click", aoClicar);
  return botao;
}

function linhaDaVersaoParaPC(sub) {
  const li = document.createElement("li");
  li.className = "equip-subitem";
  const nome = document.createElement("p");
  nome.className = "equip-subnome";
  const forte = document.createElement("strong");
  forte.textContent = sub.jogo;
  nome.append(forte, document.createTextNode(` — ${sub.nome}${sub.tamanho ? ` (${sub.tamanho})` : ""}`));
  li.append(nome);
  const andando = textoDoAndamento(sub.andamento);
  const rodando = sub.andamento && ["rodando", "esperando"].includes(sub.andamento.estado);
  if (andando && !sub.instalado) {
    const p = document.createElement("p");
    p.className = "equip-andamento";
    p.textContent = andando;
    li.append(p);
  }
  const recompId = sub.id.split(":")[1];
  if (!sub.instalado) {
    li.append(botaoDoEquipamento(rodando ? "Baixando..." : "Baixar", `equipar:${sub.id}`,
                                 () => equiparItens([sub.id]), rodando));
  } else if (sub.em_uso) {
    const p = document.createElement("p");
    p.className = "equip-detalhe";
    p.textContent = "✅ Pronta. O Jogar abre este jogo por ela.";
    li.append(p, botaoDoEquipamento("Usar o emulador", `usar:${sub.id}`, () => usarRecomp(recompId, false)));
  } else {
    const p = document.createElement("p");
    p.className = "equip-detalhe";
    p.textContent = "Baixada, mas desligada: o Jogar usa o emulador.";
    li.append(p, botaoDoEquipamento("Usar a versão para PC", `usar:${sub.id}`, () => usarRecomp(recompId, true)));
  }
  return li;
}

function desenharEquipamentos(dados) {
  const desenho = JSON.stringify(dados);
  if (desenho === ultimoDesenhoEquip) return;      // nada mudou: nao redesenha (o foco do teclado fica onde estava)
  ultimoDesenhoEquip = desenho;
  const lista = $("#listaEquipamentos");
  const focado = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.chave : "";
  lista.replaceChildren(...dados.itens.map(linhaDoEquipamento));
  const tudo = $("#btnEquiparTudo");
  const quantos = (dados.tudo && dados.tudo.quantos) || 0;
  tudo.hidden = quantos === 0;
  tudo.disabled = Boolean(dados.trabalhando);
  tudo.textContent = dados.trabalhando ? "Baixando... pode continuar usando o ARENA"
    : `Equipar tudo o que é grátis (${quantos} ${quantos === 1 ? "item" : "itens"}, ${dados.tudo.tamanho})`;
  const faltam = dados.itens.filter((item) => item.estado === "falta").length;
  $("#equipAviso").textContent = dados.trabalhando ? "O ARENA está baixando. Você pode fechar esta janela e jogar."
    : faltam ? (faltam === 1 ? "Falta 1 coisa." : `Faltam ${faltam} coisas.`) : "Tudo o que é preciso está pronto.";
  if (focado) {
    const volta = lista.querySelector(`[data-chave="${CSS.escape(focado)}"]`) || (tudo.dataset.chave === focado ? tudo : null);
    if (volta) volta.focus();
  }
}

async function carregarEquipamentos() {
  try {
    const dados = await pedir("/api/equipamentos");
    desenharEquipamentos(dados);
    clearTimeout(vigiaDosEquipamentos);
    // Enquanto baixa, a lista se atualiza sozinha (so com a janela aberta: parado, nada de consulta).
    if (dados.trabalhando && !$("#gavetaEquipamentos").hidden) {
      vigiaDosEquipamentos = setTimeout(carregarEquipamentos, 1500);
    } else if (estado.equipBaixando && !dados.trabalhando) {
      estado.equipBaixando = false;
      recado("Pronto: o ARENA terminou de baixar.", false, 5000);
      carregarCatalogo();
    }
  } catch (falha) {
    $("#equipAviso").textContent = falha.message;
  }
}

async function equiparItens(ids, tudo = false) {
  try {
    await pedir("/api/equipamentos/equipar", "POST", tudo ? { tudo: true } : { ids });
    estado.equipBaixando = true;
    ultimoDesenhoEquip = "";
    carregarEquipamentos();
  } catch (falha) {
    recado(falha.message, true);
  }
}

// A internet de casa serve para partidas entre casas? (servidor\internet_de_casa.py, 13/11/2026)
async function conferirInternet() {
  const caixa = $("#caixaInternet");
  if (caixa) caixa.replaceChildren(Object.assign(document.createElement("p"), { textContent: "⏳ Conferindo (uns 10 segundos)..." }));
  try {
    estado.internet = await pedir("/api/internet/conferir");
  } catch (falha) {
    estado.internet = { titulo: "Não deu para conferir", explica: falha.message, passos: [] };
  }
  ultimoDesenhoEquip = "";
  carregarEquipamentos();
}

function desenharInternet(dados) {
  const partes = [];
  const titulo = document.createElement("p");
  titulo.className = "equip-andamento";
  const icone = { pronto: "✅", sem_cgnat: "✅", cgnat: "⛔", sem_internet: "⚠️" }[dados.conclusao] || "🔎";
  titulo.textContent = `${icone} ${dados.titulo}`;
  const explica = document.createElement("p");
  explica.className = "equip-para-que";
  explica.textContent = dados.explica;
  partes.push(titulo, explica);
  if (dados.passos && dados.passos.length) {
    const lista = document.createElement("ol");
    lista.className = "equip-passos";
    for (const passo of dados.passos) lista.append(Object.assign(document.createElement("li"), { textContent: passo }));
    partes.push(lista);
  }
  if (dados.pagina_do_roteador && dados.conclusao !== "cgnat") {
    partes.push(botaoDoEquipamento("Abrir a página do roteador", "roteador", async () => {
      try { await pedir("/api/internet/pagina-do-roteador", "POST", { endereco: dados.pagina_do_roteador }); }
      catch (falha) { recado(falha.message, true); }
    }));
  }
  if (dados.passos && dados.passos.length) {
    const rotulo = document.createElement("label");
    rotulo.className = "campo";
    const texto = Object.assign(document.createElement("span"), { textContent: "Endereço IP que aparece no roteador" });
    const campo = Object.assign(document.createElement("input"), { type: "text", id: "campoIpRoteador", inputMode: "decimal",
      autocomplete: "off", maxLength: 40, placeholder: "ex.: 200.150.10.20" });
    rotulo.append(texto, campo);
    partes.push(rotulo, botaoDoEquipamento("Comparar", "comparar", async () => {
      try {
        const resposta = await pedir("/api/internet/comparar", "POST", { ip: campo.value });
        estado.internet = { ...resposta, passos: resposta.conclusao === "invalido" ? estado.internet.passos : [],
                            pagina_do_roteador: estado.internet.pagina_do_roteador };
        ultimoDesenhoEquip = "";
        carregarEquipamentos();
      } catch (falha) { recado(falha.message, true); }
    }));
  }
  if (dados.upnp && ["pronto", "sem_cgnat"].includes(dados.conclusao)) {
    partes.push(botaoDoEquipamento("Abrir as portas sozinho (por 4 horas)", "portas", async () => {
      try {
        const r = await pedir("/api/internet/abrir-portas", "POST", {});
        recado(`Pronto: o roteador abriu as portas ${r.abertas.join(" e ")} para este computador.`, false, 7000);
      } catch (falha) { recado(falha.message, true, 9000); }
    }));
  }
  return partes;
}

async function pedirAdministrador(itemId, aviso) {
  if (!window.confirm(aviso || "Isto pede a permissão de administrador do computador. Continuar?")) return;
  try {
    const resposta = await pedir("/api/equipamentos/admin", "POST", { id: itemId });
    recado(resposta.mensagem, false, 12000);
    ultimoDesenhoEquip = "";
    setTimeout(carregarEquipamentos, 4000);
  } catch (falha) {
    recado(falha.message, true, 9000);
  }
}

async function abrirLojaDoLossless() {
  try {
    await pedir("/api/equipamentos/loja", "POST", { id: "lossless" });
    recado("Abri a página do Lossless Scaling na Steam. Depois de comprar e instalar, volte aqui: o ARENA acha sozinho.",
      false, 9000);
  } catch (falha) {
    recado(falha.message, true);
  }
}

// Ajustes > Emuladores: o jeito de cada console que tem mais de um.
function desenharJeitos() {
  const caixa = $("#listaJeitos");
  if (!caixa || !estado.plataformas) return;
  const consoles = estado.plataformas.filter((p) => (p.jeitos || []).length > 1);
  if (consoles.length === 0) {
    const vazio = document.createElement("p");
    vazio.className = "explica";
    vazio.textContent = "Neste computador, cada console liga de um jeito só: não há o que escolher.";
    caixa.replaceChildren(vazio);
    return;
  }
  const lembrados = (estado.config && estado.config.jeito_de_abrir) || {};
  const lote = document.createDocumentFragment();
  for (const c of consoles) {
    const linha = document.createElement("div");
    linha.className = "opcao";
    const rotulo = document.createElement("span");
    rotulo.className = "opcao-rotulo";
    rotulo.textContent = c.nome;
    const lista = document.createElement("select");
    lista.className = "opcao-controle";
    lista.setAttribute("aria-label", "Jeito de ligar o " + c.nome);
    const perguntar = document.createElement("option");
    perguntar.value = "";
    perguntar.textContent = "perguntar na hora de jogar";
    lista.append(perguntar);
    for (const j of c.jeitos) {
      const item = document.createElement("option");
      item.value = j.id;
      item.textContent = j.titulo;
      if (lembrados[c.id] === j.id) item.selected = true;
      lista.append(item);
    }
    lista.addEventListener("change", async () => {
      try {
        await salvarConfig({ jeito_de_abrir: { [c.id]: lista.value } });
        const escolhido = c.jeitos.find((j) => j.id === lista.value);
        recado(escolhido
          ? `${c.nome} vai ligar sempre assim: ${escolhido.titulo}.`
          : `${c.nome}: o ARENA volta a perguntar na hora de jogar.`);
      } catch (falha) {
        recado(falha.message, true);
      }
    });
    linha.append(rotulo, lista);
    lote.append(linha);
  }
  caixa.replaceChildren(lote);
}

// --------------------------------------------------------------------------
// O que esta deixando este computador lento (Ajustes > Maquina)
// --------------------------------------------------------------------------
// Tudo vem pronto do servidor (servidor/barreiras.py): o que foi achado, por
// que pesa, o que fazer e quem faz. A tela so desenha. O unico botao que
// muda alguma coisa e' "Fechar", e so para programas da lista segura.

const NOME_GRAVIDADE = { alta: "Grave", media: "Médio", baixa: "Leve" };

function desenharBarreiras(dados) {
  const lista = $("#listaBarreiras");
  const itens = dados.barreiras || [];
  $("#barreirasEstado").textContent = itens.length
    ? `${itens.length} coisa(s) encontrada(s), da mais grave para a mais leve. (Levou ${dados.segundos} s.)`
    : `Nada encontrado: este computador está sem as barreiras que o ARENA conhece. (Levou ${dados.segundos} s.)`;
  const lote = document.createDocumentFragment();
  for (const b of itens) {
    const item = document.createElement("li");
    item.className = `barreira barreira--${b.gravidade}`;

    const titulo = document.createElement("p");
    titulo.className = "barreira-titulo";
    const selo = document.createElement("span");
    selo.className = "barreira-selo";
    selo.textContent = NOME_GRAVIDADE[b.gravidade] || b.gravidade;
    titulo.append(selo, " " + b.titulo);

    const achado = document.createElement("p");
    achado.textContent = b.achado + " " + b.por_que;

    const acao = document.createElement("p");
    const rotulo = document.createElement("strong");
    rotulo.textContent = "O que fazer: ";
    acao.append(rotulo, b.acao);

    const quem = document.createElement("p");
    quem.className = "barreira-quem";
    quem.textContent = b.quem === "aluno"
      ? "Você consegue fazer isso sozinho."
      : "Precisa do professor ou do TI (pede senha de administrador).";

    item.append(titulo, achado, acao, quem);

    for (const alvo of b.fechar || []) {
      const botao = document.createElement("button");
      botao.className = "botao";
      botao.type = "button";
      botao.textContent = `Fechar ${alvo.nome}`;
      botao.addEventListener("click", async () => {
        botao.disabled = true;
        try {
          const r = await pedir("/api/barreiras/fechar", "POST", { programa: alvo.processo });
          recado(r.mensagem);
          botao.textContent = "Fechado";
        } catch (falha) {
          recado(falha.message, true);
          botao.disabled = false;
        }
      });
      item.append(botao);
    }
    lote.append(item);
  }
  lista.replaceChildren(lote);
}

async function verificarBarreiras() {
  const botao = $("#btnBarreiras");
  botao.disabled = true;
  botao.textContent = "Verificando…";
  $("#barreirasEstado").textContent = "Olhando o Windows. Leva uns 5 segundos.";
  try {
    desenharBarreiras(await pedir("/api/barreiras?forcar=1"));
  } catch (falha) {
    $("#barreirasEstado").textContent = falha.message;
  } finally {
    botao.disabled = false;
    botao.textContent = "Verificar de novo";
  }
}

// Memoria quase cheia, notebook na bateria, economia de bateria: o servidor
// confere isso na hora de abrir o jogo (~10 ms). Fica na barra de aviso do
// topo ate o jogo fechar -- o recado sumiria antes do aluno voltar.
function mostrarAlertaMaquina(alertas) {
  if (!alertas || !alertas.length) return;
  estado.avisoDaMaquina = true;
  aviso("Pode travar: " + alertas.map((a) => `${a.titulo}. ${a.acao}`).join(" ") +
        " (Veja mais em Ajustes > Máquina > O que está deixando este computador lento.)");
}

// --------------------------------------------------------------------------
// Faixa com as teclas do jogo
// --------------------------------------------------------------------------
// O ideal seria a mensagem aparecer DENTRO do jogo. Nao da, com seguranca:
// o RetroArch deste ARENA nao le comandos pelo stdin no Windows (testado:
// ignorou QUIT), e o outro caminho -- comandos pela rede -- deixaria um
// colega fechar o jogo de outro (brecha fechada na revisao pos-auditoria).
// Entao a faixa fica na janela do ARENA: aparece ao abrir o jogo e some
// quando ele fecha. Para saber se fechou, NAO fica perguntando ao servidor
// a cada segundo (roubaria processador do jogo num Celeron): pergunta uma
// vez so, quando o aluno volta para esta janela.

function mostrarFaixaTeclas() {
  $("#faixaTeclaF9").hidden = noCelular() || !estado.config.travar_teclas;
  $("#faixaTeclas").hidden = false;
}

async function conferirFaixaTeclas() {
  const faixa = $("#faixaTeclas");
  if (faixa.hidden) return;
  try {
    const dados = await pedir("/api/estado");
    if (!(dados.jogo_em_andamento && dados.jogo_em_andamento.ativo)) {
      faixa.hidden = true;
      if (estado.avisoDaMaquina) {
        estado.avisoDaMaquina = false;
        aviso("");
      }
      mostrarPorQueNaoAbriu(dados.ultimo_problema);
    }
  } catch (falha) {
    // sem resposta: deixa a faixa como esta, confere na proxima volta
  }
}

// O jogo nao abriu? O servidor leu o registro do emulador e diz por que
// (servidor/motivo_do_erro.py). Achado de 02/10/2026: o KOF 2002 nao abria,
// o MAME dizia no registro cada arquivo que faltava, e a tela ficava calada.
// A explicacao fica no alto ate o proximo jogo e tambem no painel do jogo.
function mostrarPorQueNaoAbriu(problema) {
  if (!problema || problema.jogo_id !== estado.jogoAberto) return;
  estado.jogoAberto = null;
  estado.avisoDoJogo = true;
  aviso(`${problema.titulo}: ${problema.texto}`);
  const jogo = acharJogo(problema.jogo_id);
  if (jogo) {
    jogo.avisos = (Array.isArray(jogo.avisos) ? jogo.avisos : [])
      .filter((a) => !a.ultima_vez)
      .concat([{ texto: "Da última vez: " + problema.texto, ultima_vez: true }]);
    if (estado.jogoSelecionado && estado.jogoSelecionado.id === jogo.id) desenharAvisosDoJogo(jogo);
  }
}

// Abriu um jogo: a explicacao do anterior sai do alto.
function marcarJogoAberto(id) {
  estado.jogoAberto = id;
  if (estado.avisoDoJogo) {
    estado.avisoDoJogo = false;
    aviso("");
  }
}

window.addEventListener("focus", conferirFaixaTeclas);

async function alternarFavorito(jogo) {
  // O servidor inverte o jogo pedido ({favorito: id}). Antes (ate 13/11/2026) a tela mandava a lista inteira
  // ({favoritos: [...]}), que o /api/config ignora: a estrela nunca era gravada.
  try {
    await salvarConfig({ favorito: jogo.id });
    const agora = (estado.config.favoritos || []).includes(jogo.id);
    desenharJogos();
    desenharPlataformas();
    recado(agora ? "Adicionado aos favoritos." : "Removido dos favoritos.");
  } catch (falha) {
    recado(falha.message, true);
  }
}

function abrirPlacar(jogo) {
  estado.jogoDoPlacar = jogo;
  $("#placarJogo").textContent = jogo.titulo;
  $("#campoPontos").value = "";
  $("#modalPlacar").hidden = false;
  $("#campoPontos").focus();
}

async function salvarPlacar() {
  const pontos = $("#campoPontos").value;
  const apelido = apelidoAtual();

  if (!apelido) { recado("Escreva seu apelido no topo primeiro.", true); return; }
  if (pontos === "") { recado("Digite a pontuação.", true); return; }

  try {
    const resposta = await pedir("/api/placar", "POST", {
      jogo_id: estado.jogoDoPlacar.id, pontos: Number(pontos), apelido,
    });
    $("#modalPlacar").hidden = true;
    recado("Pontuação registrada.");
    mostrarPendentes(resposta.pendentes ?? 0);
    carregarRanking();
  } catch (falha) {
    recado(falha.message, true);
  }
}

// --------------------------------------------------------------------------
// Ajustes
// --------------------------------------------------------------------------

function desenharPerfis() {
  const lote = document.createDocumentFragment();

  for (const [chave, perfil] of Object.entries(estado.perfis)) {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "perfil" +
      (estado.config.perfil_grafico === chave ? " ativo" : "");
    botao.dataset.perfil = chave;

    const nome = document.createElement("span");
    nome.className = "perfil-nome";
    nome.textContent = perfil.rotulo;

    const resumo = document.createElement("span");
    resumo.className = "perfil-resumo";
    resumo.textContent = perfil.resumo;

    botao.append(nome, resumo);
    lote.append(botao);
  }

  $("#listaPerfis").replaceChildren(lote);
}

function controleDaOpcao(opcao) {
  // O valor mostrado e o EFETIVO: perfil aplicado, depois ajuste manual.
  // Ler so de config.avancado mostraria estado errado nas opcoes que vem
  // do perfil, como suavizar imagem e filtros de tela.
  const valor = estado.efetivas[opcao.chave] ??
                estado.config.avancado[opcao.chave] ?? "";

  if (opcao.tipo === "bool") {
    const chave = document.createElement("button");
    chave.type = "button";
    chave.className = "chave opcao-controle";
    chave.setAttribute("aria-pressed", String(valor === "true"));
    chave.setAttribute("aria-label", opcao.rotulo);
    chave.addEventListener("click", async () => {
      const novo = chave.getAttribute("aria-pressed") === "true" ? "false" : "true";
      chave.setAttribute("aria-pressed", novo);
      try {
        await salvarConfig({ avancado: { [opcao.chave]: novo } });
      } catch (falha) {
        chave.setAttribute("aria-pressed", novo === "true" ? "false" : "true");
        recado(falha.message, true);
      }
    });
    return chave;
  }

  const lista = document.createElement("select");
  lista.className = "opcao-controle";
  lista.setAttribute("aria-label", opcao.rotulo);
  for (const item of opcao.opcoes) {
    const escolha = document.createElement("option");
    escolha.value = item;
    escolha.textContent = item;
    if (item === valor) escolha.selected = true;
    lista.append(escolha);
  }
  lista.addEventListener("change", async () => {
    try {
      await salvarConfig({ avancado: { [opcao.chave]: lista.value } });
      if (opcao.chave === "video_driver") {
        $("#lidoDriver").textContent = estado.efetivas.video_driver;
      }
    } catch (falha) {
      recado(falha.message, true);
    }
  });
  return lista;
}

function desenharAvancado() {
  const lote = document.createDocumentFragment();

  for (const grupo of estado.gruposRecursos) {
    const doGrupo = estado.recursos.filter((r) => r.grupo === grupo.id);
    if (doGrupo.length === 0) continue;

    const titulo = document.createElement("h3");
    titulo.className = "grupo-titulo";
    titulo.textContent = grupo.nome;

    const resumo = document.createElement("p");
    resumo.className = "grupo-resumo";
    resumo.textContent = grupo.resumo;

    lote.append(titulo, resumo);

    for (const recurso of doGrupo) lote.append(linhaDoRecurso(recurso));
  }

  $("#listaAvancado").replaceChildren(lote);
}

function linhaDoRecurso(recurso) {
  const linha = document.createElement("div");
  linha.className = "opcao";

  const rotulo = document.createElement("span");
  rotulo.className = "opcao-rotulo";
  rotulo.textContent = recurso.nome;

  // Selo de custo: avisa antes de ligar algo pesado.
  if (recurso.custo && recurso.custo !== "nada") {
    const custo = document.createElement("span");
    custo.className = `custo custo--${recurso.custo}`;
    custo.textContent = recurso.custo === "alto" ? "pesa" : "pesa pouco";
    rotulo.append(" ", custo);
  }

  const ajuda = document.createElement("span");
  ajuda.className = "opcao-ajuda";
  ajuda.textContent = recurso.explica;

  linha.append(rotulo, controleDaOpcao(recurso), ajuda);

  // Exemplo: só aparece quando você pede, para não encher a tela.
  if (recurso.exemplo) {
    const puxar = document.createElement("button");
    puxar.type = "button";
    puxar.className = "opcao-exemplo-botao";
    puxar.textContent = "por exemplo…";

    const exemplo = document.createElement("span");
    exemplo.className = "opcao-exemplo";
    exemplo.textContent = recurso.exemplo;
    exemplo.hidden = true;

    puxar.addEventListener("click", () => {
      exemplo.hidden = !exemplo.hidden;
      puxar.hidden = !exemplo.hidden;
    });

    linha.append(puxar, exemplo);
  }

  return linha;
}

async function salvarConfig(mudanca) {
  const resposta = await pedir("/api/config", "POST", mudanca);
  estado.config = resposta.config;
  estado.efetivas = resposta.efetivas;
  atualizarBotaoTema();
  return resposta;
}

// --------------------------------------------------------------------------
// Colegas que o ARENA achou sozinho
// --------------------------------------------------------------------------

async function carregarColegas() {
  try {
    const dados = await pedir("/api/colegas");
    estado.colegasOnline = dados.colegas || [];
    desenharAmigos(estado.colegasOnline);
    preencherAmigosPartida();
    const lote = document.createDocumentFragment();

    const ativos = (dados.colegas || []).filter((colega) => colega.partida_aberta);

    if (ativos.length === 0) {
      const vazio = document.createElement("li");
      vazio.className = "explica";
      vazio.textContent =
        "Nenhuma partida aberta por perto ainda. Quando alguém começar uma " +
        "partida na mesma rede, ela aparecerá aqui.";
      lote.append(vazio);
    }

    for (const colega of ativos) {
      const item = document.createElement("li");
      item.className = "controle";

      const nome = document.createElement("span");
      nome.className = "controle-nome";
      nome.textContent = colega.apelido;

      const nota = document.createElement("span");
      nota.className = "controle-nota";
      nota.textContent = colega.partida_aberta
        ? `${colega.jogo_partida || "Partida aberta"} · ${colega.codigo_amigo}`
        : `${colega.codigo_amigo} · Arena disponível na rede`;

      item.append(nome, nota);

      if (colega.ja_e_amigo) {
        const selo = document.createElement("span");
        selo.className = "controle-tipo";
        selo.textContent = "já é amigo";
        item.append(selo);
      } else {
        const adicionar = document.createElement("button");
        adicionar.type = "button";
        adicionar.className = "botao jogo-placar";
        adicionar.textContent = "Adicionar";
        adicionar.addEventListener("click", async () => {
          try {
            // O código inteiro do aparelho (o id), não o curto: nunca há
            // dois colegas com o mesmo.
            await pedir("/api/amigo/codigo", "POST",
              { codigo: colega.id || colega.codigo_amigo });
            recado(`${colega.apelido} entrou na sua lista de amigos.`);
            await carregarEstado();
          } catch (falha) {
            recado(falha.message, true);
          }
        });
        item.append(adicionar);
      }
      lote.append(item);
    }

    $("#listaColegas").replaceChildren(lote);
  } catch (falha) {
    // Sem rede liberada isso é esperado. Não vale um aviso na tela.
  }
}

// --------------------------------------------------------------------------
// Qualidade gráfica dos emuladores externos (PCSX2, RPCS3, Xenia)
// --------------------------------------------------------------------------

const EXPLICA_PRESET_GRAFICO = {
  automatico: "O ARENA escolhe pela força do seu computador: aumenta a " +
    "resolução em máquina forte, deixa no tamanho original em máquina fraca.",
  leve: "Sempre no tamanho original do jogo, sem suavizar nada. Ex.: um " +
    "jogo de PS3 que travava vira jogável, mas com um pouco mais de serrilhado.",
  bonito: "Sempre a maior resolução e o melhor acabamento que o ARENA " +
    "sabe pedir. Ex.: um jogo de Xbox 360 fica bem mais nítido, mas pode " +
    "cair de quadros por segundo em computador fraco.",
};

// Nível do gráfico (Ajustes -> Máquina). Pedido do Rafael, 02/10/2026:
// "modos abaixo do gráfico de console original, mesmo que o gráfico fique
// muito feio, bonecos de papelão -- a ideia é que, se configurar
// corretamente, pode rodar em qualquer máquina". No servidor são duas
// chaves: modo_modesto (o original) e abaixo_do_original ("leve"/"minimo").
const EXPLICA_NIVEL_GRAFICO = {
  normal: "O ARENA escolhe pela força do computador: em máquina boa, a imagem fica " +
    "melhor que a do console de verdade.",
  original: "Exatamente a resolução do aparelho de verdade, sem enfeite. No PlayStation " +
    "vira 1x com desenho pelo processador; no PSP, 480×272; no Nintendo 64, resolução " +
    "nativa. Use se o jogo trava mesmo com o modo Desempenho.",
  leve: "Imagem PIOR que a do console, para o jogo rodar: o Dreamcast desenha pela metade " +
    "do tamanho (320×240). PSP e Nintendo 64 pulam quadros e efeitos quando o computador " +
    "atrasa. Pular quadros é como aquele desenho animado no canto do caderno, com algumas " +
    "folhas a menos: o movimento fica menos liso, mas não para. Mega Drive, GBA, fliperama " +
    "e outros pulam quadros só se precisar. PS2, GameCube e Wii: o processador (o cérebro) " +
    "do console imitado trabalha mais devagar. Em cena pesada, o jogo pode ficar lento. " +
    "PS3: a imagem cai para a metade (50%). SNES, NES e Game Boy ficam iguais: já são leves.",
  minimo: "Bonecos de papelão: tudo do leve e mais. Dreamcast sem neblina e sem sombra, " +
    "PSP e Nintendo 64 pulam mais, PS2 com a mistura de cores mínima, GameCube sem " +
    "neblina, PS3 a 25%. Alguns jogos desenham errado (sombra, transparência, mira) — " +
    "use quando nada mais roda.",
};
const RECADO_NIVEL_GRAFICO = {
  normal: "Gráfico normal.",
  original: "Gráfico igual ao console original.",
  leve: "Abaixo do original: leve.",
  minimo: "Abaixo do original: mínimo (bonecos de papelão).",
};

// Escala da tela (item 10 dos pedidos de 15/10/2026): o ultimo passo, do
// quadro pronto ate a tela inteira, como o Lossless Scaling. Quem escolhe o
// filtro de cada jogo e' o servidor (graficos.jeito_da_escala).
const EXPLICA_ESCALA_TELA = {
  automatico: "O jogo é desenhado no tamanho que o computador aguenta e esticado até a " +
    "tela inteira, como uma foto ampliada por um bom fotógrafo. No 2D, todo pixel fica do " +
    "mesmo tamanho; no 3D, as bordas ficam firmes. O ARENA escolhe o filtro pela placa de " +
    "vídeo: nas fracas, o mais leve.",
  pixel: "Cada pixel vira um quadradinho do mesmo tamanho e de borda limpa, como azulejo bem " +
    "assentado. Perfeito no 2D; no 3D, o jogo fica com cara de blocos. Quase não pesa.",
  nitido: "O FSR, da AMD, procura as bordas antes de esticar, como quem amplia um desenho " +
    "passando o contorno a limpo. O mais bonito no 3D, e pesa um pouco mais na placa de vídeo.",
  sgsr: "O SGSR, da Qualcomm, foi feito para a placa de vídeo do celular: estica num passo só e refaz " +
    "só as bordas. Mais leve que o FSR, mais firme que o esticar comum.",
  suave: "Arredonda os pixels dos jogos 2D, como se o desenho fosse refeito à mão. No 3D, usa " +
    "o FSR. É o que mais pesa.",
  anime4k: "Afina as linhas do contorno ao esticar, como o modo Anime4K do Lossless Scaling. " +
    "Bom em jogo com cara de desenho animado; pesa como o FSR.",
  inteiro: "Cada pixel vira 2, 3 ou 4 pontos da tela, sempre o mesmo número: o desenho fica " +
    "perfeito, com uma borda preta em volta (o Integer do Lossless Scaling). Quase não pesa.",
  original: "Sem filtro: o emulador só estica a imagem. É o mais leve, mas o pixel sai " +
    "borrado ou de tamanhos diferentes.",
};

// Em que navegador a tela abre (servidor/navegadores.py, item 11): os que o
// servidor achou neste computador, com o padrao marcado.
function mostrarNavegadores(situacao, config) {
  const lista = $("#listaNavegador");
  if (!lista || !situacao) return;
  const escolhido = (config && config.navegador) || "automatico";
  const padrao = (situacao.instalados || []).find((n) => n.codigo === situacao.padrao);
  lista.replaceChildren();
  const automatico = document.createElement("option");
  automatico.value = "automatico";
  automatico.textContent = "O navegador padrão do computador" +
    (padrao ? " (" + padrao.nome + ")" : "") + " — recomendado";
  lista.append(automatico);
  for (const navegador of situacao.instalados || []) {
    const opcao = document.createElement("option");
    opcao.value = navegador.codigo;
    opcao.textContent = navegador.nome;
    lista.append(opcao);
  }
  lista.value = [...lista.options].some((o) => o.value === escolhido) ? escolhido : "automatico";
}

// O painel do driver da placa (servidor\driver_video.py, 11/11/2026). O
// ARENA le o AMD Software e diz o que esta como ele precisa (✓) e o que vale
// mudar a mao (⚠, com o valor a escolher): ele nao grava no registro do
// Windows. Na Intel e na NVIDIA, por enquanto so a versao e o painel.
function mostrarDriverVideo(situacao) {
  const bloco = $("#blocoDriverVideo");
  const linha = $("#hwDriver");
  if (!bloco || !linha) return;
  if (!situacao || !situacao.fabricante) {
    linha.textContent = "não li o driver desta placa";
    bloco.hidden = true;
    return;
  }
  const nomeFab = { amd: "AMD", intel: "Intel", nvidia: "NVIDIA" }[situacao.fabricante] || situacao.fabricante;
  linha.textContent = nomeFab + " " + (situacao.driver || "") + (situacao.painel ? " · " + situacao.painel : "");
  bloco.hidden = false;
  const lista = $("#listaDriverVideo");
  lista.textContent = "";
  if (!situacao.le_as_opcoes) {
    $("#explicaDriverVideo").textContent = situacao.fabricante === "amd"
      ? "Não consegui ler as opções do AMD Software nesta máquina."
      : "O ARENA ainda não lê as opções do painel da " + nomeFab + " (não houve máquina dela para conferir onde ficam). " +
        "O que vale: deixar filtragem, anti-serrilhado e escala \"do aplicativo\", e o vsync como o jogo pedir.";
    return;
  }
  const mudar = situacao.itens.filter((i) => !i.certo);
  $("#explicaDriverVideo").textContent = (mudar.length
    ? mudar.length + " opção(ões) do painel vale(m) mudar a mão, no AMD Software (o ARENA não mexe no driver). "
    : "Tudo o que o ARENA precisa está como deve no AMD Software. ") +
    "O \"Mais quadros\" e a escala do ARENA já seguem o que está aqui.";
  for (const item of situacao.itens) {
    const li = document.createElement("li");
    li.className = "controle-linha";
    const titulo = document.createElement("strong");
    titulo.textContent = (item.certo ? "✓ " : "⚠ ") + item.nome + ": " + item.valor;
    titulo.title = "valor no registro: " + item.bruto;
    li.appendChild(titulo);
    const texto = document.createElement("div");
    texto.className = "explica";
    texto.textContent = item.efeito + (item.mude ? " Escolha: " + item.mude : "");
    li.appendChild(texto);
    lista.appendChild(li);
  }
}

// O MFG Super Motion (servidor\mfg.py, 11/11/2026): gratis, no lugar do
// Lossless Scaling. O bloco aparece em todo Windows; sem o programa, ensina
// a instalar.
function mostrarMfg(situacao, config) {
  const bloco = $("#blocoMfg");
  if (!bloco) return;
  bloco.hidden = !(situacao && situacao.disponivel);
  if (bloco.hidden) return;
  $("#listaMfg").value = config.mfg_super_motion || "automatico";
  if (situacao.pagina) $("#linkMfg").href = situacao.pagina;
  // Os dois programas (11/11/2026): o ARENA usa um so por vez, o que rende mais nesta placa.
  $("#baixarMfg").hidden = !!(situacao.achado || situacao.lossless);
  let texto;
  if (!situacao.escolhido) {
    texto = "Nem o MFG Super Motion nem o Lossless Scaling estão neste computador: os jogos abrem como sempre.";
  } else {
    const tem = [situacao.achado ? "MFG Super Motion" + (situacao.versao ? " " + situacao.versao : "") : "",
                 situacao.lossless ? "Lossless Scaling" : ""].filter(Boolean).join(" e ");
    texto = "Neste computador: " + tem + ". ";
    texto += situacao.escolhido === "lossless"
      ? "O ARENA cria os quadros pelo Lossless Scaling" +
        (situacao.achado ? " (nesta placa ele rende mais que o MFG: medido)." : ".")
      : "O ARENA cria os quadros pelo MFG Super Motion, com o " + situacao.gerador + ".";
    texto += " Nunca os dois juntos: um em cima do outro somaria o atraso. ";
    texto += situacao.placa_forte
      ? "No automático, liga nos emuladores de fora" + (situacao.hz > 65 ? " e em todo jogo (tela de " + situacao.hz + " Hz)." : ".")
      : "A placa de vídeo daqui é fraca para isso: no automático fica desligado, para não tirar desempenho do jogo. Em Sempre, liga assim mesmo.";
  }
  $("#estadoMfg").textContent = texto;
}

// O Lossless Scaling de quem comprou (servidor\lossless.py). O bloco so
// aparece se o programa estiver nesta maquina. Os quadros a mais dele seguem
// o "Mais quadros" de cima (11/11/2026); aqui ficam a escala dele e o "Mais
// quadros" antigo, que vale como "Sempre" pelo Lossless.
function mostrarLossless(situacao, config) {
  const bloco = $("#blocoLossless");
  if (!bloco) return;
  bloco.hidden = !(situacao && situacao.achado);
  if (bloco.hidden) return;
  const versao = situacao.versao ? ", versão " + situacao.versao : "";
  let texto = "Achado (" + situacao.origem + versao + "). ";
  if (!situacao.licenca) {
    texto += "Mas ele não está instalado pela Steam desta conta do Windows, e sem isso ele mesmo " +
      "se recusa a abrir: o jogo continua com a escala do ARENA.";
  } else if (!situacao.configuracao) {
    texto += "Abra o Lossless Scaling uma vez por conta própria, para ele criar a configuração dele.";
  } else {
    texto += "Pronto para usar.";
  }
  if (situacao.aberto) {
    texto += " Agora ele está aberto: feche-o antes do jogo, para o ARENA poder ajustá-lo.";
  }
  $("#estadoLossless").textContent = texto;
  $("#chaveLossless").setAttribute("aria-pressed", config.lossless_scaling ? "true" : "false");
  $("#chaveLosslessQuadros").setAttribute("aria-pressed",
    config.lossless_mais_quadros ? "true" : "false");
}

// Formato da imagem (pedido do Rafael, 22/10/2026): servidor\graficos.py,
// proporcao_da_partida.
const EXPLICA_FORMATO_IMAGEM = {
  automatico: "Os consoles de TV (do Atari ao PS2) esticam até a borda da tela, sem faixas " +
    "pretas dos lados. Os portáteis de tela quadrada e o fliperama ficam no formato deles, " +
    "para nada sair deformado. No celular deitado, estica só até o formato de TV larga.",
  esticar: "Todo jogo enche a tela inteira, de borda a borda. O desenho fica um pouco mais " +
    "largo que o original (no Game Boy e no fliperama em pé, bem mais).",
  console: "A imagem fica no formato do console, como na TV da época: na tela larga, com " +
    "faixas pretas dos lados.",
};

// O painel "Este celular" (Ajustes -> Maquina, so no Android). Pedidos do Rafael: 23/10/2026 ("mostrar o hardware
// completo do android para o aluno saber tudo do celular dele, ate os miliamperes da bateria") e 25/10/2026 ("em vez
// de apenas remover, unifique [...] em menos campos, mas agora completos e revisados, para ver sempre a saude da
// bateria, miliamperes, quanto de energia esta gastando no momento, temperatura, memoria RAM em tempo real").
//
// O servidor monta os grupos (servidor\painel_do_aparelho.py) e a tela so desenha. Enquanto o aluno olha (a gaveta de
// Ajustes aberta, na aba Maquina ou na Controles), a tela pergunta de novo a cada poucos segundos e troca so o texto e
// a barrinha de cada linha: nada de refazer a tela inteira. Com a aba escondida ou o app em segundo plano, nao pergunta.
const SEGUNDOS_DO_AO_VIVO = 2500;
let esperaDoAparelho = null;
let desenhoDoAparelho = { assinatura: "", linhas: new Map() };

function aparelhoAVista() {
  const gaveta = $("#gavetaAjustes");
  if (!gaveta || gaveta.hidden || document.hidden) return false;
  return ["maquina", "controles"].some((aba) => {
    const painel = gaveta.querySelector(`.aba-conteudo[data-painel="${aba}"]`);
    return painel && !painel.hidden;
  });
}

async function mostrarAparelho({ forcar = false } = {}) {
  clearTimeout(esperaDoAparelho);
  esperaDoAparelho = null;
  if (!$("#painelAparelho") || (!forcar && !aparelhoAVista())) return;
  let resposta;
  try {
    resposta = await pedir("/api/android/aparelho");
  } catch (falha) {
    // Sem resposta agora (o servidor reabrindo, por exemplo): tenta de novo no proximo ciclo, se ainda estiver a vista.
    if (aparelhoAVista()) esperaDoAparelho = setTimeout(mostrarAparelho, SEGUNDOS_DO_AO_VIVO);
    return;
  }
  desenharPainelDoAparelho($("#painelAparelho"), resposta.painel || []);
  desenharControlesLigados((resposta.aparelho || {}).controles);
  if (aparelhoAVista()) esperaDoAparelho = setTimeout(mostrarAparelho, SEGUNDOS_DO_AO_VIVO);
}

function desenharPainelDoAparelho(painel, grupos) {
  const assinatura = grupos.map((g) => g.titulo + ":" + g.linhas.map((l) => l[0]).join("|")).join("||");
  if (assinatura !== desenhoDoAparelho.assinatura) {
    // O conjunto de linhas mudou (o celular entrou na tomada e apareceu "Falta para encher"): refaz o painel.
    const linhas = new Map();
    painel.replaceChildren(...grupos.flatMap((grupo) => {
      const titulo = document.createElement("h4");
      titulo.className = "celular-grupo";
      titulo.textContent = grupo.titulo;
      const lista = document.createElement("dl");
      lista.className = "maquina";
      for (const [rotulo, , barra] of grupo.linhas) {
        const caixa = document.createElement("div");
        const termo = document.createElement("dt");
        termo.textContent = rotulo;
        const definicao = document.createElement("dd");
        caixa.append(termo, definicao);
        let dado = definicao;
        let faixa = null;
        if (barra) {
          // A barrinha vai DENTRO do <dd>, com o numero num <span> proprio: dentro do <div> de um <dl> so pode haver
          // <dt> e <dd> (auditoria do celular de 13/11/2026, axe "definition-list").
          dado = document.createElement("span");
          faixa = document.createElement("span");
          faixa.className = "aparelho-barra";
          faixa.setAttribute("role", "img");
          faixa.append(document.createElement("span"));
          definicao.append(dado, faixa);
        }
        linhas.set(grupo.titulo + ":" + rotulo, { dado, faixa });
        lista.append(caixa);
      }
      return [titulo, lista];
    }));
    desenhoDoAparelho = { assinatura, linhas };
  }
  // O texto entra por textContent: o que vem do celular e' dado de fora, nunca HTML.
  for (const grupo of grupos) {
    for (const [rotulo, valor, barra] of grupo.linhas) {
      const celula = desenhoDoAparelho.linhas.get(grupo.titulo + ":" + rotulo);
      if (!celula) continue;
      if (celula.dado.textContent !== valor) celula.dado.textContent = valor;
      if (celula.faixa && barra) {
        celula.faixa.className = "aparelho-barra aparelho-barra--" + (barra.nivel || "ok");
        celula.faixa.setAttribute("aria-label", `${barra.pct}%`);
        celula.faixa.firstChild.style.width = `${barra.pct}%`;
      }
    }
  }
}

// Os controles ligados agora, na aba Controles (a lista vem do Android, na ordem em que viram jogadores).
function desenharControlesLigados(controles) {
  const lista = $("#listaControlesLigados");
  if (!lista || !Array.isArray(controles)) return;
  const itens = controles.map((c) => {
    const item = document.createElement("li");
    item.className = "controle";
    const nome = document.createElement("span");
    nome.className = "controle-nome";
    nome.textContent = String(c.nome || "");
    const nota = document.createElement("span");
    nota.className = "controle-nota";
    nota.textContent = c.teclado ? "teclado" : `jogador ${c.jogador}`;
    item.append(nome, nota);
    return item;
  });
  if (!itens.length) {
    const vazio = document.createElement("li");
    vazio.className = "controle";
    vazio.textContent = "Nenhum controle ligado agora: o controle de toque aparece na tela do jogo.";
    itens.push(vazio);
  }
  lista.replaceChildren(...itens);
}

// As linhas "rotulo / valor" de uma lista .maquina. O texto entra por
// textContent: o que vem do celular e' dado de fora, nunca HTML.
function desenharLinhas(lista, linhas) {
  lista.replaceChildren(...linhas.map(([rotulo, valor]) => {
    const caixa = document.createElement("div");
    const termo = document.createElement("dt");
    termo.textContent = rotulo;
    const dado = document.createElement("dd");
    dado.textContent = valor;
    caixa.append(termo, dado);
    return caixa;
  }));
}

// O armazenamento do Android (servidor/armazenamento.py, 23/10/2026): a memoria do
// aparelho e o cartao de memoria ao mesmo tempo. O que vem do aparelho (nome do
// cartao, caminhos) e' dado de fora: entra por textContent, nunca como HTML.
const VOLUME_CHEIO_PCT = 90;
const VOLUME_CHEIO_MB = 1024;
const volumeCheio = (v) => v.montado && (v.usado_pct >= VOLUME_CHEIO_PCT || v.livre_mb < VOLUME_CHEIO_MB);
const cartaoNoAparelho = () => (estado.armazenamento?.volumes || []).find((v) => v.removivel && v.montado);

async function mostrarArmazenamento() {
  if (!$("#blocoArmazenamento")) return;
  let dados;
  try {
    dados = await pedir("/api/armazenamento");
  } catch (falha) {
    // Com jogos indo para o cartao, uma falha passageira nao pode congelar o "Levando para o cartao" (auditoria 6,
    // FRT6-04): tenta de novo.
    if (estado.armazenamento && estado.armazenamento.mudanca && estado.armazenamento.mudanca.rodando) {
      setTimeout(mostrarArmazenamento, 3000);
    }
    return;
  }
  estado.armazenamento = dados;
  const volumes = dados.volumes || [];
  const extras = dados.extras || [];
  desenharVolumes(volumes);
  desenharPastasDoCartao(extras);

  // Um recado so, o mais util agora.
  const interno = volumes[0];
  const cartao = cartaoNoAparelho();
  let texto = "";
  if (interno && volumeCheio(interno)) {
    texto = `A memória do aparelho está quase cheia (${formatarMb(interno.livre_mb)} livres). ` +
      (cartao ? "Deixe os jogos no cartão e escolha a pasta dele abaixo."
        : "Encaixe um cartão de memória para guardar os jogos nele.");
  } else if (cartao && !extras.length) {
    texto = "Há um cartão de memória no aparelho. Clique em Procurar jogos no cartão para jogar o que está nele.";
  }
  $("#armazenamentoAviso").hidden = !texto;
  $("#armazenamentoAviso").textContent = texto;
  $("#btnCartaoProcurar").hidden = !cartao;
  $("#btnCartaoEscolher").hidden = !cartao;
  $("#btnMedirCartao").hidden = !cartao;
  desenharPastaDoArena(dados, cartao);
}

// A pasta ARENA-jogos no cartao (07/11/2026, servidor\cartao_de_jogos.py): criar, levar os jogos da memoria para
// ela e acompanhar a mudanca.
function desenharPastaDoArena(dados, cartao) {
  const texto = $("#pastaDoArenaNoCartao");
  const criar = $("#btnCriarPastaNoCartao");
  const levar = $("#btnJogosNaMemoria");
  if (dados.pasta_do_arena) {
    texto.textContent = `Os jogos que você baixar vão para ${dados.pasta_do_arena}. Ponha cada jogo na pasta do ` +
      "console dele; o ARENA lê esta pasta sozinho.";
  } else if (cartao) {
    texto.textContent = "Crie uma pasta só do ARENA no cartão: ela já vem com uma pasta por console, os jogos " +
      "baixados passam a ir para lá e você pode levar para ela os jogos que estão ocupando a memória do aparelho.";
  } else {
    texto.textContent = "Encaixe um cartão de memória para criar a pasta de jogos do ARENA nele.";
  }
  criar.hidden = !cartao || Boolean(dados.pasta_do_arena);
  levar.hidden = !dados.pasta_do_arena;
  desenharMudanca(dados.mudanca);
}

function desenharMudanca(mudanca) {
  const aviso = $("#mudancaAndamento");
  if (!mudanca || (!mudanca.rodando && !mudanca.terminou_em)) {
    aviso.hidden = true;
    return;
  }
  aviso.hidden = false;
  const pct = mudanca.bytes_total ? Math.min(100, Math.round(100 * mudanca.bytes_feitos / mudanca.bytes_total)) : 0;
  if (mudanca.rodando) {
    aviso.textContent = `Levando para o cartão: ${mudanca.feitos} de ${mudanca.total} jogos (${pct}%). ` +
      `Agora: ${mudanca.atual || "…"}. Pode usar o ARENA enquanto isso, mas não tire o cartão.`;
    clearTimeout(estado.relogioMudanca);
    estado.relogioMudanca = setTimeout(mostrarArmazenamento, 1500);
  } else {
    const erros = mudanca.erros || [];
    aviso.textContent = `Pronto: ${mudanca.total - erros.length} de ${mudanca.total} jogos estão no cartão.` +
      (erros.length ? " Ficaram na memória, sem perder nada: " + erros.slice(0, 5).join("; ") +
        (erros.length > 5 ? ` e mais ${erros.length - 5}.` : ".") : "");
  }
}

async function criarPastaNoCartao() {
  const cartao = cartaoNoAparelho();
  const botao = $("#btnCriarPastaNoCartao");
  if (!cartao) { recado("Encaixe o cartão de memória e tente de novo.", true); return; }
  botao.disabled = true;
  try {
    await pedir("/api/armazenamento/criar-pasta", "POST", { volume: cartao.id });
    recado("Pasta criada no cartão. Os jogos baixados vão para ela.");
    await mostrarArmazenamento();
  } catch (falha) {
    recado(falha.message, true);
  } finally {
    botao.disabled = false;
  }
}

async function listarJogosNaMemoria() {
  const lista = $("#listaJogosNaMemoria");
  const resumo = $("#levarResumo");
  $("#blocoLevarParaCartao").hidden = false;
  resumo.textContent = "Procurando os jogos que estão na memória do aparelho…";
  lista.replaceChildren();
  let r;
  try {
    r = await pedir("/api/armazenamento/na-memoria", "POST", {});
  } catch (falha) {
    resumo.textContent = falha.message;
    return;
  }
  const jogos = r.jogos || [];
  if (!jogos.length) {
    resumo.textContent = "Nenhum jogo de Meus jogos ou Da turma está na memória do aparelho: já está tudo no cartão.";
    return;
  }
  resumo.textContent = `${jogos.length} jogo${jogos.length === 1 ? "" : "s"} na memória do aparelho, ` +
    `${formatarMb(Math.round(r.bytes / 1048576))} no total. Marque os que vão para o cartão. O ARENA copia, confere ` +
    "e só depois apaga da memória; os saves continuam valendo.";
  lista.replaceChildren(...jogos.map((jogo) => {
    const item = document.createElement("li");
    const rotulo = document.createElement("label");
    const marca = document.createElement("input");
    marca.type = "checkbox";
    marca.value = jogo.id;
    rotulo.append(marca, ` ${jogo.titulo} (${jogo.console}, ${formatarMb(Math.max(1, Math.round(jogo.bytes / 1048576)))})`);
    item.append(rotulo);
    return item;
  }));
}

async function levarMarcadosParaCartao() {
  const marcados = [...document.querySelectorAll("#listaJogosNaMemoria input:checked")].map((m) => m.value);
  if (!marcados.length) { recado("Marque pelo menos um jogo.", true); return; }
  try {
    const r = await pedir("/api/armazenamento/mover", "POST", { jogos: marcados });
    $("#blocoLevarParaCartao").hidden = true;
    desenharMudanca(r.mudanca);
  } catch (falha) {
    recado(falha.message, true);
  }
}

function desenharVolumes(volumes) {
  $("#listaVolumes").replaceChildren(...volumes.map((v) => {
    const caixa = document.createElement("div");
    caixa.className = "volume" + (volumeCheio(v) ? " volume--cheio" : "");
    const nome = document.createElement("strong");
    nome.textContent = v.nome;
    const detalhe = document.createElement("span");
    detalhe.className = "volume-detalhe";
    detalhe.textContent = v.montado
      ? `${formatarMb(v.total_mb - v.livre_mb)} usados de ${formatarMb(v.total_mb)} · ${formatarMb(v.livre_mb)} livres`
      : "Fora do aparelho agora: encaixe o cartão para ver os jogos dele.";
    const barra = document.createElement("span");
    barra.className = "volume-barra";
    barra.setAttribute("role", "img");
    barra.setAttribute("aria-label", `${Number(v.usado_pct) || 0}% usado`);
    const cheio = document.createElement("span");
    cheio.style.width = `${Math.min(100, Math.max(0, Number(v.usado_pct) || 0))}%`;
    barra.append(cheio);
    caixa.append(nome, detalhe, barra);
    return caixa;
  }));
}

function desenharPastasDoCartao(extras) {
  const lista = $("#listaPastasDoCartao");
  if (!extras.length) {
    const vazio = document.createElement("li");
    vazio.textContent = "Nenhuma pasta do cartão na lista ainda.";
    lista.replaceChildren(vazio);
    return;
  }
  lista.replaceChildren(...extras.map((e) => {
    const item = document.createElement("li");
    const nome = document.createElement("span");
    nome.textContent = e.existe
      ? `${e.nome}: ${e.consoles} pasta${e.consoles === 1 ? "" : "s"} de console`
      : `${e.nome}: o cartão não está no aparelho agora (os jogos voltam quando ele for encaixado)`;
    const lugar = document.createElement("code");
    lugar.textContent = e.caminho;
    const tirar = document.createElement("button");
    tirar.className = "botao";
    tirar.type = "button";
    tirar.textContent = "Tirar da lista";
    tirar.onclick = () => tirarPastaDoCartao(e.id);
    item.append(nome, lugar, tirar);
    return item;
  }));
}

async function procurarJogosNoCartao() {
  const botao = $("#btnCartaoProcurar");
  const aviso = $("#armazenamentoBusca");
  const lista = $("#listaCandidatasDoCartao");
  const cartao = cartaoNoAparelho();
  aviso.hidden = false;
  if (!cartao) {
    aviso.textContent = "Não achei nenhum cartão de memória no aparelho. Encaixe o cartão, feche o ARENA e abra de novo.";
    lista.replaceChildren();
    return;
  }
  botao.disabled = true;
  botao.textContent = "Procurando...";
  aviso.textContent = "Procurando a pasta de jogos no cartão (leva uns segundos; o ARENA só olha os nomes das pastas)...";
  try {
    const r = await pedir("/api/armazenamento/procurar", "POST", { volume: cartao.id });
    const jaNaLista = new Set((estado.armazenamento?.extras || []).map((e) => e.caminho));
    const novas = (r.candidatas || []).filter((c) => !jaNaLista.has(c.caminho));
    lista.replaceChildren(...novas.map((c) => {
      const item = document.createElement("li");
      const nome = document.createElement("span");
      nome.textContent = `${c.onde || "Cartão"}: ${c.consoles} pastas de console`;
      const lugar = document.createElement("code");
      lugar.textContent = c.caminho;
      const usar = document.createElement("button");
      usar.className = "botao botao--principal";
      usar.type = "button";
      usar.textContent = "Jogar desta pasta";
      usar.onclick = () => usarPastaDoCartao(c);
      item.append(nome, lugar, usar);
      return item;
    }));
    aviso.textContent = novas.length
      ? `Achei ${novas.length} pasta${novas.length === 1 ? "" : "s"} com jogos. Escolha a que você quer jogar:`
      : "Não achei pasta nova com jogos no cartão. O ARENA procura pastas com nome de console (PS1, Super Nintendo, " +
        "Dreamcast...): confira se seus jogos estão em pastas assim e procure de novo.";
    if (r.completo === false) aviso.textContent += " A busca parou no tempo limite: se a sua pasta não apareceu, tente de novo.";
  } catch (falha) {
    aviso.textContent = falha.message;
  } finally {
    botao.disabled = false;
    botao.textContent = "Procurar jogos no cartão";
  }
}

// Escolher a pasta do cartao passo a passo (servidor: /api/armazenamento/listar): quando a busca
// nao acha, ou o professor sabe onde estao os jogos. So aparecem nomes de pasta.
async function navegarNoCartao(caminho) {
  const cartao = cartaoNoAparelho();
  const painel = $("#navegadorDoCartao");
  if (!cartao) {
    recado("Não achei nenhum cartão de memória no aparelho. Encaixe o cartão, feche o ARENA e abra de novo.", true);
    return;
  }
  try {
    const r = await pedir("/api/armazenamento/listar", "POST", caminho ? { caminho } : { volume: cartao.id });
    estado.navegador = r;
    painel.hidden = false;
    const relativo = r.caminho.startsWith(r.raiz) ? r.caminho.slice(r.raiz.length).replace(/^[\\/]+/, "") : r.caminho;
    const onde = relativo ? "Cartão › " + relativo.split(/[\\/]/).join(" › ") : "Cartão (o começo)";
    $("#navegadorOnde").textContent = onde + (r.serve
      ? ` — esta pasta tem ${r.consoles} pasta${r.consoles === 1 ? "" : "s"} de console: dá para jogar dela.`
      : " — abra as pastas até chegar na que tem as pastas dos consoles dentro (PS1, Super Nintendo...).");
    $("#btnNavegadorSubir").hidden = !r.pai;
    $("#btnNavegadorUsar").hidden = !r.serve;
    const itens = r.pastas.map((pasta) => {
      const item = document.createElement("li");
      const botao = document.createElement("button");
      botao.className = "botao";
      botao.type = "button";
      botao.textContent = pasta.nome;
      botao.onclick = () => navegarNoCartao(pasta.caminho);
      item.append(botao);
      return item;
    });
    if (!itens.length || r.cortado) {
      const aviso = document.createElement("li");
      aviso.textContent = r.cortado ? "Há mais pastas do que cabem na lista." : "Não há pastas aqui dentro.";
      itens.push(aviso);
    }
    $("#listaDoNavegador").replaceChildren(...itens);
  } catch (falha) {
    recado(falha.message, true);
  }
}

async function usarPastaDoCartao(candidata) {
  const primeira = !(estado.armazenamento?.extras || []).length;
  const nome = primeira ? "Cartão de memória" : "Cartão: " + String(candidata.onde || "").split(" › ").pop();
  try {
    const r = await pedir("/api/armazenamento/usar", "POST", { caminho: candidata.caminho, nome });
    $("#listaCandidatasDoCartao").replaceChildren();
    $("#armazenamentoBusca").hidden = true;
    await carregarCatalogo();
    await mostrarArmazenamento();
    recado(`Pasta do cartão na lista: o ARENA agora tem ${r.total} jogo(s) ao todo.`);
  } catch (falha) {
    recado(falha.message, true);
  }
}

async function tirarPastaDoCartao(id) {
  try {
    await pedir("/api/armazenamento/tirar", "POST", { id });
    await carregarCatalogo();
    await mostrarArmazenamento();
    recado("A pasta saiu da lista. Os jogos continuam no cartão, sem nenhuma mudança.");
  } catch (falha) {
    recado(falha.message, true);
  }
}

async function medirVelocidade(qual) {
  const saida = $("#armazenamentoVelocidade");
  const botao = qual === "interno" ? $("#btnMedirInterno") : $("#btnMedirCartao");
  const rotulo = botao.textContent;
  const mbPorSegundo = (n) => (typeof n === "number" ? `${numeroBr(Math.round(n * 10) / 10)} MB/s` : "não deu para medir");
  botao.disabled = true;
  botao.textContent = "Medindo...";
  saida.hidden = false;
  saida.textContent = "Medindo (leva alguns segundos; nada é apagado)...";
  try {
    const cartao = cartaoNoAparelho();
    const r = await pedir("/api/armazenamento/medir", "POST", { volume: qual === "interno" ? "interno" : (cartao ? cartao.id : "") });
    estado.velocidades = Object.assign(estado.velocidades || {}, { [qual]: r });
    const v = estado.velocidades;
    const partes = [];
    if (v.interno) partes.push(`Memória do aparelho: lê ${mbPorSegundo(v.interno.leitura_mb_s)} e grava ${mbPorSegundo(v.interno.gravacao_mb_s)}.`);
    if (v.cartao) partes.push(`Cartão de memória: lê ${mbPorSegundo(v.cartao.leitura_mb_s)}.`);
    saida.textContent = partes.join(" ");
  } catch (falha) {
    saida.textContent = falha.message;
  } finally {
    botao.disabled = false;
    botao.textContent = rotulo;
  }
}

// O celular ligado no cabo, lido pelo computador (ADB, so no computador; ETAPA 1
// do roteiro de 23/10/2026). So quando o aluno toca no botao: procurar liga um
// programa de fora (o adb) por alguns segundos. O servidor devolve o painel
// pronto, em grupos (servidor\adb_aparelho.py); aqui so se desenha.
async function procurarCelularNoCabo(serial = null) {
  const botao = $("#btnCelularProcurar");
  const aviso = $("#celularAviso");
  const painel = $("#celularPainel");
  const escolha = $("#celularEscolha");
  botao.disabled = true;
  botao.textContent = "Procurando...";
  aviso.hidden = false;
  aviso.textContent = "Procurando o celular no cabo e lendo o hardware (leva uns segundos)...";
  try {
    const r = await pedir("/api/celular/procurar", "POST", serial ? { serial } : {});
    const falhas = (r.leitura && r.leitura.falhas) || [];
    const recados = [r.como_baixar, r.erro, r.dica, falhas.length ? `Não deu para ler: ${falhas.join("; ")}.` : ""]
      .filter(Boolean);
    aviso.textContent = recados.join(" ");
    aviso.hidden = recados.length === 0;

    // Varios celulares no cabo: o aluno escolhe qual ler.
    const lista = $("#listaCelularNoCabo");
    escolha.hidden = (r.aparelhos || []).length < 2;
    lista.replaceChildren(...(r.aparelhos || []).map((a) => {
      const opcao = document.createElement("option");
      opcao.value = a.serial;
      opcao.textContent = `${a.modelo || "Celular"} (${a.serial_curto})` + (a.pronto ? "" : ` — ${a.estado}`);
      opcao.selected = a.serial === r.escolhido;
      return opcao;
    }));

    painel.replaceChildren(...(r.painel || []).flatMap((grupo) => {
      const titulo = document.createElement("p");
      titulo.className = "celular-grupo";
      titulo.textContent = grupo.titulo;
      const dl = document.createElement("dl");
      dl.className = "maquina";
      desenharLinhas(dl, grupo.linhas);
      return [titulo, dl];
    }));

    // Os arquivos da bateria que o ARENA tentou ler e o que cada um respondeu.
    const caminhos = r.caminhos || [];
    $("#celularCaminhos").hidden = caminhos.length === 0;
    $("#celularCaminhosResumo").textContent = r.resumo_dos_caminhos || "";
    $("#celularCaminhosLista").replaceChildren(...caminhos.map((c) => {
      const item = document.createElement("li");
      const caminho = document.createElement("code");
      caminho.textContent = c.caminho;
      const resultado = document.createElement("span");
      resultado.textContent = c.resultado;
      if (c.ok) resultado.className = "leu";
      item.append(caminho, resultado);
      return item;
    }));
  } catch (falha) {
    aviso.hidden = false;
    aviso.textContent = falha.message;
  } finally {
    botao.disabled = false;
    botao.textContent = "Procurar celular no cabo";
  }
}

// No Android, a tela fala de "aparelho", e nao de "computador" (achado A7
// da auditoria 4: o aluno lia "o seu computador" no celular). Vale para o
// texto que ja esta na tela e para o que chega depois (recados, cartoes); o
// que fala do computador de proposito leva data-manter-computador.
// Pedido do Rafael (25/10/2026): o mesmo vale para "PC" e "monitor" (que no celular e' a tela), que vinham das
// explicacoes das opcoes do RetroArch (servidor/recursos.json) e dos perfis ("Para PC fraco").
const TROCAS_DO_CELULAR = [
  [/\b([Cc])omputador(es)?\b/g, function (_tudo, letra, plural) {
    return (letra === "C" ? "A" : "a") + "parelho" + (plural ? "s" : "");
  }],
  // Os nomes de console (PC Engine, PC-FX) ficam como estao.
  [/\bPC\b(?![ -]?(?:Engine|FX))/g, "aparelho"],
  // O artigo muda junto: "o monitor" vira "a tela", "do monitor" vira "da tela".
  [/\b([Oo]) monitor\b/g, function (_tudo, letra) { return (letra === "O" ? "A" : "a") + " tela"; }],
  [/\b([Uu])m monitor\b/g, function (_tudo, letra) { return letra + "ma tela"; }],
  [/\b([DdNn])o monitor\b/g, function (_tudo, letra) { return letra + "a tela"; }],
  [/\b([Aa])o monitor\b/g, function (_tudo, letra) { return (letra === "A" ? "À" : "à") + " tela"; }],
  [/\b([Mm])onitor\b/g, function (_tudo, letra) { return (letra === "M" ? "T" : "t") + "ela"; }],
];
const PRECISA_TROCAR = /omputador|\bPC\b|onitor/;

function trocarComputador(texto, tambemPcEMonitor) {
  // A regra do "computador" vale em toda a tela (e' a de sempre); "PC" e "monitor" so nos textos de ajuda das abas
  // (explicam, opcoes), nunca em nome de jogo, de controle ou do aparelho (revisao de 26/10/2026).
  const regras = tambemPcEMonitor ? TROCAS_DO_CELULAR : TROCAS_DO_CELULAR.slice(0, 1);
  return regras.reduce(function (atual, regra) { return atual.replace(regra[0], regra[1]); }, texto);
}

function textoDeAjuda(no) {
  const pai = no.nodeType === Node.ELEMENT_NODE ? no : no.parentElement;
  return !!pai && !!pai.closest(".aba-conteudo, .explica, .opcao") && !pai.closest("#painelAparelho, #listaControlesLigados, .cartao");
}

function falarDeAparelho(raiz) {
  const comeco = raiz || document.body;
  const elemento = comeco && (comeco.nodeType === Node.ELEMENT_NODE ? comeco : comeco.parentElement);
  if (!comeco || (elemento && elemento.closest("[data-manter-computador]"))) return;
  if (comeco.nodeType === Node.TEXT_NODE) {
    const trocado = trocarComputador(comeco.nodeValue, textoDeAjuda(comeco));
    if (trocado !== comeco.nodeValue) comeco.nodeValue = trocado;
    return;
  }
  const andarilho = document.createTreeWalker(comeco, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: function (no) {
      if (no.nodeType === Node.ELEMENT_NODE) {
        if (no.hasAttribute("data-manter-computador") || /^(SCRIPT|STYLE|CODE)$/.test(no.tagName)) {
          return NodeFilter.FILTER_REJECT;
        }
        for (const atributo of ["title", "aria-label", "placeholder"]) {
          const valor = no.getAttribute(atributo);
          if (valor && PRECISA_TROCAR.test(valor)) no.setAttribute(atributo, trocarComputador(valor));
        }
        return NodeFilter.FILTER_SKIP;
      }
      return PRECISA_TROCAR.test(no.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });
  const textos = [];
  while (andarilho.nextNode()) textos.push(andarilho.currentNode);
  for (const no of textos) no.nodeValue = trocarComputador(no.nodeValue, textoDeAjuda(no));
  if (!raiz && !falarDeAparelho.vigia && window.MutationObserver) {
    falarDeAparelho.vigia = new MutationObserver(function (mudancas) {
      for (const mudanca of mudancas) {
        if (mudanca.type === "characterData") falarDeAparelho(mudanca.target);
        for (const no of mudanca.addedNodes || []) falarDeAparelho(no);
      }
    });
    falarDeAparelho.vigia.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
}

// Botoes na tela do Android (servidor\plataforma.py, BOTOES_NA_TELA).
const EXPLICA_BOTOES_NA_TELA = {
  automatico: "O controle desenhado na tela aparece quando você joga pelo toque e some sozinho " +
    "quando um controle de verdade (Bluetooth ou cabo) é ligado. No jogo, MENU abre o menu (nele, " +
    "o direcional anda, o B confirma e o A volta) e SAIR, tocado duas vezes, fecha o jogo.",
  sempre: "O controle da tela fica sempre, mesmo com um controle de verdade ligado (bom para " +
    "dividir: um no toque, outro no controle).",
  nunca: "Sem botões na tela: só com controle de verdade. O menu do jogo abre apertando os dois " +
    "analógicos (L3 + R3) ou o Voltar do aparelho.",
};

function explicarBotoesNaTela() {
  const valor = $("#listaBotoesNaTela").value;
  $("#explicaBotoesNaTela").textContent = EXPLICA_BOTOES_NA_TELA[valor] || EXPLICA_BOTOES_NA_TELA.automatico;
}

// Desempenho que aprende (servidor\desempenho.py): os consoles que ficaram
// no limite e jogam um degrau mais leve.
function mostrarDesempenho(porConsole) {
  const lista = $("#listaDesempenho");
  if (!lista) return;
  const nomes = new Map((estado.plataformas || []).map((p) => [p.id, p.nome]));
  const velocidade = (d) => (d && d.ultima && d.ultima.velocidade_mediana) || 0;
  const itens = Object.entries(porConsole || {}).filter(([, d]) => d && (d.degrau > 0 || velocidade(d) > 0))
    .map(([id, d]) => {
      const item = document.createElement("li");
      const nome = document.createElement("span");
      nome.textContent = nomes.get(id) || id;
      const texto = document.createElement("code");
      const partes = [];
      if (d.degrau > 0) {
        partes.push(d.degrau + (d.degrau === 1 ? " degrau mais leve" : " degraus mais leve") +
          (d.quando ? " (desde " + String(d.quando).slice(0, 10).split("-").reverse().join("/") + ")" : ""));
      }
      // O PS2 do celular diz a velocidade de verdade (% do tempo real) na ultima partida.
      if (velocidade(d) > 0) partes.push("última partida: " + Math.round(velocidade(d)) + "% da velocidade");
      texto.textContent = partes.join("; ");
      item.append(nome, texto);
      return item;
    });
  if (!itens.length) {
    const item = document.createElement("li");
    item.textContent = "Nenhum console ficou no limite até agora.";
    itens.push(item);
  }
  lista.replaceChildren(...itens);
  $("#btnDesempenhoZerar").hidden = !Object.values(porConsole || {}).some((d) => d && d.degrau > 0);
}

function explicarFormatoImagem() {
  const valor = $("#listaFormatoImagem").value;
  $("#explicaFormatoImagem").textContent = EXPLICA_FORMATO_IMAGEM[valor] || EXPLICA_FORMATO_IMAGEM.automatico;
}

function explicarEscalaTela() {
  const valor = $("#listaEscalaTela").value;
  let texto = EXPLICA_ESCALA_TELA[valor] || EXPLICA_ESCALA_TELA.automatico;
  // No celular, os filtros so funcionam no motor Vulkan: o ARENA abre o jogo 2D nele quando o aluno escolhe um filtro
  // (arena.filtro_pede_vulkan_no_android, 13/11/2026). O 3D e o grafico minimo ficam sem filtro.
  if (noCelular() && ["pixel", "nitido", "suave", "anime4k", "sgsr"].includes(valor)) {
    texto += " No celular, vale nos jogos 2D: o ARENA abre o jogo com o motor Vulkan, se o aparelho tiver. " +
      "Nos jogos 3D e no gráfico mínimo, fica sem filtro.";
  }
  $("#explicaEscalaTela").textContent = texto;
}

// Nitidez (12/11/2026, servidor\graficos.py -> filtro_com_nitidez): quanto os filtros que afiam (o RCAS, o FSR e o
// SGSR) firmam as bordas. 50 e' o de sempre.
function explicarNitidez() {
  const valor = Number($("#faixaNitidez").value);
  const como = valor === 50 ? "a de sempre" : valor < 50 ? "mais macia que a de sempre" : "mais firme que a de sempre";
  $("#explicaNitidez").textContent = `Nitidez ${valor} de 100 (${como}). Vale para o FSR, o SGSR e a nitidez ` +
    "das placas fracas; o pixel nítido e o Inteiro não mudam. Firme demais pode deixar o jogo granulado.";
}

function nivelDoGrafico(config) {
  if (!config) return "normal";
  if (config.abaixo_do_original === "leve" || config.abaixo_do_original === "minimo") {
    return config.abaixo_do_original;
  }
  return config.modo_modesto ? "original" : "normal";
}

function explicarNivelGrafico() {
  const valor = $("#listaNivelGrafico").value;
  $("#explicaNivelGrafico").textContent = EXPLICA_NIVEL_GRAFICO[valor] || EXPLICA_NIVEL_GRAFICO.normal;
}

function atualizarExplicaPreset() {
  const valor = $("#listaPresetGrafico").value;
  $("#explicaPresetGrafico").textContent =
    EXPLICA_PRESET_GRAFICO[valor] || EXPLICA_PRESET_GRAFICO.automatico;
}

// --------------------------------------------------------------------------
// Perfil: apelido + foto, permanente
// --------------------------------------------------------------------------

function atualizarFotoPerfil(temFoto) {
  const img = $("#perfilFoto");
  const vazia = $("#perfilFotoVazia");
  const remover = $("#btnRemoverFotoPerfil");
  if (temFoto) {
    img.src = "/api/perfil/foto?t=" + Date.now();
    img.hidden = false;
    vazia.hidden = true;
    remover.hidden = false;
  } else {
    img.hidden = true;
    vazia.hidden = false;
    remover.hidden = true;
  }
  // A mesma foto, pequena, no botao do perfil la no topo.
  const mini = $("#perfilMini");
  mini.hidden = !temFoto;
  if (temFoto) mini.src = img.src;
}

function redimensionarFotoPerfil(arquivo) {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onerror = () => reject(new Error("Não consegui ler o arquivo."));
    leitor.onload = () => {
      const imagem = new Image();
      imagem.onerror = () => reject(new Error("Arquivo não é uma imagem válida."));
      imagem.onload = () => {
        const tamanho = 256;
        const tela = document.createElement("canvas");
        tela.width = tamanho;
        tela.height = tamanho;
        const ctx = tela.getContext("2d");
        const lado = Math.min(imagem.width, imagem.height);
        const origemX = (imagem.width - lado) / 2;
        const origemY = (imagem.height - lado) / 2;
        ctx.drawImage(imagem, origemX, origemY, lado, lado, 0, 0, tamanho, tamanho);
        resolve(tela.toDataURL("image/jpeg", 0.85));
      };
      imagem.src = leitor.result;
    };
    leitor.readAsDataURL(arquivo);
  });
}

function desenharRedePs2(redePs2) {
  const jogos = redePs2.jogos || [];
  const status = $("#statusRedePs2");
  const explicaDriver = $("#explicaDriverPs2");

  if (jogos.length === 0) {
    status.textContent = "Nenhum jogo com rede de verdade confirmado ainda.";
    explicaDriver.hidden = true;
    return;
  }

  const lista = jogos.map((j) => j[0].toUpperCase() + j.slice(1)).join(", ");
  if (redePs2.driver_instalado) {
    status.textContent = `Driver de rede instalado — hospedar e entrar liberados em: ${lista}.`;
  } else {
    status.textContent = `Sem o driver de rede — só dá pra entrar (não hospedar) em: ${lista}.`;
  }
  explicaDriver.hidden = !!redePs2.driver_instalado;
}

// --------------------------------------------------------------------------
// Endereços desta máquina
// --------------------------------------------------------------------------

function desenharEnderecos(lista) {
  const lote = document.createDocumentFragment();

  for (const item of lista) {
    const linha = document.createElement("li");

    const rotulo = document.createElement("span");
    rotulo.textContent = item.rotulo;

    const endereco = document.createElement("code");
    endereco.textContent = item.url;

    linha.append(rotulo, endereco);
    lote.append(linha);
  }

  $("#listaEnderecos").replaceChildren(lote);
}

// --------------------------------------------------------------------------
// Levar o progresso de um ARENA para outro
// --------------------------------------------------------------------------

function desenharPacotes(lista) {
  const lote = document.createDocumentFragment();

  if (lista.length === 0) {
    const vazio = document.createElement("li");
    vazio.className = "explica";
    vazio.textContent = "Nenhum pacote montado ainda.";
    lote.append(vazio);
  }

  for (const pacote of lista) {
    const linha = document.createElement("li");

    const nome = document.createElement("span");
    nome.textContent = `${pacote.quando} · ${formatarMb(pacote.tamanho_mb)}`;

    const trazer = document.createElement("button");
    trazer.type = "button";
    trazer.className = "botao jogo-placar";
    trazer.textContent = "Trazer de volta";
    trazer.addEventListener("click", () => importarPacote(pacote.nome));

    const arquivo = document.createElement("code");
    arquivo.textContent = pacote.nome;

    // Abre a pasta backup com o pacote marcado: é o arquivo que vai no pen
    // drive, no meio das cópias de segurança.
    const mostrar = document.createElement("button");
    mostrar.type = "button";
    mostrar.className = "botao jogo-placar";
    mostrar.textContent = "Mostrar na pasta";
    mostrar.addEventListener("click", () => mostrarPacote(pacote.nome));

    linha.append(nome, arquivo, mostrar, trazer);
    lote.append(linha);
  }

  $("#listaPacotes").replaceChildren(lote);
}

async function mostrarPacote(arquivo) {
  try {
    await pedir("/api/pacote/mostrar", "POST", { arquivo });
    recado("A pasta abriu com o seu pacote marcado: é esse arquivo que você leva no pen drive.");
  } catch (falha) {
    recado(falha.message, true);
  }
}

async function exportarPacote() {
  const botao = $("#btnExportar");
  botao.disabled = true;
  recado("Juntando tudo…");
  try {
    const dados = await pedir("/api/exportar", "POST", {});
    recado(`Pronto: ${dados.itens} arquivos, ${dados.tamanho_mb} MB. ` +
           `Está em backup\\${dados.arquivo}. Para achar o arquivo, clique em Mostrar na pasta.`);
    const estadoNovo = await pedir("/api/estado");
    desenharPacotes(estadoNovo.pacotes || []);
  } catch (falha) {
    recado(falha.message, true);
  } finally {
    botao.disabled = false;
  }
}

async function importarPacote(arquivo) {
  try {
    const dados = await pedir("/api/importar", "POST", { arquivo });
    recado(dados.trazidos === 0
      ? "Você já tinha tudo o que estava nesse pacote."
      : `${dados.trazidos} arquivos trazidos. ${dados.ja_existiam} já existiam e foram mantidos.`);
  } catch (falha) {
    recado(falha.message, true);
  }
}

// --------------------------------------------------------------------------
// Controles
// --------------------------------------------------------------------------

function desenharControles(lista) {
  const lote = document.createDocumentFragment();

  for (const [nome, tipo, nota] of lista) {
    const item = document.createElement("li");
    item.className = "controle";

    const titulo = document.createElement("span");
    titulo.className = "controle-nome";
    titulo.textContent = nome;

    const detalhe = document.createElement("span");
    detalhe.className = "controle-nota";
    detalhe.textContent = nota;

    item.append(titulo, detalhe);

    if (tipo !== "-") {
      const selo = document.createElement("span");
      selo.className = "controle-tipo";
      selo.textContent = tipo;
      item.append(selo);
    }
    lote.append(item);
  }

  $("#listaControles").replaceChildren(lote);
}

// --------------------------------------------------------------------------
// Mapear teclas e botões
// --------------------------------------------------------------------------

// O RetroArch tem nomes próprios para as teclas. Esta tabela traduz o que
// o navegador informa (event.code) para o nome que ele entende.
const TECLA_RETROARCH = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  Enter: "enter", NumpadEnter: "kp_enter", Space: "space", Tab: "tab",
  Backspace: "backspace", Escape: "escape",
  ShiftLeft: "shift", ShiftRight: "rshift",
  ControlLeft: "ctrl", ControlRight: "rctrl",
  AltLeft: "alt", AltRight: "ralt",
  Insert: "insert", Delete: "del", Home: "home", End: "end",
  PageUp: "pageup", PageDown: "pagedown",
  Comma: "comma", Period: "period", Semicolon: "semicolon",
  Quote: "quote", Slash: "slash", Backslash: "backslash",
  Minus: "minus", Equal: "equals",
  BracketLeft: "leftbracket", BracketRight: "rightbracket",
  Backquote: "backquote",
};

function traduzirTecla(evento) {
  const codigo = evento.code || "";
  if (TECLA_RETROARCH[codigo]) return TECLA_RETROARCH[codigo];
  if (/^Key[A-Z]$/.test(codigo)) return codigo.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(codigo)) return codigo.slice(5);
  if (/^F([1-9]|1[0-2])$/.test(codigo)) return codigo.toLowerCase();
  if (/^Numpad[0-9]$/.test(codigo)) return "keypad" + codigo.slice(6);
  return null;
}

function aplicarPerfil(perfil) {
  // Chave que aquele controle ou aquele console nao tem fica apagada e
  // nao clica. Mostrar um interruptor que nao faz nada e pior que
  // esconder.
  const chaves = [
    ["chaveDirecional", perfil.direcional, perfil.direcional_possivel],
    ["chaveAnalogicoEsq", perfil.analogico_esquerdo,
     perfil.analogicos_possiveis >= 1],
    ["chaveAnalogicoDir", perfil.analogico_direito,
     perfil.analogicos_possiveis >= 2],
    ["chaveVibracao", perfil.vibracao, perfil.vibracao_possivel],
  ];

  for (const [id, ligado, possivel] of chaves) {
    const botao = $("#" + id);
    botao.setAttribute("aria-pressed", ligado ? "true" : "false");
    botao.closest(".opcao").classList.toggle("opcao--indisponivel", !possivel);
  }

  const temExtra = perfil.aceita_mouse || perfil.aceita_teclado;
  $("#campoExtra").hidden = !temExtra;
  if (temExtra) {
    $("#listaExtra").value = perfil.dispositivo_extra || "";
    $("#notaExtra").textContent = perfil.aceita_teclado
      ? "Este console aceitava mouse e teclado de verdade."
      : "Este console aceitava mouse de verdade.";
  }

  $("#notaTipo").textContent = perfil.nota_controle ||
    `${perfil.tipo}: ${perfil.analogicos_possiveis} analógico(s) neste console` +
    (perfil.paletas ? `, ${perfil.paletas} paletas` : "");
  $("#notaConsole").textContent = perfil.nota_console ||
    (perfil.vibracao_possivel ? "Este console tinha vibração."
                              : "Este console não tinha vibração.");
}

function montarAbaControles() {
  estado.controlesMontados = true;
  prepararBotoes(estado.consolesBotoes || []);
  prepararMapa(estado.consolesBotoes || []);
  atualizarControleRemoto();
}

// O celular como controle (servidor\controle_remoto.py): a chave liga e desliga; ligado, mostra o endereco, o codigo e
// quem esta conectado, e se atualiza de 3 em 3 segundos enquanto a aba esta aberta.
let esperaDoControleRemoto = null;

function desenharControleRemoto(dados) {
  const ligado = !!dados.ligado;
  $("#chaveControleRemoto").setAttribute("aria-pressed", ligado ? "true" : "false");
  for (const caixa of document.querySelectorAll("#controleRemotoJogadores input[data-jogador]")) {
    caixa.checked = (dados.jogadores_liberados || []).includes(Number(caixa.dataset.jogador));
  }
  $("#controleRemotoDados").hidden = !ligado;
  if (!ligado) return;
  $("#controleRemotoCodigo").textContent = dados.codigo || "----";
  const enderecos = document.createDocumentFragment();
  for (const endereco of dados.enderecos || []) {
    const item = document.createElement("li");
    item.className = "controle";
    const nome = document.createElement("span");
    nome.className = "controle-nome";
    nome.textContent = endereco;
    item.append(nome);
    enderecos.append(item);
  }
  if (!(dados.enderecos || []).length) {
    const item = document.createElement("li");
    item.className = "controle";
    item.textContent = "Não achei o endereço deste computador na rede. Conecte o computador ao Wi-Fi.";
    enderecos.append(item);
  }
  $("#controleRemotoEnderecos").replaceChildren(enderecos);
  const conectados = document.createDocumentFragment();
  for (const c of dados.conectados || []) {
    const item = document.createElement("li");
    item.className = "controle";
    const nome = document.createElement("span");
    nome.className = "controle-nome";
    nome.textContent = `Jogador ${c.jogador}${c.apelido ? ` — ${c.apelido}` : ""}`;
    const nota = document.createElement("span");
    nota.className = "controle-nota";
    nota.textContent = `celular ${c.ip}${c.pelo_cabo ? " (pelo cabo USB)" : ""}, conectado há ${c.ha_s} s` +
      (typeof c.rtt_ms === "number" ? ` · resposta em ${numeroBr(c.rtt_ms)} ms` : "");
    item.append(nome, nota);
    conectados.append(item);
  }
  if (!(dados.conectados || []).length) {
    const item = document.createElement("li");
    item.className = "controle";
    item.textContent = "Nenhum celular conectado ainda.";
    conectados.append(item);
  }
  $("#controleRemotoConectados").replaceChildren(conectados);
  // Quem erra o codigo demais faz o codigo mudar sozinho (servidor\controle_remoto.py): o professor fica sabendo.
  const trocas = Number(dados.trocas_do_codigo) || 0;
  const troca = $("#controleRemotoTroca");
  troca.hidden = !trocas;
  if (trocas) {
    troca.textContent = `Atenção: o código já mudou ${trocas} ${trocas === 1 ? "vez" : "vezes"} sozinho, porque erraram o ` +
      "código muitas vezes. Se não foi engano de quem está na sala, vale ver quem está tentando. O código novo já aparece acima.";
  }
}

async function atualizarControleRemoto() {
  clearTimeout(esperaDoControleRemoto);
  esperaDoControleRemoto = null;
  try {
    const dados = await pedir("/api/controle-remoto");
    desenharControleRemoto(dados);
    // enquanto ligado e com a aba a vista, olha de novo daqui a pouco (ha quem conecte ou saia)
    if (dados.ligado && !$("#gavetaAjustes").hidden && !$("#blocoControleRemoto").closest(".aba-conteudo").hidden) {
      esperaDoControleRemoto = setTimeout(atualizarControleRemoto, 3000);
    }
  } catch (falha) {
    // sem a rota (versao antiga do servidor) ou no Android: o bloco fica como esta. Uma falha passageira (servidor
    // ocupado) tenta de novo com a aba a vista, senao o codigo e a lista de celulares paravam (auditoria 6, FRT6-03).
    if (falha && falha.status !== 404 && !$("#gavetaAjustes").hidden
        && !$("#blocoControleRemoto").closest(".aba-conteudo").hidden) {
      esperaDoControleRemoto = setTimeout(atualizarControleRemoto, 6000);
    }
  }
}

function prepararMapa(consoles) {
  const lista = $("#mapaConsole");
  const lote = document.createDocumentFragment();

  for (const c of consoles) {
    const item = document.createElement("option");
    item.value = c.id;
    item.textContent = c.nome;
    if (c.id === "ps2") item.selected = true;
    lote.append(item);
  }
  lista.replaceChildren(lote);

  // Lista de controles que o aluno pode ter; o mapa e' desenhado UMA vez,
  // depois dela (antes era desenhado duas: aqui e no fim desta funcao).
  pedir("/api/perfis-controle?tipo=xbox360&console=ps1").then((perfil) => {
    const tipos = document.createDocumentFragment();
    for (const t of perfil.tipos) {
      const item = document.createElement("option");
      item.value = t.id;
      item.textContent = t.nome;
      if (t.id === perfil.tipo_escolhido) item.selected = true;
      tipos.append(item);
    }
    $("#mapaTipo").replaceChildren(tipos);
  }).catch(() => {}).then(() => desenharMapa());

  // Os botoes abaixo ganham o clique uma vez so: esta funcao roda de novo
  // quando a tela recarrega o estado (amigo novo, comecar do zero), e cada
  // volta somava mais um ouvinte -- cada clique virava varios pedidos.
  if (estado.mapaLigado) return;
  estado.mapaLigado = true;

  lista.onchange = () => desenharMapa();
  $("#mapaJogador").onchange = () => desenharMapa();
  $("#mapaTipo").onchange = async () => {
    await pedir("/api/perfil-controle", "POST",
      { tipo_controle: $("#mapaTipo").value });
    desenharMapa();
  };

  for (const [id, chave] of [["direcional", "chaveDirecional"],
                             ["analogico_esq", "chaveAnalogicoEsq"],
                             ["analogico_dir", "chaveAnalogicoDir"],
                             ["vibracao", "chaveVibracao"]]) {
    $("#" + chave).addEventListener("click", async (evento) => {
      const botao = evento.currentTarget;
      const novo = botao.getAttribute("aria-pressed") !== "true";
      try {
        await pedir("/api/perfil-controle", "POST",
          { console: $("#mapaConsole").value, [id]: novo });
        await desenharMapa();
      } catch (falha) {
        recado(falha.message, true);
      }
    });
  }

  $("#listaExtra").addEventListener("change", async (evento) => {
    try {
      await pedir("/api/perfil-controle", "POST",
        { console: $("#mapaConsole").value, extra: evento.target.value });
      recado(evento.target.value
        ? `Jogador 2 vai usar o ${evento.target.value} do computador.`
        : "Jogador 2 volta ao controle.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });
}

async function desenharMapa() {
  const consoleId = $("#mapaConsole").value;
  const jogador = $("#mapaJogador").value;

  try {
    const tipo = $("#mapaTipo").value || "xbox360";
    const [mapa, nomes, perfil] = await Promise.all([
      pedir("/api/mapeamento"),
      pedir("/api/botoes?console=" + encodeURIComponent(consoleId)),
      pedir("/api/perfis-controle?tipo=" + encodeURIComponent(tipo) +
            "&console=" + encodeURIComponent(consoleId)),
    ]);
    estado.mapa = mapa;
    estado.perfil = perfil;
    aplicarPerfil(perfil);

    // Nome do console para cada botão do RetroArch: "Botao B" -> "X"
    const traducao = {};
    for (const b of nomes.botoes) {
      const chave = b.retroarch.replace("Botao ", "").replace("Direcional ", "")
        .toLowerCase();
      traducao[chave] = b.console;
    }

    const atribuidos = mapa.mapeamento[jogador] || {};
    const lote = document.createDocumentFragment();

    const permitidos = new Set(perfil.linhas.map((l) => l.botao));

    for (const botao of mapa.botoes) {
      if (!permitidos.has(botao)) continue;
      const linha = document.createElement("li");
      linha.className = "mapa-linha";

      const noControle = (perfil.linhas.find((l) => l.botao === botao) || {})
        .no_controle;

      const nome = document.createElement("span");
      nome.className = "mapa-nome";
      nome.textContent = traducao[botao] || botao.toUpperCase();

      const tecnico = document.createElement("span");
      tecnico.className = "mapa-tecnico";
      tecnico.textContent = noControle
        ? `no seu controle: ${noControle}`
        : "no RetroArch: " + botao;

      const valor = document.createElement("span");
      const atual = atribuidos[botao];
      valor.className = "mapa-valor" + (atual ? "" : " mapa-valor--vazio");
      valor.textContent = atual
        ? (atual.tipo === "teclado" ? `tecla ${atual.valor}`
           : atual.tipo === "botao" ? `botão ${atual.valor}`
           : atual.tipo === "hat" ? `direcional ${atual.valor}`
           : `eixo ${atual.valor}`)
        : "o RetroArch decide";

      const definir = document.createElement("button");
      definir.type = "button";
      definir.className = "botao mapa-definir";
      definir.textContent = atual ? "Trocar" : "Definir";
      definir.addEventListener("click", () =>
        capturar(linha, valor, definir, jogador, botao));

      linha.append(nome, valor, definir, tecnico);
      lote.append(linha);
    }

    $("#listaMapa").replaceChildren(lote);
    $("#mapaResumo").textContent = Object.entries(mapa.resumo || {})
      .map(([numero, quantos]) => `Jogador ${numero}: ${quantos}`)
      .join(" · ") + " botões definidos.";

    // Controles conhecidos (Xbox, PlayStation, etc.) já têm mapeamento
    // automático — o assistente só aparece para controles genéricos.
    const ehGenerico = tipo.startsWith("generico");
    $("#btnMapaWizard").hidden = !ehGenerico;
    $("#mapaWatacao").hidden = !ehGenerico;
  } catch (falha) {
    recado(falha.message, true);
  }
}

  $("#btnMapaWizard").addEventListener("click", () => {
    iniciarWizard();
  });

// ---------------------------------------------------------------------------
// Assistente de configuração para controles genéricos
// Pressione cada botão quando pedido — o ARENA detecta qual foi e grava.
// ---------------------------------------------------------------------------

const PASSOS_WIZARD = [
  { botao: "b", texto: "Qual é o botão A (ou X no PlayStation)? Pressione agora." },
  { botao: "a", texto: "Qual é o botão B (ou Circulo no PlayStation)? Pressione agora." },
  { botao: "y", texto: "Qual é o botão Y (ou Quadrado no PlayStation)? Pressione agora." },
  { botao: "x", texto: "Qual é o botão X (ou Triângulo no PlayStation)? Pressione agora." },
  { botao: "l", texto: "Qual é o botão esquerdo (LB ou L1)? Pressione agora." },
  { botao: "r", texto: "Qual é o botão direito (RB ou R1)? Pressione agora." },
  { botao: "l2", texto: "Qual é o gatilho esquerdo (LT ou L2)? Pressione agora." },
  { botao: "r2", texto: "Qual é o gatilho direito (RT ou R2)? Pressione agora." },
  { botao: "start", texto: "Qual é o botão Start? Pressione agora." },
  { botao: "select", texto: "Qual é o botão Select? Pressione agora." },
  { botao: "l3", texto: "Pressione o analógico esquerdo (o stick esquerdo). Pressione agora." },
  { botao: "r3", texto: "Pressione o analógico direito (o stick direito). Pressione agora." },
];

let wizardEstado = null;
let wizardCancela = null;

function iniciarWizard() {
  if (wizardEstado) return;
  const tipoSelecionado = $("#mapaTipo").value;
  if (!tipoSelecionado) return;

  wizardEstado = {
    passo: 0,
    jogador: $("#mapaJogador").value,
    tipo: tipoSelecionado,
  };

  $("#wizardGenerico").hidden = false;
  $("#btnMapaWizard").hidden = true;
  $("#btnMapaAuto").hidden = true;
  $("#listaMapa").hidden = true;
  $("#mapaResumo").hidden = true;
  $("#mapaWatacao").hidden = true;

  $("#wizardTitulo").textContent =
    "Configurando " + $("#mapaTipo").selectedOptions[0].textContent;
  wizardPasso(0);
}

function wizardPasso(indice) {
  if (!wizardEstado) return;
  const passo = PASSOS_WIZARD[indice];
  if (!passo) {
    wizardFinalizar();
    return;
  }

  $("#wizardDescricao").textContent = passo.texto;
  $("#wizardAndamento").textContent =
    `Passo ${indice + 1} de ${PASSOS_WIZARD.length}`;
  $("#wizardAguardar").textContent = "Pressione o botão agora";
  $("#wizardAguardar").disabled = false;
  $("#wizardAguardar").onclick = wizardAguardar;
  $("#wizardPular").onclick = wizardPular;
  $("#wizardObservacao").hidden = true;
}

function wizardAguardar() {
  if (!wizardEstado) return;
  $("#wizardAguardar").disabled = true;
  $("#wizardAguardar").textContent = "Aguardando…";
  $("#wizardDescricao").textContent =
    "Pressione o botão do controle agora. Clique em Cancelar para voltar.";

  if (wizardCancela) wizardCancela();
  wizardCancela = null;

  let vivo = true;
  let quadro = null;

  const encerrar = () => {
    if (!vivo) return;
    vivo = false;
    if (quadro) cancelAnimationFrame(quadro);
    document.removeEventListener("keydown", noTecladoWizard, true);
  };

  const DIRECIONAL_DO_NAVEGADOR = { 12: "up", 13: "down", 14: "left", 15: "right" };

  function noTecladoWizard(evento) {
    if (evento.key === "Escape") {
      encerrar();
      wizardCancelar();
      return;
    }
    const tecla = traduzirTecla(evento);
    if (tecla) {
      encerrar();
      gravaWizard("teclado", tecla);
    } else {
      recado("Essa tecla o RetroArch não reconhece. Escolha outra tecla.", true);
    }
  }

  function olharControleWizard() {
    if (!vivo) return;
    const conectados = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of conectados) {
      if (!pad) continue;
      for (let i = 0; i < pad.buttons.length; i++) {
        if (!pad.buttons[i].pressed) continue;
        if (DIRECIONAL_DO_NAVEGADOR[i]) {
          encerrar();
          gravaWizard("hat", DIRECIONAL_DO_NAVEGADOR[i]);
        } else {
          encerrar();
          gravaWizard("botao", String(i));
        }
        return;
      }
    }
    quadro = requestAnimationFrame(olharControleWizard);
  }

  document.addEventListener("keydown", noTecladoWizard, true);
  quadro = requestAnimationFrame(olharControleWizard);
  wizardCancela = encerrar;
  estado.ouvindo = encerrar;
}

async function gravaWizard(tipo, valor) {
  const passo = PASSOS_WIZARD[wizardEstado.passo];
  if (!passo) return;

  wizardCancela = null;
  estado.ouvindo = null;

  try {
    await pedir("/api/mapeamento/definir", "POST", {
      jogador: wizardEstado.jogador,
      botao: passo.botao,
      tipo: tipo,
      valor: valor,
    });
    wizardEstado.passo++;
    wizardPasso(wizardEstado.passo);
    recado("Registrado! Próximo passo.");
  } catch (falha) {
    recado(falha.message || "Erro ao gravar.", true);
    wizardCancelar();
  }
}

function wizardPular() {
  if (!wizardEstado) return;
  wizardEstado.passo++;
  wizardPasso(wizardEstado.passo);
  recado("Pulado. Você pode mapear depois manualmente.");
}

function wizardCancelar() {
  if (wizardCancela) wizardCancela();
  wizardCancela = null;
  estado.ouvindo = null;
  wizardEstado = null;
  $("#wizardGenerico").hidden = true;
  $("#btnMapaWizard").hidden = false;
  $("#btnMapaAuto").hidden = false;
  $("#listaMapa").hidden = false;
  $("#mapaResumo").hidden = false;
  $("#mapaWatacao").hidden = false;
  desenharMapa();
  recado("Configuração cancelada. Os botões já mapeados foram gravados.");
}

function wizardFinalizar() {
  wizardCancela = null;
  estado.ouvindo = null;
  wizardEstado = null;
  $("#wizardGenerico").hidden = true;
  $("#btnMapaWizard").hidden = false;
  $("#btnMapaAuto").hidden = false;
  $("#listaMapa").hidden = false;
  $("#mapaResumo").hidden = false;
  $("#mapaWatacao").hidden = false;
  desenharMapa();
  recado("Controle genérico configurado! Teste no jogo e ajuste só o que sair trocado.");
}

// Fica ouvindo teclado e controle ao mesmo tempo, até vir alguma coisa.

function capturar(linha, valor, botaoDefinir, jogador, botao) {
  if (estado.ouvindo) estado.ouvindo();

  linha.classList.add("mapa-linha--ouvindo");
  valor.textContent = "aperte agora…";
  botaoDefinir.textContent = "Cancelar";

  let vivo = true;
  let quadro = null;

  const encerrar = () => {
    if (!vivo) return;
    vivo = false;
    estado.ouvindo = null;
    if (quadro) cancelAnimationFrame(quadro);
    document.removeEventListener("keydown", noTeclado, true);
    linha.classList.remove("mapa-linha--ouvindo");
  };

  const gravar = async (tipo, bruto) => {
    encerrar();
    try {
      await pedir("/api/mapeamento/definir", "POST",
        { jogador, botao, tipo, valor: bruto });
      await desenharMapa();
      recado("Pronto. Vale no próximo jogo que você abrir.");
    } catch (falha) {
      recado(falha.message, true);
      await desenharMapa();
    }
  };

  function noTeclado(evento) {
    evento.preventDefault();
    evento.stopPropagation();
    if (evento.key === "Escape") { encerrar(); desenharMapa(); return; }
    const tecla = traduzirTecla(evento);
    if (!tecla) { recado("Essa tecla o RetroArch não reconhece. Escolha outra tecla.", true); return; }
    gravar("teclado", tecla);
  }

  // O navegador numera o direcional como botões 12 a 15. O RetroArch não
  // usa essa numeração: para ele o direcional é um "chapéu" (h0up...).
  // Escrever 12 ali deixaria o direcional mudo — foi o bug que o Xbox
  // 360 mostrou.
  const DIRECIONAL_DO_NAVEGADOR = { 12: "up", 13: "down", 14: "left", 15: "right" };

  // Controle XInput (Xbox, GameSir...): o número do navegador NÃO é o do
  // RetroArch. Sem esta tradução, o Start (9 no navegador) virava o R3 (9
  // no XInput do RetroArch) — achado com os GameSir do Rafael (25/09/2026).
  // Os gatilhos no RetroArch são eixos, não botões.
  const XINPUT_DO_NAVEGADOR = {
    0: ["botao", "0"], 1: ["botao", "1"], 2: ["botao", "2"], 3: ["botao", "3"],
    4: ["botao", "4"], 5: ["botao", "5"], 6: ["eixo", "+4"], 7: ["eixo", "+5"],
    8: ["botao", "7"], 9: ["botao", "6"], 10: ["botao", "8"], 11: ["botao", "9"],
    16: ["botao", "10"],
  };
  // No Linux (udev ou sdl2), o mesmo controle Xbox tem outra numeração: a
  // ordem dos botões no próprio Linux (A, B, X, Y, LB, RB, Back, Start,
  // Xbox, L3, R3), e os gatilhos são os eixos 2 e 5. É a mesma do perfil
  // pronto do RetroArch para ele (retroarch/autoconfig/udev).
  const UDEV_DO_NAVEGADOR = {
    0: ["botao", "0"], 1: ["botao", "1"], 2: ["botao", "2"], 3: ["botao", "3"],
    4: ["botao", "4"], 5: ["botao", "5"], 6: ["eixo", "+2"], 7: ["eixo", "+5"],
    8: ["botao", "6"], 9: ["botao", "7"], 10: ["botao", "9"], 11: ["botao", "10"],
    16: ["botao", "8"],
  };
  const XBOX_DO_NAVEGADOR = estado.sistemaDoComputador === "windows" ? XINPUT_DO_NAVEGADOR : UDEV_DO_NAVEGADOR;
  // No Android, o RetroArch numera cada botao pelo codigo de tecla do
  // proprio Android (o mesmo de todos os perfis de controle de la,
  // retroarch/autoconfig/android: o botao de baixo e' o 96), e os gatilhos
  // sao botoes tambem. Vale para qualquer controle que o navegador reconhece.
  const ANDROID_DO_NAVEGADOR = {
    0: ["botao", "96"], 1: ["botao", "97"], 2: ["botao", "99"], 3: ["botao", "100"],
    4: ["botao", "102"], 5: ["botao", "103"], 6: ["botao", "104"], 7: ["botao", "105"],
    8: ["botao", "109"], 9: ["botao", "108"], 10: ["botao", "106"], 11: ["botao", "107"],
    16: ["botao", "110"],
  };

  // Controle: o navegador só entrega o estado, então a gente olha a cada
  // quadro até algum botão estar apertado.
  function olharControle() {
    if (!vivo) return;
    const conectados = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of conectados) {
      if (!pad) continue;
      const padrao = pad.mapping === "standard";
      // O Chrome atual chama os controles XInput de "Xbox One Game
      // Controller (STANDARD GAMEPAD)", sem a palavra "XInput" (visto com
      // os GameSir, 25/09/2026). Outros navegadores ainda dizem "XInput".
      // No Linux, o do Xbox 360 se chama "Microsoft X-Box 360 pad".
      const xinput = /xinput|x-?box/i.test(pad.id);
      for (let i = 0; i < pad.buttons.length; i++) {
        if (!pad.buttons[i].pressed) continue;
        if (padrao && DIRECIONAL_DO_NAVEGADOR[i]) {
          gravar("hat", DIRECIONAL_DO_NAVEGADOR[i]);
        } else if (padrao && estado.sistemaDoComputador === "android") {
          const traduzido = ANDROID_DO_NAVEGADOR[i];
          if (!traduzido) {
            encerrar();
            desenharMapa();
            recado("Esse botão o RetroArch não lê neste controle. Clique em Definir e aperte outro.", true);
            return;
          }
          gravar(traduzido[0], traduzido[1]);
        } else if (xinput) {
          const traduzido = XBOX_DO_NAVEGADOR[i];
          if (!traduzido) {
            encerrar();
            desenharMapa();
            recado("Esse botão o RetroArch não lê neste controle. Clique em Definir e aperte outro.", true);
            return;
          }
          gravar(traduzido[0], traduzido[1]);
        } else if (padrao) {
          // PlayStation, Switch e outros que o navegador reconhece: o número
          // de verdade ele não mostra, e o RetroArch já tem o perfil pronto.
          encerrar();
          desenharMapa();
          recado("Esse controle já é reconhecido sozinho pelo RetroArch — " +
                 "não precisa definir. Se algum botão sair trocado, use " +
                 "Voltar ao reconhecimento automático.");
        } else {
          // Genérico sem padrão: o número cru é o mesmo do DirectInput.
          gravar("botao", String(i));
        }
        return;
      }
    }
    quadro = requestAnimationFrame(olharControle);
  }

  document.addEventListener("keydown", noTeclado, true);
  quadro = requestAnimationFrame(olharControle);
  estado.ouvindo = encerrar;

  botaoDefinir.onclick = () => { encerrar(); desenharMapa(); };
}

// --------------------------------------------------------------------------
// A pasta do ARENA no aparelho (Android, item 14)
// --------------------------------------------------------------------------
// A de agora, as que o aparelho tem e as permissoes (servidor/ponte_android.py).
// Trocar de pasta abre o servidor de novo; a tela volta sozinha.

// No celular, o PS2 e' o nucleo ARMSX2 do proprio ARENA e os motores sao outros (nao ha DirectX): o seletor ganha
// os do aparelho. A mesma chave da configuracao (motor_ps2) vale nos dois.
function motorDoPs2NoCelular() {
  const lista = $("#listaMotorPs2");
  if (!lista) return;
  const opcoes = [
    ["automatico", "Automático (o ARENA escolhe pelo aparelho)"],
    ["opengl", "OpenGL (o mais compatível)"],
    ["vulkan", "Vulkan (mais rápido em aparelho que o suporta bem)"],
  ];
  lista.replaceChildren(...opcoes.map(([valor, texto]) => {
    const opcao = document.createElement("option");
    opcao.value = valor;
    opcao.textContent = texto;
    return opcao;
  }));
  const atual = (estado.config && estado.config.motor_ps2) || "automatico";
  lista.value = opcoes.some(([valor]) => valor === atual) ? atual : "automatico";
  const ajuda = lista.closest(".opcao")?.querySelector(".opcao-ajuda");
  if (ajuda) {
    ajuda.textContent = "Deixe no automático: o ARENA escolhe pelo seu aparelho. Se o PS2 piscar, distorcer " +
      "ou fechar, escolha OpenGL. O Vulkan divide o vídeo em duas threads e costuma render mais nos aparelhos novos.";
  }
}

function mostrarAndroid(android) {
  const bloco = $("#blocoAndroid");
  if (!bloco) return;
  bloco.hidden = false;
  motorDoPs2NoCelular();
  $("#estadoAndroidPasta").textContent = android.pasta
    ? "Usando a pasta " + android.pasta + (android.so_leitura
      ? ". O Android só deixa ler nela: os jogos e as BIOS vêm de lá; os saves ficam no aparelho."
      : ".")
    : "Usando a pasta do próprio app (com os jogos livres que vêm junto). Se houver uma pasta do ARENA no " +
      "aparelho, escolha abaixo.";
  $("#btnAndroidPermissao").hidden = !!android.permissao;
  $("#btnAndroidTodos").hidden = !android.so_leitura;
  $("#btnAndroidPastaDoApp").hidden = !android.pasta;
  $("#btnAndroidProcurar").onclick = procurarPastasAndroid;
  $("#btnAndroidPastaDoApp").onclick = () => usarPastaAndroid("");
  $("#btnAndroidPermissao").onclick = () => pedirPermissaoAndroid(false);
  $("#btnAndroidTodos").onclick = () => pedirPermissaoAndroid(true);
  procurarPastasAndroid();
}

async function procurarPastasAndroid() {
  const lista = $("#listaAndroidPastas");
  try {
    const dados = await pedir("/api/android/pastas");
    lista.replaceChildren(...dados.pastas.map((pasta) => {
      const item = document.createElement("li");
      const nome = document.createElement("span");
      nome.textContent = pasta.nome + " (" + pasta.onde + ")";
      const lugar = document.createElement("code");
      lugar.textContent = pasta.caminho;
      item.append(nome, lugar);
      if (pasta.caminho !== dados.atual) {
        const botao = document.createElement("button");
        botao.className = "botao";
        botao.type = "button";
        botao.textContent = "Usar esta";
        botao.onclick = () => usarPastaAndroid(pasta.caminho);
        item.append(botao);
      }
      return item;
    }));
    if (!dados.pastas.length) {
      const item = document.createElement("li");
      item.textContent = "Nenhuma pasta do ARENA neste aparelho por enquanto.";
      lista.append(item);
    }
  } catch (falha) {
    recado(falha.message, true);
  }
}

async function usarPastaAndroid(caminho) {
  try {
    await pedir("/api/android/pasta", "POST", { caminho });
    recado("Abrindo o ARENA com a pasta nova...");
    perderContato();          // o servidor abre de novo; a tela volta sozinha
  } catch (falha) {
    recado(falha.message, true);
  }
}

async function pedirPermissaoAndroid(todosOsArquivos) {
  try {
    await pedir("/api/android/permissao", "POST", { todos_os_arquivos: todosOsArquivos });
  } catch (falha) {
    recado(falha.message, true);
  }
}

// O botao voltar do Android (ArenaActivity.onBackPressed): fecha o que estiver
// aberto, como o Esc; sem nada aberto, o ARENA vai para tras. No modo de
// reserva, quem responde e' o do launcher/navegador/android.js.
if (!window.ARENA_ANDROID_VOLTAR) {
  window.ARENA_ANDROID_VOLTAR = () => {
    const aberto = [...document.querySelectorAll(".gaveta, .modal")].some((painel) => !painel.hidden) ||
      document.body.dataset.soFundo === "true" || detalhesAbertos();
    if (!aberto) return "nao";
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    return "sim";
  };
}

// Pen drive ou cartao que entra ou sai com o ARENA aberto (21º guia, 14/11/2026; ArenaServico.ouvirOsCartoes).
// O Android manda varios avisos seguidos (o EJECT e depois o UNMOUNTED): espera eles acabarem e le as pastas uma vez.
let esperaDaMidia = 0;
window.ARENA_ANDROID_MIDIA = (comoFicou) => {
  clearTimeout(esperaDaMidia);
  esperaDaMidia = setTimeout(async () => {
    recado(comoFicou === "entrou" ? "Um pen drive ou cartão entrou: lendo as pastas de jogos de novo..."
      : "O pen drive ou cartão saiu: os jogos dele saem da lista.");
    try {
      await pedir("/api/indexar", "POST");
      await carregarCatalogo();
      if (estado.sistemaDoComputador === "android") mostrarArmazenamento();
      recado(`Lista atualizada: ${estado.jogos.length} jogo(s).`);
    } catch (falha) {
      recado(falha.message, true);
    }
  }, 1500);
};

// Modo TV Box (14/11/2026): o ARENA como tela inicial. O estado vem do proprio Android (o apelido ligado ou nao),
// nao da configuracao: se alguem desfez pelo adb, a chave mostra o que vale de verdade.
async function mostrarTelaInicial() {
  try {
    const resposta = await pedir("/api/android/tela-inicial", "POST", {});
    $("#chaveTelaInicial").setAttribute("aria-pressed", resposta.ligado ? "true" : "false");
  } catch (_falha) {
    // app antigo ou sem resposta: a chave fica como esta
  }
}

// No Linux, as opções do tipo de controle são as de lá (o recursos.json diz
// quais, em "no_linux"): o udev lê todos os controles; o sdl2 é a reserva.
// No Windows, ficam as do index.html (xinput e dinput).
const NOME_DO_TIPO_DE_CONTROLE = {
  udev: "udev — todos: Xbox, PS4, PS5, Switch Pro, genéricos",
  sdl2: "sdl2 — se algum controle não aparecer no udev",
};

function prepararTipoDeControle(recursos) {
  const lista = $("#listaDriverControleTopo");
  if (!lista || estado.sistemaDoComputador === "windows" || estado.sistemaDoComputador === "android" ||
      lista.dataset.sistema === "linux") return;
  const recurso = recursos.find((r) => r.chave === "input_joypad_driver");
  const opcoes = (recurso && recurso.opcoes) || ["udev", "sdl2"];
  lista.replaceChildren(...opcoes.map((valor) => {
    const opcao = document.createElement("option");
    opcao.value = valor;
    opcao.textContent = NOME_DO_TIPO_DE_CONTROLE[valor] || valor;
    return opcao;
  }));
  lista.dataset.sistema = "linux";
  const ajuda = lista.parentElement && lista.parentElement.querySelector(".opcao-ajuda");
  if (ajuda) {
    ajuda.textContent = "No Linux, o udev lê todos os controles do mesmo jeito (no Windows são " +
      "dois, o xinput e o dinput). Deixe em udev; use o sdl2 só se algum controle não aparecer.";
  }
}

// --------------------------------------------------------------------------
// Que botão é qual, em cada console
// --------------------------------------------------------------------------

function prepararBotoes(consoles) {
  const lista = $("#listaConsoleBotoes");
  const lote = document.createDocumentFragment();

  for (const c of consoles) {
    const item = document.createElement("option");
    item.value = c.id;
    item.textContent = c.nome;
    if (c.id === "ps2") item.selected = true;
    lote.append(item);
  }
  lista.replaceChildren(lote);

  lista.onchange = () => desenharBotoes(lista.value);
  desenharBotoes(lista.value);
}

async function desenharBotoes(consoleId) {
  try {
    const dados = await pedir("/api/botoes?console=" + encodeURIComponent(consoleId));
    const lote = document.createDocumentFragment();

    for (const b of dados.botoes) {
      const item = document.createElement("li");
      item.className = "controle";

      const nome = document.createElement("span");
      nome.className = "controle-nome";
      nome.textContent = b.console;

      const nota = document.createElement("span");
      nota.className = "controle-nota";
      nota.textContent = `aparece como "${b.retroarch}" na tela de configuração`;

      item.append(nome, nota);
      lote.append(item);
    }
    $("#listaBotoes").replaceChildren(lote);
  } catch (falha) {
    recado(falha.message, true);
  }
}

// --------------------------------------------------------------------------
// Emuladores de fora
// --------------------------------------------------------------------------

function desenharExternos(lista) {
  const lote = document.createDocumentFragment();

  for (const item of lista) {
    const linha = document.createElement("li");
    linha.className = "controle";

    const titulo = document.createElement("span");
    titulo.className = "controle-nome";
    titulo.textContent = `${item.plataforma} — ${item.nome}`;

    const nota = document.createElement("span");
    nota.className = "controle-nota";
    if (item.instalado && item.falta) {
      nota.textContent = `instalado, mas falta uma coisa: ${item.falta}`;
    } else if (item.instalado && item.extra) {
      nota.textContent =
        "instalado. É um jeito a mais de abrir o jogo: aparece na pergunta \"Como ligar o console?\".";
    } else if (item.instalado && item.de_onde) {
      // Linux: o emulador do pacote da distribuição, com a configuração na pasta do ARENA (14/11/2026).
      nota.textContent = `${item.de_onde}. O ARENA está usando ele.`;
    } else if (item.instalado) {
      nota.textContent = "instalado. O ARENA está usando ele.";
    } else if (item.compactado_pendente) {
      nota.textContent =
        `Achamos "${item.compactado_pendente}" em ${item.pasta}, mas ele ` +
        `ainda está compactado. Extraia o conteúdo dentro dessa mesma pasta.`;
    } else {
      nota.textContent = `${item.motivo} Baixe em ${item.site} e ponha em ${item.pasta}`;
    }

    const selo = document.createElement("span");
    selo.className = "controle-tipo";
    selo.textContent = item.instalado
      ? (item.falta ? "incompleto" : (item.extra ? "opcional" : "em uso"))
      : (item.compactado_pendente ? "falta extrair" : "não instalado");
    if (!item.instalado || item.falta) selo.classList.add("selo-apagado");   // era opacity 0.55: o texto perdia contraste

    linha.append(titulo, nota, selo);
    lote.append(linha);
  }

  $("#listaExternos").replaceChildren(lote);
}

// --------------------------------------------------------------------------
// BIOS por console
// --------------------------------------------------------------------------

function desenharBios(consoles, arquivos) {
  const caixa = $("#listaBios");
  // So os consoles em que o emulador deixa ESCOLHER a BIOS; nos outros ele
  // acha a certa sozinho (a lista "BIOS dos consoles", acima, mostra quais
  // estao ativas).
  consoles = consoles.filter((c) => (c.escolhiveis || []).length > 0);

  if (arquivos.length === 0 || consoles.length === 0) {
    const vazio = document.createElement("p");
    vazio.className = "explica";
    vazio.textContent = arquivos.length === 0
      ? "Nenhuma BIOS no ARENA ainda. Veja a lista \"BIOS dos consoles\", acima."
      : "Nenhum console daqui deixa escolher com as BIOS que estão no ARENA: o emulador escolhe sozinho.";
    caixa.replaceChildren(vazio);
    return;
  }

  const lote = document.createDocumentFragment();
  const escolhidas = estado.config.bios || {};

  for (const c of consoles) {
    const linha = document.createElement("div");
    linha.className = "opcao";

    const rotulo = document.createElement("span");
    rotulo.className = "opcao-rotulo";
    rotulo.textContent = c.nome;

    // So chega aqui console que deixa escolher (filtrado acima): oferecer
    // uma lista onde o emulador acha sozinho seria prometer uma escolha que
    // nao acontece.
    const escolhiveis = c.escolhiveis || [];

    const lista = document.createElement("select");
    lista.className = "opcao-controle";
    lista.setAttribute("aria-label", "BIOS do " + c.nome);

    const nenhum = document.createElement("option");
    nenhum.value = "";
    nenhum.textContent = "deixar o emulador escolher";
    lista.append(nenhum);

    for (const a of arquivos.filter((a) => escolhiveis.includes(a.arquivo))) {
      const item = document.createElement("option");
      item.value = a.arquivo;
      item.textContent = `${a.arquivo} · ${a.tamanho_kb} KB`;
      if (escolhidas[c.id] === a.arquivo) item.selected = true;
      lista.append(item);
    }

    lista.addEventListener("change", async () => {
      try {
        await salvarConfig({ bios: { [c.id]: lista.value } });
        recado(lista.value
          ? `${c.nome} vai usar ${lista.value} sempre.`
          : `${c.nome} volta a escolher sozinho.`);
      } catch (falha) {
        recado(falha.message, true);
      }
    });

    const ajuda = document.createElement("span");
    ajuda.className = "opcao-ajuda";
    ajuda.textContent = "Sempre a mesma: mantém data, hora e memory card.";

    linha.append(rotulo, lista, ajuda);
    lote.append(linha);
  }

  caixa.replaceChildren(lote);
}

// --------------------------------------------------------------------------
// BIOS dos consoles (pedido do Rafael, 03/10/2026): a pasta BIOS do ARENA,
// console por console, com cada BIOS "ativa" (como o PCSX2 mostra a dele),
// de outra versao ou faltando. Quem confere e instala e' o servidor
// (servidor/bios.py); a tela so mostra e tem os botoes.
// --------------------------------------------------------------------------

async function carregarBios(conferir = false) {
  try {
    const dados = conferir
      ? await pedir("/api/bios/conferir", "POST", {})
      : await pedir("/api/bios");
    estado.bios = dados;
    desenharBiosConsoles(dados);
    return dados;
  } catch (falha) {
    $("#biosResumo").textContent = falha.message;
    return null;
  }
}

function situacaoDoConsole(itens) {
  // PS1 e PS2: basta uma, de qualquer regiao.
  if (itens.some((i) => i.grupo === "uma")) {
    return itens.some((i) => i.ativa) ? ["ativa", "selo-ok"] : ["falta", "selo-falta"];
  }
  const precisa = itens.filter((i) => i.nivel === "precisa");
  if (precisa.length) {
    const faltam = precisa.filter((i) => !i.ativa).length;
    if (faltam === 0) return ["ativa", "selo-ok"];
    return [faltam === precisa.length ? "falta" : `falta ${faltam} de ${precisa.length}`, "selo-falta"];
  }
  if (itens.some((i) => i.ativa)) return ["ativa", "selo-ok"];
  return itens.every((i) => i.nivel === "melhor")
    ? ["opcional", "selo-neutro"] : ["só para alguns jogos", "selo-neutro"];
}

function fraseDaBios(item, itens) {
  if (item.estado === "outra") {
    return ["bios-outra", "⚠ Ativa, mas de outra versão: pode funcionar; se der problema, troque pela recomendada."];
  }
  if (item.ativa) {
    let frase = "✔ Ativa";
    if (item.detalhe) frase += ` — ${item.detalhe}`;
    if (item.em_uso) frase += " · é com esta que o PCSX2 liga";
    const outras = (item.todas || []).filter((t) => !t.em_uso && t.arquivo !== (item.arquivo || "").split("\\").pop());
    if (outras.length) frase += ` (também: ${outras.map((t) => t.versao).join("; ")})`;
    return ["bios-ok", frase];
  }
  if (item.grupo === "uma" && itens.some((i) => i.ativa)) {
    return ["bios-nada", "– Não está (não faz falta: a de outra região já serve)."];
  }
  if (item.nivel === "melhor") return ["bios-nada", `○ Opcional, não está (${item.sem_ela}).`];
  if (item.nivel === "alguns") return ["bios-nada", `○ Não está — ${item.sem_ela}.`];
  return ["bios-falta", `✘ Falta: ${item.sem_ela}.`];
}

// As linhas de um console: no PS1 e no PS2 (basta uma regiao), uma linha so
// quando nenhuma esta; o nome de cada linha e' a regiao ("EUA") ou, quando
// duas dividem a mesma pasta, o que ela e'.
function linhasDoConsole(doConsole) {
  if (doConsole.some((i) => i.grupo === "uma")) {
    const ativas = doConsole.filter((i) => i.ativa);
    if (!ativas.length) {
      return [["bios-falta", "✘ Falta: basta uma, de qualquer região (EUA, Europa ou Japão). Sem ela, os jogos não abrem."]];
    }
    const linhas = ativas.map((i) => {
      const [classe, frase] = fraseDaBios(i, doConsole);
      return [classe, `${i.sub}: ${frase}`];
    });
    if (ativas.length < doConsole.length) {
      linhas.push(["bios-nada", `Outras regiões: não fazem falta (a de ${ativas[0].sub} já abre os jogos de todas).`]);
    }
    return linhas;
  }
  const subs = doConsole.map((i) => i.sub);
  return doConsole.map((item) => {
    const [classe, frase] = fraseDaBios(item, doConsole);
    let nome = "";
    if (doConsole.length > 1) {
      const unico = item.sub && subs.filter((s) => s === item.sub).length === 1;
      nome = unico ? item.sub : item.o_que.charAt(0).toUpperCase() + item.o_que.slice(1);
      nome += ": ";
    }
    return [classe, nome + frase];
  });
}

function desenharBiosConsoles(dados) {
  const itens = dados.itens || [];
  const contas = dados.resumo || {};
  const parte = (nivel, nome) => {
    const [ativas, total] = contas[nivel] || [0, 0];
    return `${nome}: ${ativas} de ${total}`;
  };
  $("#biosResumo").textContent =
    `Ativas — ${parte("precisa", "as que os jogos precisam")} · ${parte("alguns", "só para alguns jogos")}` +
    ` · ${parte("melhor", "opcionais")}. (PS1 e PS2 contam uma vez: basta uma de qualquer região.)`;

  // Um console por linha, na ordem do catalogo.
  const porConsole = new Map();
  for (const item of itens) {
    if (!porConsole.has(item.console)) porConsole.set(item.console, []);
    porConsole.get(item.console).push(item);
  }
  const lote = document.createDocumentFragment();
  for (const [consoleId, doConsole] of porConsole) {
    const linha = document.createElement("li");
    linha.className = "controle bios-console";

    const titulo = document.createElement("span");
    titulo.className = "controle-nome";
    titulo.textContent = doConsole[0].nome_console;

    const [textoSelo, classeSelo] = situacaoDoConsole(doConsole);
    const selo = document.createElement("span");
    selo.className = `controle-tipo ${classeSelo}`;
    selo.textContent = textoSelo;

    const detalhes = document.createElement("ul");
    detalhes.className = "bios-itens";
    for (const [classe, frase] of linhasDoConsole(doConsole)) {
      const li = document.createElement("li");
      li.className = classe;
      li.textContent = frase;
      detalhes.append(li);
    }

    // Um botao por pasta do console (o Super Nintendo tem a do Satellaview e
    // a do Sufami Turbo); dentro dela ficam as das regioes.
    const acoes = document.createElement("div");
    acoes.className = "controle-acoes";
    const pastas = [...new Set(doConsole.map((i) => i.pasta.split("\\")[1]))];
    for (const pasta of pastas) {
      const abrir = document.createElement("button");
      abrir.className = "botao";
      abrir.type = "button";
      abrir.textContent = `Abrir a pasta BIOS\\${pasta}`;
      abrir.addEventListener("click", () => abrirPastaDaBios({ pasta }));
      acoes.append(abrir);
    }

    linha.append(titulo, selo, detalhes, acoes);
    lote.append(linha);
  }
  $("#listaBiosConsoles").replaceChildren(lote);
}

async function abrirPastaDaBios(qual = {}) {
  try {
    const dados = await pedir("/api/bios/pasta", "POST", qual);
    recado(`Pasta ${dados.pasta} aberta. Ponha a BIOS lá e clique em Conferir.`);
  } catch (falha) {
    recado(falha.message, true);
  }
}

async function conferirBios() {
  const botao = $("#btnBiosConferir");
  botao.disabled = true;
  botao.textContent = "Conferindo…";
  try {
    const dados = await carregarBios(true);
    if (!dados) return;
    const novas = dados.instaladas || [];
    if (novas.length) {
      const nomes = [...new Set(novas.map((n) => (dados.itens.find((i) => i.id === n.id) || {}).rotulo || n.arquivo))];
      recado(`Pronto: ${nomes.length === 1 ? "ficou ativa" : "ficaram ativas"} ${nomes.join(", ")}.`);
    } else {
      recado("Conferido. Nenhuma BIOS nova nas pastas.");
    }
    // O servidor ja refez a lista: o cartao do console deixa de pedir a BIOS.
    if (novas.length) await carregarCatalogo();
  } finally {
    botao.disabled = false;
    botao.textContent = "Conferir";
  }
}

// --------------------------------------------------------------------------
// Abrir só a BIOS
// --------------------------------------------------------------------------

function prepararAbrirBios(consoles) {
  const lista = $("#listaBiosAbrir");
  const lote = document.createDocumentFragment();

  for (const c of consoles) {
    const item = document.createElement("option");
    item.value = c.id;
    item.textContent = c.nome;
    if (c.id === "ps1") item.selected = true;
    lote.append(item);
  }
  lista.replaceChildren(lote);
}

// --------------------------------------------------------------------------
// Jogos que fecharam sozinhos
// --------------------------------------------------------------------------

function desenharFechamentos(lista) {
  const caixa = $("#listaFechamentos");

  if (lista.length === 0) {
    const vazio = document.createElement("li");
    vazio.className = "explica";
    vazio.textContent = "Nenhum até agora.";
    caixa.replaceChildren(vazio);
    return;
  }

  const lote = document.createDocumentFragment();
  for (const q of lista.slice().reverse()) {
    const item = document.createElement("li");
    item.className = "controle";

    const nome = document.createElement("span");
    nome.className = "controle-nome";
    nome.textContent = `${q.jogo} (${q.plataforma})`;

    const nota = document.createElement("span");
    nota.className = "controle-nota";
    nota.textContent =
      `${q.emulador} saiu com código ${q.codigo_saida} · ` +
      new Date(q.quando).toLocaleString("pt-BR");

    item.append(nome, nota);
    lote.append(item);
  }
  caixa.replaceChildren(lote);
}

// --------------------------------------------------------------------------
// Memory cards
// --------------------------------------------------------------------------

// --------------------------------------------------------------------------
// Acessórios dos consoles (VMU, Rumble Pak, multitap, pistola de luz...)
// --------------------------------------------------------------------------

function desenharAcessorios(lista) {
  estado.acessorios = lista || [];
  const seletor = $("#listaAcessoriosConsole");
  if (!seletor) return;
  const anterior = seletor.value;
  seletor.replaceChildren(...estado.acessorios.map((grupo) => {
    const opcao = document.createElement("option");
    opcao.value = grupo.console;
    opcao.textContent = `${grupo.nome} (${grupo.acessorios.length})`;
    return opcao;
  }));
  if (anterior && estado.acessorios.some((grupo) => grupo.console === anterior)) {
    seletor.value = anterior;
  }
  mostrarAcessoriosDoConsole();
}

function mostrarAcessoriosDoConsole() {
  const caixa = $("#listaAcessorios");
  const grupo = (estado.acessorios || []).find(
    (item) => item.console === $("#listaAcessoriosConsole").value);
  if (!grupo) {
    const vazio = document.createElement("p");
    vazio.className = "explica";
    vazio.textContent = "Nenhum console com acessórios nesta versão do ARENA.";
    caixa.replaceChildren(vazio);
    return;
  }
  caixa.replaceChildren(...grupo.acessorios.map(desenharUmAcessorio));
}

function desenharUmAcessorio(acessorio) {
  const cartao = document.createElement("div");
  cartao.className = "acessorio";

  const nome = document.createElement("strong");
  nome.className = "acessorio-nome";
  nome.textContent = acessorio.nome;

  const texto = document.createElement("p");
  texto.className = "explica";
  texto.textContent = acessorio.texto;
  cartao.append(nome, texto);

  if (acessorio.so_alguns_jogos) {
    const aviso = document.createElement("p");
    aviso.className = "opcao-ajuda";
    aviso.textContent = "Só faz efeito nos jogos feitos para este acessório.";
    cartao.append(aviso);
  }
  for (const controle of acessorio.controles) {
    cartao.append(desenharUmControleDeAcessorio(acessorio, controle));
  }
  return cartao;
}

function desenharUmControleDeAcessorio(acessorio, controle) {
  const linha = document.createElement("div");
  linha.className = "opcao";

  const rotulo = document.createElement("span");
  rotulo.className = "opcao-rotulo";
  rotulo.textContent = controle.rotulo;
  linha.append(rotulo);

  if (controle.tipo === "chave") {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "chave opcao-controle";
    botao.setAttribute("aria-pressed", controle.valor ? "true" : "false");
    botao.setAttribute("aria-label", controle.rotulo);
    botao.addEventListener("click", async () => {
      const novo = botao.getAttribute("aria-pressed") !== "true";
      if (await mudarAcessorio(acessorio.id, controle.id, novo)) {
        botao.setAttribute("aria-pressed", novo ? "true" : "false");
        controle.valor = novo;
      }
    });
    linha.append(botao);
  } else {
    const seletor = document.createElement("select");
    seletor.className = "opcao-controle";
    seletor.setAttribute("aria-label", controle.rotulo);
    for (const [valor, rotuloDaEscolha] of controle.escolhas) {
      const opcao = document.createElement("option");
      opcao.value = valor;
      opcao.textContent = rotuloDaEscolha;
      seletor.append(opcao);
    }
    seletor.value = String(controle.valor);
    seletor.addEventListener("change", async () => {
      if (await mudarAcessorio(acessorio.id, controle.id, seletor.value)) {
        controle.valor = seletor.value;
      } else {
        seletor.value = String(controle.valor);
      }
    });
    linha.append(seletor);
  }
  return linha;
}

// Grava UMA escolha e devolve se deu certo. O servidor guarda só o que a
// pessoa mexeu (o resto fica como o emulador escolhe).
async function mudarAcessorio(acessorioId, controleId, valor) {
  const atual = JSON.parse(JSON.stringify((estado.config || {}).acessorios || {}));
  atual[acessorioId] = Object.assign({}, atual[acessorioId], { [controleId]: valor });
  try {
    await salvarConfig({ acessorios: atual });
    recado("Pronto. Vale no próximo jogo que você abrir.");
    return true;
  } catch (falha) {
    recado(falha.message, true);
    return false;
  }
}

async function voltarAcessoriosAoPadrao() {
  const grupo = (estado.acessorios || []).find(
    (item) => item.console === $("#listaAcessoriosConsole").value);
  if (!grupo) return;
  const atual = JSON.parse(JSON.stringify((estado.config || {}).acessorios || {}));
  for (const acessorio of grupo.acessorios) delete atual[acessorio.id];
  try {
    await salvarConfig({ acessorios: atual });
    const dados = await pedir("/api/estado");
    desenharAcessorios(dados.acessorios || []);
    recado("Os acessórios deste console voltaram ao padrão. Vale no próximo jogo.");
  } catch (falha) {
    recado(falha.message, true);
  }
}

function desenharCartoes(lista) {
  const caixa = $("#listaCartoes");

  if (lista.length === 0) {
    const vazio = document.createElement("li");
    vazio.className = "explica";
    vazio.textContent =
      "Nenhum cartão ainda. Ele aparece aqui depois que você salvar num jogo.";
    caixa.replaceChildren(vazio);
    return;
  }

  const lote = document.createDocumentFragment();

  for (const c of lista) {
    const item = document.createElement("li");
    item.className = "controle";

    const nome = document.createElement("span");
    nome.className = "controle-nome";
    nome.textContent = c.arquivo;

    const nota = document.createElement("span");
    nota.className = "controle-nota";
    nota.textContent = c.blocos_usados === null || c.blocos_usados === undefined
      ? `${c.tamanho_kb} KB · último uso em ${c.quando}`
      : `${c.blocos_usados} de ${c.blocos_total} blocos usados · último uso em ${c.quando}`;

    item.append(nome, nota);

    if (c.blocos_total) {
      const selo = document.createElement("span");
      selo.className = "controle-tipo";
      selo.textContent = `${c.blocos_total - c.blocos_usados} livres`;
      item.append(selo);
    }
    lote.append(item);
  }

  caixa.replaceChildren(lote);
}

// --------------------------------------------------------------------------
// Partida a dois
// --------------------------------------------------------------------------

// Console que NAO joga entre computadores (o emulador nao tem o Jogar Junto,
// ou e' emulador de fora como PCSX2/Dolphin/Xenia/RPCS3).
function soNoMesmoComputador(jogo) {
  const plataforma = estado.porPlataforma[jogo.plataforma] || {};
  return plataforma.netplay === false || plataforma.aceita_partida === false;
}

function abrirJuntoLocal(jogo) {
  const plataforma = estado.porPlataforma[jogo.plataforma] || {};
  const n = Math.max(2, Number(jogo.jogadores_max) || 2);
  $("#juntoLocalJogo").textContent = `${jogo.titulo} — até ${n} jogadores.`;
  $("#juntoLocalMotivo").textContent = plataforma.aceita_partida === false
    ? `Este console abre por outro programa (${plataforma.emulador}), que não ` +
      "tem o Jogar Junto do ARENA. Por isso vocês jogam juntos no mesmo " +
      "computador, cada um com seu controle."
    : "Para jogar em dois computadores, o jogo precisa ficar igualzinho nos dois, " +
      "como dois relógios acertados. O emulador deste console (o programa que imita " +
      "o console) não consegue isso. Por isso vocês jogam juntos no mesmo " +
      "computador, cada um com seu controle.";
  const passos = [
    "Ligue os controles antes de abrir o jogo. O 1º controle é o jogador 1, " +
      "o 2º é o jogador 2, e assim por diante.",
    "O teclado joga como o primeiro jogador sem controle " +
      "(com 3 controles, o teclado é o jogador 4).",
    n > 2
      ? `Dentro do jogo, escolha quantos vão jogar (de 2 a ${n}).`
      : "Dentro do jogo, escolha o modo de 2 jogadores.",
    "Algum controle não responde ou está trocado? Feche o jogo, ligue os " +
      "controles na ordem certa e abra de novo. Se precisar, veja " +
      "Ajustes → Controles.",
    // De onde vem o numero (02/10/2026: o Rafael ligou o multitap pelo
    // menu do PCSX2 e o ARENA desligava de novo a cada jogo).
    "Para o professor: o jogo aceita mais jogadores do que aparece aqui? " +
      `Escreva o número no arquivo dados\\jogadores.txt, numa linha assim: ${jogo.titulo} = 4. ` +
      "Com esse número, o ARENA liga sozinho o multitap (o adaptador que deixa ligar mais " +
      "controles no console). Ligar pelo menu do emulador pode não funcionar, porque o ARENA " +
      "arruma a configuração dos controles a cada jogo.",
  ];
  if (jogo.plataforma === "wii") {
    passos.splice(2, 0, "No Wii, cada controle vira um Wii Remote com Nunchuk: " +
      "o analógico esquerdo anda, o direito move a seta.");
  }
  const lista = $("#juntoLocalPassos");
  lista.replaceChildren(...passos.map((texto) => {
    const item = document.createElement("li");
    item.textContent = texto;
    return item;
  }));
  const rede = $("#juntoLocalRede");
  rede.hidden = !jogo.rede_propria;
  rede.textContent = jogo.rede_propria
    ? "Este jogo também tem rede própria (System Link): com 2 computadores, " +
      "abra o jogo nos dois e use o menu de rede DENTRO do jogo."
    : "";
  $("#modalJuntoLocal").hidden = false;
}

const TEXTO_DO_CABO_DA_PARTIDA = "Com o celular ligado neste computador pelo cabo (Depuração USB), a partida não " +
  "depende do Wi-Fi. Escolha antes se você abre a partida ou entra na do celular.";

function abrirPartida(jogo) {
  estado.jogoDaPartida = jogo;
  estado.papelDaPartida = "hospedar";
  estado.partidaEscolhida = "";
  estado.partidaPeloCabo = false;
  $("#dicaPartidaCabo").textContent = TEXTO_DO_CABO_DA_PARTIDA;
  $("#partidaJogo").textContent = jogo.titulo;
  $("#campoAmigoPartida").hidden = true;
  $("#campoJogadorPartida").hidden = true;
  preencherAmigosPartida();
  carregarColegas();
  // Ja pergunta ao Windows se a rede e' Publica (em segundo plano), para o
  // aviso de quem abre a partida sair certo no "Comecar".
  procurarPartidas(true);
  // "Estamos em casas diferentes": escondida de 09/10 a 10/11/2026 (o convidado nao tinha como achar a sala no
  // repasse). Voltou em 10/11 pelo repasse da turma (servidor\repasse_proprio.py, codigo de 6 numeros) e, desde
  // 13/11/2026, aparece sempre: sem o repasse, vale o retransmissor da internet (servidor\repasse_publico.py,
  // codigo de 20 letras), que funciona ate com CGNAT.
  $("#campoInternet").hidden = false;
  $("#chaveInternet").setAttribute("aria-pressed", "false");
  $("#codigoSala").value = "";
  atualizarCamposDaInternet();
  $("#resultadoTeste").textContent = "";

  for (const b of document.querySelectorAll("#modalPartida .perfil")) {
    b.classList.toggle("ativo", b.dataset.papel === "hospedar");
  }
  $("#modalPartida").hidden = false;
}

// Pela internet, quem entra digita o codigo da sala (a lista da rede local nao serve: o amigo esta em outra casa).
function atualizarCamposDaInternet() {
  const internet = !$("#campoInternet").hidden && $("#chaveInternet").getAttribute("aria-pressed") === "true";
  const entrando = estado.papelDaPartida !== "hospedar";
  $("#campoCodigoSala").hidden = !(internet && entrando);
  $("#campoAmigoPartida").hidden = !entrando || internet;
}

async function comecarPartida() {
  const apelido = apelidoAtual();
  if (!apelido) { recado("Escreva seu apelido lá em cima primeiro.", true); return; }

  const pelaInternet =
    $("#chaveInternet").getAttribute("aria-pressed") === "true";

  const corpo = {
    jogo_id: estado.jogoDaPartida.id,
    apelido,
    partida: estado.papelDaPartida,
    pela_internet: pelaInternet,
  };
  // Quem abre a partida espera o jogador 2: os dois comecam juntos.
  if (estado.papelDaPartida === "hospedar") corpo.esperar = true;
  if (pelaInternet && estado.papelDaPartida !== "hospedar") {
    // Dois tipos de código: o de 20 letras (retransmissor da internet, 13/11/2026) e o de 6 números (repasse da turma).
    const digitado = $("#codigoSala").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    corpo.codigo_sala = /^\d{6}$/.test(digitado) ? digitado : digitado.length === 20 ? digitado : "";
    if (!corpo.codigo_sala) {
      recado("Cole o código da sala que o amigo mandou (20 letras e números, ou os 6 números do repasse da turma).", true);
      return;
    }
    recado("Entrando na sala…", false, 3000);
  } else if (estado.papelDaPartida !== "hospedar") {
    const escolha = $("#listaAmigosPartida").selectedOptions[0];
    corpo.endereco = escolha ? escolha.value : "";
    corpo.partida_token = escolha ? (escolha.dataset.token || "") : "";
    if (!corpo.endereco) {
      recado("Escolha na lista a partida aberta do amigo. Se a lista estiver " +
        "vazia, ele precisa clicar em “Eu abro a partida” primeiro.", true);
      return;
    }
  }
  if (estado.papelDaPartida === "entrar" && !$("#campoJogadorPartida").hidden) {
    corpo.jogador = $("#listaJogadorPartida").value === "auto" ? "auto" : (Number($("#listaJogadorPartida").value) || 2);
  }

  try {
    const dados = await pedir("/api/jogar", "POST", corpo);
    marcarJogoAberto(corpo.jogo_id);
    $("#modalPartida").hidden = true;
    if (dados.esperando) {
      abrirEsperaPartida(estado.jogoDaPartida, dados.aviso || "");
    } else {
      const porRepasse = dados.pela_internet ? " (pela internet, com repasse)" : "";
      const texto = estado.papelDaPartida === "hospedar"
        ? `Sala criada${porRepasse}. Seu amigo pode entrar a qualquer hora.`
        : estado.papelDaPartida === "assistir"
        ? "Entrando para assistir. Você vê a tela dele, sem controlar nada."
        : `Entrando como ${dados.papel}. Se o amigo estiver esperando, o jogo ` +
          "abre nos dois computadores ao mesmo tempo.";
      const complemento = dados.aviso ? " " + dados.aviso : "";
      recado(texto + complemento, false, complemento ? 9000 : 4500);
    }
    mostrarFaixaTeclas();
    if (dados.codigo_sala) {
      estado.avisoDaMaquina = true;
      const longo = dados.codigo_sala.length > 6;
      aviso(`Código da sala: ${dados.codigo_sala}. Mande ao amigo (copie e cole no grupo): ele clica em “Entrar na partida do ` +
        `amigo”, liga “Estamos em casas diferentes” e ${longo ? "cola esse código" : "digita esses 6 números"}.`);
      if (longo && navigator.clipboard) navigator.clipboard.writeText(dados.codigo_sala).then(
        () => recado("O código da sala já foi copiado: é só colar no grupo.", false, 6000), () => {});
    }
    if (dados.aviso_rede) {
      // Rede Pública: fica na barra do alto até o jogo fechar. O recado
      // sumiria atrás da janela do jogo antes de alguém tentar entrar.
      estado.avisoDaMaquina = true;
      aviso(dados.aviso_rede);
    }
  } catch (falha) {
    recado(falha.message, true);
  }
}

// Quem abre a partida espera o jogador 2 (pedido do Rafael, 14/10/2026): a
// janela fica aberta, pergunta ao servidor a cada 1,5 s e some quando o
// amigo chega e o jogo abre.
function abrirEsperaPartida(jogo, aviso) {
  $("#esperaPartidaJogo").textContent = (jogo ? jogo.titulo : "") + (aviso ? " " + aviso : "");
  $("#esperaPartidaEstado").textContent = "Esperando o amigo entrar…";
  $("#modalEsperaPartida").hidden = false;
  clearInterval(estado.relogioEspera);
  estado.relogioEspera = setInterval(acompanharEspera, 1500);
}

function fecharEspera() {
  clearInterval(estado.relogioEspera);
  estado.relogioEspera = null;
  $("#modalEsperaPartida").hidden = true;
}

async function acompanharEspera() {
  let dados;
  try {
    dados = await pedir("/api/partida/estado");
  } catch (falha) {
    return;   // o servidor pode estar ocupado; tenta de novo em 1,5 s
  }
  if (dados.esperando) return;
  fecharEspera();
  if (dados.aberto) {
    recado(dados.convidado
      ? `${dados.convidado} chegou! O jogo está abrindo nos dois computadores.`
      : "Abrindo o jogo. Seu amigo pode entrar a qualquer hora.", false, 6000);
  }
}

// --------------------------------------------------------------------------
// Amigos
// --------------------------------------------------------------------------

// "online" pode vir de três lugares: colegas achados na rede (objetos com
// id/url), o resultado de Sincronizar (só apelidos) e o vigia do servidor
// (estado.servidoresOnline, também apelidos). Bug de 30/09/2026: depois de
// Sincronizar a lista recebia só apelidos, a comparação procurava id/url e
// TODO amigo aparecia "Fora do ar" -- justamente quando a troca deu certo.
// A busca de partidas (UDP + TCP) é a fonte mais completa: vale junto com a
// que chegou agora por até 60 s. Sem isso, quem desenhasse por último (a
// descoberta, que só vê o UDP) apagava o "online" que a busca tinha achado.
function amigoEstaOnline(amigo, online) {
  const apelidos = new Set(estado.servidoresOnline || []);
  const recente = (Date.now() - (estado.partidasEm || 0)) < 60000;
  const fontes = recente ? [...(online || []), ...(estado.partidasEncontradas || [])]
    : (online || []);
  const objetos = [];
  for (const item of fontes) {
    if (typeof item === "string") apelidos.add(item);
    else if (item.online !== false) objetos.push(item);
  }
  // Primeiro pelo endereço. O código do aparelho só vale se não se repetir:
  // em laboratório com imagem clonada dois colegas podem ter o mesmo código,
  // e um apareceria online (ou com partida) no lugar do outro.
  const porEndereco = objetos.find((item) => item.url === amigo.url);
  if (porEndereco) return porEndereco;
  if (amigo.id) {
    const mesmos = objetos.filter((item) => item.id === amigo.id);
    if (new Set(mesmos.map((item) => item.url)).size === 1) return mesmos[0];
  }
  return apelidos.has(amigo.apelido) ? {} : null;
}

function desenharAmigos(online) {
  const caixa = $("#listaAmigos");

  if (estado.amigos.length === 0) {
    const vazio = document.createElement("li");
    vazio.className = "explica";
    vazio.textContent = "Você ainda não adicionou ninguém.";
    caixa.replaceChildren(vazio);
    return;
  }

  const lote = document.createDocumentFragment();

  for (const amigo of estado.amigos) {
    const colega = amigoEstaOnline(amigo, online);
    const ligado = Boolean(colega);

    const item = document.createElement("li");
    item.className = "amigo";

    const sinal = document.createElement("span");
    sinal.className = "sinal " + (ligado ? "sinal--pronta" : "sinal--pesada");
    sinal.title = ligado ? "Online agora" : "Fora do ar";

    const nome = document.createElement("span");
    nome.className = "amigo-nome";
    nome.textContent = amigo.apelido + (amigo.escola ? " (escola)" : "");

    const url = document.createElement("span");
    url.className = "amigo-url";
    url.textContent = colega && colega.partida_aberta
      ? `Partida aberta: ${colega.jogo_partida || "jogo"}`
      : ligado
      ? "Online agora" + (amigo.codigo_amigo || amigo.id
        ? ` · ${amigo.codigo_amigo || amigo.id}` : "")
      : amigo.codigo_amigo || amigo.id || "Fora da rede local";

    const remover = document.createElement("button");
    remover.type = "button";
    remover.className = "cheat-apagar";
    remover.textContent = "remover";
    remover.addEventListener("click", () => removerAmigo(amigo.apelido));

    item.append(sinal, nome, remover, url);
    lote.append(item);
  }

  caixa.replaceChildren(lote);
}

// Lista de "Entrar na partida do amigo": só quem está com partida ABERTA
// agora. Vem de /api/partida/procurar, que junta a descoberta da rede (UDP)
// com uma pergunta direta a cada amigo salvo (o mesmo caminho dos recordes).
// Jogar Junto pelo cabo USB (servidor\controle_usb.py, ligar_partida): o ARENA do outro lado aparece no 127.0.0.1:18777
// e a partida do RetroArch no 127.0.0.1:55435, dentro do cabo. No celular a opcao esta sempre na lista (quem liga o cabo
// e' o computador); no computador, so depois do botao "Ligar pelo cabo USB" com o papel de entrar.
const PARTIDA_PELO_CABO = "127.0.0.1:18777";

function partidaPeloCaboNaLista() {
  return noCelular() || Boolean(estado.partidaPeloCabo);
}

function preencherAmigosPartida() {
  const lista = $("#listaAmigosPartida");
  if (!lista) return;

  // Só a escolha FEITA PELO ALUNO é mantida (evento "change"). A marcação
  // automática de quando havia uma partida só não conta como escolha.
  const escolhida = estado.partidaEscolhida || "";
  const candidatos = (estado.partidasEncontradas || [])
    .filter((colega) => colega.partida_aberta);
  const unicos = new Map();
  for (const colega of candidatos) {
    if (colega.url && !unicos.has(colega.url)) unicos.set(colega.url, colega);
  }

  // A lista se atualiza a cada 4 s: só redesenha se algo mudou. Redesenhar
  // sem mudança fecha a lista aberta no meio da escolha do aluno.
  const comCabo = partidaPeloCaboNaLista();
  const assinatura = JSON.stringify([estado.procurandoPartidas, comCabo,
    [...unicos.values()].map((c) => [c.url, c.apelido, c.jogo_partida, c.jogo_id_partida,
      c.esperando_partida]),
    estado.jogoDaPartida ? estado.jogoDaPartida.id : ""]);
  if (assinatura === lista.dataset.assinatura && lista.options.length) return;
  lista.dataset.assinatura = assinatura;

  lista.replaceChildren();
  // "Meu amigo não aparece na lista" (auditoria 3, Fase 4, J5; uma das
  // tarefas da Fase 7): sem partida, a dica diz o que conferir antes de
  // chamar o professor.
  const dica = $("#dicaSemPartida");
  if (dica) dica.hidden = Boolean(unicos.size) || Boolean(estado.procurandoPartidas);
  const opcaoDoCabo = () => {
    const opcao = document.createElement("option");
    opcao.value = PARTIDA_PELO_CABO;
    opcao.textContent = noCelular()
      ? "Computador ligado neste celular pelo cabo USB"
      : "Celular ligado neste computador pelo cabo USB";
    return opcao;
  };
  if (!unicos.size) {
    const opcao = document.createElement("option");
    opcao.value = "";
    opcao.textContent = estado.procurandoPartidas
      ? "Procurando partidas abertas…"
      : "Nenhuma partida aberta ainda — o amigo clica em “Eu abro a partida”";
    lista.append(opcao);
    if (comCabo) {
      lista.append(opcaoDoCabo());
      if (escolhida === PARTIDA_PELO_CABO) lista.value = escolhida;
    }
    return;
  }

  // Com mais de uma partida aberta, o aluno escolhe: nenhuma vem marcada,
  // senão um clique apressado em Começar entraria na partida errada. O cabo
  // conta como mais uma: nunca vem marcado sem o aluno (ou o botão) escolher.
  if (unicos.size > 1 || comCabo) {
    const escolha = document.createElement("option");
    escolha.value = "";
    escolha.textContent = unicos.size > 1 ? `Escolha a partida (${unicos.size} abertas)` : "Escolha a partida";
    lista.append(escolha);
  }

  // Compara só o NOME do arquivo: o mesmo jogo pode estar em "pessoais" num
  // computador e em "turma" no outro, e continua sendo o mesmo jogo.
  const nomeDoArquivo = (id) => String(id || "").split("/").pop();
  const meuJogo = estado.jogoDaPartida ? nomeDoArquivo(estado.jogoDaPartida.id) : "";
  for (const colega of unicos.values()) {
    const opcao = document.createElement("option");
    opcao.value = colega.url;
    opcao.dataset.token = colega.partida_token || "";
    const nome = colega.apelido || "ARENA na rede";
    const outroJogo = meuJogo && colega.jogo_id_partida &&
      nomeDoArquivo(colega.jogo_id_partida) !== meuJogo;
    const jogo = colega.jogo_partida
      ? ` · ${outroJogo ? "OUTRO JOGO: " : ""}${colega.jogo_partida}` : "";
    opcao.textContent = `${nome}${jogo}${colega.esperando_partida ? " · esperando você" : ""}`;
    lista.append(opcao);
  }
  if (comCabo) lista.append(opcaoDoCabo());
  // Mantém a escolha do aluno quando a lista se atualiza sozinha.
  if (escolhida && (unicos.has(escolhida) || (comCabo && escolhida === PARTIDA_PELO_CABO))) lista.value = escolhida;
}

// ---- Arrumar os botões da tela (07/11/2026, servidor\\toque_consoles.py) ----
// A tela do celular em miniatura: cada botão do desenho do console, no lugar de fábrica ou onde o aluno pôs. As
// posições vão de 0 a 1 (a mesma conta do .cfg do RetroArch); o tamanho segue a mesma regra de toque_consoles.py.
const TOQUE_ASPECTO = { deitado: 2, em_pe: 0.5 };
const TOQUE_ENCOLHER_EM_PE = 0.7;

async function abrirArrumarToque() {
  let dados;
  try {
    dados = await pedir("/api/toque");
  } catch (falha) {
    recado(falha.message, true);
    return;
  }
  estado.toque = { dados, ajustes: JSON.parse(JSON.stringify(dados.ajustes || {})) };
  const lista = $("#listaToqueDesenho");
  lista.replaceChildren(...Object.entries(dados.desenhos).map(([nome, d]) => {
    const opcao = document.createElement("option");
    opcao.value = nome;
    opcao.textContent = d.nome;
    return opcao;
  }));
  // Começa no console do jogo que estava escolhido, se ele tiver desenho.
  const doJogo = dados.console_do_desenho[estado.jogoSelecionado?.plataforma || ""];
  if (doJogo && dados.desenhos[doJogo]) lista.value = doJogo;
  $("#chaveToquePorConsole").setAttribute("aria-pressed", dados.por_console ? "true" : "false");
  $("#toqueAviso").textContent = "";
  carregarDesenhoNaTela();
  $("#modalToque").hidden = false;
}

// O ajuste do console aberto. Quem pede para MUDAR (mudando = true) marca o console como mexido: no Salvar, todos
// os consoles mexidos vao ao servidor, nao so o que esta aberto (auditoria 6, FRT6-01: trocar de console antes de
// salvar perdia, sem aviso, o que se tinha arrumado no outro).
function ajusteDoDesenho(mudando = false) {
  const nome = $("#listaToqueDesenho").value;
  estado.toque.ajustes[nome] = estado.toque.ajustes[nome] || {};
  if (mudando) {
    estado.toque.mexidos = estado.toque.mexidos || new Set();
    estado.toque.mexidos.add(nome);
  }
  return estado.toque.ajustes[nome];
}

// Analogicos e tamanho entram no ajuste assim que mudam (antes, so ao salvar: trocar de console os perdia).
function guardarOpcoesDoToque() {
  const ajuste = ajusteDoDesenho(true);
  ajuste.analogicos = $("#listaToqueAnalogicos").value;
  ajuste.tamanho = Number($("#faixaToqueTamanho").value) / 100;
  desenharPalcoToque();
}

function carregarDesenhoNaTela() {
  const ajuste = ajusteDoDesenho();
  $("#listaToqueAnalogicos").value = ajuste.analogicos || "do_console";
  $("#faixaToqueTamanho").value = String(Math.round((ajuste.tamanho || 1) * 100));
  desenharPalcoToque();
}

function desenharPalcoToque() {
  const nome = $("#listaToqueDesenho").value;
  const desenho = estado.toque.dados.desenhos[nome];
  const orientacao = $("#listaToqueOrientacao").value;
  const ajuste = ajusteDoDesenho();
  const analogicos = $("#listaToqueAnalogicos").value;
  const escala = Number($("#faixaToqueTamanho").value) / 100;
  const palco = $("#palcoToque");
  palco.classList.toggle("toque-palco--em-pe", orientacao === "em_pe");
  const largura = palco.clientWidth || 320;
  const mudadas = ajuste[orientacao] || {};
  palco.replaceChildren(...desenho.pecas.filter((p) => {
    if (p.forma === "analogico" && analogicos === "nenhum") return false;
    return !(p.extra && analogicos !== "dois");
  }).map((p) => {
    const [x, y] = mudadas[p.id] || desenho.fabrica[orientacao][p.id];
    const peca = document.createElement("div");
    peca.className = `toque-peca toque-peca--${p.forma}`;
    peca.tabIndex = 0;
    peca.setAttribute("role", "button");
    peca.setAttribute("aria-label", `Botão ${p.rotulo || p.id}: arraste para mudar de lugar`);
    if (p.imagem) {
      // a imagem de verdade do botao (servidor/toque); o analogico leva o pino por cima da base
      peca.classList.add("toque-peca--imagem");
      peca.style.backgroundImage = (p.pino ? `url("/toque/${p.pino}"), ` : "") + `url("/toque/${p.imagem}")`;
    } else {
      peca.textContent = p.rotulo;
      peca.style.background = p.cor;
    }
    // largura e altura na tela, como no .cfg: deitado, metade da largura = rw / 2; em pé, rw * 0,7
    const W = largura;
    const H = largura / TOQUE_ASPECTO[orientacao];
    const larguraPx = orientacao === "deitado" ? p.rw * escala * W : 2 * p.rw * escala * TOQUE_ENCOLHER_EM_PE * W;
    const alturaPx = orientacao === "deitado" ? 2 * p.rh * escala * H
      : 2 * p.rh * escala * TOQUE_ENCOLHER_EM_PE * 0.5 * H;
    // Nunca menor que 24 x 24 px, o alvo minimo de toque (WCAG 2.2, 2.5.8; auditoria 6, FRT6-02).
    peca.style.width = `${Math.max(24, larguraPx)}px`;
    peca.style.height = `${Math.max(24, alturaPx)}px`;
    peca.style.left = `${x * 100}%`;
    peca.style.top = `${y * 100}%`;
    arrastarPecaDoToque(peca, p.id);
    return peca;
  }));
}

function arrastarPecaDoToque(peca, ident) {
  const mover = (evento) => {
    const caixa = $("#palcoToque").getBoundingClientRect();
    const x = Math.min(0.98, Math.max(0.02, (evento.clientX - caixa.left) / caixa.width));
    const y = Math.min(0.98, Math.max(0.02, (evento.clientY - caixa.top) / caixa.height));
    peca.style.left = `${x * 100}%`;
    peca.style.top = `${y * 100}%`;
    const orientacao = $("#listaToqueOrientacao").value;
    const ajuste = ajusteDoDesenho(true);
    ajuste[orientacao] = ajuste[orientacao] || {};
    ajuste[orientacao][ident] = [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000];
  };
  peca.addEventListener("pointerdown", (evento) => {
    evento.preventDefault();
    peca.setPointerCapture(evento.pointerId);
    peca.classList.add("toque-peca--arrastando");
    peca.onpointermove = mover;
  });
  const soltar = () => {
    peca.classList.remove("toque-peca--arrastando");
    peca.onpointermove = null;
  };
  peca.addEventListener("pointerup", soltar);
  peca.addEventListener("pointercancel", soltar);
  // Sem dedo nem mouse: as setas do teclado andam 1% por vez.
  peca.addEventListener("keydown", (evento) => {
    const passo = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[evento.key];
    if (!passo) return;
    evento.preventDefault();
    const caixa = $("#palcoToque").getBoundingClientRect();
    const atual = peca.getBoundingClientRect();
    mover({ clientX: atual.left + atual.width / 2 + passo[0] * caixa.width,
      clientY: atual.top + atual.height / 2 + passo[1] * caixa.height });
  });
}

async function salvarArrumarToque(deFabrica = false) {
  const nome = $("#listaToqueDesenho").value;
  const mexidos = estado.toque.mexidos || new Set();
  if (!deFabrica) guardarOpcoesDoToque();
  try {
    let r = null;
    if (deFabrica) {
      r = await pedir("/api/toque", "POST", { desenho: nome, de_fabrica: true });
      mexidos.delete(nome);
    } else {
      // Cada console mexido vai num pedido (o servidor guarda um desenho por vez).
      const porConsole = $("#chaveToquePorConsole").getAttribute("aria-pressed") === "true";
      for (const mexido of [...mexidos]) {
        r = await pedir("/api/toque", "POST", { desenho: mexido, ajustes: estado.toque.ajustes[mexido] || {},
          por_console: porConsole });
        mexidos.delete(mexido);
      }
    }
    // O que voltou do servidor, mais o que ainda nao foi salvo nos outros consoles (o "de fabrica" de um nao apaga
    // o que se arrumou nos outros).
    const pendentes = {};
    for (const outro of mexidos) pendentes[outro] = estado.toque.ajustes[outro];
    if (r) estado.toque.ajustes = Object.assign(JSON.parse(JSON.stringify(r.toque.desenhos || {})), pendentes);
    if (deFabrica) {
      carregarDesenhoNaTela();
      $("#toqueAviso").textContent = "O " + estado.toque.dados.desenhos[nome].nome + " voltou ao de fábrica.";
    } else {
      $("#modalToque").hidden = true;
      recado("Pronto. Os botões novos aparecem no próximo jogo.");
    }
  } catch (falha) {
    $("#toqueAviso").textContent = falha.message;
  }
}

// O botão "Ligar pelo cabo USB" do Jogar Junto (só no computador).
async function ligarPartidaPeloCabo() {
  const botao = $("#btnPartidaCabo");
  const dica = $("#dicaPartidaCabo");
  const papel = estado.papelDaPartida;
  botao.disabled = true;
  dica.textContent = "Procurando o celular no cabo…";
  try {
    const r = await pedir("/api/partida/cabo", "POST", { papel });
    if (!r.ligado) {
      dica.textContent = [r.como_baixar, r.erro, r.dica].filter(Boolean).join(" ") || "Não deu para ligar o cabo.";
      return;
    }
    const aviso = r.dica ? " " + r.dica : "";
    if (papel === "hospedar") {
      estado.partidaPeloCabo = false;
      dica.textContent = "Cabo ligado. Clique em Começar aqui. No celular, toque em “Entrar na partida do amigo” e " +
        "escolha “Computador ligado neste celular pelo cabo USB”." + aviso;
    } else {
      estado.partidaPeloCabo = true;
      estado.partidaEscolhida = r.endereco || PARTIDA_PELO_CABO;
      preencherAmigosPartida();
      $("#listaAmigosPartida").value = estado.partidaEscolhida;
      dica.textContent = "Cabo ligado e escolhido na lista. No celular, a partida precisa estar aberta (“Eu abro a " +
        "partida”); depois clique em Começar." + aviso;
    }
  } catch (falha) {
    dica.textContent = falha.message;
  } finally {
    botao.disabled = false;
  }
}

async function procurarPartidas(janelaAberta = false) {
  // Uma busca por vez: amigo fora do ar faz a busca levar até 3 s, e a
  // próxima (a cada 4 s) não pode empilhar em cima.
  if (estado.buscandoPartidas) return;
  estado.buscandoPartidas = true;
  estado.procurandoPartidas = !(estado.partidasEncontradas || []).length;
  try {
    // Com a janela do Jogar Junto aberta, o servidor também pergunta ao
    // Windows se a rede é Pública; na busca de quando a tela abre, não.
    const dados = await pedir("/api/partida/procurar" + (janelaAberta ? "?rede=1" : ""));
    estado.partidasEncontradas = dados.colegas || [];
    estado.partidasEm = Date.now();
    desenharAmigos(estado.partidasEncontradas);
  } catch (falha) {
    estado.partidasEncontradas = [];
  } finally {
    estado.buscandoPartidas = false;
    estado.procurandoPartidas = false;
    preencherAmigosPartida();
  }
}

// Enquanto a janela Jogar Junto está aberta como convidado, procura de novo a
// cada 4 s: a partida do amigo aparece sozinha, sem fechar e abrir a janela.
function vigiarPartidas(ligar) {
  clearInterval(estado.vigiaPartidas);
  estado.vigiaPartidas = null;
  if (!ligar) return;
  procurarPartidas(true);
  estado.vigiaPartidas = setInterval(() => {
    if ($("#modalPartida").hidden || estado.papelDaPartida === "hospedar") {
      vigiarPartidas(false);
      return;
    }
    procurarPartidas(true);
  }, 4000);
}

async function adicionarAmigoCodigo() {
  const campo = $("#amigoCodigo");
  const codigo = campo.value.trim();
  if (!codigo) { recado("Digite o código de amigo.", true); return; }

  try {
    const dados = await pedir("/api/amigo/codigo", "POST", { codigo });
    estado.amigos = dados.servidores;
    campo.value = "";
    desenharAmigos([]);
    preencherAmigosPartida();
    recado("Amigo adicionado. Quando ele estiver na mesma rede, ficará disponível para jogar.");
  } catch (falha) {
    recado(falha.message, true);
  }
}

async function adicionarAmigo() {
  const apelido = $("#amigoApelido").value.trim();
  const url = $("#amigoUrl").value.trim();

  if (!apelido) { recado("Escreva o apelido do amigo.", true); return; }
  if (!url) { recado("Escreva o endereço do ARENA dele.", true); return; }

  try {
    const dados = await pedir("/api/amigo/adicionar", "POST", { apelido, url });
    estado.amigos = dados.servidores;
    desenharAmigos([]);
    $("#amigoApelido").value = "";
    $("#amigoUrl").value = "";
    recado(`${apelido} entrou na lista. Clique em Sincronizar agora.`);
  } catch (falha) {
    recado(falha.message, true);
  }
}

async function removerAmigo(apelido) {
  try {
    const dados = await pedir("/api/amigo/remover", "POST", { apelido });
    estado.amigos = dados.servidores;
    desenharAmigos([]);
    recado(`${apelido} removido.`);
  } catch (falha) {
    recado(falha.message, true);
  }
}

async function testarAmigo() {
  const url = $("#amigoUrl").value.trim();
  if (!url) { recado("Cole o endereço primeiro.", true); return; }

  const botao = $("#btnTestarAmigo");
  botao.disabled = true;
  try {
    const dados = await pedir("/api/amigo/testar", "POST", { url });
    recado(dados.apelido
      ? `Achei! É o ARENA de ${dados.apelido}.`
      : "Achei, mas esse ARENA ainda não tem apelido.");
    if (dados.apelido && !$("#amigoApelido").value.trim()) {
      $("#amigoApelido").value = dados.apelido;
    }
  } catch (falha) {
    recado(falha.message, true);
  } finally {
    botao.disabled = false;
  }
}

// --------------------------------------------------------------------------
// Save states e cheats
// --------------------------------------------------------------------------

async function abrirGaveta_jogo(jogo) {
  estado.jogoAberto = jogo;
  $("#tituloJogo").textContent = "Saves e cheats";
  $("#jogoNomeEstados").textContent = jogo.titulo;
  $("#jogoNomeCheats").textContent = jogo.titulo;
  abrirGaveta("gavetaJogo");

  try {
    const dados = await pedir("/api/jogo?id=" + encodeURIComponent(jogo.id));
    desenharConsoleDoJogo(jogo, dados);
    desenharEspacos(dados.estados);
    desenharCheats(dados.cheats);
    $("#temSave").textContent = dados.tem_save
      ? "Este jogo também tem save normal, daquele que o próprio jogo grava."
      : "Você ainda não salvou pelo menu do próprio jogo.";
  } catch (falha) {
    recado(falha.message, true);
  }
}

function desenharConsoleDoJogo(jogo, dados) {
  const lista = $("#listaConsoleJogo");
  const lote = document.createDocumentFragment();

  for (const console_ of dados.consoles) {
    const item = document.createElement("option");
    item.value = console_.id;
    item.textContent = console_.nome;
    if (console_.id === dados.plataforma) item.selected = true;
    lote.append(item);
  }
  lista.replaceChildren(lote);

  $("#avisoConsole").textContent = dados.ambiguo
    ? "Este arquivo serve a mais de um console. Escolha e o ARENA move para a pasta certa."
    : `Está na pasta "${dados.pasta_atual || "raiz"}". Escolher outro move o arquivo.`;

  // Deixa a sugestão já marcada, para ser um clique só.
  if (dados.ambiguo && dados.sugestao) lista.value = dados.sugestao;

  lista.onchange = async () => {
    await moverJogo(jogo.id, lista.value);
    $("#gavetaJogo").hidden = true;
  };
}

function desenharEspacos(espacos) {
  const lote = document.createDocumentFragment();

  for (const espaco of espacos) {
    const caixa = document.createElement("div");
    caixa.className = "espaco" + (espaco.existe ? " espaco--cheio" : "");

    const numero = document.createElement("span");
    numero.className = "espaco-numero";
    numero.textContent = espaco.espaco;

    const info = document.createElement("span");
    info.className = "espaco-info";
    info.textContent = espaco.existe
      ? `${espaco.quando}\n${espaco.tamanho_kb} KB`
      : "vazio";

    caixa.append(numero, info);

    if (espaco.existe) {
      const apagar = document.createElement("button");
      apagar.type = "button";
      apagar.className = "espaco-apagar";
      apagar.textContent = "apagar";
      apagar.addEventListener("click", () => apagarEspaco(espaco.espaco));
      caixa.append(apagar);
    }
    lote.append(caixa);
  }

  $("#listaEspacos").replaceChildren(lote);
}

async function apagarEspaco(numero) {
  try {
    const dados = await pedir("/api/estado/apagar", "POST", {
      jogo_id: estado.jogoAberto.id, espaco: numero,
    });
    desenharEspacos(dados.estados);
    recado(`Espaço ${numero} apagado.`);
  } catch (falha) {
    recado(falha.message, true);
  }
}

function desenharCheats(lista) {
  const caixa = $("#listaCheats");

  if (lista.length === 0) {
    const vazio = document.createElement("li");
    vazio.className = "explica";
    vazio.textContent = "Nenhum código neste jogo ainda.";
    caixa.replaceChildren(vazio);
    return;
  }

  const lote = document.createDocumentFragment();

  lista.forEach((cheat, indice) => {
    const item = document.createElement("li");
    item.className = "cheat";

    const chave = document.createElement("button");
    chave.type = "button";
    chave.className = "chave";
    chave.setAttribute("aria-pressed", String(cheat.ligado));
    chave.setAttribute("aria-label", cheat.descricao);
    chave.addEventListener("click", () => alterarCheat(indice, !cheat.ligado));

    const desc = document.createElement("span");
    desc.className = "cheat-desc";
    desc.textContent = cheat.descricao;

    const codigo = document.createElement("span");
    codigo.className = "cheat-codigo";
    codigo.textContent = cheat.codigo.replace(/\+/g, "  ");

    const apagar = document.createElement("button");
    apagar.type = "button";
    apagar.className = "cheat-apagar";
    apagar.textContent = "apagar";
    apagar.addEventListener("click", () => alterarCheat(indice, null, true));

    item.append(chave, desc, apagar, codigo);
    lote.append(item);
  });

  caixa.replaceChildren(lote);
}

async function alterarCheat(indice, ligado, apagar = false) {
  try {
    const dados = await pedir("/api/cheat/alterar", "POST", {
      jogo_id: estado.jogoAberto.id, indice, ligado, apagar,
    });
    desenharCheats(dados.cheats);
  } catch (falha) {
    recado(falha.message, true);
  }
}

async function adicionarCheat() {
  const descricao = $("#cheatDescricao").value.trim();
  const codigo = $("#cheatCodigo").value.trim();

  if (!descricao) { recado("Escreva o que o código faz, tipo: vidas infinitas.", true); return; }
  if (!codigo) { recado("Digite o código.", true); return; }

  try {
    const dados = await pedir("/api/cheat/adicionar", "POST", {
      jogo_id: estado.jogoAberto.id, descricao, codigo, ligado: false,
    });
    desenharCheats(dados.cheats);
    $("#cheatDescricao").value = "";
    $("#cheatCodigo").value = "";
    recado("Código salvo. Ligue na chavinha ao lado.");
  } catch (falha) {
    recado(falha.message, true);
  }
}

// --------------------------------------------------------------------------
// Repetidos e cartao SD (13/11/2026, pedido do Rafael): achar os jogos repetidos e apagar o que sobra
// (servidor\repetidos.py) e exportar jogos para o cartao SD ou pen drive no computador (servidor\exportar.py).
// --------------------------------------------------------------------------
let esperaRepetidos = null;
let esperaExportar = null;
const LIMITE_DA_LISTA_DE_EXPORTAR = 200;

function abrirOrganizar() {
  abrirGaveta("gavetaOrganizar");
  mostrarRepetidos();
  if (!noCelular()) carregarExportar();
}

async function procurarRepetidos() {
  estado.repetidosMarcados = null;
  try {
    await pedir("/api/repetidos/procurar", "POST", {});
  } catch (falha) {
    recado(falha.message, true);
  }
  mostrarRepetidos();
}

async function mostrarRepetidos() {
  clearTimeout(esperaRepetidos);
  const status = $("#repetidosStatus");
  let r;
  try {
    r = await pedir("/api/repetidos");
  } catch (falha) {
    status.textContent = falha.message;
    return;
  }
  $("#btnProcurarRepetidos").disabled = !!r.rodando;
  if (r.rodando) {
    status.textContent = r.total ? `Comparando os arquivos… ${r.feitos} de ${r.total}.` : "Procurando…";
    // So enquanto a gaveta esta aberta: fechada, ninguem esta olhando.
    if (!$("#gavetaOrganizar").hidden) esperaRepetidos = setTimeout(mostrarRepetidos, 1000);
    return;
  }
  estado.lixeiraDosRepetidos = !!r.lixeira;
  estado.repetidos = r.resultado || null;
  desenharLixeiraDoArena(r.lixeiras_do_arena || []);
  if (!estado.repetidos) {
    status.textContent = r.erro || "Toque em Procurar repetidos.";
    $("#listaRepetidos").replaceChildren();
    $("#repetidosRodape").hidden = true;
    return;
  }
  desenharRepetidos();
}

function desenharRepetidos() {
  const res = estado.repetidos;
  const grupos = [...res.iguais, ...res.mesmo_jogo];
  if (!estado.repetidosMarcados) {
    estado.repetidosMarcados = new Set();
    for (const grupo of grupos) for (const item of grupo.itens) if (item.marcado) estado.repetidosMarcados.add(item.id);
  }
  const status = $("#repetidosStatus");
  if (!grupos.length) {
    status.textContent = "Nenhum repetido: cada jogo está uma vez só.";
    $("#listaRepetidos").replaceChildren();
    $("#repetidosRodape").hidden = true;
    return;
  }
  status.textContent = `${res.iguais.length} jogo(s) com cópias iguais (apagar as que sobram libera ` +
    `${formatarBytes(res.livra_bytes)}) e ${res.mesmo_jogo.length} com o mesmo jogo em arquivos diferentes.`;

  const lote = document.createDocumentFragment();
  for (const grupo of grupos) {
    const caixa = document.createElement("fieldset");
    caixa.className = "repetidos-grupo";
    const titulo = document.createElement("legend");
    titulo.textContent = grupo.tipo === "iguais"
      ? `${grupo.titulo} · ${grupo.plataforma_nome}: ${grupo.itens.length} cópias iguais`
      : `${grupo.titulo} · ${grupo.plataforma_nome}: o mesmo jogo em ${grupo.itens.length} arquivos diferentes`;
    caixa.append(titulo);
    for (const item of grupo.itens) {
      const linha = document.createElement("label");
      linha.className = "repetidos-item";
      const marca = document.createElement("input");
      marca.type = "checkbox";
      marca.dataset.id = item.id;
      marca.disabled = !item.apagavel;
      marca.checked = item.apagavel && estado.repetidosMarcados.has(item.id);
      const texto = document.createElement("span");
      const caminho = document.createElement("code");
      caminho.textContent = item.arquivo;            // dado de fora (nome de arquivo): sempre por textContent
      const meta = document.createElement("span");
      meta.className = "repetidos-meta";
      meta.textContent = ` ${formatarBytes(item.bytes)} · ${item.origem_rotulo}` +
        (item.arquivos > 1 ? ` · ${item.arquivos} arquivos` : "") +
        (item.fica ? " · fica (é a cópia que o ARENA guarda)" : "") +
        (item.motivo ? ` · ${item.motivo}` : "");
      texto.append(caminho, meta);
      linha.append(marca, texto);
      caixa.append(linha);
    }
    lote.append(caixa);
  }
  $("#listaRepetidos").replaceChildren(lote);
  $("#repetidosRodape").hidden = false;
  $("#repetidosConfirmar").hidden = true;
  $("#btnApagarRepetidos").hidden = false;
  $("#repetidosLixeira").textContent = estado.lixeiraDosRepetidos
    ? "Os apagados vão para a Lixeira do Windows: dá para desfazer por lá."
    : "Os apagados vão para a Lixeira do ARENA, no mesmo cartão ou disco: dá para devolver tudo. O espaço só fica " +
      "livre quando você esvazia a lixeira (logo abaixo).";
  mostrarTotalDosRepetidos();
}

function desenharLixeiraDoArena(lixeiras) {
  const arquivos = lixeiras.reduce((soma, l) => soma + l.arquivos, 0);
  const bytes = lixeiras.reduce((soma, l) => soma + l.bytes, 0);
  $("#blocoLixeiraArena").hidden = arquivos === 0;
  $("#lixeiraArenaTexto").textContent = `${arquivos} arquivo(s), ${formatarBytes(bytes)}. Devolver põe cada um de ` +
    "volta no lugar; esvaziar apaga de vez e libera o espaço.";
  $("#lixeiraConfirmar").hidden = true;
  $("#lixeiraAcoes").hidden = false;
}

async function mexerNaLixeiraDoArena(acao) {
  $("#lixeiraConfirmar").hidden = true;
  $("#lixeiraAcoes").hidden = false;
  try {
    const r = await pedir("/api/repetidos/lixeira", "POST", { acao });
    let texto = acao === "devolver"
      ? `${r.arquivos} arquivo(s) de volta no lugar.`
      : `Lixeira esvaziada: ${formatarBytes(r.bytes)} livres.`;
    if (r.erros.length) texto += ` Não deu: ${r.erros.join("; ")}.`;
    recado(texto, r.erros.length > 0);
    await carregarCatalogo();
  } catch (falha) {
    recado(falha.message, true);
  }
  mostrarRepetidos();
}

function bytesMarcadosDosRepetidos() {
  const vistos = new Map();
  for (const grupo of [...estado.repetidos.iguais, ...estado.repetidos.mesmo_jogo]) {
    for (const item of grupo.itens) if (estado.repetidosMarcados.has(item.id)) vistos.set(item.id, item.bytes);
  }
  return { quantos: vistos.size, bytes: [...vistos.values()].reduce((a, b) => a + b, 0) };
}

function mostrarTotalDosRepetidos() {
  const { quantos, bytes } = bytesMarcadosDosRepetidos();
  $("#repetidosTotal").textContent = quantos
    ? `${quantos} marcado(s): ${formatarBytes(bytes)}.`
    : "Nada marcado.";
  $("#btnApagarRepetidos").disabled = quantos === 0;
}

function pedirConfirmacaoDosRepetidos() {
  const { quantos, bytes } = bytesMarcadosDosRepetidos();
  if (!quantos) return;
  $("#repetidosTotal").textContent = `Apagar ${quantos} jogo(s) (${formatarBytes(bytes)})? ` +
    "Fica sempre pelo menos uma cópia de cada jogo.";
  $("#btnApagarRepetidos").hidden = true;
  $("#repetidosConfirmar").hidden = false;
  $("#btnCancelarRepetidos").focus();
}

async function apagarRepetidos() {
  const ids = [...estado.repetidosMarcados];
  $("#repetidosConfirmar").hidden = true;
  $("#btnApagarRepetidos").hidden = false;
  try {
    const r = await pedir("/api/repetidos/apagar", "POST", { jogos: ids });
    estado.repetidosMarcados = null;
    let texto = r.lixeira === "arena"
      ? `${r.apagados.length} jogo(s) na Lixeira do ARENA (${formatarBytes(r.bytes)}): esvazie a lixeira para liberar ` +
        "o espaço, ou devolva tudo."
      : `${r.apagados.length} jogo(s) apagado(s), ${formatarBytes(r.bytes)} livres` +
        (r.lixeira === "windows" ? " (na Lixeira do Windows)." : ".");
    if (r.erros.length) texto += ` Não deu para apagar: ${r.erros.join("; ")}.`;
    recado(texto, r.erros.length > 0);
    await carregarCatalogo();
    if (!noCelular()) carregarExportar();      // a lista do Exportar tambem perde os apagados
  } catch (falha) {
    recado(falha.message, true);
  }
  mostrarRepetidos();
}

// ---------- Exportar para o cartao SD (so no computador) ----------

async function carregarExportar() {
  clearTimeout(esperaExportar);
  let r;
  try {
    r = await pedir("/api/exportar");
  } catch (falha) {
    $("#exportarAndamento").textContent = falha.message;
    return;
  }
  const lista = $("#exportarDestino");
  const antes = lista.value;
  lista.replaceChildren(...(r.destinos.length ? r.destinos.map((d) => {
    const opcao = document.createElement("option");
    opcao.value = d.raiz;
    opcao.textContent = `${d.nome} (${d.raiz})` + (d.livre_mb != null ? ` · ${formatarMb(d.livre_mb)} livres` : "") +
      (d.tem_pasta ? " · já tem a pasta ARENA-jogos" : "");
    opcao.selected = d.raiz === antes;
    return opcao;
  }) : [Object.assign(document.createElement("option"), {
    value: "", textContent: "Nenhum cartão SD ou pen drive ligado: encaixe e toque em Procurar cartão de novo",
  })]));
  estado.exportarJogos = r.jogos || [];
  if (!estado.exportarMarcados) estado.exportarMarcados = new Set();
  desenharExportar();
  mostrarAndamentoDaExportacao(r.mudanca);
}

function desenharExportar() {
  const busca = normalizar(($("#exportarBusca").value || "").trim());
  const achados = estado.exportarJogos.filter((j) =>
    !busca || normalizar(`${j.titulo} ${j.plataforma_nome}`).includes(busca));
  estado.exportarVisiveis = achados.slice(0, LIMITE_DA_LISTA_DE_EXPORTAR);
  const lote = document.createDocumentFragment();
  for (const jogo of estado.exportarVisiveis) {
    const item = document.createElement("li");
    const linha = document.createElement("label");
    const marca = document.createElement("input");
    marca.type = "checkbox";
    marca.dataset.id = jogo.id;
    marca.checked = estado.exportarMarcados.has(jogo.id);
    const texto = document.createElement("span");
    texto.textContent = `${jogo.titulo} · ${jogo.plataforma_nome} · ${formatarMb(jogo.tamanho_mb)}`;
    linha.append(marca, texto);
    item.append(linha);
    lote.append(item);
  }
  if (achados.length > estado.exportarVisiveis.length) {
    const mais = document.createElement("li");
    mais.className = "explica";
    mais.textContent = `Mostrando ${estado.exportarVisiveis.length} de ${achados.length}: procure pelo nome para ` +
      "achar os outros.";
    lote.append(mais);
  }
  $("#listaExportar").replaceChildren(lote);
  mostrarTotalDaExportacao();
}

function mostrarTotalDaExportacao() {
  const porId = new Map(estado.exportarJogos.map((j) => [j.id, j]));
  const marcados = [...estado.exportarMarcados].filter((id) => porId.has(id));
  const mb = marcados.reduce((soma, id) => soma + (Number(porId.get(id).tamanho_mb) || 0), 0);
  $("#exportarTotal").textContent = marcados.length
    ? `${marcados.length} jogo(s) marcado(s), ${formatarMb(mb)}.` : "Nenhum jogo marcado.";
  $("#btnExportarCartao").disabled = marcados.length === 0 || !$("#exportarDestino").value;
}

function mostrarAndamentoDaExportacao(mudanca) {
  const texto = $("#exportarAndamento");
  if (!mudanca || (!mudanca.rodando && !mudanca.terminou_em)) {
    texto.textContent = "";
    return;
  }
  if (mudanca.rodando) {
    const pct = mudanca.bytes_total ? Math.floor(100 * mudanca.bytes_feitos / mudanca.bytes_total) : 0;
    texto.textContent = `Copiando ${mudanca.feitos + 1} de ${mudanca.total} (${pct}%): ${mudanca.atual}`;
    $("#btnExportarCartao").disabled = true;
    if (!$("#gavetaOrganizar").hidden) esperaExportar = setTimeout(acompanharExportacao, 1000);
    return;
  }
  const certos = mudanca.total - mudanca.erros.length;
  texto.textContent = `Pronto: ${certos} de ${mudanca.total} jogo(s) no cartão.` +
    (mudanca.erros.length ? ` Não foram: ${mudanca.erros.join("; ")}` : " Pode tirar o cartão (com segurança).");
}

async function acompanharExportacao() {
  try {
    const r = await pedir("/api/exportar");
    mostrarAndamentoDaExportacao(r.mudanca);
    if (!r.mudanca.rodando) carregarExportar();
  } catch (falha) {
    $("#exportarAndamento").textContent = falha.message;
  }
}

async function exportarMarcados() {
  const destino = $("#exportarDestino").value;
  if (!destino) { recado("Coloque o cartão SD ou o pen drive no computador e clique em Procurar cartão de novo.", true); return; }
  try {
    const r = await pedir("/api/exportar", "POST", { destino, jogos: [...estado.exportarMarcados] });
    mostrarAndamentoDaExportacao(r.mudanca);
  } catch (falha) {
    recado(falha.message, true);
  }
}

function ligarOrganizar() {
  $("#btnOrganizar").addEventListener("click", abrirOrganizar);
  $("#btnProcurarRepetidos").addEventListener("click", procurarRepetidos);
  $("#listaRepetidos").addEventListener("change", (evento) => {
    const marca = evento.target.closest("input[type=checkbox]");
    if (!marca) return;
    if (marca.checked) estado.repetidosMarcados.add(marca.dataset.id);
    else estado.repetidosMarcados.delete(marca.dataset.id);
    // O mesmo jogo pode estar em dois grupos (iguais e mesmo jogo): as duas caixas andam juntas.
    for (const outra of document.querySelectorAll(`#listaRepetidos input[data-id="${CSS.escape(marca.dataset.id)}"]`))
      outra.checked = marca.checked;
    $("#repetidosConfirmar").hidden = true;
    $("#btnApagarRepetidos").hidden = false;
    mostrarTotalDosRepetidos();
  });
  $("#btnApagarRepetidos").addEventListener("click", pedirConfirmacaoDosRepetidos);
  $("#btnDevolverLixeira").addEventListener("click", () => mexerNaLixeiraDoArena("devolver"));
  $("#btnEsvaziarLixeira").addEventListener("click", () => {
    $("#lixeiraAcoes").hidden = true;
    $("#lixeiraConfirmar").hidden = false;
    $("#btnCancelarEsvaziar").focus();
  });
  $("#btnConfirmarEsvaziar").addEventListener("click", () => mexerNaLixeiraDoArena("esvaziar"));
  $("#btnCancelarEsvaziar").addEventListener("click", () => {
    $("#lixeiraConfirmar").hidden = true;
    $("#lixeiraAcoes").hidden = false;
  });
  $("#btnConfirmarRepetidos").addEventListener("click", apagarRepetidos);
  $("#btnCancelarRepetidos").addEventListener("click", () => {
    $("#repetidosConfirmar").hidden = true;
    $("#btnApagarRepetidos").hidden = false;
    mostrarTotalDosRepetidos();
  });

  let atrasoBuscaExportar = null;
  $("#exportarBusca").addEventListener("input", () => {
    clearTimeout(atrasoBuscaExportar);
    atrasoBuscaExportar = setTimeout(desenharExportar, 150);
  });
  $("#listaExportar").addEventListener("change", (evento) => {
    const marca = evento.target.closest("input[type=checkbox]");
    if (!marca) return;
    if (marca.checked) estado.exportarMarcados.add(marca.dataset.id);
    else estado.exportarMarcados.delete(marca.dataset.id);
    mostrarTotalDaExportacao();
  });
  $("#btnExportarMarcarVisiveis").addEventListener("click", () => {
    for (const jogo of estado.exportarVisiveis || []) estado.exportarMarcados.add(jogo.id);
    desenharExportar();
  });
  $("#btnExportarLimpar").addEventListener("click", () => {
    estado.exportarMarcados = new Set();
    desenharExportar();
  });
  $("#exportarDestino").addEventListener("change", mostrarTotalDaExportacao);
  $("#btnExportarDestinos").addEventListener("click", carregarExportar);
  $("#btnExportarCartao").addEventListener("click", exportarMarcados);
}

// --------------------------------------------------------------------------
// Sincronizacao de recordes
// --------------------------------------------------------------------------

function mostrarPendentes(quantos) {
  const selo = $("#seloPendentes");
  selo.textContent = quantos;
  selo.hidden = quantos === 0;

  // O mesmo texto em Jogar junto e no Perfil (13/11/2026: o envio fica nos dois lugares).
  const texto = quantos === 0 ? "Está tudo enviado." : `${quantos} recorde(s) esperando para subir.`;
  for (const id of ["#statusPendentes", "#statusPendentesPerfil"]) {
    const linha = $(id);
    if (linha) linha.textContent = texto;
  }
}

async function enviarRecordes() {
  const botoes = [$("#btnEnviarPerfil"), $("#btnEnviarAgora")];
  for (const b of botoes) b.disabled = true;
  recado("Mandando…");

  try {
    const dados = await pedir("/api/sincronizar", "POST");
    mostrarPendentes(0);

    const online = dados.resultados.filter((r) => r.ok).map((r) => r.apelido);
    const fora = dados.resultados.filter((r) => !r.ok);

    recado(`${dados.enviados} enviados, ${dados.recebidos} recebidos` +
      (online.length ? ` · ${online.join(", ")}` : "") +
      (fora.length ? ` · sem resposta: ${fora.map((r) => r.apelido).join(", ")}` : ""));

    desenharAmigos(online);
    carregarRanking();
  } catch (falha) {
    recado(falha.message, true);
  } finally {
    for (const b of botoes) b.disabled = false;
  }
}

// --------------------------------------------------------------------------
// Recordes
// --------------------------------------------------------------------------

function formatarTempo(segundos) {
  const horas = Math.floor(segundos / 3600);
  const minutos = Math.floor((segundos % 3600) / 60);
  return horas > 0 ? `${horas} h ${minutos} min` : `${minutos} min`;
}

function desenharRanking(alvo, linhas, formatar, textoVazio) {
  const caixa = $(alvo);

  if (linhas.length === 0) {
    const paragrafo = document.createElement("p");
    paragrafo.className = "explica";
    paragrafo.textContent = textoVazio;
    caixa.replaceChildren(paragrafo);
    return;
  }

  const grupos = new Map();
  for (const linha of linhas) {
    if (!grupos.has(linha.jogo)) grupos.set(linha.jogo, []);
    grupos.get(linha.jogo).push(linha);
  }

  const lote = document.createDocumentFragment();

  for (const [jogo, entradas] of grupos) {
    const bloco = document.createElement("div");
    bloco.className = "ranking-jogo";

    const titulo = document.createElement("h3");
    titulo.className = "ranking-titulo";
    titulo.textContent = jogo;
    bloco.append(titulo);

    for (const entrada of entradas) {
      const linha = document.createElement("div");
      linha.className = "ranking-linha";

      const posicao = document.createElement("span");
      posicao.className = `ranking-pos ranking-pos--${entrada.posicao}`;
      posicao.textContent = entrada.posicao;

      const apelido = document.createElement("span");
      apelido.textContent = entrada.apelido;

      const valor = document.createElement("span");
      valor.className = "ranking-valor";
      valor.textContent = formatar(entrada);

      linha.append(posicao, apelido, valor);
      bloco.append(linha);
    }
    lote.append(bloco);
  }

  caixa.replaceChildren(lote);
}

async function carregarConquistas() {
  try {
    const dados = await pedir("/api/conquistas");
    const caixa = $("#listaConquistas");
    const jogadores = dados.jogadores || [];
    if (!jogadores.length) {
      caixa.textContent = "A turma ainda não desbloqueou nenhuma conquista.";
      return;
    }
    const lote = document.createDocumentFragment();
    for (const jogador of jogadores) {
      const bloco = document.createElement("section");
      bloco.className = "conquistas-jogador";
      const titulo = document.createElement("h3");
      titulo.textContent = `${jogador.apelido} · ${jogador.total} desbloqueada(s)`;
      bloco.append(titulo);
      for (const conquista of jogador.conquistas) {
        const item = document.createElement("div");
        item.className = `conquista${conquista.liberada ? " conquista--liberada" : ""}`;
        const icone = document.createElement("span");
        icone.className = "conquista-icone";
        icone.setAttribute("aria-hidden", "true");
        icone.textContent = conquista.liberada ? "★" : "○";
        const texto = document.createElement("span");
        texto.className = "conquista-texto";
        const nome = document.createElement("b");
        nome.textContent = conquista.nome;
        const descricao = document.createElement("small");
        descricao.textContent = conquista.descricao;
        texto.append(nome, descricao);
        item.append(icone, texto);
        bloco.append(item);
      }
      lote.append(bloco);
    }
    caixa.replaceChildren(lote);
  } catch (falha) { recado(falha.message, true); }
}

async function carregarRanking() {
  try {
    const dados = await pedir("/api/ranking");
    desenharRanking("#rankingPontos", dados.placar,
      (e) => e.pontos.toLocaleString("pt-BR"),
      "Ninguém registrou pontuação ainda. Jogue um jogo de TIC-80, WASM-4 ou LowRes NX e, no " +
      "painel do jogo, clique em Registrar pontos. O Enviar recordes, em Jogar junto, traz os dos amigos.");
    desenharRanking("#rankingTempo", dados.tempo,
      (e) => `${formatarTempo(e.segundos)} · ${e.partidas} partidas`,
      "Nenhuma partida registrada ainda. Partidas de menos de 30 segundos não contam.");
  } catch (falha) {
    recado(falha.message, true);
  }
}

async function carregarAcervo() {
  try {
    const dados = await pedir("/api/acervo");
    const lista = $("#listaAcervo");
    const consulta = $("#campoBuscaAcervo")?.value.trim().toLocaleLowerCase() || "";
    const todos = dados.itens || [];
    const itens = todos.filter((item) => !consulta ||
      `${item.titulo} ${item.plataforma} ${item.descricao} ${item.fonte_nome}`
        .toLocaleLowerCase().includes(consulta));
    $("#acervoVazio").hidden = itens.length > 0;
    const fontes = $("#listaFontesAcervo");
    if (fontes) {
      fontes.replaceChildren();
      for (const fonte of (dados.fontes || [])) {
        const selo = document.createElement("span");
        selo.className = "acervo-fonte-selo";
        selo.textContent = `Fonte: ${fonte.nome}`;
        fontes.append(selo);
      }
    }
    const lote = document.createDocumentFragment();
    for (const item of itens) {
      const linha = document.createElement("li");
      linha.className = "controle";
      const texto = document.createElement("span");
      texto.className = "controle-nome";
      texto.textContent = `${item.titulo} · ${item.plataforma}`;
      const nota = document.createElement("span");
      nota.className = "controle-nota";
      nota.textContent = !item.autorizado
        ? `Rascunho · autorização pendente · ${item.licenca}`
        : item.instalado
          ? `Instalado · ${item.licenca}`
          : `${item.fonte_nome} · ${item.licenca}`;
      const acoes = document.createElement("div");
      acoes.className = "controle-acoes";
      const botao = document.createElement("button");
      botao.className = "botao";
      botao.type = "button";
      botao.textContent = item.instalado ? "Instalado" : "Instalar";
      botao.disabled = item.instalado || !item.autorizado;
      botao.addEventListener("click", async () => {
        botao.disabled = true;
        botao.textContent = "Baixando…";
        try {
          const resultado = await pedir("/api/acervo/instalar", "POST", { id: item.id });
          recado(`${resultado.titulo} instalado com segurança.`);
          await carregarCatalogo();
          await carregarAcervo();
        } catch (falha) {
          botao.disabled = false;
          botao.textContent = "Instalar";
          recado(falha.message, true);
        }
      });
      const editar = document.createElement("button");
      editar.className = "botao";
      editar.type = "button";
      editar.textContent = "Editar";
      editar.addEventListener("click", () => abrirEditorAcervo(item));
      const remover = document.createElement("button");
      remover.className = "botao botao--perigo";
      remover.type = "button";
      remover.textContent = "Remover";
      remover.addEventListener("click", async () => {
        if (!window.confirm(`Remover “${item.titulo}” do acervo? O arquivo local não será apagado.`)) return;
        try {
          await pedir("/api/acervo/remover", "POST", { id: item.id });
          recado("Item removido do acervo. O arquivo local foi preservado.");
          await carregarAcervo();
        } catch (falha) {
          recado(falha.message, true);
        }
      });
      acoes.append(botao);
      linha.append(texto, nota, acoes);
      lote.append(linha);
    }
    lista.replaceChildren(lote);
  } catch (falha) {
    recado(falha.message, true);
  }
}

let atrasoBiblioteca = null;
let atrasoAcervo = null;

// Como colocar jogos (pedido do Rafael, 02/10/2026): console por console,
// que arquivo serve, onde vai, se pode ser .zip e se precisa de BIOS.
// Os jogos baixados (auditoria 4, 22/10/2026; servidor\baixados.py): o ARENA
// acha os jogos na pasta de downloads e leva cada um para a prateleira certa
// so quando a pessoa toca em "Levar para o ARENA".
async function abrirBaixados() {
  abrirGaveta("gavetaBaixados");
  const situacao = $("#estadoBaixados");
  const lista = $("#listaBaixados");
  situacao.textContent = "Procurando nos downloads...";
  lista.replaceChildren();
  try {
    const dados = await pedir("/api/baixados");
    if (dados.sem_permissao) {
      situacao.textContent = "O ARENA ainda não pode ver os arquivos do celular. Para deixar: " +
        "Ajustes → Máquina → Deixar o ARENA ver os arquivos. Depois, volte aqui.";
      return;
    }
    desenharPastasDeProcura(dados.escolhidas || [], dados.celular_inteiro || "");
    const biosAchadas = dados.bios || [];
    $("#tituloBiosBaixadas").hidden = !biosAchadas.length;
    $("#listaBiosBaixadas").hidden = !biosAchadas.length;
    $("#listaBiosBaixadas").replaceChildren(...biosAchadas.map(desenharBiosBaixada));
    const pastas = [...(dados.pastas || []), ...(dados.escolhidas || [])].join(", ") || "nenhuma pasta de downloads";
    if (!(dados.jogos || []).length) {
      situacao.textContent = "Não achei jogos em " + pastas + "." +
        (biosAchadas.length ? " Achei BIOS: veja abaixo." : " Baixe o jogo e toque em Procurar de novo, " +
          "ou veja Como colocar jogos.");
      return;
    }
    situacao.textContent = "Achei " + dados.jogos.length + (dados.jogos.length === 1 ? " jogo" : " jogos") +
      (biosAchadas.length ? " e " + biosAchadas.length + " BIOS" : "") + " em " + pastas + ".";
    lista.replaceChildren(...dados.jogos.map(desenharBaixado));
  } catch (falha) {
    situacao.textContent = falha.message;
  }
}

function desenharBaixado(jogo) {
  const item = document.createElement("li");
  const nome = document.createElement("span");
  nome.className = "nome";
  nome.textContent = jogo.nome + " (" + jogo.tamanho + ")";
  const campo = document.createElement("label");
  campo.className = "campo";
  const rotulo = document.createElement("span");
  rotulo.textContent = "Console";
  const escolha = document.createElement("select");
  if (!jogo.sugestao) {
    const vazio = document.createElement("option");
    vazio.value = "";
    vazio.textContent = "Escolha o console";
    escolha.append(vazio);
  }
  for (const opcao of jogo.opcoes || []) {
    const item = document.createElement("option");
    item.value = opcao.id;
    item.textContent = opcao.nome;
    escolha.append(item);
  }
  escolha.value = jogo.sugestao || "";
  campo.append(rotulo, escolha);
  const levar = document.createElement("button");
  levar.className = "botao botao--principal";
  levar.type = "button";
  levar.textContent = "Levar para o ARENA";
  levar.addEventListener("click", async () => {
    if (!escolha.value) {
      recado("Escolha de qual console é o jogo.", true);
      escolha.focus();
      return;
    }
    levar.disabled = true;
    try {
      const resposta = await pedir("/api/baixados/levar", "POST", { arquivo: jogo.arquivo, console: escolha.value });
      const console = escolha.options[escolha.selectedIndex].textContent;
      // O que ainda falta para o jogo abrir (a BIOS do console...), com o que fazer: dito na hora.
      const falta = resposta.falta ? " Atenção: " + resposta.falta : "";
      item.replaceChildren(Object.assign(document.createElement("span"), {
        className: "nome", textContent: jogo.nome + ": pronto, foi para o " + console + "." + falta,
      }));
      recado(jogo.nome + " foi para o " + console + ". Já está na lista." + falta, Boolean(falta));
      await carregarCatalogo();
    } catch (falha) {
      levar.disabled = false;
      recado(falha.message, true);
    }
  });
  item.append(nome, campo, levar);
  return item;
}

// As BIOS achadas nos downloads ou nas pastas escolhidas (10/11/2026): vao para a pasta BIOS do ARENA, que as poe no
// lugar do console de cada uma.
function desenharBiosBaixada(achada) {
  const item = document.createElement("li");
  const nome = document.createElement("span");
  nome.className = "nome";
  nome.textContent = achada.nome + " (" + achada.tamanho + "): " +
    (achada.certeza === "marca" ? "é a BIOS " + achada.bios + ", conferida."
                                : "parece a BIOS " + achada.bios + " (pelo nome).");
  const levar = document.createElement("button");
  levar.className = "botao botao--principal";
  levar.type = "button";
  levar.textContent = "Levar para o ARENA";
  levar.addEventListener("click", async () => {
    levar.disabled = true;
    try {
      const resposta = await pedir("/api/baixados/levar-bios", "POST", { arquivo: achada.arquivo });
      const instaladas = resposta.instaladas || [];
      const texto = instaladas.length
        ? achada.nome + ": pronto, a BIOS já está no lugar (" + instaladas.join(", ") + ")."
        : achada.nome + ": foi para a pasta BIOS do ARENA. Se o console ainda pedir a BIOS, veja o aviso dele.";
      item.replaceChildren(Object.assign(document.createElement("span"), { className: "nome", textContent: texto }));
      recado(texto);
      await carregarCatalogo();
    } catch (falha) {
      levar.disabled = false;
      recado(falha.message, true);
    }
  });
  item.append(nome, levar);
  return item;
}

// As pastas a mais onde procurar (ate 5), com o botao de tirar.
function desenharPastasDeProcura(escolhidas, celularInteiro) {
  $("#btnCelularInteiro").hidden = !celularInteiro || escolhidas.includes(celularInteiro);
  $("#btnCelularInteiro").dataset.pasta = celularInteiro;
  $("#listaPastasDeProcura").replaceChildren(...escolhidas.map((pasta) => {
    const item = document.createElement("li");
    const nome = document.createElement("span");
    nome.className = "nome";
    nome.textContent = pasta;
    const tirar = document.createElement("button");
    tirar.className = "botao";
    tirar.type = "button";
    tirar.textContent = "Tirar";
    tirar.setAttribute("aria-label", "Parar de procurar em " + pasta);
    tirar.addEventListener("click", () => mudarPastaDeProcura(pasta, true));
    item.append(nome, tirar);
    return item;
  }));
}

async function mudarPastaDeProcura(pasta, tirar) {
  try {
    await pedir("/api/baixados/pasta", "POST", { pasta, tirar: Boolean(tirar) });
    $("#campoPastaDeProcura").value = "";
    await abrirBaixados();
  } catch (falha) {
    recado(falha.message, true);
  }
}

async function abrirComoColocar() {
  abrirGaveta("gavetaComoColocar");
  const lista = $("#listaComoColocar");
  try {
    const dados = await pedir("/api/como-colocar");
    estado.comoColocar = dados.consoles || [];
    estado.pastaBios = dados.pasta_bios || "BIOS";
    estado.formatoDoDisco = (dados.formato_do_disco || "").toUpperCase();
    const escolhido = lista.value || (estado.filtroPlataforma || "");
    const ordem = [...estado.comoColocar].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    lista.replaceChildren(...ordem.map((console) => {
      const opcao = document.createElement("option");
      opcao.value = console.id;
      opcao.textContent = console.nome;
      return opcao;
    }));
    if (escolhido && estado.comoColocar.some((c) => c.id === escolhido)) lista.value = escolhido;
    desenharComoColocar();
  } catch (falha) {
    recado(falha.message, true);
  }
}

function desenharComoColocar() {
  const console = (estado.comoColocar || []).find((c) => c.id === $("#listaComoColocar").value);
  const cartao = $("#cartaoComoColocar");
  if (!console) { cartao.replaceChildren(); return; }
  const lista = document.createElement("dl");
  const linha = (rotulo, ...conteudo) => {
    const termo = document.createElement("dt");
    termo.textContent = rotulo;
    const valor = document.createElement("dd");
    valor.append(...conteudo);
    lista.append(termo, valor);
  };
  const codigo = (texto) => { const c = document.createElement("code"); c.textContent = texto; return c; };

  const abrir = document.createElement("button");
  abrir.className = "botao";
  abrir.type = "button";
  abrir.textContent = "Abrir a pasta";
  abrir.addEventListener("click", async () => {
    try {
      await pedir("/api/pasta/abrir", "POST", { plataforma: console.id });
      recado("Pasta aberta. Ponha o jogo lá dentro e toque em Atualizar lista.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });
  // No Android, a pasta com o nome que o aluno ve no gerenciador de arquivos
  // do celular e no computador pelo cabo (auditoria 4, 23/10/2026).
  const noAparelho = estado.sistemaDoComputador === "android" && console.pasta_no_aparelho;
  linha("Pasta", codigo(noAparelho || console.pasta), " ", abrir);
  if (noAparelho && /^Armazenamento interno|^Cartão de memória/.test(noAparelho)) {
    // "No PC" (e nao "no computador"): no Android, a tela troca "computador"
    // por "aparelho" (falarDeAparelho), e aqui e' mesmo o computador. O
    // <code> fica de fora da troca.
    linha("No PC, pelo cabo USB", codigo("Este Computador › (o celular) › " + noAparelho));
  }
  linha("Arquivos que servem", console.formatos.join("  ") || "—");
  linha("Como guardar", console.como);
  linha(console.zip_titulo, console.zip_texto);
  // FAT32 não guarda arquivo maior que 4 GB: o aviso vem ANTES de copiar,
  // só nos consoles de jogo grande (auditoria 3, Fase 6).
  if (console.jogo_grande && estado.formatoDoDisco === "FAT32") {
    const aviso = document.createElement("strong");
    aviso.className = "bios-falta";
    aviso.textContent = "Este pen drive está em FAT32 (o jeito como ele organiza os arquivos). " +
      "No FAT32, nenhum arquivo passa de 4 GB: é como uma gaveta onde caixa grande não entra. " +
      "Muitos jogos deste console são maiores: a cópia para no meio ou o Windows recusa. " +
      "Para eles, o pen drive precisa estar em exFAT, um jeito sem esse limite. Para mudar, " +
      "é preciso formatar. Formatar apaga tudo: copie seus arquivos antes. Passo a passo: " +
      "guia 1-COMECAR.md, Parte A, passo 2.";
    linha("Atenção", aviso);
  }
  if (console.bios) {
    // O servidor confere a marca de cada BIOS (servidor/bios.py): certa,
    // de outra versao (pode funcionar), presente (marca desconhecida) ou falta.
    const ESTADOS_BIOS = {
      certa: ["bios-ok", "✔", "(ativa, versão certa)"],
      testada: ["bios-ok", "✔", "(ativa, versão testada)"],
      presente: ["bios-ok", "✔", "(ativa)"],
      outra: ["bios-outra", "⚠", "(ativa, mas é outra versão: pode funcionar; se der problema, troque pela certa)"],
      falta: ["bios-falta", "✘", "(falta)"],
    };
    const itens = document.createElement("ul");
    for (const arquivo of console.bios.arquivos || []) {
      const item = document.createElement("li");
      const [classe, sinal, texto] = ESTADOS_BIOS[arquivo.estado] ||
        (arquivo.tem ? ESTADOS_BIOS.presente : ESTADOS_BIOS.falta);
      item.className = classe;
      item.textContent = `${sinal} ${arquivo.arquivo} ${texto}`;
      itens.append(item);
    }
    const situacao = document.createElement("strong");
    situacao.className = console.bios.tem ? "bios-ok" : console.bios.opcional ? "" : "bios-falta";
    situacao.textContent = console.bios.tem ? " Ativa."
      : console.bios.opcional ? " Não está (o console abre sem ela)."
      : console.bios.so_para_alguns ? " Falta (só esses jogos precisam)." : " Ainda falta.";
    // Onde por: a prateleira do console na pasta BIOS do ARENA. O ARENA
    // reconhece a versao pela marca e instala onde o emulador procura.
    const prateleira = console.bios.prateleira || estado.pastaBios;
    const ondeFica = document.createElement("span");
    ondeFica.append(" Fica na pasta ", codigo(prateleira), console.bios.tem ? "." :
      ": ponha o arquivo lá (com qualquer nome, ou o .zip em que ele veio) e clique em Conferir.");
    const botaoPasta = document.createElement("button");
    botaoPasta.className = "botao";
    botaoPasta.type = "button";
    botaoPasta.textContent = "Abrir a pasta da BIOS";
    botaoPasta.addEventListener("click", () => abrirPastaDaBios({ console: console.id }));
    const botaoConferir = document.createElement("button");
    botaoConferir.className = "botao";
    botaoConferir.type = "button";
    botaoConferir.textContent = "Conferir";
    botaoConferir.addEventListener("click", async () => {
      await conferirBios();
      await abrirComoColocar();      // redesenha com a situacao nova
    });
    const acoes = document.createElement("div");
    acoes.className = "controle-acoes";
    acoes.append(botaoPasta, botaoConferir);
    linha("BIOS", console.bios.texto, situacao,
          (console.bios.arquivos || []).length ? itens : "", ondeFica, acoes);
  } else {
    linha("BIOS", "Não precisa.");
  }
  linha("Exemplo", codigo(console.exemplo));
  if (console.emulador) linha("Emulador", `${console.emulador} (já vem no ARENA)`);
  if (console.dica) linha("Dica", console.dica);
  cartao.replaceChildren(lista);
}

// Capas de todos os jogos que estão sem (pedido do Rafael, 02/10/2026). O
// servidor busca em segundo plano; a tela só acompanha. Clicar de novo para.
async function buscarCapasQueFaltam() {
  const botao = $("#btnBuscarCapas");
  if (estado.buscandoCapas) {
    try { await pedir("/api/capas/parar", "POST", {}); } catch (falha) { /* já acabou */ }
    return;
  }
  estado.buscandoCapas = true;
  botao.textContent = "Parar a busca de capas";
  try {
    let situacao = await pedir("/api/capas/buscar-faltando", "POST", {});
    while (situacao.rodando) {
      const conta = situacao.total
        ? ` ${situacao.feitos} de ${situacao.total} (${situacao.achados} achada(s))` : "";
      recado(`Buscando capas…${conta}${situacao.atual ? " — " + situacao.atual : ""}`, false, 2500);
      await new Promise((pronto) => setTimeout(pronto, 1000));
      situacao = await pedir("/api/capas/progresso");
    }
    await carregarCatalogo();
    recado(situacao.total
      ? `Capas: achei ${situacao.achados} das ${situacao.total} que faltavam.`
      : "Todos os jogos já têm capa.");
  } catch (falha) {
    recado(falha.message, true);
  } finally {
    estado.buscandoCapas = false;
    botao.textContent = "Buscar capas que faltam";
  }
}

async function carregarBibliotecaOnline() {
  const consulta = $("#campoBuscaOnline").value.trim();
  const lista = $("#listaBibliotecaOnline");
  const status = $("#bibliotecaOnlineStatus");
  if (consulta.length < 2) {
    lista.replaceChildren();
    status.textContent = "Digite pelo menos 2 letras para pesquisar.";
    return;
  }
  status.textContent = "Procurando na biblioteca autorizada…";
  try {
    const dados = await pedir("/api/biblioteca-online?q=" + encodeURIComponent(consulta));
    const itens = dados.itens || [];
    const consoles = (dados.consoles || []).join(", ") || "MS-DOS";
    $("#consolesDaBiblioteca").textContent = consoles;
    const lote = document.createDocumentFragment();
    for (const item of itens) {
      const linha = document.createElement("li");
      linha.className = "controle";
      const nome = document.createElement("span");
      nome.className = "controle-nome";
      nome.textContent = item.titulo;
      const nota = document.createElement("span");
      nota.className = "controle-nota";
      nota.textContent = `${item.fonte} · ${item.tamanho ? formatarBytes(item.tamanho) : "tamanho não informado"}`;
      if (item.plataforma_nome) nota.textContent += ` · ${item.plataforma_nome}`;
      const progresso = document.createElement("div");
      progresso.className = "download-progresso";
      progresso.setAttribute("role", "progressbar");
      progresso.setAttribute("aria-label", `Instalando ${item.titulo}`);
      progresso.hidden = true;
      const botao = document.createElement("button");
      botao.className = "botao botao--principal";
      botao.type = "button";
      botao.textContent = "Instalar";
      botao.addEventListener("click", async () => {
        botao.disabled = true;
        botao.textContent = "Instalando…";
        progresso.hidden = false;
        progresso.classList.add("download-progresso--ativo");
        try {
          const resultado = await pedir("/api/biblioteca-online/instalar", "POST", {
            id: item.id, arquivo: item.arquivo, plataforma: item.plataforma,
          });
          botao.textContent = "Instalado";
          progresso.classList.remove("download-progresso--ativo");
          progresso.classList.add("download-progresso--concluido");
          recado(`${resultado.titulo} instalado na biblioteca.`);
          await carregarCatalogo();
          await carregarAcervo();
        } catch (falha) {
          botao.disabled = false;
          botao.textContent = "Instalar";
          progresso.hidden = true;
          progresso.classList.remove("download-progresso--ativo");
          recado(falha.message, true);
        }
      });
      linha.append(nome, nota, progresso, botao);
      lote.append(linha);
    }
    lista.replaceChildren(lote);
    // Achado de 02/10/2026: o Rafael procurou "Mario" para o Super Nintendo
    // e voltou "um monte de coisa aleatória" (a busca olhava a descrição).
    // Agora a busca é só no nome, e o vazio explica o porquê.
    status.textContent = itens.length
      ? `${itens.length} jogo(s) encontrado(s), todos com "${consulta}" no nome.`
      : `Nenhum jogo livre com "${consulta}" no nome. A biblioteca online só tem jogos de ` +
        `${consoles} que os autores deixam distribuir de graça. Mario, Sonic, Pokémon e outros ` +
        "jogos de empresas não são livres: se você tem o jogo, veja como colocar no ARENA " +
        "(botão Como colocar jogos, na barra da esquerda).";
  } catch (falha) {
    status.textContent = "A biblioteca online está indisponível no momento.";
    recado(falha.message, true);
  }
}

// --------------------------------------------------------------------------
// Jogos livres por console (servidor\biblioteca_livre.py, 15/10/2026)
// --------------------------------------------------------------------------
// A lista curada: cada console vira uma seção que abre e fecha. Os jogos que
// pedem um aceite (os do mamedev.org: "só para uso não comercial") só baixam
// com a caixinha da seção marcada -- e o servidor confere de novo.

async function carregarBibliotecaLivre() {
  const caixa = $("#listaLivresPorConsole");
  if (!caixa) return;
  let dados;
  try {
    dados = await pedir("/api/biblioteca-livre");
  } catch (falha) {
    caixa.textContent = `A lista de jogos livres não abriu: ${falha.message}`;
    return;
  }
  const abertos = new Set([...caixa.querySelectorAll("details[open]")].map((d) => d.dataset.console));
  const porConsole = new Map();
  for (const jogo of dados.jogos || []) {
    if (!porConsole.has(jogo.console)) porConsole.set(jogo.console, []);
    porConsole.get(jogo.console).push(jogo);
  }
  const lote = document.createDocumentFragment();
  for (const [idConsole, jogos] of porConsole) {
    const grupo = document.createElement("details");
    grupo.className = "detalhe-avancado";
    grupo.dataset.console = idConsole;
    grupo.open = abertos.has(idConsole);
    const titulo = document.createElement("summary");
    titulo.className = "grupo-titulo";
    const instalados = jogos.filter((j) => j.instalado).length;
    titulo.textContent = `${jogos[0].console_nome} · ${jogos.length} jogo(s)` +
      (instalados ? ` · ${instalados} instalado(s)` : "");
    grupo.append(titulo);
    // Uma caixinha por aceite diferente (na prática, uma por console).
    const caixinhas = new Map();
    for (const texto of new Set(jogos.map((j) => j.aceite).filter(Boolean))) {
      const rotulo = document.createElement("label");
      rotulo.className = "opcao acervo-autorizacao";
      const marcar = document.createElement("input");
      marcar.type = "checkbox";
      const frase = document.createElement("span");
      frase.textContent = texto;
      rotulo.append(marcar, frase);
      grupo.append(rotulo);
      caixinhas.set(texto, marcar);
    }
    const lista = document.createElement("ul");
    lista.className = "controles";
    for (const jogo of jogos) {
      const linha = document.createElement("li");
      linha.className = "controle";
      const nome = document.createElement("span");
      nome.className = "controle-nome";
      nome.textContent = jogo.ano ? `${jogo.titulo} (${jogo.ano})` : jogo.titulo;
      const nota = document.createElement("span");
      nota.className = "controle-nota";
      nota.textContent = `${jogo.descricao} ${jogo.autor} · licença: ${jogo.licenca} · ` +
        formatarBytes(jogo.tamanho);
      const botao = document.createElement("button");
      botao.className = jogo.instalado ? "botao" : "botao botao--principal";
      botao.type = "button";
      botao.textContent = jogo.instalado ? "Instalado" : "Baixar";
      botao.disabled = jogo.instalado;
      botao.addEventListener("click", async () => {
        const marcar = jogo.aceite ? caixinhas.get(jogo.aceite) : null;
        if (marcar && !marcar.checked) {
          recado("Para baixar, marque antes a caixinha deste console.", true);
          marcar.focus();
          return;
        }
        botao.disabled = true;
        botao.textContent = "Baixando…";
        try {
          const resultado = await pedir("/api/biblioteca-livre/instalar", "POST",
            { id: jogo.id, aceite: Boolean(marcar && marcar.checked) });
          botao.textContent = "Instalado";
          botao.className = "botao";
          recado(`${resultado.titulo} instalado: já está na lista de ${jogo.console_nome}.`);
          await carregarCatalogo();
        } catch (falha) {
          botao.disabled = false;
          botao.textContent = "Baixar";
          recado(falha.message, true);
        }
      });
      linha.append(nome, nota, botao);
      lista.append(linha);
    }
    grupo.append(lista);
    lote.append(grupo);
  }
  caixa.replaceChildren(lote);
}

function preencherCampo(id, valor = "") {
  const campo = $(id);
  if (campo) campo.value = valor;
}

function abrirEditorAcervo(item = null) {
  $("#tituloAcervoEditor").textContent = item ? "Editar jogo autorizado" : "Adicionar jogo autorizado";
  preencherCampo("#acervoId", item?.id || "");
  preencherCampo("#acervoTitulo", item?.titulo || "");
  preencherCampo("#acervoPlataforma", item?.plataforma || "");
  preencherCampo("#acervoDescricao", item?.descricao || "");
  preencherCampo("#acervoLicenca", item?.licenca || "");
  preencherCampo("#acervoFonte", item?.fonte || "");
  preencherCampo("#acervoUrl", item?.url || "");
  preencherCampo("#acervoDestino", item?.destino || "");
  preencherCampo("#acervoSha256", item?.sha256 || "");
  $("#acervoAutorizado").checked = Boolean(item?.autorizado);
  $("#acervoEditorStatus").textContent = "";
  $("#modalAcervo").hidden = false;
  $("#acervoTitulo").focus();
}

function lerEditorAcervo() {
  return {
    id: $("#acervoId").value.trim(),
    titulo: $("#acervoTitulo").value.trim(),
    plataforma: $("#acervoPlataforma").value.trim(),
    descricao: $("#acervoDescricao").value.trim(),
    licenca: $("#acervoLicenca").value.trim(),
    fonte: $("#acervoFonte").value.trim(),
    url: $("#acervoUrl").value.trim(),
    destino: $("#acervoDestino").value.trim(),
    sha256: $("#acervoSha256").value.trim().toLowerCase(),
    autorizado: $("#acervoAutorizado").checked,
  };
}

// --------------------------------------------------------------------------
// Eventos
// --------------------------------------------------------------------------

function abrirGaveta(id) {
  fecharDetalhes();
  for (const gaveta of document.querySelectorAll(".gaveta")) {
    gaveta.hidden = gaveta.id !== id;
  }
  if (id === "gavetaAjustes" && noCelular()) mostrarAparelho();          // Maquina ja era a aba aberta: volta a ler
}

// Teclado: a janela (.modal) ou gaveta (.gaveta) que aparece leva o foco
// para dentro dela; a que some devolve o foco para quem a abriu. Antes
// (auditoria 3, Fase 7), o foco ficava atras da janela: as janelas estao no
// fim da pagina, e quem usa so o teclado passava com Tab pela tela inteira
// ate chegar nos botoes dela. Um observador so, para todas as janelas -- as
// que abrem por clique, por Esc, pelo assistente ou pelo proprio codigo.
const FOCAVEIS = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), ' +
  'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Com uma janela (.modal) aberta, ou com uma gaveta (.gaveta) que cobre a tela inteira (o celular), o resto da tela nao
// pode ser alcancado pelo Tab nem pelo leitor de tela (TalkBack, NVDA): fica "inert". Medido em 25/10/2026 no A12
// (ferramentas\auditoria_celular.py): o fundo continuava exposto atras de TODAS as gavetas e janelas. Numa tela larga a
// gaveta e' um painel do lado e a biblioteca segue usavel com o mouse, entao la nada muda. O recado, o aviso e a faixa de
// "sem servidor" ficam fora do fundo de proposito: precisam ser lidos com a janela aberta.
const FUNDO_DA_TELA = "header.painel-topo, main.corpo, #faixaTeclas";

function isolarOFundo() {
  const abertos = (seletor) => [...document.querySelectorAll(seletor)].filter((el) => !el.hidden);
  const janela = abertos(".modal").pop();
  const gaveta = abertos(".gaveta").pop();
  const cobreATela = (el) => el.getBoundingClientRect().width >= window.innerWidth - 2;
  const topo = janela || (gaveta && cobreATela(gaveta) ? gaveta : null);
  for (const el of document.querySelectorAll(FUNDO_DA_TELA)) el.inert = !!topo;
  // as outras janelas e gavetas abertas (uma janela por cima de uma gaveta) ficam atras da de cima
  for (const el of document.querySelectorAll(".modal, .gaveta")) el.inert = !!topo && !el.hidden && el !== topo;
}

function ligarFocoDasJanelas() {
  const voltarPara = new Map();
  const visivel = (el) => el.offsetParent !== null || el.getClientRects().length > 0;
  window.addEventListener("resize", isolarOFundo);
  new MutationObserver((mudancas) => {
    // primeiro o isolamento: devolver o foco a quem abriu a janela so funciona depois de o fundo deixar de ser inert
    isolarOFundo();
    for (const { target: painel } of mudancas) {
      if (!painel.matches(".modal, .gaveta")) continue;   // botoes e avisos nao
      if (!painel.hidden && !voltarPara.has(painel)) {
        const quemAbriu = document.activeElement;
        voltarPara.set(painel, quemAbriu && quemAbriu !== document.body ? quemAbriu : null);
        // Depois de a janela se desenhar (setTimeout, e nao
        // requestAnimationFrame, que nao roda com a pagina escondida); se o
        // codigo dela ja pos o foco num campo (o apelido, os pontos...), fica
        // onde ele pos.
        setTimeout(() => {
          if (painel.hidden || painel.contains(document.activeElement)) return;
          const primeiro = [...painel.querySelectorAll(FOCAVEIS)].find(visivel);
          if (primeiro) primeiro.focus();
        }, 30);
      } else if (painel.hidden && voltarPara.has(painel)) {
        const quemAbriu = voltarPara.get(painel);
        voltarPara.delete(painel);
        const focoFicouDentro = painel.contains(document.activeElement) ||
          document.activeElement === document.body;
        if (quemAbriu && focoFicouDentro && document.contains(quemAbriu) && visivel(quemAbriu)) {
          quemAbriu.focus();
        }
      }
    }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
}

function ligarEventos() {
  // Um ouvinte para o trilho inteiro, em vez de um por botao.
  $(".trilho").addEventListener("click", (evento) => {
    const botao = evento.target.closest(".trilho-item");
    if (!botao) return;
    estado.filtroPlataforma = botao.dataset.plataforma || "";
    estado.limite = PASSO_LIMITE;
    for (const item of document.querySelectorAll(".trilho-item")) {
      item.classList.toggle("ativo", item === botao);
    }
    // Favoritos da lista de consoles: os favoritos de todos os consoles. Saindo dele para um console, volta a mostrar
    // todos os jogos daquele console.
    if (botao.dataset.favoritos) marcarFiltroRapido("favoritos");
    else if (estado.filtroRapido === "favoritos") marcarFiltroRapido("todos");
    desenharJogos();
  });

  // Um ouvinte para a lista inteira de jogos.
  $("#listaJogos").addEventListener("click", (evento) => {
    const alvo = evento.target.closest("[data-acao]");
    const item = evento.target.closest(".jogo");
    if (item) {
      selecionarJogo(acharJogo(item.dataset.jogo));
      if (!alvo) abrirDetalhes();
    }
    if (!alvo) return;
    const jogo = acharJogo(alvo.closest(".jogo").dataset.jogo);
    if (!jogo) return;
    if (alvo.dataset.acao === "favorito") { alternarFavorito(jogo); return; }
    if (alvo.dataset.acao === "jogar") jogar(jogo);
    if (alvo.dataset.acao === "placar") abrirPlacar(jogo);
    if (alvo.dataset.acao === "gerir") abrirGaveta_jogo(jogo);
    if (alvo.dataset.acao === "dupla") abrirPartida(jogo);
  });

  // Busca com atraso: sem isso, cada tecla redesenharia a lista inteira.
  let atrasoBusca = null;
  $("#campoBusca").addEventListener("input", (evento) => {
    const texto = evento.target.value;
    clearTimeout(atrasoBusca);
    atrasoBusca = setTimeout(() => {
      estado.busca = texto;
      estado.limite = PASSO_LIMITE;
      desenharJogos();
    }, 130);
  });

  $("#avisoVoltarAoJogo").addEventListener("click", voltarAoJogo);

  // A barra do jogo na tela estreita: a alca abre, o Fechar fecha, e tocar fora dela (no topo ou na lista) tambem.
  $("#btnAbrirDetalhes").addEventListener("click", abrirDetalhes);
  $("#btnFecharDetalhes").addEventListener("click", () => fecharDetalhes({ devolverFoco: true }));
  for (const fora of document.querySelectorAll("header.painel-topo, main.corpo")) {
    fora.addEventListener("click", (evento) => {
      if (!detalhesAbertos() || evento.target.closest("#detalhesJogo, #btnAbrirDetalhes, #listaJogos .jogo")) return;
      fecharDetalhes();
    });
  }
  // Girou o celular: a barra vira pagina (ou a pagina vira barra), e so a pagina cobre a lista.
  if (window.matchMedia) {
    const medida = matchMedia(TELA_ESTREITA);
    const aoMudar = () => { $(".conteudo").inert = detalhesAbertos() && !medida.matches; };
    if (medida.addEventListener) medida.addEventListener("change", aoMudar);
  }

  $("#btnFavoritarSelecionado").addEventListener("click", async () => {
    if (!estado.jogoSelecionado) return;
    await alternarFavorito(estado.jogoSelecionado);
    desenharDetalhes();
  });
  $("#btnListaOuGrade").addEventListener("click", async () => {
    try {
      await salvarConfig({ jogos_em_lista: estado.config.jogos_em_lista !== true });
      desenharJogos();
    } catch (falha) {
      recado(falha.message, true);
    }
  });
  $("#numerosDaBiblioteca").addEventListener("click", (evento) => {
    const numero = evento.target.closest("[data-filtro]");
    if (!numero) return;
    marcarFiltroRapido(numero.dataset.filtro);
    estado.limite = PASSO_LIMITE;
    desenharJogos();
  });

  $("#btnMais").addEventListener("click", () => {
    estado.limite += PASSO_LIMITE;
    desenharJogos();
  });

  for (const [id, filtro] of [["btnTodosJogos", "todos"],
                              ["btnFavoritos", "favoritos"],
                              ["btnRecentes", "recentes"]]) {
    $("#" + id).addEventListener("click", () => {
      marcarFiltroRapido(filtro);
      estado.limite = PASSO_LIMITE;
      desenharJogos();
    });
  }
  // Liga e desliga, e soma com os outros filtros (Favoritos que abrem aqui, por exemplo).
  $("#btnSoOsQueAbrem").addEventListener("click", () => {
    estado.soOsQueAbrem = !estado.soOsQueAbrem;
    $("#btnSoOsQueAbrem").setAttribute("aria-pressed", String(estado.soOsQueAbrem));
    estado.limite = PASSO_LIMITE;
    desenharJogos();
  });

  $("#btnCriarPastas").addEventListener("click", async () => {
    try {
      const dados = await pedir("/api/pastas/criar", "POST", {});
      recado(dados.criadas === 0
        ? "As pastas já existiam todas."
        : `${dados.criadas} pastas criadas em jogos\\pessoais. Agora é só arrastar os jogos para dentro.`);
      await carregarCatalogo();
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#btnAtualizar").addEventListener("click", async () => {
    try {
      await pedir("/api/indexar", "POST");
      await carregarCatalogo();
      recado(`Lista atualizada: ${estado.jogos.length} jogo(s).`);
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#btnBuscarCapas").addEventListener("click", buscarCapasQueFaltam);
  $("#btnComoColocar").addEventListener("click", abrirComoColocar);
  $("#btnVazioComo").addEventListener("click", abrirComoColocar);
  for (const id of ["#btnBaixados", "#btnVazioBaixados", "#btnBaixadosDeNovo"]) {
    $(id).addEventListener("click", abrirBaixados);
  }
  $("#listaComoColocar").addEventListener("change", desenharComoColocar);
  $("#btnAjustes").addEventListener("click", () => abrirGaveta("gavetaAjustes"));
  // "Visualizar animação": esconde a tela inteira (o CSS de
  // body[data-so-fundo]) e os fundos animam mesmo no "Parado", com as
  // visitas dos personagens mais seguidas. Esc ou o "Voltar" trazem a tela.
  const verAnimacao = (ligar) => {
    document.body.dataset.soFundo = ligar ? "true" : "false";
    $("#btnVoltarAnimacao").hidden = !ligar;
    (ligar ? $("#btnVoltarAnimacao") : $("#btnVerAnimacao")).focus();
  };
  $("#btnVerAnimacao").addEventListener("click", () => verAnimacao(true));
  $("#btnVoltarAnimacao").addEventListener("click", () => verAnimacao(false));
  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && document.body.dataset.soFundo === "true") {
      evento.preventDefault();
      verAnimacao(false);
    }
  });
  $("#btnTema").addEventListener("click", async () => {
    const tema = estado.config.tema === "escuro" ? "claro" : "escuro";
    try {
      await salvarConfig({ tema });
      recado(tema === "escuro" ? "Modo escuro ativado." : "Modo claro ativado.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });
  $("#btnJogarSelecionado").addEventListener("click", () => {
    if (estado.jogoSelecionado) jogar(estado.jogoSelecionado);
  });
  $("#btnMultiplayerSelecionado").addEventListener("click", () => {
    const jogo = estado.jogoSelecionado;
    if (!jogo) return;
    if (soNoMesmoComputador(jogo)) abrirJuntoLocal(jogo);
    else abrirPartida(jogo);
  });
  $("#btnComecarSemEsperar").addEventListener("click", async () => {
    try {
      await pedir("/api/partida/comecar", "POST", {});
      acompanharEspera();
    } catch (falha) {
      recado(falha.message, true);
    }
  });
  $("#btnCancelarEspera").addEventListener("click", async () => {
    fecharEspera();
    try {
      await pedir("/api/partida/cancelar", "POST", {});
      recado("Partida cancelada.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });
  $("#btnAbrirJuntoLocal").addEventListener("click", () => {
    $("#modalJuntoLocal").hidden = true;
    if (estado.jogoSelecionado) jogar(estado.jogoSelecionado);
  });
  $("#btnGerirSelecionado").addEventListener("click", () => {
    if (estado.jogoSelecionado) abrirGaveta_jogo(estado.jogoSelecionado);
  });
  $("#btnPlacarSelecionado").addEventListener("click", () => {
    if (estado.jogoSelecionado) abrirPlacar(estado.jogoSelecionado);
  });
  $("#btnEscolherConsole").addEventListener("click", () => {
    if (estado.jogoSelecionado) abrirEscolhaConsole(estado.jogoSelecionado);
  });
  $("#btnAtualizarCapa").addEventListener("click", async () => {
    const jogo = estado.jogoSelecionado;
    if (!jogo) return;
    recado("Procurando capa…");
    try {
      const resposta = await pedir("/api/capa/atualizar", "POST", { jogo_id: jogo.id });
      await carregarCatalogo();
      recado(resposta.fonte ? `Capa encontrada: ${resposta.fonte}.` : "Capa encontrada!");
    } catch (falha) {
      recado(falha.message, true);
    }
  });
  $("#campoEnviarCapa").addEventListener("change", async (evento) => {
    const jogo = estado.jogoSelecionado;
    const arquivo = evento.target.files[0];
    evento.target.value = "";
    if (!jogo || !arquivo) return;
    if (arquivo.size > 6 * 1024 * 1024) {
      recado("Imagem grande demais: o limite é 6 MB. Escolha uma imagem menor.", true);
      return;
    }
    recado("Enviando capa…");
    try {
      const imagem = await new Promise((resolve, reject) => {
        const leitor = new FileReader();
        leitor.onerror = () => reject(new Error("Não consegui ler o arquivo."));
        leitor.onload = () => resolve(leitor.result);
        leitor.readAsDataURL(arquivo);
      });
      await pedir("/api/capa/enviar", "POST", { jogo_id: jogo.id, imagem });
      await carregarCatalogo();
      recado("Capa enviada!");
    } catch (falha) {
      recado(falha.message, true);
    }
  });
  $("#btnSalvarConsole").addEventListener("click", async () => {
    if (!jogoConsoleEditando) return;
    try {
      await pedir("/api/jogo/console", "POST", {
        jogo_id: jogoConsoleEditando.id,
        plataforma: $("#listaConsoleJogoModal").value,
      });
      $("#modalConsole").hidden = true;
      jogoConsoleEditando = null;
      recado("Console salvo. O jogo já pode ser aberto pelo emulador correto.");
      await carregarCatalogo();
    } catch (falha) {
      recado(falha.message, true);
    }
  });
  $("#btnAmigos").addEventListener("click", () => abrirGaveta("gavetaAmigos"));
  $("#btnPerfil").addEventListener("click", () => abrirGaveta("gavetaPerfil"));
  $("#btnTrocarApelido").addEventListener("click", () =>
    trocarApelido().catch((falha) => recado(falha.message, true)));
  $("#campoApelido").addEventListener("keydown", (evento) => {
    if (evento.key === "Enter") trocarApelido().catch((falha) => recado(falha.message, true));
  });
  // Conquistas e recordes numa gaveta so (13/11/2026): as duas listas carregam ao abrir.
  $("#btnConquistas").addEventListener("click", () => {
    abrirGaveta("gavetaConquistas");
    carregarConquistas();
    carregarRanking();
  });
  $("#btnEquipamentos").addEventListener("click", () => {
    abrirGaveta("gavetaEquipamentos");
    ultimoDesenhoEquip = "";
    carregarEquipamentos();
  });
  $("#btnEquiparTudo").addEventListener("click", () => {
    const texto = $("#btnEquiparTudo").textContent;
    if (window.confirm(`${texto}?\n\nO ARENA baixa do site de quem fez cada um e guarda tudo na pasta dele. ` +
                       "Pode demorar; você pode jogar enquanto isso.")) equiparItens([], true);
  });
  $("#btnAcervo").addEventListener("click", () => {
    abrirGaveta("gavetaAcervo");
    carregarAcervo();
    carregarBibliotecaLivre();
  });
  $("#campoBuscaOnline").addEventListener("input", () => {
    clearTimeout(atrasoBiblioteca);
    atrasoBiblioteca = setTimeout(carregarBibliotecaOnline, 300);
  });
  $("#campoBuscaAcervo").addEventListener("input", () => {
    clearTimeout(atrasoAcervo);
    atrasoAcervo = setTimeout(carregarAcervo, 300);
  });
  $("#btnNovoAcervo").addEventListener("click", () => abrirEditorAcervo());
  $("#btnSalvarAcervo").addEventListener("click", async () => {
    const botao = $("#btnSalvarAcervo");
    const status = $("#acervoEditorStatus");
    botao.disabled = true;
    status.textContent = "Validando e salvando…";
    try {
      await pedir("/api/acervo/salvar", "POST", { item: lerEditorAcervo() });
      $("#modalAcervo").hidden = true;
      recado("Acervo salvo. O arquivo só será baixado quando você clicar em Instalar.");
      await carregarAcervo();
    } catch (falha) {
      status.textContent = falha.message;
      recado(falha.message, true);
    } finally {
      botao.disabled = false;
    }
  });

  $("#listaPerfis").addEventListener("click", async (evento) => {
    const botao = evento.target.closest(".perfil");
    if (!botao) return;
    try {
      await salvarConfig({ perfil_grafico: botao.dataset.perfil });
      desenharPerfis();
      desenharAvancado();
      $("#lidoDriver").textContent = estado.efetivas.video_driver;
      $("#hwMotor").textContent = estado.efetivas.video_driver;
      recado(`Agora está em ${estado.perfis[botao.dataset.perfil].rotulo}. ` +
             "Vale do próximo jogo em diante.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#btnRestaurar").addEventListener("click", async () => {
    try {
      await salvarConfig({ restaurar: true });
      desenharPerfis();
      desenharAvancado();
      $("#lidoDriver").textContent = estado.efetivas.video_driver;
      $("#hwMotor").textContent = estado.efetivas.video_driver;
      recado("Tudo voltou como era antes.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#btnAddCheat").addEventListener("click", adicionarCheat);
  $("#btnExportar").addEventListener("click", exportarPacote);
  $("#btnAbrirPartida").addEventListener("click", comecarPartida);
  $("#btnPartidaCabo").addEventListener("click", ligarPartidaPeloCabo);

  $("#btnTestarPartida").addEventListener("click", async (evento) => {
    const endereco = $("#listaAmigosPartida").value;
    if (!endereco) {
      recado("Escolha uma partida encontrada na rede primeiro.", true);
      return;
    }
    evento.currentTarget.disabled = true;
    $("#resultadoTeste").textContent = "Testando…";
    try {
      const r = await pedir("/api/partida/testar", "POST",
        { endereco, titulo: estado.jogoDaPartida ? estado.jogoDaPartida.titulo : "" });
      const arquivo = r.arquivo === "igual" ? " · arquivo: o mesmo"
        : r.arquivo === "diferente" ? " · arquivo: DIFERENTE"
        : r.arquivo === "ele nao tem" ? " · ele não tem esse jogo" : "";
      $("#resultadoTeste").textContent =
        `ARENA dele: ${r.arena ? "responde" : "não responde"} · ` +
        `porta da partida: ${r.partida ? "aberta" : "fechada"}${arquivo}. ` +
        r.diagnostico;
    } catch (falha) {
      $("#resultadoTeste").textContent = falha.message;
    } finally {
      evento.currentTarget.disabled = false;
    }
  });

  $("#btnMapaPadrao").addEventListener("click", async () => {
    try {
      await pedir("/api/mapeamento/padrao", "POST",
        { jogador: $("#mapaJogador").value });
      await desenharMapa();
      recado("Mapeamento de fábrica do teclado aplicado.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#btnMapaAuto").addEventListener("click", async () => {
    try {
      await pedir("/api/mapeamento/padrao", "POST",
        { jogador: $("#mapaJogador").value, tipo: "controle" });
      await desenharMapa();
      recado("Pronto: o controle deste jogador voltou ao reconhecimento " +
             "automático. As teclas do teclado continuam como estavam.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#chaveDesempenho").addEventListener("click", async (evento) => {
    const botao = evento.currentTarget;
    const novo = botao.getAttribute("aria-pressed") !== "true";
    try {
      await salvarConfig({ modo_desempenho: novo });
      botao.setAttribute("aria-pressed", novo ? "true" : "false");
      recado(novo
        ? "Modo desempenho ligado. Vale no próximo jogo que você abrir."
        : "Modo desempenho desligado.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#chaveRede").addEventListener("click", async (evento) => {
    const botao = evento.currentTarget;
    const novo = botao.getAttribute("aria-pressed") !== "true";
    try {
      const resposta = await salvarConfig({ permitir_rede: novo });
      botao.setAttribute("aria-pressed", novo ? "true" : "false");
      // O servidor reabre sozinho com a escuta nova (rede_aplicada). Se por
      // algum motivo nao reabriu, ai sim precisa fechar e abrir o ARENA.
      const aplicou = resposta.rede_aplicada;
      $("#ajudaRede").textContent = novo
        ? "Ligado. Os colegas já podem te achar."
        : "Desligado, só este computador acessa.";
      recado(novo
        ? (aplicou ? "Ligado. Os colegas já podem te achar."
                   : "Ligado. Feche e abra o ARENA para valer.")
        : "Desligado. Só este computador acessa.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#listaNavegador").addEventListener("change", async (evento) => {
    const lista = evento.currentTarget;
    try {
      await salvarConfig({ navegador: lista.value });
      recado("Pronto. Vale na próxima vez que você abrir o ARENA.");
    } catch (falha) {
      lista.value = (estado.config && estado.config.navegador) || "automatico";
      recado(falha.message, true);
    }
  });

  $("#listaBotoesNaTela").addEventListener("change", async (evento) => {
    const lista = evento.currentTarget;
    try {
      await salvarConfig({ botoes_na_tela: lista.value });
      explicarBotoesNaTela();
      recado("Pronto. Vale no próximo jogo.");
    } catch (falha) {
      lista.value = (estado.config && estado.config.botoes_na_tela) || "automatico";
      explicarBotoesNaTela();
      recado(falha.message, true);
    }
  });

  $("#listaMfg").addEventListener("change", async (evento) => {
    const lista = evento.currentTarget;
    try {
      await salvarConfig({ mfg_super_motion: lista.value });
      recado(lista.value === "desligado" ? "Mais quadros desligado." : "Pronto. Vale no próximo jogo.");
    } catch (falha) {
      lista.value = (estado.config && estado.config.mfg_super_motion) || "automatico";
      recado(falha.message, true);
    }
  });

  $("#listaFormatoImagem").addEventListener("change", async (evento) => {
    const lista = evento.currentTarget;
    try {
      await salvarConfig({ formato_da_imagem: lista.value });
      explicarFormatoImagem();
      recado("Pronto. Vale no próximo jogo.");
    } catch (falha) {
      lista.value = (estado.config && estado.config.formato_da_imagem) || "automatico";
      explicarFormatoImagem();
      recado(falha.message, true);
    }
  });

  $("#faixaNitidez").addEventListener("input", explicarNitidez);
  $("#faixaNitidez").addEventListener("change", async (evento) => {
    const faixa = evento.currentTarget;
    try {
      await salvarConfig({ nitidez_da_escala: Number(faixa.value) });
      recado("Pronto. Vale no próximo jogo.");
    } catch (falha) {
      faixa.value = (estado.config && estado.config.nitidez_da_escala) || 50;
      recado(falha.message, true);
    }
    explicarNitidez();
  });
  $("#listaEscalaTela").addEventListener("change", async (evento) => {
    const lista = evento.currentTarget;
    try {
      await salvarConfig({ escala_da_tela: lista.value });
      explicarEscalaTela();
      recado("Pronto. Vale no próximo jogo.");
    } catch (falha) {
      lista.value = (estado.config && estado.config.escala_da_tela) || "automatico";
      explicarEscalaTela();
      recado(falha.message, true);
    }
  });

  $("#listaNivelGrafico").addEventListener("change", async (evento) => {
    const lista = evento.currentTarget;
    const nivel = lista.value;
    const abaixo = (nivel === "leve" || nivel === "minimo") ? nivel : "";
    try {
      await salvarConfig({ modo_modesto: nivel !== "normal", abaixo_do_original: abaixo });
      explicarNivelGrafico();
      recado(RECADO_NIVEL_GRAFICO[nivel] + " Vale no próximo jogo.");
    } catch (falha) {
      lista.value = nivelDoGrafico(estado.config);
      explicarNivelGrafico();
      recado(falha.message, true);
    }
  });

  $("#perfilFotoArquivo").addEventListener("change", async (evento) => {
    const arquivo = evento.target.files[0];
    evento.target.value = "";
    if (!arquivo) return;
    if (arquivo.size > 2 * 1024 * 1024) {
      recado("Foto grande demais: o limite é 2 MB. Escolha uma foto menor.", true);
      return;
    }
    try {
      const imagem = await redimensionarFotoPerfil(arquivo);
      await pedir("/api/perfil/foto", "POST", { imagem });
      atualizarFotoPerfil(true);
      recado("Foto de perfil atualizada.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#btnRemoverFotoPerfil").addEventListener("click", async () => {
    try {
      await pedir("/api/perfil/foto", "POST", { remover: true });
      atualizarFotoPerfil(false);
      recado("Foto de perfil removida.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  // O celular vibra como o controle (07/11/2026): chaves gerais, valem em todo console no proximo jogo.
  for (const [id, chave, ligado, desligado] of [
    ["#chaveVibrarCelular", "vibrar_o_celular", "Pronto: o celular vibra junto com o jogo. Vale no próximo jogo.",
      "Desligado: só o controle vibra."],
    ["#chaveVibrarAoTocar", "vibrar_ao_tocar", "Pronto: cada botão da tela dá um toque. Vale no próximo jogo.",
      "Desligado: os botões da tela não vibram."]]) {
    $(id).addEventListener("click", async (evento) => {
      const botao = evento.currentTarget;
      const novo = botao.getAttribute("aria-pressed") !== "true";
      try {
        await salvarConfig({ [chave]: novo });
        botao.setAttribute("aria-pressed", novo ? "true" : "false");
        recado(novo ? ligado : desligado);
      } catch (falha) {
        recado(falha.message, true);
      }
    });
  }

  $("#chaveTelaInicial").addEventListener("click", async (evento) => {
    const botao = evento.currentTarget;
    const novo = botao.getAttribute("aria-pressed") !== "true";
    try {
      const resposta = await pedir("/api/android/tela-inicial", "POST", { ligar: novo });
      botao.setAttribute("aria-pressed", resposta.ligado ? "true" : "false");
      recado(resposta.ligado ? "Pronto: na tela do Android que abriu, escolha ARENA como tela inicial."
        : "Desligado: o botão de início volta para a tela de fábrica do aparelho.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#chaveAjusteDesempenho").addEventListener("click", async (evento) => {
    const botao = evento.currentTarget;
    const novo = botao.getAttribute("aria-pressed") !== "true";
    try {
      await salvarConfig({ ajuste_pelo_desempenho: novo });
      botao.setAttribute("aria-pressed", novo ? "true" : "false");
      recado(novo ? "Pronto: o ARENA ajusta o gráfico pelo desempenho."
        : "Desligado: o gráfico fica como o perfil escolhido, mesmo se pesar.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#btnAparelhoDeNovo").addEventListener("click", () => mostrarAparelho({ forcar: true }));
  $("#btnCriarPastaNoCartao").addEventListener("click", criarPastaNoCartao);
  $("#btnArrumarToque").addEventListener("click", abrirArrumarToque);
  $("#listaToqueDesenho").addEventListener("change", carregarDesenhoNaTela);
  $("#listaToqueOrientacao").addEventListener("change", desenharPalcoToque);
  $("#listaToqueAnalogicos").addEventListener("change", guardarOpcoesDoToque);
  $("#faixaToqueTamanho").addEventListener("input", guardarOpcoesDoToque);
  $("#btnToqueSalvar").addEventListener("click", () => salvarArrumarToque(false));
  $("#btnToqueFabrica").addEventListener("click", () => salvarArrumarToque(true));
  $("#chaveToquePorConsole").addEventListener("click", (evento) => {
    const botao = evento.currentTarget;
    botao.setAttribute("aria-pressed", botao.getAttribute("aria-pressed") === "true" ? "false" : "true");
  });
  $("#btnJogosNaMemoria").addEventListener("click", listarJogosNaMemoria);
  $("#btnLevarParaCartao").addEventListener("click", levarMarcadosParaCartao);
  $("#btnFecharLevarParaCartao").addEventListener("click", () => { $("#blocoLevarParaCartao").hidden = true; });
  $("#btnMarcarTodosParaCartao").addEventListener("click", () => {
    const marcas = [...document.querySelectorAll("#listaJogosNaMemoria input")];
    const todas = marcas.every((m) => m.checked);
    for (const m of marcas) m.checked = !todas;
  });
  // O app voltou para a frente (depois de um jogo, por exemplo): se a aba Maquina estava aberta, volta a ler.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && noCelular()) mostrarAparelho();
  });
  $("#btnCartaoProcurar").addEventListener("click", procurarJogosNoCartao);
  $("#btnCartaoEscolher").addEventListener("click", () => navegarNoCartao());
  $("#btnNavegadorSubir").addEventListener("click", () => {
    if (estado.navegador && estado.navegador.pai) navegarNoCartao(estado.navegador.pai);
  });
  $("#btnNavegadorUsar").addEventListener("click", async () => {
    const aqui = estado.navegador;
    if (!aqui || !aqui.serve) return;
    await usarPastaDoCartao({ caminho: aqui.caminho, onde: aqui.caminho.split(/[\\/]/).slice(-1)[0] });
    $("#navegadorDoCartao").hidden = true;
  });
  $("#btnNavegadorFechar").addEventListener("click", () => { $("#navegadorDoCartao").hidden = true; });
  $("#btnMedirInterno").addEventListener("click", () => medirVelocidade("interno"));
  $("#btnMedirCartao").addEventListener("click", () => medirVelocidade("cartao"));
  $("#btnCelularProcurar").addEventListener("click", () => procurarCelularNoCabo());
  $("#listaCelularNoCabo").addEventListener("change", (evento) => procurarCelularNoCabo(evento.target.value));

  $("#btnDesempenhoZerar").addEventListener("click", async () => {
    try {
      const resposta = await pedir("/api/desempenho/zerar", "POST", {});
      mostrarDesempenho((resposta && resposta.desempenho) || {});
      recado("Pronto: todo console volta ao gráfico normal no próximo jogo.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#chaveRpcn").addEventListener("click", async (evento) => {
    const botao = evento.currentTarget;
    const novo = botao.getAttribute("aria-pressed") !== "true";
    try {
      await salvarConfig({ rpcn_ativo: novo });
      botao.setAttribute("aria-pressed", novo ? "true" : "false");
      recado(novo
        ? "RPCN ligado. Precisa da conta já criada pela tela do RPCS3."
        : "RPCN desligado.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#listaAcessoriosConsole").addEventListener("change", mostrarAcessoriosDoConsole);
  $("#btnAcessoriosPadrao").addEventListener("click", voltarAcessoriosAoPadrao);

  $("#listaPresetGrafico").addEventListener("change", async (evento) => {
    try {
      await salvarConfig({ preset_grafico_externo: evento.target.value });
      atualizarExplicaPreset();
      recado("Pronto. Vale no próximo jogo que você abrir pelo PCSX2, RPCS3 ou Xenia.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#listaFundoAnimado").addEventListener("change", async (evento) => {
    try {
      await salvarConfig({ fundo_animado: evento.target.value });
      atualizarBotaoTema();
      explicarFundoAnimado();
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#listaMotorPs2").addEventListener("change", async (evento) => {
    try {
      await salvarConfig({ motor_ps2: evento.target.value });
      recado("Pronto. Vale no próximo jogo de PS2.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  // Continuar de onde parou (servidor/continuar.py): o ponto automatico ao fechar o jogo.
  $("#chaveContinuar").addEventListener("click", async (evento) => {
    const botao = evento.currentTarget;
    const novo = botao.getAttribute("aria-pressed") !== "true";
    try {
      await salvarConfig({ continuar_de_onde_parou: novo });
      botao.setAttribute("aria-pressed", novo ? "true" : "false");
      recado(novo
        ? "Pronto. Ao fechar, o jogo guarda onde você parou e volta nele na próxima vez."
        : "Desligado. O jogo sempre começa do início (ou pelo save do jogo).");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#btnAcrescentarPasta").addEventListener("click", () =>
    mudarPastaDeProcura($("#campoPastaDeProcura").value, false));
  $("#campoPastaDeProcura").addEventListener("keydown", (evento) => {
    if (evento.key === "Enter") mudarPastaDeProcura(evento.currentTarget.value, false);
  });
  $("#btnCelularInteiro").addEventListener("click", (evento) =>
    mudarPastaDeProcura(evento.currentTarget.dataset.pasta, false));

  $("#chaveTravar").addEventListener("click", async (evento) => {
    const botao = evento.currentTarget;
    const novo = botao.getAttribute("aria-pressed") !== "true";
    try {
      await salvarConfig({ travar_teclas: novo });
      botao.setAttribute("aria-pressed", novo ? "true" : "false");
      recado(novo
        ? "Teclado preso no jogo. Para soltar e abrir o menu, aperte F9."
        : "Teclado solto. O Esc abre o menu normalmente.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#controleRemotoJogadores").addEventListener("change", async () => {
    const marcados = [...document.querySelectorAll("#controleRemotoJogadores input[data-jogador]:checked")]
      .map((caixa) => Number(caixa.dataset.jogador));
    try {
      desenharControleRemoto(await pedir("/api/controle-remoto/jogadores", "POST", { jogadores: marcados }));
      recado(marcados.length
        ? `O celular pode ser o jogador ${marcados.join(", ")}. Vale no próximo jogo que você abrir.`
        : "Nenhum jogador liberado: o celular não vai conseguir controlar o jogo. Marque pelo menos um.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#chaveGamepadVirtual").addEventListener("click", async (evento) => {
    const ligar = evento.currentTarget.getAttribute("aria-pressed") !== "true";
    try {
      const r = await pedir("/api/controle-remoto/gamepad", "POST", { ligar });
      $("#gamepadVirtualAviso").textContent = r.erro || "";
      evento.currentTarget.setAttribute("aria-pressed", r.gamepad_virtual ? "true" : "false");
    } catch (falha) {
      $("#gamepadVirtualAviso").textContent = falha.message;
    }
  });

  $("#btnControleRemotoUsb").addEventListener("click", async () => {
    const botao = $("#btnControleRemotoUsb");
    const lista = $("#controleRemotoCaboLista");
    const aviso = $("#controleRemotoCaboAviso");
    botao.disabled = true;
    aviso.textContent = "Procurando o celular no cabo…";
    try {
      const r = await pedir("/api/controle-remoto/usb", "POST", { serial: lista.hidden ? undefined : lista.value });
      const aparelhos = r.aparelhos || [];
      lista.hidden = aparelhos.filter((a) => a.pronto).length < 2;
      lista.replaceChildren(...aparelhos.map((a) => {
        const opcao = document.createElement("option");
        opcao.value = a.serial;
        opcao.textContent = `${a.modelo || "Celular"} (${a.serial_curto})`;
        return opcao;
      }));
      aviso.textContent = r.ligado ? "Aberto no celular. " + (r.dica || "") : [r.como_baixar, r.erro, r.dica].filter(Boolean).join(" ");
      desenharControleRemoto(r.estado || (await pedir("/api/controle-remoto")));
    } catch (falha) {
      aviso.textContent = falha.message;
    } finally {
      botao.disabled = false;
    }
  });

  $("#chaveControleRemoto").addEventListener("click", async (evento) => {
    const botao = evento.currentTarget;
    const novo = botao.getAttribute("aria-pressed") !== "true";
    try {
      const dados = await pedir(novo ? "/api/controle-remoto/ligar" : "/api/controle-remoto/desligar", "POST", {});
      desenharControleRemoto(dados);
      recado(novo
        ? "Celular como controle ligado. Abra o jogo agora e use o código na tela do celular."
        : "Celular como controle desligado.");
      if (novo) atualizarControleRemoto();
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  for (const [seletor, chave, ligado, desligado] of [
    ["#chaveLossless", "lossless_scaling",
      "Lossless Scaling ligado. Vale no próximo jogo do RetroArch.",
      "Lossless Scaling desligado: vale a escala do ARENA."],
    ["#chaveLosslessQuadros", "lossless_mais_quadros",
      "Mais quadros ligado. Vale no próximo jogo pelo Lossless Scaling.",
      "Mais quadros desligado."],
  ]) {
    $(seletor).addEventListener("click", async (evento) => {
      const botao = evento.currentTarget;
      const novo = botao.getAttribute("aria-pressed") !== "true";
      try {
        await salvarConfig({ [chave]: novo });
        botao.setAttribute("aria-pressed", novo ? "true" : "false");
        recado(novo ? ligado : desligado);
      } catch (falha) {
        recado(falha.message, true);
      }
    });
  }

  $("#chaveUltra").addEventListener("click", async (evento) => {
    const botao = evento.currentTarget;
    const novo = botao.getAttribute("aria-pressed") !== "true";
    try {
      await salvarConfig({ ultra_desempenho: novo });
      botao.setAttribute("aria-pressed", novo ? "true" : "false");
      if (novo) $("#chaveDesempenho").setAttribute("aria-pressed", "true");
      recado(novo
        ? `Ultra desempenho ligado. Para sair de um jogo, ${noCelular() ? "toque duas vezes em SAIR" : "use F10"}.`
        : "Ultra desempenho desligado.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#btnMapaLimpar").addEventListener("click", async () => {
    try {
      await pedir("/api/mapeamento/limpar", "POST",
        { jogador: $("#mapaJogador").value });
      await desenharMapa();
      recado("Limpo. O RetroArch volta a mandar nesses botões.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#btnBiosPasta").addEventListener("click", () => abrirPastaDaBios());
  $("#btnBiosConferir").addEventListener("click", () => conferirBios());

  $("#btnAbrirBios").addEventListener("click", async () => {
    try {
      const dados = await pedir("/api/bios/abrir", "POST",
        { plataforma: $("#listaBiosAbrir").value });
      recado(`Abrindo a tela inicial do ${dados.console} pelo ${dados.emulador}. ` +
             "O que você ajustar lá fica salvo.");
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#listaAmigosPartida").addEventListener("change", (evento) => {
    estado.partidaEscolhida = evento.target.value;
  });

  document.querySelector("#modalPartida .perfis")
    .addEventListener("click", (evento) => {
      const botao = evento.target.closest(".perfil");
      if (!botao) return;
      if (botao.dataset.papel !== estado.papelDaPartida) {
        // O cabo de quem abre (reverse) e o de quem entra (forward) sao ao contrario: trocou o papel, liga de novo.
        estado.partidaPeloCabo = false;
        if (estado.partidaEscolhida === PARTIDA_PELO_CABO) estado.partidaEscolhida = "";
        $("#dicaPartidaCabo").textContent = TEXTO_DO_CABO_DA_PARTIDA;
      }
      estado.papelDaPartida = botao.dataset.papel;
      for (const b of document.querySelectorAll("#modalPartida .perfil")) {
        b.classList.toggle("ativo", b === botao);
      }
      const entrando = estado.papelDaPartida !== "hospedar";
      $("#campoAmigoPartida").hidden = !entrando;
      atualizarCamposDaInternet();
      preencherAmigosPartida();
      vigiarPartidas(entrando);

      // O jogo especifico pode aceitar mais jogadores que o console em
      // geral (Multitap, ex.: Super Bomberman) -- por isso o numero vem
      // do PROPRIO jogo agora, nao so da plataforma.
      const maximo = estado.jogoDaPartida?.jogadores_max
        || (estado.porPlataforma[estado.jogoDaPartida?.plataforma] || {}).jogadores_max
        || 2;
      const mostrarJogador = estado.papelDaPartida === "entrar" && maximo > 2;
      $("#campoJogadorPartida").hidden = !mostrarJogador;
      if (mostrarJogador) {
        const opcoes = document.createDocumentFragment();
        const livre = document.createElement("option");
        livre.value = "auto";
        livre.textContent = "O próximo lugar livre";
        opcoes.append(livre);
        for (let n = 2; n <= maximo; n++) {
          const item = document.createElement("option");
          item.value = String(n);
          item.textContent = `Jogador ${n}`;
          opcoes.append(item);
        }
        $("#listaJogadorPartida").replaceChildren(opcoes);
      }
    });

  $("#listaDriverControleTopo").addEventListener("change", async (evento) => {
    try {
      const escolhido = evento.target.value;
      await salvarConfig({ avancado: { input_joypad_driver: escolhido } });
      if (escolhido !== "dinput") {
        recado("Pronto. Vale no próximo jogo que você abrir.");
        return;
      }
      // No dinput, controle do tipo Xbox aparece duas vezes para o RetroArch
      // e os jogadores se embaralham — achado com 3 GameSir no Micro
      // Machines 2 (25/09/2026): 7 "controles" para 3 de verdade.
      const conectados = navigator.getGamepads ? [...navigator.getGamepads()] : [];
      const tipoXbox = conectados.some((pad) => pad && /xinput|xbox/i.test(pad.id));
      recado(tipoXbox
        ? "Atenção: tem um controle do tipo Xbox ligado. No dinput ele aparece " +
          "duas vezes e os jogadores se embaralham. Se não foi de propósito, " +
          "volte para xinput."
        : "Pronto: dinput. Se tiver algum controle do tipo Xbox (Xbox, GameSir " +
          "e parecidos), ele vai aparecer duas vezes e embaralhar os jogadores — " +
          "aí volte para xinput.", true);
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#btnAddAmigoCodigo").addEventListener("click", adicionarAmigoCodigo);
  $("#btnTestarAmigo").addEventListener("click", testarAmigo);
  $("#btnAddAmigo").addEventListener("click", adicionarAmigo);

  $("#btnRepararRuntime").addEventListener("click", async (evento) => {
    evento.currentTarget.disabled = true;
    try {
      const dados = await pedir("/api/reparar-runtime", "POST");
      recado(dados.copiadas.length
        ? `Pronto! ${dados.copiadas.length} arquivo(s) copiados. Já pode jogar.`
        : "Já estava tudo no lugar.");
      $("#blocoRuntime").hidden = true;
      aviso("");
    } catch (falha) {
      recado(falha.message, true);
    } finally {
      evento.currentTarget.disabled = false;
    }
  });

  $("#btnBarreiras").addEventListener("click", verificarBarreiras);

  $("#btnBackup").addEventListener("click", async () => {
    try {
      const dados = await pedir("/api/backup", "POST");
      // Nada mudou desde a última cópia: ela continua valendo, e o rodízio
      // não joga fora uma cópia de outro momento (auditoria 3, Fase 2).
      recado(dados.nada_mudou
        ? `Nada mudou desde a última cópia (pasta backup, em ${dados.pasta}): ela continua valendo.`
        : `Cópia guardada na pasta backup, em ${dados.pasta}`);
    } catch (falha) {
      recado(falha.message, true);
    }
  });

  $("#chaveInternet").addEventListener("click", (evento) => {
    const botao = evento.currentTarget;
    const novo = botao.getAttribute("aria-pressed") === "true" ? "false" : "true";
    botao.setAttribute("aria-pressed", novo);
    atualizarCamposDaInternet();
  });

  // O repasse da turma (janela Amigos).
  $("#btnTestarRepasse").addEventListener("click", async () => {
    const saida = $("#resultadoRepasse");
    saida.textContent = "Testando…";
    try {
      const dados = await pedir("/api/repasse/testar", "POST", { endereco: $("#repasseEndereco").value.trim() });
      saida.textContent = dados.mensagem || "";
    } catch (falha) {
      saida.textContent = falha.message;
    }
  });
  $("#btnSalvarRepasse").addEventListener("click", async () => {
    try {
      const dados = await pedir("/api/config", "POST", { repasse_proprio: $("#repasseEndereco").value.trim() });
      if (dados.config) estado.config = dados.config;
      $("#resultadoRepasse").textContent = estado.config.repasse_proprio
        ? "Guardado. Na partida, ligue “Estamos em casas diferentes”."
        : "Apagado. Sem repasse, a partida é só na rede local.";
    } catch (falha) {
      $("#resultadoRepasse").textContent = falha.message;
    }
  });

  $("#chaveApagarSaves").addEventListener("click", (evento) => {
    const botao = evento.currentTarget;
    botao.setAttribute("aria-pressed",
      botao.getAttribute("aria-pressed") === "true" ? "false" : "true");
  });

  $("#btnNovoPerfil").addEventListener("click", async (evento) => {
    const comSaves =
      $("#chaveApagarSaves").getAttribute("aria-pressed") === "true";

    const aviso = comSaves
      ? "Isto apaga seu apelido, recordes, amigos, configurações E TAMBÉM os " +
        "saves e cheats. Os jogos ficam. Tem certeza?"
      : "Isto apaga seu apelido, recordes, amigos e configurações. Seus saves " +
        "e os jogos ficam. Tem certeza?";

    if (!window.confirm(aviso)) return;

    evento.currentTarget.disabled = true;
    try {
      const dados = await pedir("/api/perfil/novo", "POST",
        { confirmar: "sim", apagar_saves: comSaves });
      recado(`Pronto. ${dados.apagados} arquivo(s) apagados. ` +
             `Seu código novo é ${dados.dispositivo_id}. Escreva seu apelido lá em cima.`);
      await carregarEstado();
      await carregarCatalogo();
      carregarRanking();
    } catch (falha) {
      recado(falha.message, true);
    } finally {
      evento.currentTarget.disabled = false;
    }
  });

  $("#btnMala").addEventListener("click", async (evento) => {
    evento.currentTarget.disabled = true;
    recado("Abrindo a mala…");
    try {
      const dados = await pedir("/api/mala", "POST", {});
      recado(`${dados.recebidos} recorde(s) recebidos. A mala segue com ` +
             `${dados.na_mala} registros de ${dados.maquinas} máquina(s).`);
      const novo = await pedir("/api/estado");
      mostrarPendentes(novo.pendentes);
      $("#malaSituacao").textContent = novo.mala.existe
        ? "mala presente" : "nenhuma mala aqui";
      carregarRanking();
    } catch (falha) {
      recado(falha.message, true);
    } finally {
      evento.currentTarget.disabled = false;
    }
  });

  $("#btnEnviarPerfil").addEventListener("click", enviarRecordes);
  $("#btnEnviarAgora").addEventListener("click", enviarRecordes);


  async function salvarApelidoInicial() {
    const valor = $("#campoApelidoInicial").value.trim();
    if (!valor) { recado("Escolha um apelido para começar.", true); return; }
    await salvarConfig({ apelido: valor });
    $("#modalApelido").hidden = true;
    $("#perfilApelido").textContent = estado.config.apelido || valor;
    mostrarApelido(estado.config.apelido || valor);
    recado(`Tudo certo, ${estado.config.apelido || valor}!`);
  }
  $("#btnSalvarApelido").addEventListener("click", () =>
    salvarApelidoInicial().catch((falha) => recado(falha.message, true)));
  $("#campoApelidoInicial").addEventListener("keydown", (evento) => {
    if (evento.key === "Enter") salvarApelidoInicial();
  });

  // Abas das gavetas
  for (const grupo of document.querySelectorAll(".abas")) {
    grupo.addEventListener("click", (evento) => {
      const aba = evento.target.closest(".aba");
      if (!aba) return;
      const gaveta = grupo.closest(".gaveta");
      if (aba.dataset.aba === "controles" && !estado.controlesMontados) montarAbaControles();
      // Voltando a aba Controles: o codigo e os celulares conectados ao vivo de novo (auditoria 6, FRT6-03).
      else if (aba.dataset.aba === "controles") atualizarControleRemoto();
      if (aba.dataset.aba === "emuladores") carregarBios();
      for (const outra of grupo.querySelectorAll(".aba")) {
        outra.classList.toggle("ativo", outra === aba);
      }
      for (const painel of gaveta.querySelectorAll(".aba-conteudo")) {
        painel.hidden = painel.dataset.painel !== aba.dataset.aba;
      }
      if (noCelular()) mostrarAparelho();          // a aba Maquina (ou Controles) acabou de aparecer: le e segue lendo
    });
  }

  document.addEventListener("click", (evento) => {
    const fechar = evento.target.closest("[data-fechar]");
    if (fechar) document.getElementById(fechar.dataset.fechar).hidden = true;
  });

  document.addEventListener("keydown", (evento) => {
    if (evento.key !== "Escape") return;
    // Esc na espera do jogador 2 vale como Cancelar: senao a partida ficava
    // esperando escondida, sem botao para desfazer.
    if (!$("#modalEsperaPartida").hidden) $("#btnCancelarEspera").click();
    // Com uma janela ou gaveta aberta, o Esc fecha ela; sem nenhuma, fecha a barra do jogo (celular).
    const algumAberto = [...document.querySelectorAll(".gaveta, .modal")].some((painel) => !painel.hidden);
    for (const painel of document.querySelectorAll(".gaveta, .modal")) {
      painel.hidden = true;
    }
    if (!algumAberto) fecharDetalhes({ devolverFoco: true });
  });

  $("#btnSalvarPontos").addEventListener("click", salvarPlacar);
  $("#campoPontos").addEventListener("keydown", (evento) => {
    if (evento.key === "Enter") salvarPlacar();
  });
}

// --------------------------------------------------------------------------
// Partida
// --------------------------------------------------------------------------

async function iniciar() {
  ligarEventos();
  ligarOrganizar();
  ligarFocoDasJanelas();
  try {
    await carregarEstado();
    await carregarCatalogo();
  } catch (falha) {
    aviso(`O ARENA parou de responder. Para voltar, ${comoAbrirDeNovo()}.`);
  }
  // A marca da medida da abertura (docs/DESEMPENHO-SERVIDOR.md): no Android, vai para o registro do aparelho.
  console.info("[ARENA] lista na tela" + (respostaGuardada ? " (guardada pelo nativo)" : "") + ", " +
    Math.round(performance.now()) + " ms depois de a pagina comecar a carregar");
  if (respostaGuardada) atualizarQuandoOPythonFicarPronto();
  ouvirOsAvisosDoServidor();
}

// Avisos do servidor em tempo real (ideia do blueprint events.rs, adaptada; 14/11/2026). Com o nativo na frente, a
// tela fica ouvindo o /_nativo/eventos: quando um trabalho de segundo plano muda a lista (a busca de capas, um
// download, as BIOS organizadas na abertura), ela se redesenha sozinha. Nao fica perguntando de tempos em tempos:
// parada, a conexao aberta nao gasta processador (o jogo do Celeron e do celular continua com tudo).
let esperaDoCatalogo = null;

function ouvirOsAvisosDoServidor() {
  if (!temNativo || !window.EventSource || estado.avisosDoServidor) return;
  const fonte = new EventSource("/_nativo/eventos");
  estado.avisosDoServidor = fonte;
  fonte.addEventListener("catalogo", (evento) => {
    let dados = {};
    try { dados = JSON.parse(evento.data); } catch (falha) { /* aviso sem dados: recarrega assim mesmo */ }
    catalogoMudouNoServidor(Number(dados.geracao) || 0);
  });
  fonte.addEventListener("jogo", () => conferirFaixaTeclas());
  // Se a conexao cair, o navegador reconecta sozinho (o servidor pede 3 s); uma recusa (403, 404) fecha de vez.
}

function catalogoMudouNoServidor(geracao) {
  if (geracao && geracao <= (estado.geracaoDoCatalogo || 0)) return;   // a tela ja tem esta lista
  if (document.hidden) {                                                // redesenha quando voltar (depois do jogo)
    estado.catalogoVelho = true;
    return;
  }
  clearTimeout(esperaDoCatalogo);
  esperaDoCatalogo = setTimeout(() => {
    if (geracao && geracao <= (estado.geracaoDoCatalogo || 0)) return;  // o proprio clique ja trouxe a lista nova
    recarregarCatalogoSemPerderOLugar();
  }, 400);
}

// Redesenha a lista sem tirar a pessoa do lugar: o mesmo jogo em foco (controle e teclado), as linhas que ja estavam
// abertas pelo "Mostrar mais" e o jogo escolhido no painel.
async function recarregarCatalogoSemPerderOLugar() {
  const ativo = document.activeElement;
  const cartao = ativo && ativo.closest ? ativo.closest(".jogo[data-jogo]") : null;
  const idDoCartao = cartao ? cartao.dataset.jogo : null;
  const idDoElemento = ativo && ativo.id ? ativo.id : null;
  try {
    await carregarCatalogo({ manterLimite: true });
  } catch (falha) {
    return;   // sem resposta: a lista fica como esta, e o proximo aviso tenta de novo
  }
  if (document.activeElement && document.activeElement !== document.body) return;   // o foco nem saiu do lugar
  const volta = idDoCartao ? document.querySelector(`.jogo[data-jogo="${CSS.escape(idDoCartao)}"]`)
    : (idDoElemento ? document.getElementById(idDoElemento) : null);
  if (volta) volta.focus({ preventScroll: true });
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && estado.catalogoVelho) {
    estado.catalogoVelho = false;
    catalogoMudouNoServidor(0);
  }
});

// A tela abriu com o que o servidor nativo tinha guardado: espera o Python (o nativo responde quando ele abre) e pede
// o estado e a lista de verdade (um jogo copiado com o ARENA fechado aparece aqui).
async function atualizarQuandoOPythonFicarPronto() {
  respostaGuardada = false;
  try {
    const resposta = await fetch("/_nativo/pronto", { cache: "no-store" });
    if (!resposta.ok) return;
    await carregarEstado();
    await carregarCatalogo();
  } catch (falha) {
    // sem o Python, a tela segue com o que tem; o aviso de "sem servidor" cuida do resto
  }
}

iniciar();
