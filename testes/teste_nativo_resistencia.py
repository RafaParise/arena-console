# -*- coding: utf-8 -*-
r"""O servidor nativo (Rust, Axum) sob maus tratos, com um Python de mentira atras (docs\MIGRACAO-RUST.md, etapa R4).

O teste_nativo.py confere o ARENA inteiro; este confere o que so aparece quando alguem abusa: pedido malformado,
conexao calada, ouvintes demais, corpo grande, resposta que cai no meio e a troca da escuta da rede. O Python de
mentira devolve o que recebeu, para ver exatamente o que passou pelo nativo.

Uso:  servidor\python\python.exe testes\teste_nativo_resistencia.py [caminho do arena-nativo]
"""
import hashlib
import json
import os
import socket
import subprocess
import sys
import tempfile
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import copia_do_arena as copia  # noqa: E402
import limpeza  # noqa: E402
import teste_nativo  # noqa: E402

PYTHON_DE_MENTIRA = r'''
import hashlib, http.server, json, os, sys
class M(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def responder(self):
        corpo = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if self.path == "/api/fechar":
            os._exit(7)
        if self.path == "/api/cai-no-meio":
            self.send_response(200); self.send_header("Content-Length", "1000"); self.end_headers()
            self.wfile.write(b"x" * 10); self.close_connection = True; return
        if self.path == "/api/grande":
            saida = b"g" * (20 * 1024 * 1024)
        else:
            saida = json.dumps({"caminho": self.path, "metodo": self.command, "cabecalhos": self.headers.items(),
                                "sha1": hashlib.sha1(corpo).hexdigest(), "tamanho": len(corpo)}).encode()
        self.send_response(200); self.send_header("Content-Length", str(len(saida))); self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(saida)
    do_GET = do_POST = do_HEAD = do_OPTIONS = responder
with open(sys.argv[1], "w") as a: a.write(os.environ["ARENA_ATRAS_DO_NATIVO"])
http.server.ThreadingHTTPServer(("127.0.0.1", int(os.environ["ARENA_PORTA_INTERNA"])), M).serve_forever()
'''
falhas = []


def conferir(certo, texto):
    print("  %s %s" % ("ok    " if certo else "FALHOU", texto), flush=True)
    if not certo:
        falhas.append(texto)


def cru(porta, dados, espera=5, endereco="127.0.0.1"):
    """Manda bytes crus e devolve tudo o que voltar ate fechar (ou ate o tempo acabar)."""
    with socket.create_connection((endereco, porta), timeout=espera) as s:
        s.sendall(dados)
        recebido = b""
        try:
            while True:
                pedaco = s.recv(65536)
                if not pedaco:
                    return recebido
                recebido += pedaco
        except (socket.timeout, ConnectionResetError):
            return recebido


def codigo_de(resposta):
    return int(resposta.split(b" ", 2)[1]) if resposta.startswith(b"HTTP/1.1 ") else None


