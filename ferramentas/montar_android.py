# -*- coding: utf-8 -*-
r"""Monta o APK do ARENA para Android (item 14 do plano de 15/10/2026).

Pedido do Rafael: "o ARENA se tornar um aplicativo de Android tambem com um
apk no github para download ... sempre a ideia e' baixar e ja usar, simples
e rapido". O APK do ARENA e':

  - o RetroArch 1.22.2 OFICIAL para Android (o RetroArch.apk do libretro, o
    mesmo RetroArch do Windows, do Linux e do Chromebook): muda o nome do
    aplicativo, o icone, a tela que abre primeiro e uma peca so, a
    biblioteca do RetroArch (lib\<abi>\libretroarch-activity.so), compilada
    do codigo oficial da mesma versao com o remendo do ARENA
    (ferramentas\compilar_retroarch_android.py): com ele, o Android recebe a
    mesma linha de comando do Windows e do Linux, e o jogo em rede junto;
  - o SERVIDOR do ARENA, o mesmo do Windows e do Linux (servidor\), com o
    Python 3.13.16 do Android (ferramentas\python_android.py), que o
    ArenaServico.java roda no aparelho, e a tela de sempre do ARENA
    (launcher\) num WebView, falando com ele em http://127.0.0.1:8777;
  - de reserva, se o servidor nao abrir no aparelho, o servidor dentro da
    pagina do ARENA do Chromebook (launcher\navegador), com a ponte da
    ArenaActivity.java para abrir cada jogo no RetroArch nativo;
  - os nucleos do Android de cada console do ARENA (62 dos 63: o do Java ME
    precisa de Java, que o Android nao tem), as BIOS livres e os jogos livres
    dos testes (testes\jogos_livres), para a primeira abertura ja ter jogo.

Um APK por tipo de processador: arm64-v8a (quase todo celular e tablet de
hoje) e x86_64 (Chromebook Intel e o emulador dos testes).

Passo a passo (cada download confere a marca SHA-256):
  1. o RetroArch.apk e o apktool (o desmontador e remontador de APK, codigo
     aberto) vao para o cache de quem monta;
  2. os nucleos do Android sao do "nightly" do libretro (o 1.22.2 do
     Android nao publica nucleo separado): vale o conjunto conferido, com a
     marca de cada zip em ferramentas\android_nucleos.json (um nightly novo
     so entra com --atualizar-nucleos, depois de alguem conferir);
  3. o apktool desmonta o RetroArch.apk sem tocar no codigo dele (-s): o
     AndroidManifest.xml ganha o nome do ARENA (o pacote
     io.github.rafaparise.arena, para conviver com um RetroArch instalado), a
     ArenaActivity como a tela que abre, e sai o que o ARENA nao usa (os
     bancos de dados de jogos, os filtros de tela e os temas de menu, uns
     280 MB);
  4. a ArenaActivity e' compilada com o javac e o d8 do SDK do Android
     (ferramentas\preparar_android.py), sem o Android Studio, e a biblioteca
     do RetroArch troca pela remendada (compilada uma vez e guardada);
  5. o apktool remonta, o zipalign alinha e o apksigner assina com a chave do
     ARENA. A chave fica FORA do git, em %LOCALAPPDATA%\ARENA-android\
     assinatura: guarde-a bem. Sem ela, a versao seguinte do APK nao instala
     por cima (seria preciso desinstalar, e os recordes do aparelho iriam
     junto).

Os APKs ficam em %LOCALAPPDATA%\ARENA-android\apk.

Uso:
    servidor\python\python.exe ferramentas\montar_android.py [--abi arm64-v8a|x86_64] [--teste]
                                                             [--atualizar-nucleos]
--teste  o APK deixa o teste ler o console da pagina (chrome://inspect)
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import zipfile

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RAIZ, "testes"))
sys.path.insert(0, os.path.join(RAIZ, "ferramentas"))
sys.path.insert(0, os.path.join(RAIZ, "servidor"))
import compilar_retroarch_android as retroarch_remendado  # noqa: E402
import python_android  # noqa: E402  (o Python do Android e o lancador)
import limpeza  # noqa: E402
import preparar_android as sdk  # noqa: E402  (o JDK e o SDK do Android, em %LOCALAPPDATA%\ARENA-android)
import preparar_linux  # noqa: E402  (o cache e o download com a marca)

RETROARCH_APK = {
    "endereco": "https://buildbot.libretro.com/stable/1.22.2/android/RetroArch.apk",
    "arquivo": os.path.join("android", "RetroArch.apk"),
    "sha256": "2eca60b3a540697cd7676edea2fbabdfaf54c3ae958584168231981099d2868a",   # baixado em 18/10/2026
    "tamanho": 198332624,
}
APKTOOL = {
    "endereco": "https://github.com/iBotPeaches/Apktool/releases/download/v3.0.3/apktool_3.0.3.jar",
    "arquivo": os.path.join("android", "apktool_3.0.3.jar"),
    "sha256": "dbf930b076c6b9be08d57c449cacefc3bdd6b71ebd59b3066fc0e1f5b14f9423",   # a do GitHub
    "tamanho": 15478013,
}
PACOTE = "io.github.rafaparise.arena"
ABIS = ["arm64-v8a", "x86_64"]
NIGHTLY = "https://buildbot.libretro.com/nightly/android/latest/%s/%s.zip"
ARQUIVO_DOS_NUCLEOS = os.path.join(RAIZ, "ferramentas", "android_nucleos.json")
# O nucleo que tem outro nome no Android (o mesmo de launcher\navegador\android.js).
OUTRO_NOME = {"mupen64plus_next_libretro": "mupen64plus_next_gles3_libretro",
              "mame_libretro": "mamearcade_libretro"}
# Do RetroArch.apk, o que o ARENA nao usa: os bancos de dados de jogos, os
# filtros de tela (os do ARENA sao do Vulkan; no Android vale a escala do
# RetroArch), as molduras, os temas de menu do XMB e do Ozone (o ARENA usa o
# RGUI) e os efeitos.
FORA_DO_APK = [os.path.join("assets", "database"), os.path.join("assets", "shaders"),
               os.path.join("assets", "overlays", "borders"), os.path.join("assets", "overlays", "effects"),
               os.path.join("assets", "overlays", "ipad"), os.path.join("assets", "overlays", "misc"),
               os.path.join("assets", "assets", "xmb"), os.path.join("assets", "assets", "ozone")]
# A tela do ARENA que vai no APK: o launcher, menos os nucleos do navegador
# (no APK quem joga e' o RetroArch nativo).
FORA_DA_TELA = ["nucleos", "*.wasm.js", "__pycache__"]
# O servidor que vai no APK: o mesmo do pacote, sem os testes e sem o Python
# do Windows e o do Linux (o do Android vem pelo python_android).
FORA_DO_SERVIDOR = ["tests", "python", "python-linux", "python-linux-aarch64", "arena-nativo.exe", "arena-nativo-linux-*", "__pycache__", "*.pyc", "*.pyo",
                    "*.log", "*.tmp", "achar_python.sh"]
# Da raiz do ARENA: os guias, a licenca e os creditos (o servidor mostra os guias).
DA_RAIZ_NO_APK = ["LEIA-ME.md", "1-COMECAR.md", "2-JOGOS.md", "3-IMAGEM-SOM-CONTROLE.md", "4-SAVES.md",
                  "5-AMIGOS.md", "6-RECURSOS-E-REPARO.md", "LICENSE", "TERCEIROS.md", "CREDITOS.md"]
PASTA_DOS_LIVRES = os.path.join(RAIZ, "testes", "jogos_livres")
SAIDA = os.path.join(sdk.BASE, "apk")
ASSINATURA = os.path.join(sdk.BASE, "assinatura")


def ferramenta(nome):
    return os.path.join(sdk.SDK, "build-tools", "35.0.0", nome)


def rodar(comando, **extras):
    """Roda e para tudo com a explicacao se der errado."""
    feito = subprocess.run(comando, capture_output=True, text=True, errors="replace", env=sdk.ambiente(), **extras)
    if feito.returncode != 0:
        raise SystemExit("Falhou: %s\n%s" % (" ".join(str(c) for c in comando)[:300],
                                             (feito.stdout + feito.stderr)[-3000:]))
    return feito


def java():
    return os.path.join(sdk.JDK, "bin", "java.exe")


def marca(caminho):
    return preparar_linux.marca(caminho)


# ---------------------------------------------------------------------------
# Os nucleos do Android
# ---------------------------------------------------------------------------

def nucleos_do_arena():
    """{nome do .so do Android: id do console} dos nucleos que o ARENA usa."""
    with open(os.path.join(RAIZ, "servidor", "consoles.json"), encoding="utf-8") as arquivo:
        plataformas = json.load(arquivo)["plataformas"]
    nomes = {}
    for p in plataformas:
        # O que o console usa no Android: o bloco "android" (o PS2 abre por um nucleo, e o
        # jeito livre tem o nucleo dele) soma ao resto.
        no_android = p.get("android") if isinstance(p.get("android"), dict) else {}
        nucleos = [p.get("core"), p.get("core_netplay"), (p.get("livre") or {}).get("core"),
                   no_android.get("core"), no_android.get("core_netplay"), (no_android.get("livre") or {}).get("core")]
        for nucleo in nucleos:
            if nucleo:
                base = os.path.splitext(nucleo)[0]
                nomes.setdefault((OUTRO_NOME.get(base, base)) + "_android.so", p["id"])
    return nomes


def ler_lista_dos_nucleos():
    try:
        with open(ARQUIVO_DOS_NUCLEOS, encoding="utf-8") as arquivo:
            return json.load(arquivo)
    except (OSError, ValueError):
        return {}


def marca_da_arvore(pasta):
    """Uma marca SHA-256 para a pasta inteira: os caminhos e a marca de cada arquivo, em ordem."""
    resumo = hashlib.sha256()
    for atual, pastas, arquivos in os.walk(pasta):
        pastas.sort()
        for arquivo in sorted(arquivos):
            caminho = os.path.join(atual, arquivo)
            resumo.update(os.path.relpath(caminho, pasta).replace(os.sep, "/").encode("utf-8") + b"\0")
            resumo.update(bytes.fromhex(marca(caminho)))
    return resumo.hexdigest()


def recursos_do_cache(nome, pasta):
    """Onde ficam, no cache de quem monta, os arquivos de apoio de um nucleo compilado no GitHub."""
    return os.path.join(pasta, nome + ".recursos")


def nucleo_do_github(nome, ficha, pasta):
    """O .so de um nucleo que o ARENA compila no GitHub Actions (e a pasta de apoio dele), ou None.

    O PS2 do Android e' o ARMSX2 compilado para o Cortex-A53 (.github/workflows/nucleo-ps2-android.yml,
    com os remendos de ferramentas/remendos): o nightly do libretro nao serve (ele usa instrucoes que o
    A53 nao tem). O .so fica no cache de quem monta e vale pela marca SHA-256 do proprio .so
    (sha256_so); a pasta resources, que o nucleo exige ao lado da BIOS, vale pela marca da pasta
    (recursos.sha256). Sem eles no cache, procura o artefato (90 dias) nas ultimas compilacoes que deram
    certo e so aceita o que tiver as marcas. Passou o prazo: rode o fluxo de novo no GitHub (Actions ->
    Nucleo do PS2 -> Run workflow), baixe o resultado e atualize as marcas no android_nucleos.json."""
    so = os.path.join(pasta, nome)
    esperada = ficha.get("sha256_so", "")
    recursos = ficha.get("recursos")
    no_cache = recursos_do_cache(nome, pasta)

    def em_ordem():
        return (os.path.isfile(so) and marca(so) == esperada
                and (not recursos or (os.path.isdir(no_cache) and marca_da_arvore(no_cache) == recursos["sha256"])))

    if em_ordem():
        return so
    origem = ficha["construido_por"]
    gh = shutil.which("gh")
    if not gh:
        print("  %s: falta o 'gh' (GitHub CLI) para baixar o nucleo que o ARENA compila; veja %s" % (
            nome, origem["fluxo"]))
        return None
    lista = subprocess.run([gh, "run", "list", "--workflow", origem["fluxo"], "--status", "success", "--limit", "10",
                            "--json", "databaseId", "--jq", ".[].databaseId"],
                           capture_output=True, text=True, errors="replace", cwd=RAIZ)
    for numero in lista.stdout.split():
        destino = tempfile.mkdtemp(prefix="arena-nucleo-")
        try:
            feito = subprocess.run([gh, "run", "download", numero, "-n", origem["artefato"], "-D", destino],
                                   capture_output=True, text=True, errors="replace", cwd=RAIZ)
            achado = os.path.join(destino, nome)
            if feito.returncode != 0 or not os.path.isfile(achado) or marca(achado) != esperada:
                continue
            if recursos:
                apoio = os.path.join(destino, recursos["pasta"])
                if not os.path.isdir(apoio) or marca_da_arvore(apoio) != recursos["sha256"]:
                    continue
                if os.path.isdir(no_cache):
                    limpeza.apagar_pasta(no_cache)
                shutil.copytree(apoio, no_cache)
            shutil.copyfile(achado, so)
            print("  %s: baixado do GitHub Actions (execucao %s)" % (nome, numero))
            return so
        finally:
            limpeza.apagar_pasta(destino)
    print("  %s: nenhuma compilacao do GitHub tem o .so com a marca %s... (passou dos 90 dias?). "
          "Rode o fluxo %s de novo." % (nome, esperada[:12], origem["fluxo"]))
    return None


def nucleos_do_android(abi, atualizar):
    """{nome do .so: caminho no cache} dos nucleos desta ABI. Confere cada zip
    com a marca de ferramentas\\android_nucleos.json; com 'atualizar', baixa o
    nightly de agora e grava as marcas novas."""
    lista = ler_lista_dos_nucleos()
    marcas = lista.get(abi, {})
    pasta = os.path.join(preparar_linux.CACHE, "android-nucleos", abi)
    os.makedirs(pasta, exist_ok=True)
    saida, faltam = {}, []
    for nome in sorted(nucleos_do_arena()):
        # Os que o proprio ARENA compila no GitHub (o PS2 do Android) nao tem zip do libretro: vale a
        # marca do .so (nucleo_do_github).
        if marcas.get(nome, {}).get("construido_por"):
            so = nucleo_do_github(nome, marcas[nome], pasta)
            if so:
                saida[nome] = so
            else:
                faltam.append(nome)
            continue
        zip_cache = os.path.join(pasta, nome + ".zip")
        conferida = marcas.get(nome, {}).get("sha256")
        if atualizar and (not os.path.isfile(zip_cache) or marca(zip_cache) != conferida):
            try:
                with urllib.request.urlopen(NIGHTLY % (abi, nome), timeout=120) as resposta:
                    conteudo = resposta.read()
            except OSError:
                faltam.append(nome)
                marcas.pop(nome, None)
                continue
            with open(zip_cache + ".baixando", "wb") as arquivo:
                arquivo.write(conteudo)
            os.replace(zip_cache + ".baixando", zip_cache)
            marcas[nome] = {"sha256": marca(zip_cache), "tamanho": os.path.getsize(zip_cache)}
        if nome not in marcas:
            faltam.append(nome)
            continue
        if not os.path.isfile(zip_cache):
            try:
                with urllib.request.urlopen(NIGHTLY % (abi, nome), timeout=120) as resposta, \
                        open(zip_cache + ".baixando", "wb") as arquivo:
                    shutil.copyfileobj(resposta, arquivo, 1 << 20)
                os.replace(zip_cache + ".baixando", zip_cache)
            except OSError:
                faltam.append(nome)
                continue
        if marca(zip_cache) != marcas[nome]["sha256"]:
            raise SystemExit("O %s (%s) mudou no nightly desde a conferencia (ferramentas\\android_nucleos.json).\n"
                             "Confira e rode de novo com --atualizar-nucleos. Nada foi montado." % (nome, abi))
        so = os.path.join(pasta, nome)
        if not os.path.isfile(so) or os.path.getmtime(so) < os.path.getmtime(zip_cache):
            with zipfile.ZipFile(zip_cache) as pacote:
                dados = pacote.read(nome)
            if dados[:4] != b"\x7fELF":
                raise SystemExit("%s nao e' um nucleo do Android." % nome)
            with open(so, "wb") as arquivo:
                arquivo.write(dados)
        saida[nome] = so
    if atualizar:
        lista[abi] = marcas
        lista["_leia"] = ["Os nucleos do Android do ARENA: o nightly do libretro (o 1.22.2 do Android nao publica "
                          "nucleo separado), com a marca SHA-256 de cada zip conferida. Um nightly novo so entra "
                          "pelo ferramentas\\montar_android.py --atualizar-nucleos."]
        lista["conferido_em"] = time.strftime("%Y-%m-%d")
        with open(ARQUIVO_DOS_NUCLEOS, "w", encoding="utf-8", newline="\n") as arquivo:
            json.dump(lista, arquivo, ensure_ascii=False, indent=1, sort_keys=True)
            arquivo.write("\n")
    return saida, faltam


# ---------------------------------------------------------------------------
# O icone (o supercontrole, ferramentas\gerar_icone.py, docs\ICONE.md)
# ---------------------------------------------------------------------------

# O fundo do icone adaptavel: o indigo do fundo do icone. A frente (o controle, o brilho e a
# sombra, sem fundo) vem do PNG; o Android recorta o formato que o aparelho usa.
COR_DO_FUNDO_DO_ICONE = "#1a1735"
TAMANHOS_DO_ICONE = (("mipmap-mdpi", 48, 108), ("mipmap-hdpi", 72, 162), ("mipmap-xhdpi", 96, 216),
                     ("mipmap-xxhdpi", 144, 324), ("mipmap-xxxhdpi", 192, 432))


def gerar_icones(res):
    """O icone do ARENA: o supercontrole. Copia os PNG que o ferramentas\\gerar_icone.py
    deixou em docs\\imagens\\icone\\android (o comum, de 48 a 192, e a frente do icone
    adaptavel, de 108 a 432) e poe a cor do fundo do adaptavel. Falta algum? Rode o
    gerar_icone.py (precisa do Edge ou do Chrome)."""
    origem = os.path.join(RAIZ, "docs", "imagens", "icone", "android")
    for pasta, _comum, _frente in TAMANHOS_DO_ICONE:
        for nome in ("ic_launcher.png", "ic_launcher_foreground.png"):
            de = os.path.join(origem, pasta, nome)
            if not os.path.isfile(de):
                raise SystemExit("Falta %s: rode servidor\\python\\python.exe ferramentas\\gerar_icone.py" % de)
            os.makedirs(os.path.join(res, pasta), exist_ok=True)
            shutil.copyfile(de, os.path.join(res, pasta, nome))
    cores = os.path.join(res, "values", "colors.xml")
    with open(cores, encoding="utf-8") as arquivo:
        texto = arquivo.read()
    texto = re.sub(r'(<color name="ic_launcher_background">)[^<]*(</color>)',
                   r"\g<1>%s\g<2>" % COR_DO_FUNDO_DO_ICONE, texto)
    with open(cores, "w", encoding="utf-8") as arquivo:
        arquivo.write(texto)


# ---------------------------------------------------------------------------
# A tela do ARENA, os dados do Android e as BIOS livres
# ---------------------------------------------------------------------------

def dados_do_android():
    """O android_dados.js: as opcoes de cada nucleo do ARENA (as mesmas do
    Windows, graficos.opcoes_finais_do_nucleo), para todos os nucleos (o
    dados.js do navegador so tem as dos nucleos do navegador)."""
    import arena  # noqa: F401  (carrega o graficos.json como o servidor)
    import graficos
    import montar_navegador
    opcoes = {}
    for nome in sorted(nucleos_do_arena()):
        curto = nome.replace("_libretro_android.so", "")
        for windows, android in OUTRO_NOME.items():
            if android.replace("_libretro", "") == curto:
                curto = windows.replace("_libretro", "")
        opcoes[curto] = {str(n): graficos.opcoes_finais_do_nucleo(curto, n, nota_gpu=min(n, 3))
                         for n in montar_navegador.NOTAS}
    return ("// Gerado por ferramentas\\montar_android.py (so no APK): nao edite a mao.\n"
            "window.ARENA_ANDROID_DADOS = %s;\n" % json.dumps({"opcoes_nucleo": opcoes}, ensure_ascii=False,
                                                              sort_keys=True))


def por_a_tela(assets, teste):
    destino = os.path.join(assets, "arena", "launcher")
    shutil.copytree(os.path.join(RAIZ, "launcher"), destino, ignore=shutil.ignore_patterns(*FORA_DA_TELA))
    with open(os.path.join(destino, "navegador", "android_dados.js"), "w", encoding="utf-8") as arquivo:
        arquivo.write(dados_do_android())
    if not os.path.isfile(os.path.join(destino, "navegador", "livres.js")):
        raise SystemExit("Falta o launcher\\navegador\\livres.js (os jogos livres que vem junto): rode antes o "
                         "ferramentas\\montar_navegador.py.")
    if teste:
        os.makedirs(os.path.join(assets, "arena", "android"), exist_ok=True)
        with open(os.path.join(assets, "arena", "android", "depurar"), "w", encoding="utf-8") as arquivo:
            arquivo.write("o APK de teste: chrome://inspect le o console da pagina\n")


def por_o_servidor(assets):
    """O servidor do ARENA (servidor\\), os guias e o modelo do retroarch.cfg
    (o do pacote dos alunos, sem nada de quem usou: montar_versao_alunos)."""
    destino = os.path.join(assets, "arena")
    shutil.copytree(os.path.join(RAIZ, "servidor"), os.path.join(destino, "servidor"),
                    ignore=shutil.ignore_patterns(*FORA_DO_SERVIDOR))
    # Os .pyc ja prontos (14/11/2026): sem eles, a primeira abertura depois de instalar ou atualizar o app compilava
    # as ~9.400 linhas do arena.py e os ~60 modulos no celular (3,5 s no Galaxy A12). O modo "checked-hash" guarda no
    # .pyc o resumo do .py: o Python do celular usa o .pyc so se o .py for o mesmo (a data do arquivo, que muda ao
    # sair do APK, nao importa), e compila de novo se nao for. So com o Python 3.13 (o mesmo formato do Android).
    if sys.version_info[:2] == (3, 13):
        import compileall
        import py_compile
        compileall.compile_dir(os.path.join(destino, "servidor"), quiet=1, workers=1,
                               invalidation_mode=py_compile.PycInvalidationMode.CHECKED_HASH)
    else:
        print("  (sem os .pyc prontos: o montador nao esta no Python 3.13, o do Android)")
    # Os dois bancos pequenos que dao o nome de verdade aos jogos de fliperama (Samsho2 -> Samurai Shodown II):
    # sem eles o celular mostra o nome do arquivo (servidor\nomes_arcade.py procura nesta pasta).
    bancos = os.path.join(destino, "servidor", "bancos_de_nomes")
    for nome in ("FBNeo - Arcade Games.rdb", "MAME.rdb"):
        origem = os.path.join(RAIZ, "retroarch", "database", "rdb", nome)
        if os.path.isfile(origem):
            os.makedirs(bancos, exist_ok=True)
            shutil.copyfile(origem, os.path.join(bancos, nome))
    for nome in DA_RAIZ_NO_APK:
        if os.path.isfile(os.path.join(RAIZ, nome)):
            shutil.copyfile(os.path.join(RAIZ, nome), os.path.join(destino, nome))
    cfg = os.path.join(RAIZ, "retroarch", "retroarch.cfg")
    if os.path.isfile(cfg):
        import montar_versao_alunos
        montar_versao_alunos.limpar_retroarch_cfg(cfg, os.path.join(destino, "retroarch-modelo.cfg"))


def por_os_jogos_livres(assets):
    """Os jogos livres dos testes (licenca MIT, CC0 ou Unlicense, cada um com a
    marca da lista.json) na pasta do console de cada um, com a licenca ao
    lado: o servidor do Android os poe na pasta jogos do app quando nao ha
    pasta do ARENA escolhida (android_inicio.py). Fica de fora o console sem
    nucleo no Android (o Java ME) e o arquivo que o console nao abre direto."""
    with open(os.path.join(PASTA_DOS_LIVRES, "lista.json"), encoding="utf-8") as arquivo:
        lista = json.load(arquivo)["arquivos"]
    with open(os.path.join(RAIZ, "servidor", "consoles.json"), encoding="utf-8") as arquivo:
        consoles = {p["id"]: p for p in json.load(arquivo)["plataformas"]}
    postos = 0
    for item in lista:
        console = consoles.get(item["console"]) or {}
        if not console.get("pasta") or "freej2me" in str(console.get("core", "")):
            continue
        origem = os.path.join(PASTA_DOS_LIVRES, *item["origem"].split("/"))
        extensao = os.path.splitext(origem)[1].lower()
        if extensao not in [e.lower() for e in console.get("extensoes", [])] or marca(origem) != item["sha256"]:
            continue
        pasta = os.path.join(assets, "arena-livres", console["pasta"])
        os.makedirs(pasta, exist_ok=True)
        shutil.copyfile(origem, os.path.join(pasta, os.path.basename(origem)))
        licenca = os.path.join(PASTA_DOS_LIVRES, *item.get("licenca_arquivo", "").split("/"))
        if item.get("licenca_arquivo") and os.path.isfile(licenca):
            shutil.copyfile(licenca, os.path.join(pasta, "LICENCA - %s.txt" % os.path.splitext(
                os.path.basename(origem))[0]))
        postos += 1
    return postos


def por_os_recursos_dos_nucleos(assets, abi):
    """A pasta de apoio de cada nucleo que o ARENA compila (o resources do PS2) em assets/arena-recursos,
    no caminho que ela tem dentro da pasta system: o servidor a poe la na primeira vez
    (ponte_android.preparar_recursos). Devolve quantos arquivos foram."""
    pasta = os.path.join(preparar_linux.CACHE, "android-nucleos", abi)
    total = 0
    for nome, ficha in sorted(ler_lista_dos_nucleos().get(abi, {}).items()):
        recursos = ficha.get("recursos")
        origem = recursos_do_cache(nome, pasta)
        if not recursos or not os.path.isdir(origem) or marca_da_arvore(origem) != recursos["sha256"]:
            continue
        alvo = os.path.join(assets, "arena-recursos", *recursos["destino"].split("/"))
        shutil.copytree(origem, alvo)
        total += sum(len(arquivos) for _, _, arquivos in os.walk(alvo))
    return total


def por_as_bios_livres(assets):
    """As BIOS livres (servidor\\bios_livres) no lugar delas dentro da pasta
    system (o "destino" da lista.json): a ArenaActivity copia as que faltam.
    As marcas das copias antigas ("sha256_antigos") vao para
    arena-bios-antigas.txt (destino, tab, marca): so essas ela troca."""
    pasta = os.path.join(RAIZ, "servidor", "bios_livres")
    with open(os.path.join(pasta, "lista.json"), encoding="utf-8") as arquivo:
        lista = json.load(arquivo)
    antigas = []
    for item in lista.get("arquivos", []):
        origem = os.path.join(pasta, *item["origem"].split("/"))
        if os.path.isfile(origem) and marca(origem) == item["sha256"]:
            alvo = os.path.join(assets, "arena-bios", *item["destino"].split("/"))
            os.makedirs(os.path.dirname(alvo), exist_ok=True)
            shutil.copyfile(origem, alvo)
            antigas += ["%s\t%s\n" % (item["destino"], antiga) for antiga in item.get("sha256_antigos", ())]
    with open(os.path.join(assets, "arena-bios-antigas.txt"), "w", encoding="utf-8", newline="\n") as arquivo:
        arquivo.writelines(antigas)


# ---------------------------------------------------------------------------
# O manifesto, o codigo, a assinatura
# ---------------------------------------------------------------------------

# O servidor do ARENA (ArenaServico.java), no mesmo processo da tela.
# Do Android 14 em diante (versao-alvo 34+), o servico em primeiro plano diz o tipo; "specialUse" pede a explicacao na
# propriedade (o ArenaServico chama o startForeground com o mesmo tipo).
SERVICO_DO_ARENA = '''        <service android:exported="false" android:foregroundServiceType="specialUse" android:name="io.github.rafaparise.arena.ArenaServico" android:process=":tela">
            <property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="servidor local do ARENA enquanto o jogo esta aberto"/>
        </service>
'''
# A versao do Android que o app diz conhecer (10/11/2026). O RetroArch oficial (fora da loja) vem com 28; o Google Play
# Protect (e o instalador dos Xiaomi) avisa "app criado para uma versao mais antiga do Android" quando ela fica mais de 2
# versoes abaixo da do celular (relato do aluno, num Poco X7 com Android 15). 35 = Android 15. O que muda com ela esta no
# ArenaActivity/ArenaServico (acesso a todos os arquivos, notificacoes, tipo do servico) e em docs\PENDENCIAS.md.
VERSAO_ALVO_DO_ANDROID = 35
# O que o servidor pede ao Android alem do RetroArch: ficar aberto durante o
# jogo (o aviso na barra), receber os avisos da rede do Jogar Junto (o Wi-Fi
# joga fora os de grupo sem a trava) e, no Android 11 em diante, gravar no
# cartao e no pen drive (o "Acesso a todos os arquivos", que a pessoa liga). O ACCESS_WIFI_STATE (sem pergunta ao
# aluno: e' das permissoes "normais") deixa o painel Ajustes -> Maquina mostrar o sinal e a velocidade do Wi-Fi.
PERMISSOES_DO_SERVIDOR = '''    <uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>
    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE"/>
    <uses-permission android:name="android.permission.WAKE_LOCK"/>
    <uses-permission android:name="android.permission.CHANGE_WIFI_MULTICAST_STATE"/>
    <uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE"/>
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE"/>
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
    <queries>
        <intent>
            <action android:name="android.intent.action.MAIN"/>
            <category android:name="android.intent.category.LAUNCHER"/>
        </intent>
    </queries>
'''
# O WebView so fala sem HTTPS com o servidor do proprio aparelho.
REDE_DO_ARENA = '''<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <domain-config cleartextTrafficPermitted="true">
        <domain includeSubdomains="false">127.0.0.1</domain>
    </domain-config>
</network-security-config>
'''

# A tela do JOGO (o RetroArch) do ARENA, auditoria 4, 24/10/2026. Tres arquivos, um por familia do Android:
#   base      fundo preto (nunca o branco do tema do sistema);
#   Android 9 (v28)  a imagem ocupa tambem a area do recorte da camera ("tela cheia sempre": o furo da
#                    camera deixava uma faixa preta no lado do jogo);
#   Android 12 (v31) a tela de abertura que o sistema desenha (o icone num fundo CLARO, que piscava quando o
#                    jogo abria) fica preta e sem icone.
ESTILO_DO_JOGO = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="ArenaJogo" parent="@android:style/Theme.NoTitleBar.Fullscreen">
        <item name="android:windowBackground">@android:color/black</item>
%s
    </style>
</resources>
"""
ESTILO_V28 = '        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>'
ESTILO_V31 = (ESTILO_V28 + """
        <item name="android:windowSplashScreenBackground">@android:color/black</item>
        <item name="android:windowSplashScreenAnimatedIcon">@android:color/transparent</item>""")

