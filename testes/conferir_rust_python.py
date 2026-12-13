# -*- coding: utf-8 -*-
r"""As respostas do Rust contra as do Python, rota por rota (docs\MIGRACAO-RUST.md, etapa R5 em diante).

Abre uma COPIA do ARENA com o nativo na frente e faz cada pedido duas vezes: direto ao Python (a porta interna, com o
segredo desta abertura) e pelo nativo. O codigo, o tipo e o JSON tem de ser iguais; num POST que grava, tambem a linha
que ficou no banco (menos o uuid, a hora e a ordem de chegada, que mudam sempre). A marca X-Arena-Rust conta quem
respondeu: o caminho simples tem de sair do Rust, e o resto tem de ir ao Python.

Etapa nova da migracao: acrescente os pedidos dela em CASOS e confira aqui antes de ligar a rota.

Uso:  servidor\python\python.exe testes\conferir_rust_python.py [caminho do arena-nativo]
      (no Linux: servidor/python-linux/bin/python3.13 testes/conferir_rust_python.py)
"""
import json
import os
import re
import shutil
import sqlite3
import sys
import threading
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, AQUI)
import copia_do_arena as copia  # noqa: E402
import limpeza  # noqa: E402
import teste_nativo  # noqa: E402

JSON = {"Content-Type": "application/json"}
falhas = []


def conferir(certo, texto):
    print("  %s %s" % ("ok    " if certo else "FALHOU", texto), flush=True)
    if not certo:
        falhas.append(texto)


def casos_do_placar(jogo):
    """(nome, corpo, cabecalhos a mais, quem deve responder)."""
    def corpo(**troca):
        return json.dumps(dict({"jogo_id": jogo, "pontos": 1234, "apelido": "Ana"}, **troca)).encode("utf-8")
    sem_apelido = json.dumps({"jogo_id": jogo, "pontos": 7}).encode("utf-8")
    return [
        ("o pedido da tela", corpo(), {}, "rust"),
        ("zero pontos", corpo(pontos=0), {}, "rust"),
        ("a maior pontuacao", corpo(pontos=99999999), {}, "rust"),
        ("pontos em texto", corpo(pontos="0042"), {}, "rust"),
        ("acento, aspas e espaco a mais", corpo(apelido='  João   "o\\ brabo" '), {}, "rust"),
        ("apelido comprido", corpo(apelido="abcdefghijklmnopqrstuvw xyz"), {}, "rust"),
        ("content-type com charset", corpo(), {"Content-Type": "application/json; charset=utf-8"}, "rust"),
        ("chave repetida (vale a ultima)", b'{"pontos":1,"pontos":2,"apelido":"Ana","jogo_id":%s}'
         % json.dumps(jogo).encode(), {}, "rust"),
        ("sem apelido (vale o da configuracao)", sem_apelido, {}, "python"),
        ("so aspas no apelido", corpo(apelido='""'), {}, "python"),
        ("emoji no apelido", corpo(apelido="Ana 😀"), {}, "python"),
        ("tab no apelido", corpo(apelido="Ana\tBeto"), {}, "python"),
        ("apelido que e' numero", corpo(apelido=5), {}, "python"),
        ("pontos com virgula", corpo(pontos=5.7), {}, "python"),
        ("pontos com espaco", corpo(pontos=" 5 "), {}, "python"),
        ("pontos true", corpo(pontos=True), {}, "python"),
        ("pontos negativos", corpo(pontos=-1), {}, "python"),
        ("pontos demais", corpo(pontos=100000000), {}, "python"),
        ("pontos com letra", corpo(pontos="12a"), {}, "python"),
        ("sem pontos", corpo(pontos=None), {}, "python"),
        ("jogo que nao existe", corpo(jogo_id="nes/nao-existe.nes"), {}, "python"),
        ("jogo que nao e' texto", corpo(jogo_id=[1]), {}, "python"),
        ("JSON cortado", corpo()[:-5], {}, "python"),
        ("uma lista", b"[]", {}, "python"),
        ("corpo vazio", b"", {}, "python"),
        ("corpo grande", corpo(lixo="x" * 20000), {}, "python"),
        ("text/plain (outro site)", corpo(), {"Content-Type": "text/plain"}, "python"),
        ("host estranho", corpo(), {"Host": "site-malvado.com"}, "python"),
    ]


def jogos_de_mentira(pasta):
    """Arquivos com o cabecalho certo e nada dentro: o teste so precisa que aparecam na lista."""
    for console, inicio, fim, nomes in (
            ("Game Boy", b"\0" * 0x104 + bytes.fromhex("CEED6666CC0D000B03730083000C000D"), ".gb",
             ("Corrida d'Água", "Ação & Cia", "Sumico")),
            ("Game Boy Advance", b"\0" * 0xB2 + b"\x96", ".gba", ("Estrela \"9\"" if os.name != "nt" else "Estrela 9",
                                                                  "Zebra"))):
        onde = os.path.join(pasta, "jogos", "pessoais", console)
        os.makedirs(onde, exist_ok=True)
        for i, nome in enumerate(nomes):
            with open(os.path.join(onde, nome + fim), "wb") as arquivo:
                arquivo.write(inicio + bytes([i]) * 33000)