def outro_endereco():
    """O endereco deste computador na rede (para pedir como se fosse de fora), ou None."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("192.0.2.1", 9))         # endereco de exemplo: nada sai, so escolhe a placa
        ip = s.getsockname()[0]
        return None if ip.startswith("127.") else ip
    except OSError:
        return None
    finally:
        s.close()


def ouvir(porta):
    s = socket.create_connection(("127.0.0.1", porta), timeout=5)
    s.sendall(b"GET /_nativo/eventos HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n")
    return s, codigo_de(s.recv(4096))


def principal():
    nativo = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else teste_nativo.NATIVO_PADRAO
    trabalho = tempfile.mkdtemp(prefix="arena_resistencia_")
    porta = copia._porta_da_copia(8797)
    local = {"Host": "127.0.0.1:%d" % porta}
    pedir = teste_nativo.pedir
    for pasta in ("launcher", "dados"):
        os.makedirs(os.path.join(trabalho, pasta))
    with open(os.path.join(trabalho, "launcher", "index.html"), "w") as arquivo:
        arquivo.write("<html>tela</html>")
    roteiro, segredo = os.path.join(trabalho, "mentira.py"), os.path.join(trabalho, "segredo.txt")
    with open(roteiro, "w") as arquivo:
        arquivo.write(PYTHON_DE_MENTIRA)
    processo = subprocess.Popen([nativo, copia.PYTHON, roteiro, segredo], cwd=trabalho, stdin=subprocess.DEVNULL,
                                env=dict(os.environ, ARENA_PORTA=str(porta)), stderr=subprocess.DEVNULL)
    try:
        teste_nativo.esperar_porta(porta)
        conferir(pedir(porta, "GET", "/_nativo/pronto", local)[0] == 200, "avisa quando o Python fica pronto")

        # O que passa ao Python.
        codigo, cab, corpo = pedir(porta, "GET", "/api/eco?a=%20b&c=%C3%A7", dict(
            local, **{"X-Arena-Origem": "10.9.9.9", "X-Arena-Proxy": "chute", "X-Meu": "1"}))
        visto = json.loads(corpo)
        nomes = [n.lower() for n, _ in visto["cabecalhos"]]
        valores = {n.lower(): v for n, v in visto["cabecalhos"]}
        conferir(visto["caminho"] == "/api/eco?a=%20b&c=%C3%A7", "o caminho chega ao Python igualzinho")
        conferir(nomes.count("x-arena-origem") == 1 and valores["x-arena-origem"] == "127.0.0.1"
                 and nomes.count("x-arena-proxy") == 1 and valores["x-arena-proxy"] != "chute",
                 "a origem falsa sai e a de verdade entra")
        conferir(valores.get("x-meu") == "1" and cab.get("X-Arena-Nativo") == "1", "o resto dos cabecalhos passa")
        carga = os.urandom(12 * 1024 * 1024)
        _, _, corpo = pedir(porta, "POST", "/api/eco", local, corpo=carga)
        conferir(json.loads(corpo)["sha1"] == hashlib.sha1(carga).hexdigest(), "corpo de 12 MB chega inteiro")
        _, _, corpo = pedir(porta, "GET", "/api/grande", local)
        conferir(len(corpo) == 20 * 1024 * 1024, "resposta de 20 MB volta inteira")
        conferir(codigo_de(cru(porta, b"HEAD /api/eco HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n")) == 200, "HEAD funciona")
        resposta = cru(porta, b"GET /api/cai-no-meio HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n")
        conferir(resposta.count(b"x" * 10) <= 1 and len(resposta) < 1000, "resposta que cai no meio nao trava a tela")

        # Pedidos malformados.
        for nome, dados in (
                ("corpo em pedacos", b"POST /api/eco HTTP/1.1\r\nHost: 127.0.0.1\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\n"),
                ("endereco inteiro", b"GET http://site.com/ HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n"),
                ("lixo", b"\x16\x03\x01\x02\x00\x01\x00\r\n\r\n"),
                ("tamanho estranho", b"POST /api/eco HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: -5\r\n\r\n")):
            conferir(codigo_de(cru(porta, dados)) == 400, "recusa com 400: " + nome)
        resposta = cru(porta, b"GET / HTTP/1.1\r\nHost: 127.0.0.1\r\nX-G: " + b"a" * 200000 + b"\r\n\r\n")
        conferir(codigo_de(resposta) in (431, None), "recusa cabecalho gigante")
        dois = cru(porta, b"GET / HTTP/1.1\r\nHost: 127.0.0.1\r\nHost: site.com\r\nConnection: close\r\n\r\n")
        conferir(b"tela" not in dois, "com dois Hosts o nativo nao responde sozinho")
        conferir("access-control-allow-origin" not in str(pedir(porta, "OPTIONS", "/api/estado", dict(
            local, Origin="https://site.com"))[1]).lower(), "nenhum outro site e' liberado (sem CORS)")

        # Os ouvintes: 8 vagas, a nona recebe 503, e a vaga volta na hora quando a aba fecha.
        abertos = [ouvir(porta) for _ in range(8)]
        conferir([c for _, c in abertos] == [200] * 8, "oito telas ouvem os avisos")
        nona, codigo = ouvir(porta)
        nona.close()
        conferir(codigo == 503, "a nona tela recebe 503")
        for s, _ in abertos:
            s.close()
        time.sleep(0.5)
        de_novo, codigo = ouvir(porta)
        conferir(codigo == 200, "a vaga volta quando a aba fecha")
        de_novo.close()

        # A troca da escuta, como o Python faz, e quem vem de fora.
        with open(segredo) as arquivo:
            chave = dict(local, **{"X-Arena-Proxy": arquivo.read(), "Content-Type": "application/json"})
        fora = outro_endereco()
        if fora:
            def de_fora():
                try:
                    return cru(porta, b"GET / HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n", 3, fora)
                except OSError:
                    return None
            conferir(de_fora() is None, "com a rede fechada, ninguem de fora conecta")
            _, _, corpo = pedir(porta, "POST", "/_nativo/rede", chave, corpo=b'{"escuta": "0.0.0.0"}')
            conferir(json.loads(corpo) == {"ok": True, "escuta": "0.0.0.0"}, "abre para a rede")
            resposta = de_fora() or b""
            conferir(b"<html>" not in resposta and fora.encode() in resposta,
                     "quem vem de fora vai ao Python, com o endereco de verdade")
            conferir(codigo_de(cru(porta, b"GET /_nativo/eventos HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n", 3, fora)) == 403,
                     "quem vem de fora nao ouve os avisos")
            pedir(porta, "POST", "/_nativo/rede", chave, corpo=b'{"escuta": "127.0.0.1"}')
            conferir(de_fora() is None and pedir(porta, "GET", "/", local)[0] == 200, "fecha a rede e a tela continua")
        else:
            print("  (sem rede neste computador: a parte de fora nao foi testada)")

        # Conexao calada: cai sozinha (30 s), e enquanto isso o ARENA responde.
        caladas = [socket.create_connection(("127.0.0.1", porta), timeout=45) for _ in range(60)]
        for s in caladas:
            s.sendall(b"GET / HT")
        conferir(pedir(porta, "GET", "/", local, espera=5)[0] == 200, "60 conexoes caladas nao prendem o ARENA")
        inicio = time.perf_counter()
        try:
            while caladas[0].recv(4096):
                pass
            caiu = True
        except ConnectionResetError:
            caiu = True
        except socket.timeout:
            caiu = False
        conferir(caiu and time.perf_counter() - inicio < 40, "a conexao calada cai sozinha")
        for s in caladas:
            s.close()

        # O Python fecha: o nativo sai junto, com o mesmo codigo.
        cru(porta, b"GET /api/fechar HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n")
        conferir(processo.wait(10) == 7, "o nativo fecha com o codigo do Python")
    finally:
        if processo.poll() is None:
            processo.kill()
        limpeza.apagar_pasta(trabalho)
    print("\n%s" % ("OK: o nativo aguentou tudo." if not falhas else "%d falha(s)." % len(falhas)))
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.exit(principal())