ATIVIDADE_DO_ARENA = '''        <activity android:configChanges="keyboard|keyboardHidden|navigation|orientation|screenLayout|screenSize|smallestScreenSize|uiMode" android:exported="true" android:label="ARENA" android:launchMode="singleTask" android:name="io.github.rafaparise.arena.ArenaActivity" android:process=":tela" android:screenOrientation="fullUser" android:theme="@android:style/Theme.Black.NoTitleBar.Fullscreen">
            <intent-filter>
                <action android:name="android.intent.action.MAIN"/>
                <category android:name="android.intent.category.LAUNCHER"/>
                <category android:name="android.intent.category.LEANBACK_LAUNCHER"/>
            </intent-filter>
        </activity>
        <activity-alias android:enabled="false" android:exported="true" android:label="ARENA" android:name="io.github.rafaparise.arena.ArenaComoInicio" android:targetActivity="io.github.rafaparise.arena.ArenaActivity">
            <intent-filter>
                <action android:name="android.intent.action.MAIN"/>
                <category android:name="android.intent.category.HOME"/>
                <category android:name="android.intent.category.DEFAULT"/>
            </intent-filter>
        </activity-alias>
'''
# O apelido acima (14/11/2026, 14º guia) e' o "modo TV Box": o ARENA como tela inicial. Vem DESLIGADO (enabled="false"):
# nos celulares o botao de inicio continua indo para a tela de fabrica, sem perguntar nada. So a chave de Ajustes (no
# proprio aparelho, ArenaActivity.usarComoTelaInicial) liga, e desligar a chave devolve a tela de fabrica.