def ler_banco(arquivo, sql):
    conexao = sqlite3.connect(arquivo, timeout=15)
    try:
        return conexao.execute(sql).fetchall()
    finally:
        conexao.close()


def conferir_placar(pedir_nos_dois, banco, jogo):
    ultimas = ("SELECT apelido, jogo_id, jogo_titulo, pontos, dispositivo, enviado, length(uuid), length(registrado_em)"
               " FROM placar WHERE seq > %d ORDER BY seq")
    for nome, corpo, cabecalhos, quem in casos_do_placar(jogo):
        antes = ler_banco(banco, "SELECT valor FROM contador WHERE nome = 'sinc'")[0][0]
        (cod_p, cab_p, res_p), (cod_r, cab_r, res_r) = pedir_nos_dois("POST", "/api/placar", corpo,
                                                                      dict(JSON, **cabecalhos))
        linhas = ler_banco(banco, ultimas % antes)
        quem_foi = "rust" if cab_r.get("X-Arena-Rust") == "1" else "python"
        dados_p, dados_r = json.loads(res_p), json.loads(res_r)
        # O segundo recorde sempre ve um pendente a mais.
        if dados_p.get("ok"):
            dados_p["pendentes"] += 1
        certo = cod_p == cod_r and dados_p == dados_r and cab_p["Content-Type"] == cab_r["Content-Type"]
        gravou = len(linhas) == (2 if cod_p == 200 else 0) and len(set(linhas)) <= 1
        conferir(certo and gravou and quem_foi == quem, "placar, %s: %d, respondido pelo %s%s" % (
            nome, cod_r, quem_foi, "" if certo and gravou else "\n         python %r\n         rust   %r\n         %r"
            % (dados_p, dados_r, linhas)))


def conferir_ranking(pedir_nos_dois, banco, jogos):
    conexao = sqlite3.connect(banco, timeout=15)
    with conexao:
        for i in range(60):
            jogo = jogos[i % len(jogos)]
            conexao.execute("INSERT INTO placar (uuid, apelido, jogo_id, jogo_titulo, pontos, registrado_em, dispositivo)"
                            " VALUES (?,?,?,?,?,'t','d')", ("p%d" % i, "Aluno %d é" % (i % 9), jogo["id"], jogo["titulo"],
                                                            (i * 37) % 11 * 100))
            conexao.execute("INSERT INTO sessao (uuid, apelido, jogo_id, jogo_titulo, inicio, segundos, encerrada,"
                            " dispositivo) VALUES (?,?,?,?,'t',?,?,'d')",
                            ("s%d" % i, "Aluno %d é" % (i % 9), jogo["id"], jogo["titulo"], i * 7, i % 5 != 0))
    conexao.close()
    (cod_p, cab_p, res_p), (cod_r, cab_r, res_r) = pedir_nos_dois("GET", "/api/ranking")
    dados = json.loads(res_r)
    conferir(cod_p == cod_r == 200 and json.loads(res_p) == dados and cab_r.get("X-Arena-Rust") == "1"
             and len(dados["placar"]) > 5 and len(dados["tempo"]) > 5,
             "ranking com empates: %d linhas de pontos e %d de tempo, iguais" % (len(dados["placar"]), len(dados["tempo"])))
    conferir(all(cab_p[n] == cab_r[n] for n in ("Content-Type", "Cache-Control")), "ranking: os mesmos cabecalhos")
    conferir(pedir_nos_dois("GET", "/api/ranking", None, {"Host": "site-malvado.com"})[1][0] == 403,
             "ranking: host estranho continua barrado")


