# Atlas Games (aluno DOOK3DS) e o ARENA: o que cada um tem de melhor (12/12/2026)

Pedido do Rafael: analisar o [atlas-games](https://github.com/DOOK3DS/atlas-games) de ponta a ponta e, em vez de
juntar um ao outro, usar os dois de base para refazer o ARENA em Rust. O que mudar o projeto drasticamente ele decide.

**Como foi feito:** método do `replica-recon`, lendo o código (commit `86f594d`, 05/12/2026), compilando os crates numa
cópia fora do repositório e testando cada suspeita. O `arena.exe` publicado não foi executado, e o aplicativo Tauri não
foi testado no Windows: o que está dito da tela vem do código dela rodando no `jsdom`.

## Em uma frase

O Atlas é um bom **esqueleto** (partes separadas, erros com nome, tela moderna), ainda na versão 0.1; o ARENA é o
**produto** (70 plataformas, ~120 rotas, 1.588 testes, Windows, Linux, Android e Chromebook). O caminho é levar as ideias
do Atlas para dentro do ARENA em Rust, e não começar pelo código dele.

| Medida | Atlas | ARENA |
|---|---|---|
| Código do servidor | ~3.600 linhas de Rust (com o Tauri) | 41.471 linhas de Python em 62 módulos, mais 1.566 de Rust |
| Consoles no servidor | 17, escritos no código | 70, em `consoles.json` |
| Testes | 2 | 1.588 só na bateria do servidor |
| Pacotes de terceiros | centenas no `Cargo.lock` (Tauri, Axum, tokio) | nenhum no Rust |
| Sistemas | Windows; Linux e macOS não testados (README dele) | Windows, Linux x86-64 e ARM64, Android, navegador |

## O que o Atlas tem de melhor (entra no ARENA em Rust)

1. **Projeto em partes** (`core`, `games`, `emulator`, `hardware`, `network`, `web`). O `arena.py` tem 9.781 linhas.
2. **Erros com nome** (`ArenaError`): cada falha é um tipo, com a mensagem em português num lugar só.
3. **Ficha do console** (ano, fabricante, geração, processador, vídeo, memória): vira conteúdo de aula de hardware.
4. **Lista ou grade** na biblioteca, e filtro de plataformas com cor.
5. **Página própria do jogo** e números da biblioteca na tela inicial.
6. **Fechar a porta 8777 junto com a janela**: o cuidado com o servidor preso, descrito no relatório da fase 8.

## O que foi testado e ainda não funciona (para devolver ao aluno como revisão)

| Ponto | O que acontece | Como foi visto |
|---|---|---|
| Tela x servidor | Com jogos na lista, início, biblioteca, partida e jogo ficam em branco; Ajustes, sempre. A tela lê `name`/`platform`/`config.games`; o servidor manda `nome`/`console`/`config.graficos` | `jsdom`, com a resposta no formato do servidor; no formato que a tela espera, todas abrem |
| Comandos | A tela chama 6 que não existem: `add_game_path`, `create_relay_session`, `join_relay_session`, `download_core`, `remove_game`, `toggle_favorite` | cruzamento com o `generate_handler!` |
| Salvar ajustes | Formato diferente apaga a configuração inteira (`unwrap_or_default`) | servidor rodando |
| Linux | `arena-emulator` não compila (falta um `mut`) e só procura `.dll` e `retroarch.exe` | `cargo check` |
| Núcleos | PS1, Saturn, PC Engine e WonderSwan usam `beetle_*`; os arquivos se chamam `mednafen_*` | pasta `cores` |
| Identificar o jogo | Um Game Boy derruba a função: ela lê a posição 62 de um cabeçalho de 32 bytes | teste |
| Organizar | Um jogo com o mesmo nome é **sobrescrito**; toda `.iso` vira PS1 | teste e código |
| Indexar | Só acha o jogo dentro de uma pasta própria; o arquivo solto na pasta do console some | teste |
| NAT | `NatTraversal::new()` sempre quebra (nome de site lido como IP); UPnP devolve "deu certo" sem fazer nada | teste e código |
| Repasse | O cliente não guarda o código da sala sorteado, 20 KB não cabem num pacote (JSON sobre UDP), e nada liga o repasse ao RetroArch | teste e código |
| BIOS | As marcas MD5 do Saturn e do Dreamcast não são reais (repetem `8b8e8b8e`): BIOS certa seria recusada | código |
| Vídeo | Saída de som `alsa` e controle `udev` (do Linux) também no Windows; `fps_limit` não aparece entre as opções do `retroarch.cfg` | código |
| Segurança | Aceita pedido de **qualquer site** (`CorsLayer::permissive`) e qualquer `Host`: uma página aberta no navegador lê os caminhos dos jogos e muda a configuração | servidor rodando |

## O que muda o ARENA drasticamente

| # | No Atlas | No ARENA hoje | Recomendação |
|---|---|---|---|
| D1 | Sem Python: foi apagado de uma vez | Rust na frente, Python atrás com as ~120 rotas | Rust completo **por grupos de rotas**; o Python só sai quando a última passar nos mesmos testes |
| D2 | Centenas de pacotes (Axum, tokio, Tauri) | Só a biblioteca padrão | Lista curta e fixada: JSON, SQLite, zip e HTTPS, que a biblioteca padrão não tem. Sem tokio e sem Axum |
| D3 | React, TypeScript e Tailwind; precisa do Node para montar | `app.js` sem framework, o mesmo no PC, no Android e no Chromebook | Manter a tela e levar as ideias |
| D4 | Janela Tauri (WebView2) | Janela do Edge ou Chrome, com perfil leve | Manter agora. O WebView2 usa o mesmo motor do Edge; o Tauri pode virar uma casca opcional depois |
| D5 | Instalador MSI | Pasta ou pen drive, sem instalar | Manter (regra do projeto) |
| D6 | Firewall, registro do Windows e início automático (escritos, não usados) | Proibidos | Não levar (regra do projeto) |
| D7 | Repasse próprio por UDP e STUN | Repasse no protocolo do próprio RetroArch (falta o teste no 4G) | Manter o do ARENA |
| D8 | Nome "Atlas Games" | ARENA | Manter ARENA, com o crédito do aluno |
| D9 | Sem licença no repositório | GPL-3.0 | Para copiar código dele, o aluno precisa pôr a GPL-3.0 no Atlas. Ideia não depende disso |

**Decisão do Rafael (12/12/2026):** D1, por grupos de rotas; **D2, Axum e tokio, como o aluno** (sem o Tauri); D3 e D4,
manter a tela e levar as quatro ideias (ficha do console, lista ou grade, página do jogo, números na abertura). D5 a D8
seguem a recomendação.

## O que esperar do Rust completo

Não é velocidade: o que se sentia (a abertura) já saiu do Python, e uma rota custa milissegundos
(`docs/MIGRACAO-RUST.md`). O ganho é outro: um executável só, sem levar o Python (21 MB no Windows, 86 MB no Linux),
menos memória, uma linguagem só e erros pegos na compilação. O custo é alto: 41 mil linhas a reescrever **sem perder**
comportamento. Por isso, por grupos, cada um com os testes de hoje valendo para os dois lados.

## Ordem proposta (cada etapa é uma entrega que funciona)

| Etapa | O que entra |
|---|---|
| R4 (feita) | Partes do projeto, Axum, erros com nome, JSON, configuração e gravação atômica |
| R5 | Banco: favoritos, recordes, sessões, ranking; e o conferidor que compara a resposta do Rust com a do Python |
| R6 | Indexador, identificador, capas, BIOS, arrumar (só leitura primeiro) |
| R7 | Hardware, gráficos e a linha de comando do RetroArch, comparada texto a texto com a do Python |
| R8 | Abrir e acompanhar o jogo, emuladores de fora, controles, prioridade |
| R9 | Amigos, partidas, repasse, celular como controle |
| R10 | Downloads, recomps, equipamentos, Android; o Python sai do pacote |