def ajustar_manifesto(pasta, versao_nome, versao_codigo, teste=False):
    caminho = os.path.join(pasta, "AndroidManifest.xml")
    with open(caminho, encoding="utf-8") as arquivo:
        texto = arquivo.read()
    trocas = [
        ('package="com.retroarch"', 'package="%s"' % PACOTE),
        ('android:authorities="com.retroarch.documents"', 'android:authorities="%s.documents"' % PACOTE),
        # O icone que abre e' o do ARENA; o menu do RetroArch continua la dentro.
        ('''            <intent-filter>
                <action android:name="android.intent.action.MAIN"/>
                <category android:name="android.intent.category.LAUNCHER"/>
                <category android:name="android.intent.category.LEANBACK_LAUNCHER"/>
                <category android:name="tv.ouya.intent.category.GAME"/>
            </intent-filter>
''', ""),
        # As telas do RetroArch so abrem por dentro do ARENA. No RetroArch
        # oficial elas ficam abertas a qualquer app do aparelho, e a do jogo
        # aceita o caminho de um nucleo: outro app faria o RetroArch do ARENA
        # carregar um programa dele, com a permissao de arquivos do ARENA.
        ('<activity android:exported="true" android:launchMode="singleInstance" '
         'android:name="com.retroarch.browser.mainmenu.MainMenuActivity">',
         '<activity android:exported="false" android:launchMode="singleInstance" '
         'android:name="com.retroarch.browser.mainmenu.MainMenuActivity">'),
        # A tela do jogo com afinidade de tarefa PROPRIA (08/11/2026): com a mesma do ARENA (o nome do pacote), o
        # Android 12 so deixa uma tarefa dessa afinidade na lista de apps abertos e esconde a outra. Abrir o jogo
        # escondia a tarefa do ARENA, e o botao de inicio do aparelho a destruia (o servidor caia junto); voltar ao
        # ARENA escondia a do jogo, e o "Voltar ao jogo" nao a achava mais (getAppTasks). Visto no Galaxy A12.
        # (O atributo entra na troca do tema, logo abaixo: esta aqui tem que continuar achando o texto original.)
        ('android:exported="true" android:launchMode="singleInstance" '
         'android:name="com.retroarch.browser.retroactivity.RetroActivityFuture"',
         'android:exported="false" android:launchMode="singleInstance" '
         'android:name="com.retroarch.browser.retroactivity.RetroActivityFuture"'),
        ('<activity android:exported="true" android:name="com.retroarch.browser.debug.CoreSideloadActivity"/>',
         '<activity android:exported="false" android:name="com.retroarch.browser.debug.CoreSideloadActivity"/>'),
        ('android:name="com.retroarch.browser.retroactivity.RetroActivityFuture" '
         'android:theme="@android:style/Theme.NoTitleBar.Fullscreen"',
         'android:name="com.retroarch.browser.retroactivity.RetroActivityFuture" '
         'android:taskAffinity="%s.jogo" android:theme="@style/ArenaJogo"' % PACOTE),
        ("    </application>", ATIVIDADE_DO_ARENA + SERVICO_DO_ARENA + "    </application>"),
        ('    <uses-permission android:name="android.permission.VIBRATE"/>\n',
         '    <uses-permission android:name="android.permission.VIBRATE"/>\n' + PERMISSOES_DO_SERVIDOR),
        # O WebView so fala sem HTTPS com o 127.0.0.1; e nada do app vai para a
        # copia na nuvem do Android: o apelido e os recordes (dados de aluno)
        # ficam no aparelho (a sincronizacao do ARENA e' que leva).
        ('<application android:allowAudioPlaybackCapture="true" android:allowBackup="true" ',
         '<application android:allowAudioPlaybackCapture="true" android:allowBackup="false" '
         'android:networkSecurityConfig="@xml/arena_rede" '),
    ]
    for velho, novo in trocas:
        if texto.count(velho) != 1:
            raise SystemExit("O AndroidManifest.xml do RetroArch mudou (nao achei %r). Nada foi montado." % velho[:60])
        texto = texto.replace(velho, novo)
    if teste:
        # So o APK de teste (07/11/2026): "depuravel" deixa o `adb shell run-as` ler os arquivos internos do app (o banco,
        # a configuracao, o registro do servidor) quando ele trava no celular. O APK de verdade nunca sai assim.
        texto = re.sub(r'\s+android:debuggable="[^"]*"', "", texto)
        texto = texto.replace("<application ", '<application android:debuggable="true" ', 1)
    with open(caminho, "w", encoding="utf-8") as arquivo:
        arquivo.write(texto)
    os.makedirs(os.path.join(pasta, "res", "xml"), exist_ok=True)
    with open(os.path.join(pasta, "res", "xml", "arena_rede.xml"), "w", encoding="utf-8") as arquivo:
        arquivo.write(REDE_DO_ARENA)
    for familia, extras in (("values", ""), ("values-v28", ESTILO_V28), ("values-v31", ESTILO_V31)):
        os.makedirs(os.path.join(pasta, "res", familia), exist_ok=True)
        with open(os.path.join(pasta, "res", familia, "arena_estilos.xml"), "w", encoding="utf-8") as arquivo:
            arquivo.write(ESTILO_DO_JOGO % extras)
    nomes = os.path.join(pasta, "res", "values", "strings.xml")
    with open(nomes, encoding="utf-8") as arquivo:
        texto = arquivo.read().replace('<string name="app_name">RetroArch</string>', '<string name="app_name">ARENA</string>')
    with open(nomes, "w", encoding="utf-8") as arquivo:
        arquivo.write(texto)
    yml = os.path.join(pasta, "apktool.yml")
    with open(yml, encoding="utf-8") as arquivo:
        texto = arquivo.read()
    texto = re.sub(r"minSdkVersion: \S+", "minSdkVersion: 24", texto)
    texto = re.sub(r"targetSdkVersion: \S+", "targetSdkVersion: %d" % VERSAO_ALVO_DO_ANDROID, texto)
    texto = re.sub(r"versionCode: \S+", "versionCode: %d" % versao_codigo, texto)
    texto = re.sub(r"versionName: \S+", "versionName: %s" % versao_nome, texto)
    with open(yml, "w", encoding="utf-8") as arquivo:
        arquivo.write(texto)


