# Paridade entre as versões do ARENA

Gerado em 24/10/2026 e conferido em 14/11/2026 (70 consoles) por `ferramentas\matriz_de_paridade.py` (rode de novo quando entrar console ou núcleo novo).
O servidor Python e a tela (`launcher\`) são **os mesmos** no Windows, no Linux, no Android e no Chromebook com o APK:
toda rota `/api/...` (120) e toda aba existe onde o servidor roda; o que muda é o que cada sistema tem por baixo.

## O que não existe em cada versão, e por quê

| Versão | Falta | Motivo |
|---|---|---|
| Linux | nenhum console | `pokket` e `vemulator` entram pelo `preparar_linux.py` (marcas conferidas); PCSX2, Dolphin, RPCS3 e Xenia são os do Linux, em `emuladores\` |
| Linux ARM64 (TV Box com Armbian, Raspberry Pi 4 e 5; desde 14/11/2026) | Arduboy, Java ME; PS2, PS3 e Xbox 360 pelos emuladores de fora | o libretro não publica `ardens` nem `freej2me` para ARM; os AppImage de fora são x86-64 (o ARENA lê o processador no cabeçalho do programa e os mostra como ausentes). O RetroArch do ARM é o nightly (programa solto); as peças vêm pelo `preparar_linux.py --arm64` e só entram no pacote com `--com-arm64` (~900 MB). Testado pelo QEMU (servidor abre, acha o RetroArch, recusa o AppImage x86-64); falta uma TV Box de verdade |
| Android arm64 | Java ME, PS3, Xbox 360 | o núcleo do Java ME não existe para Android; PS3 e Xbox 360 só por emulador de fora (não cabe no celular) |
| Android x86_64 (Chromebook com o APK) | os mesmos + PS2 | o ARMSX2 é só de arm64; falta compilar a biblioteca do RetroArch para x86_64 (`ferramentas\compilar_retroarch_android.py --abi x86_64`) |
| Navegador (Chromebook sem instalar) | 33 consoles | só os núcleos que o RetroArch do navegador (Emscripten) traz; sem servidor, então sem **Acessórios** (escondidos), sem emuladores de fora e sem BIOS pela tela |
| Só Windows | Lossless Scaling, prioridade e energia do processo, placa pelo `ctypes`, **PokketSX** (PS1 com o PocketStation de verdade, um jeito a mais na pergunta "Como ligar o PlayStation?") | dependem do Windows (no Android e no Linux o servidor usa o que o sistema oferece) |
| Android e Linux (13/11/2026) | o console **Jogos de Android**: no celular, os jogos instalados nele; no Linux, os do **Waydroid** (`servidor/waydroid.py`, instalado pelo Equipamentos com a senha de administrador; precisa do binder e da sessão Wayland). No Windows não: o Windows 11 tirou o Subsistema para Android em 05/03/2025 | o Waydroid é só do Linux |
| Todas (13/11/2026) | nada: a **partida entre casas pelo retransmissor da internet** (código de 20 letras, `servidor/repasse_publico.py`) e a **conferência da internet** (`servidor/internet_de_casa.py`) usam só a biblioteca padrão; o caminho até a internet vem do `tracert` no Windows e do `traceroute` no Linux (no Android, sem ele, a conferência usa só o endereço público e o UPnP) | é o mesmo servidor em todo sistema |
| Só Windows (11/11/2026) | **Mais quadros** pelo Lossless Scaling ou pelo MFG Super Motion; o **patch de 60 FPS do PS2** (PCSX2); a leitura do **AMD Software** | os dois programas são do Windows; o PCSX2 de fora é do PC (no celular o PS2 é o núcleo ARMSX2); o painel do driver é lido do registro do Windows. **O irmão no Android:** o painel "Este celular" ganhou o mesmo bloco "O painel do driver" (driver da GPU, MSAA forçado, economia de bateria, taxa da tela, animações), e o **descanso do fundo animado** e a **janela leve** valem em todo sistema |

## Consoles por versão

| Console | Windows | Linux | Android arm64 | Android x86_64 | Navegador |
|---|---|---|---|---|---|
| TIC-80 | sim | sim | sim | sim | sim |
| WASM-4 | sim | sim | sim | sim | sim |
| LowRes NX | sim | sim | sim | sim | sim |
| Uzebox | sim | sim | sim | sim | sim |
| CHIP-8 | sim | sim | sim | sim | sim |
| Arduboy | sim | sim | sim | sim | sim |
| MicroW8 | sim | sim | sim | sim | sim |
| Vircon32 | sim | sim | sim | sim | **não** |
| Atari 2600 | sim | sim | sim | sim | **não** |
| Atari 5200 | sim | sim | sim | sim | **não** |
| Atari 7800 | sim | sim | sim | sim | **não** |
| Atari 8-bit | sim | sim | sim | sim | **não** |
| Atari Lynx | sim | sim | sim | sim | sim |
| Atari Jaguar | sim | sim | sim | sim | **não** |
| Atari ST | sim | sim | sim | sim | **não** |
| Nintendo (NES) | sim | sim | sim | sim | sim |
| Super Nintendo | sim | sim | sim | sim | sim |
| Game Boy e Game Boy Color | sim | sim | sim | sim | sim |
| Game Boy Advance | sim | sim | sim | sim | sim |
| Virtual Boy | sim | sim | sim | sim | sim |
| Pokemon mini | sim | sim | sim | sim | **não** |
| Game & Watch | sim | sim | sim | sim | sim |
| Nintendo 64 | sim | sim | sim | sim | **não** |
| Nintendo DS | sim | sim | sim | sim | **não** |
| GameCube (de fora) | sim | sim | sim | sim | **não** |
| Nintendo Wii (de fora) | sim | sim | sim | sim | **não** |
| Sega SG-1000 | sim | sim | sim | sim | sim |
| Mega Drive, Master System e Game Gear | sim | sim | sim | sim | sim |
| Sega 32X | sim | sim | sim | sim | sim |
| Sega CD | sim | sim | sim | sim | sim |
| Sega Saturn | sim | sim | sim | sim | **não** |
| Sega Dreamcast | sim | sim | sim | sim | **não** |
| PlayStation | sim | sim | sim | sim | sim |
| PlayStation 2 (de fora) | sim | sim | sim | **não** | **não** |
| PlayStation Portable | sim | sim | sim | sim | **não** |
| Neo Geo e fliperamas (FBNeo) | sim | sim | sim | sim | sim |
| Neo Geo Pocket | sim | sim | sim | sim | sim |
| Arcade (MAME) | sim | sim | sim | sim | **não** |
| PC Engine | sim | sim | sim | sim | sim |
| PC-FX | sim | sim | sim | sim | **não** |
| WonderSwan | sim | sim | sim | sim | sim |
| Watara Supervision | sim | sim | sim | sim | **não** |
| 3DO | sim | sim | sim | sim | sim |
| Philips CD-i | sim | sim | sim | sim | **não** |
| Magnavox Odyssey 2 | sim | sim | sim | sim | sim |
| ColecoVision | sim | sim | sim | sim | sim |
| Intellivision | sim | sim | sim | sim | **não** |
| Vectrex | sim | sim | sim | sim | sim |
| MSX | sim | sim | sim | sim | **não** |
| Commodore 64 | sim | sim | sim | sim | sim |
| Commodore 128 | sim | sim | sim | sim | sim |
| Commodore VIC-20 | sim | sim | sim | sim | sim |
| Commodore Plus/4 | sim | sim | sim | sim | sim |
| Commodore PET | sim | sim | sim | sim | sim |
| Commodore Amiga | sim | sim | sim | sim | **não** |
| ZX Spectrum | sim | sim | sim | sim | **não** |
| ZX81 | sim | sim | sim | sim | **não** |
| Amstrad CPC | sim | sim | sim | sim | **não** |
| Apple II | sim | sim | sim | sim | **não** |
| Thomson MO/TO | sim | sim | sim | sim | sim |
| MS-DOS | sim | sim | sim | sim | **não** |
| ScummVM | sim | sim | sim | sim | sim |
| Tamagotchi | sim | sim | sim | sim | sim |
| PocketStation | sim | sim | sim | sim | **não** |
| VMU (Dreamcast) | sim | sim | sim | sim | **não** |
| Java ME (celular antigo) | sim | sim | **não** | **não** | **não** |
| PlayStation 3 (de fora) | sim | sim | **não** | **não** | **não** |
| Xbox 360 (de fora) | sim | sim | **não** | **não** | **não** |
| PC (jogos de computador) | sim | sim | **não** | **não** | **não** |
| Jogos de Android (instalados no celular) | **não** | **não** | sim | sim | **não** |

## Funções que só existem em parte (decidido)

- **Console PC e versões para PC (recomps), 12/11/2026** (`servidor\jogos_pc.py`, `servidor\recomps.py`, guia
  `2-JOGOS.md`, Parte C): Windows e Linux. Jogo do Windows no Linux pelo Wine/Proton e jogo do Linux no Windows pelo WSL,
  quando já instalados. No Android e no Chromebook com o APK: não (processador e sistema diferentes; o console aparece
  cinza com o motivo). No navegador: não (sem servidor).
- **Equipamentos, 13/11/2026** (`servidor\equipamentos.py`, botão 🧰 Equipamentos; guia `6-RECURSOS-E-REPARO.md`): em
  todas as versões. Windows: tudo (baixa o MFG e os recomps, abre a loja do Lossless). Linux: consoles, emuladores, imagem,
  recomps e o Wine portátil (o MFG e o Lossless são só do Windows; o WSL, com o pedido de administrador, também). Android (celular e Chromebook com o APK): consoles, jogos do celular e
  imagem; nada a baixar (tudo vem no APK). Navegador: consoles e o aviso do que fica no ARENA do Windows.
- **Repetidos e cartão SD, 13/11/2026** (`servidor\repetidos.py`, `servidor\exportar.py`; guia `2-JOGOS.md`, fim):
  - **Jogos repetidos:** Windows, Linux e Android (celular e Chromebook com o APK).
    - No Windows (disco do computador), os apagados vão para a Lixeira do Windows.
    - No resto (celular, Linux, pen drive), vão para a Lixeira do ARENA, com Devolver tudo e Esvaziar.
  - **Exportar para o cartão SD:** Windows e Linux (cartão no leitor ou pen drive). No celular, o equivalente é o
    **Levar para o cartão** (Ajustes → Máquina), que já existia; a aba explica isso.
  - **Navegador:** não (sem servidor; o botão fica escondido).
- **Barra do jogo retrátil e topo compacto, 13/11/2026:** a mesma tela em todas as versões. Na tela estreita (celular,
  tablet, janela pela metade), o painel do jogo entra pela direita; na larga, é a página do jogo, que cobre a lista (12/12/2026).
- **Página do jogo, ficha do console, lista ou grade e números da abertura, 12/12/2026:** a mesma tela em todas as
  versões. No navegador (Chromebook) falta só o tempo jogado: ele não guarda as sessões.
- **Recomps ajustados por máquina, 13/11/2026** (`docs\RECOMPS-DESEMPENHO.md`): Windows e Linux, onde os recomps
  rodam. Vale para o RT64 (Zelda 64, Mario Kart 64, Banjo), o UnleashedRecomp (recusado sem AVX) e o libultraship
  (Ship of Harkinian, 2 Ship 2 Harkinian, Starship).
- **Filtros de escala (SGSR, FSR, Pixel nítido...), 13/11/2026**: Windows e Linux em todo jogo; Android só nos jogos
  2D, que abrem no Vulkan quando o aluno escolhe um filtro (os 3D seguem no OpenGL ES, sem filtro). Navegador: não.
- **Jogos de Android instalados no celular, 12/11/2026** (`ArenaServico.java`, pedidos `jogos_do_aparelho` e `abrir_app`;
  `servidor\ponte_android.py`): só no APK (celular e Chromebook com o APK). No computador: não (sem Android para rodar
  `.apk` sem instalar programa).

- **Acessórios dos consoles** (`docs\ACESSORIOS.md`): Windows, Linux e Android. Navegador: não (sem servidor).
- **Cartão PocketStation na entrada 1 do PS2**: só no celular (ARMSX2). No PC o PCSX2 de fora segue com os cartões do
  Rafael (dado dele; opção a pedir).
- **BIOS-só do PS2 pelo OpenGL na placa fraca**: só no celular.

## Funções por versão (medido em 14/11/2026, `ferramentas\paridade_de_funcoes.py`)

- A tela chama **110 rotas** `/api/` e o servidor (que atende 120) tem **todas** (nenhuma rota órfã). Como o servidor e a tela são os
  mesmos no Windows, no Linux, no Android e no Chromebook com o APK, as funções existem em todos eles; o que muda é o que
  cada sistema tem por baixo (a tabela de consoles acima, e "Só Windows").
- A **versão web** (Chromebook sem instalar, sem servidor) atende 30 dessas rotas; as outras 80 e poucas (amigos,
  acervo, armazenamento do Android, BIOS pela tela, capas, cheats, importar/exportar...) pertencem a funções que a tela
  **esconde** ali (43 elementos marcados `data-so-windows`); os testes `testes\teste_chromebook.py` e
  `testes\teste_versao_web.py` conferem que nada escondido é chamado.
- Chamadas do Windows no servidor (PowerShell, `ctypes.windll`, `taskkill`...): 18 arquivos; todos têm guarda de
  sistema, menos `servidor\partida.py` (o diagnóstico da partida, `PARTIDA.bat`), que roda `powershell.exe` dentro de
  um `try` e devolve "não deu para descobrir" se o comando não existe: sem efeito fora do Windows.
- **PokketSX** (PS1 com o PocketStation) é só Windows e **DreamPotato** só Windows e Linux (`so_windows` e a lista de
  companheiros); no Android e no Chromebook as duas linhas nem aparecem em Ajustes → Emuladores.