def conferir_os_dois_gravando(porta, interna, direto, pelo_nativo, banco, jogo):
    """Os dois programas gravando no mesmo arquivo, ao mesmo tempo: nenhum recorde se perde nem repete a chegada."""
    antes = ler_banco(banco, "SELECT COUNT(*) FROM placar")[0][0]
    codigos = []

    def gravar(qual, cabecalhos, n):
        for i in range(25):
            corpo = json.dumps({"jogo_id": jogo, "pontos": n * 100 + i, "apelido": "T%d" % n}).encode()
            codigos.append(teste_nativo.pedir(qual, "POST", "/api/placar", dict(JSON, **cabecalhos), corpo)[0])

    grupo = [threading.Thread(target=gravar, args=((porta, pelo_nativo) if n % 2 else (interna, direto)) + (n,))
             for n in range(8)]
    inicio = time.perf_counter()
    for t in grupo:
        t.start()
    for t in grupo:
        t.join()
    demora = time.perf_counter() - inicio
    depois = ler_banco(banco, "SELECT COUNT(*) FROM placar")[0][0]
    repetidos = ler_banco(banco, "SELECT COUNT(*) FROM (SELECT seq FROM placar WHERE seq IS NOT NULL GROUP BY seq"
                                 " HAVING COUNT(*) > 1)")[0][0]
    inteiro = ler_banco(banco, "PRAGMA integrity_check")[0][0]
    conferir(codigos == [200] * 200 and depois - antes == 200 and not repetidos and inteiro == "ok",
             "Rust e Python gravando juntos: 200 recordes em %.1f s, %d entraram, %d chegadas repetidas, banco %s"
             % (demora, depois - antes, repetidos, inteiro))


def conferir_lista_que_mudou(porta, pelo_nativo, pasta, jogo):
    """Um jogo apagado da pasta: a lista guardada no nativo nao pode aceitar recorde dele."""
    corpo = json.dumps({"jogo_id": jogo["id"], "pontos": 1, "apelido": "Ana"}).encode()
    os.remove(os.path.join(pasta, *jogo["arquivo"].split("/")))
    teste_nativo.pedir(porta, "POST", "/api/indexar", dict(JSON, **pelo_nativo), b"{}", espera=120)
    time.sleep(1.0)                     # o aviso junta a rajada por 0,1 s
    codigo, cab, _ = teste_nativo.pedir(porta, "POST", "/api/placar", dict(JSON, **pelo_nativo), corpo)
    conferir(codigo == 404 and "X-Arena-Rust" not in cab, "jogo que saiu da pasta: %d, respondido pelo Python" % codigo)


def conferir_banco_estragado(porta, pelo_nativo, banco):
    """Com o banco estragado, quem responde e' o Python, com a mensagem de sempre."""
    for fim in ("-wal", "-shm"):
        if os.path.exists(banco + fim):
            os.remove(banco + fim)
    with open(banco, "wb") as arquivo:
        arquivo.write(b"isto nao e' um banco de dados" * 200)
    codigo, cab, corpo = teste_nativo.pedir(porta, "GET", "/api/ranking", pelo_nativo)
    conferir("X-Arena-Rust" not in cab and (codigo == 500 or "erro_banco" in json.loads(corpo)),
             "banco estragado: o Python responde (%d)" % codigo)


def principal():
    nativo = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else teste_nativo.NATIVO_PADRAO
    trabalho, pasta = copia.nova_pasta()
    porta = copia._porta_da_copia(8791)
    try:
        copia.montar(pasta, [], {})
        jogos_de_mentira(pasta)
        dentro = os.path.join(pasta, "servidor", os.path.basename(nativo))
        shutil.copy(nativo, dentro)
        registro = os.path.join(trabalho, "servidor.txt")
        processo, saida, _ = teste_nativo.abrir(pasta, porta, dentro, registro)
        try:
            teste_nativo.pedir(porta, "GET", "/_nativo/pronto", {"Host": "127.0.0.1:%d" % porta}, espera=90)
            with open(registro, encoding="utf-8", errors="replace") as arquivo:
                interna = int(re.search(r"na porta (\d+)", arquivo.read()).group(1))
            pelo_nativo = {"Host": "127.0.0.1:%d" % porta}
            direto = {"Host": "127.0.0.1:%d" % porta}
            lista = json.loads(teste_nativo.pedir(porta, "GET", "/api/catalogo", pelo_nativo)[2])["jogos"]
            time.sleep(0.5)             # o nativo guarda a lista logo depois de responder
            banco = os.path.join(pasta, "dados", "arena.db")

            def pedir_nos_dois(metodo, rota, corpo=None, cabecalhos=None):
                return [teste_nativo.pedir(qual, metodo, rota, dict(quem, **(cabecalhos or {})), corpo)
                        for qual, quem in ((interna, direto), (porta, pelo_nativo))]

            conferir_placar(pedir_nos_dois, banco, lista[0]["id"])
            conferir_ranking(pedir_nos_dois, banco, lista)
            conferir_os_dois_gravando(porta, interna, direto, pelo_nativo, banco, lista[0]["id"])
            conferir_lista_que_mudou(porta, pelo_nativo, pasta, lista[-1])
            conferir_banco_estragado(porta, pelo_nativo, banco)
        finally:
            teste_nativo.fechar(processo, saida, pasta)
    finally:
        copia.derrubar(pasta)
        limpeza.apagar_pasta(trabalho)
    print("\n%s" % ("FALHOU: %d" % len(falhas) if falhas else "O Rust e o Python respondem igual."))
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.exit(principal())