def compilar_java(trabalho):
    """A ArenaActivity: javac (Java 8) contra o android.jar, d8 para o dex."""
    fontes = []
    for atual, _subs, nomes in os.walk(os.path.join(RAIZ, "android", "src")):
        fontes += [os.path.join(atual, n) for n in nomes if n.endswith(".java")]
    classes = os.path.join(trabalho, "classes")
    dex = os.path.join(trabalho, "dex")
    os.makedirs(classes)
    os.makedirs(dex)
    android_jar = os.path.join(sdk.SDK, "platforms", "android-35", "android.jar")
    rodar([os.path.join(sdk.JDK, "bin", "javac.exe"), "--release", "8", "-encoding", "UTF-8", "-Xlint:-options",
           "-cp", android_jar, "-d", classes] + fontes)
    arquivos = [os.path.join(a, n) for a, _s, ns in os.walk(classes) for n in ns if n.endswith(".class")]
    rodar(sdk.linha_do_bat(ferramenta("d8.bat"), ["--min-api", "24", "--lib", android_jar, "--output", dex]
                           + arquivos))
    return os.path.join(dex, "classes.dex")


def chave_de_assinatura():
    """(arquivo da chave, segredo dela). Cria na primeira vez, fora do git."""
    chave = os.path.join(ASSINATURA, "arena.jks")
    arquivo_do_segredo = os.path.join(ASSINATURA, "segredo.txt")
    if not os.path.isfile(chave):
        os.makedirs(ASSINATURA, exist_ok=True)
        segredo = hashlib.sha256(os.urandom(32)).hexdigest()[:32]   # sorteado aqui, nunca no git
        rodar([os.path.join(sdk.JDK, "bin", "keytool.exe"), "-genkeypair", "-keystore", chave, "-alias", "arena",
               "-keyalg", "RSA", "-keysize", "4096", "-validity", "36500", "-storepass", segredo, "-keypass", segredo,
               "-dname", "CN=ARENA, OU=Desenvolvimento de Sistemas, O=RafaParise, C=BR"])
        with open(arquivo_do_segredo, "w", encoding="utf-8") as arquivo:
            arquivo.write(segredo)
        with open(os.path.join(ASSINATURA, "LEIA.txt"), "w", encoding="utf-8") as arquivo:
            arquivo.write("A chave que assina o APK do ARENA (ferramentas\\montar_android.py).\n"
                          "GUARDE UMA COPIA destes dois arquivos fora deste computador. Sem eles, o\n"
                          "proximo APK nao instala por cima do anterior (seria preciso desinstalar,\n"
                          "e o que o aparelho guardou iria junto). NUNCA ponha no git nem no GitHub.\n")
    with open(arquivo_do_segredo, encoding="utf-8") as arquivo:
        return chave, arquivo.read().strip()


def versao_do_arena():
    """("2026.10.18", 20261018): a versao do servidor e o numero do Android."""
    import arena
    versao = str(arena.VERSAO)
    digitos = re.sub(r"\D", "", versao)[:8] or time.strftime("%Y%m%d")
    return versao, int(digitos)


# ---------------------------------------------------------------------------
# Montar
# ---------------------------------------------------------------------------

def montar_apk(abi, teste, atualizar, trabalho):
    nucleos, faltam = nucleos_do_android(abi, atualizar)
    if not nucleos:
        raise SystemExit("Nenhum nucleo do Android para %s: rode com --atualizar-nucleos na primeira vez." % abi)
    pasta = os.path.join(trabalho, "ra-" + abi)
    print("  desmontando o RetroArch.apk (%s)..." % abi, flush=True)
    rodar([java(), "-jar", preparar_linux.baixado(APKTOOL), "d", "-s", "-f", "-o", pasta,
           preparar_linux.baixado(RETROARCH_APK)])
    versao, codigo = versao_do_arena()
    ajustar_manifesto(pasta, "%s (RetroArch 1.22.2)" % versao.replace(" ", "_"), codigo, teste)
    for parte in FORA_DO_APK:
        if os.path.isdir(os.path.join(pasta, parte)):
            limpeza.apagar_pasta(os.path.join(pasta, parte))
    for outra in os.listdir(os.path.join(pasta, "lib")):
        if outra != abi:
            limpeza.apagar_pasta(os.path.join(pasta, "lib", outra))
    # A biblioteca do RetroArch: a do codigo oficial com o remendo do ARENA.
    shutil.copyfile(retroarch_remendado.biblioteca(abi), os.path.join(pasta, "lib", abi, "libretroarch-activity.so"))
    gerar_icones(os.path.join(pasta, "res"))
    assets = os.path.join(pasta, "assets")
    por_a_tela(assets, teste)
    por_o_servidor(assets)
    livres = por_os_jogos_livres(assets)
    por_as_bios_livres(assets)
    de_apoio = por_os_recursos_dos_nucleos(assets, abi)
    modulos = python_android.por_no_apk(pasta, abi)
    print("  servidor do ARENA, Python %s (%d modulos nativos), %d jogos livres e %d arquivos de apoio dos "
          "nucleos" % (python_android.VERSAO, modulos, livres, de_apoio), flush=True)
    # O servidor nativo (Rust, docs\MIGRACAO-RUST.md): o mesmo programa do Linux da mesma arquitetura (estatico, sem
    # depender de biblioteca do sistema), com o nome lib*.so para o Android deixar executar (como o libarenapython).
    nativo = os.path.join(RAIZ, "servidor", "arena-nativo-linux-" + ("aarch64" if abi == "arm64-v8a" else "x86_64"))
    if os.path.isfile(nativo):
        shutil.copyfile(nativo, os.path.join(pasta, "lib", abi, "libarenanativo.so"))
        print("  servidor nativo (Rust): lib/%s/libarenanativo.so (%d KB)" % (abi, os.path.getsize(nativo) // 1024),
              flush=True)
    else:
        print("  (sem o servidor nativo: rode ferramentas\\compilar_nativo.py; o APK abre so com o Python)", flush=True)
    destino_nucleos = os.path.join(assets, "arena-nucleos", abi)
    os.makedirs(destino_nucleos)
    for nome, caminho in nucleos.items():
        shutil.copyfile(caminho, os.path.join(destino_nucleos, nome))
    dex = compilar_java(os.path.join(trabalho, "java-" + abi))
    print("  remontando (%d nucleos)..." % len(nucleos), flush=True)
    sem_assinar = os.path.join(trabalho, "sem-assinar-%s.apk" % abi)
    rodar([java(), "-jar", preparar_linux.baixado(APKTOOL), "b", pasta, "-o", sem_assinar])
    # O codigo do ARENA entra como um segundo dex, ao lado do do RetroArch
    # (o Android carrega os dois), sem mexer no dele.
    with zipfile.ZipFile(sem_assinar, "a", compression=zipfile.ZIP_DEFLATED) as apk:
        if "classes2.dex" in apk.namelist():
            raise SystemExit("O RetroArch.apk ja tem um classes2.dex: o ARENA precisa de outro nome.")
        apk.write(dex, "classes2.dex")
    alinhado = os.path.join(trabalho, "alinhado-%s.apk" % abi)
    rodar([ferramenta("zipalign.exe"), "-p", "-f", "4", sem_assinar, alinhado])
    chave, segredo = chave_de_assinatura()
    os.makedirs(SAIDA, exist_ok=True)
    final = os.path.join(SAIDA, "ARENA-%s-%s%s.apk" % (versao.replace(" ", "_"), abi, "-teste" if teste else ""))
    rodar(sdk.linha_do_bat(ferramenta("apksigner.bat"), ["sign", "--ks", chave, "--ks-pass", "pass:" + segredo,
                                                         "--out", final, alinhado]))
    rodar(sdk.linha_do_bat(ferramenta("apksigner.bat"), ["verify", final]))
    print("  pronto: %s (%.0f MB)%s" % (final, os.path.getsize(final) / 1048576,
                                         ("; sem nucleo no Android: %s" % ", ".join(faltam)) if faltam else ""),
          flush=True)
    return final


def principal():
    abis = [sys.argv[sys.argv.index("--abi") + 1]] if "--abi" in sys.argv else ABIS
    teste = "--teste" in sys.argv
    atualizar = "--atualizar-nucleos" in sys.argv
    for necessario in (os.path.join(sdk.JDK, "bin", "java.exe"), ferramenta("zipalign.exe"),
                       os.path.join(sdk.SDK, "platforms", "android-35", "android.jar")):
        if not os.path.isfile(necessario):
            raise SystemExit("Falta o SDK do Android: rode antes o ferramentas\\preparar_android.py.")
    trabalho = tempfile.mkdtemp(prefix="arena_apk_")
    try:
        print("Montando o APK do ARENA...", flush=True)
        for abi in abis:
            montar_apk(abi, teste, atualizar, trabalho)
        return 0
    finally:
        limpeza.apagar_pasta(trabalho)


if __name__ == "__main__":
    sys.exit(principal())
