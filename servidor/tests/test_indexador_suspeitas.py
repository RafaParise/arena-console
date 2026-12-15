# -*- coding: utf-8 -*-
"""As suspeitas de bug do indexador levantadas na lista de casos da R6 (Rust x Python, 13/12/2026).

Escrito pelo canal arena do Claude Duet (13/12/2026): cada teste falhava no codigo de entao (ramo auditoria-4, commit
28d15a0). As suspeitas 1 a 6 e 8 a 10 foram corrigidas em 15/12/2026 (um commit cada); agora os testes protegem contra a
volta delas. A 7 ficou como esta por decisao (ver a classe dela).

Tudo com jogos, pastas e capas inventados numa pasta temporaria (arquivos de poucos bytes, nenhum jogo nem BIOS de
verdade): o ARENA de verdade (jogos, dados, banco) nunca e' tocado. So biblioteca padrao, como o resto dos testes.

Rodar:  servidor\\python\\python.exe servidor\\tests\\run.py (entra com a bateria toda)
"""
import json
import os
import shutil
import sys
import tempfile
import unittest
import zipfile
from unittest import mock

AQUI = os.path.dirname(os.path.abspath(__file__))
SERVIDOR = os.path.dirname(AQUI)                      # servidor\tests -> servidor
if SERVIDOR not in sys.path:
    sys.path.insert(0, SERVIDOR)

import indexador  # noqa: E402
import jogadores  # noqa: E402


class BaseDoIndexador(unittest.TestCase):
    """Um ARENA de mentira em <temp>/arena: RAIZ, jogos, dados e manifesto do indexador apontam para la."""

    def setUp(self):
        self.temp = tempfile.mkdtemp(prefix="arena_suspeitas_")
        self.addCleanup(shutil.rmtree, self.temp, True)
        self.raiz = os.path.join(self.temp, "arena")
        dados = os.path.join(self.raiz, "dados")
        os.makedirs(dados)
        for nome, valor in (("RAIZ", self.raiz),
                            ("PASTA_JOGOS", os.path.join(self.raiz, "jogos")),
                            ("PASTA_DADOS", dados),
                            ("ARQUIVO_MANIFESTO", os.path.join(dados, "manifesto.json")),
                            ("ARQUIVO_MANUAIS", os.path.join(dados, "consoles_manuais.json"))):
            remendo = mock.patch.object(indexador, nome, valor)
            remendo.start()
            self.addCleanup(remendo.stop)
        remendo = mock.patch.object(jogadores, "ARQUIVO", os.path.join(self.temp, "NAO_DEVIA_EXISTIR.txt"))
        remendo.start()
        self.addCleanup(remendo.stop)
        indexador.esquecer_miniaturas()
        self.addCleanup(indexador.esquecer_miniaturas)
        self.pessoais = os.path.join(self.raiz, "jogos", "pessoais")
        os.makedirs(self.pessoais)
        self.por_id, self.por_ext = indexador.carregar_plataformas()

    def criar(self, rel, conteudo=b"jogo inventado", base=None):
        caminho = os.path.join(base or self.pessoais, rel)
        os.makedirs(os.path.dirname(caminho), exist_ok=True)
        with open(caminho, "wb") as arquivo:
            arquivo.write(conteudo)
        return caminho

    def varrer(self, pasta=None, origem="pessoais"):
        indexador.esquecer_miniaturas()
        return indexador.varrer_pasta(pasta or self.pessoais, origem, self.por_ext, self.por_id)

    def por_arquivo(self, jogos):
        return {os.path.basename(j["arquivo"]): j for j in jogos}


class Suspeita1ApelidoCurtoDentroDePalavra(BaseDoIndexador):
    """Suspeita 1 (indexador.py:976-988 e 1020-1022): o apelido curto de um console, achado DENTRO de uma palavra do
    nome da pasta, decide o console. Esperado: pasta que nao nomeia console nenhum deixa o jogo 'indefinido' (para o
    aluno escolher), como uma pasta de nome neutro. Hoje: 'Fighting' tem 'ng' (Neo Geo) e 'Missao' tem 'ss' (Saturn,
    que nem aceita .iso)."""

    def test_pasta_fighting_nao_vira_neo_geo(self):
        self.criar(os.path.join("Pasta Qualquer", "Jogo Inventado.zip"))
        self.criar(os.path.join("Fighting", "Jogo Inventado.zip"))
        jogos = {os.path.dirname(j["arquivo"]).rsplit(os.sep, 1)[-1]: j for j in self.varrer()}
        self.assertEqual(jogos["Pasta Qualquer"]["plataforma"], indexador.SEM_PASTA)   # controle: pasta neutra
        self.assertEqual(jogos["Fighting"]["plataforma"], indexador.SEM_PASTA,
                         "'ng' dentro de 'Fighting' escolheu o console")

    def test_pasta_missao_nao_vira_saturn(self):
        self.criar(os.path.join("Missao", "Jogo Inventado.iso"))
        jogo, = self.varrer()
        self.assertEqual(jogo["plataforma"], indexador.SEM_PASTA, "'ss' dentro de 'Missao' escolheu o console")


class Suspeita2ConsolesManuaisTorto(BaseDoIndexador):
    """Suspeita 2 (indexador.py:1110-1111 e 1319): o consoles_manuais.json com valor torto para um jogo que existe.
    Esperado: a correcao torta e' ignorada, a lista sai e o jogo nao aparece como corrigido. Hoje: lista ou objeto
    derruba a varredura inteira (TypeError em 'corrigido in por_id'), e texto que nao e' console marca
    corrigido: true."""

    def preparar(self, valor):
        self.criar(os.path.join("NES", "jogo.nes"))
        self.criar(os.path.join("NES", "outro.nes"))
        with open(indexador.ARQUIVO_MANUAIS, "w", encoding="utf-8") as arquivo:
            json.dump({"jogos/pessoais/nes/jogo.nes": valor}, arquivo)
        return indexador.ler_manuais()

    def test_lista_no_lugar_do_console_nao_derruba_a_varredura(self):
        manuais = self.preparar([])
        try:
            jogos = indexador.varrer_pasta(self.pessoais, "pessoais", self.por_ext, self.por_id, manuais)
        except TypeError as falha:
            self.fail("a varredura caiu com um [] no consoles_manuais.json: %s" % falha)
        self.assertEqual(len(jogos), 2)

    def test_objeto_no_lugar_do_console_nao_derruba_a_varredura(self):
        manuais = self.preparar({})
        try:
            jogos = indexador.varrer_pasta(self.pessoais, "pessoais", self.por_ext, self.por_id, manuais)
        except TypeError as falha:
            self.fail("a varredura caiu com um {} no consoles_manuais.json: %s" % falha)
        self.assertEqual(len(jogos), 2)

    def test_console_que_nao_existe_nao_marca_corrigido(self):
        manuais = self.preparar("nada")
        jogos = self.por_arquivo(indexador.varrer_pasta(self.pessoais, "pessoais", self.por_ext, self.por_id,
                                                        manuais))
        self.assertEqual(jogos["jogo.nes"]["plataforma"], "nes")      # a correcao torta ja e' ignorada na escolha
        self.assertFalse(jogos["jogo.nes"]["corrigido"], "correcao para um console que nao existe ficou 'corrigido'")


@unittest.skipIf(os.name == "nt", "o Windows nao deixa criar nome de arquivo com bytes que nao sao UTF-8")
class Suspeita3NomeQueNaoEUtf8(BaseDoIndexador):
    """Suspeita 3 (indexador.py:628 e 1499-1500): no Linux e no Android, nome com bytes que nao sao UTF-8 (pen drive
    gravado em outro sistema) chega ao Python como 'surrogateescape'. Esperado: a lista sai, com os outros jogos.
    Hoje: UnicodeEncodeError ('surrogates not allowed') e a lista inteira nao sai: com a PASTA, na assinatura
    (indexador.py:628); com o ARQUIVO, na gravacao do manifesto (indexador.py:1500 -> 1366), ou, na primeira vez
    (sem o dados\\jogadores.txt), antes disso, ao criar o jogadores.txt (jogadores.py:189)."""

    def criar_com_bytes(self, pasta_bytes, arquivo_bytes):
        pasta = os.path.join(os.fsencode(self.pessoais), b"NES", pasta_bytes)
        os.makedirs(pasta, exist_ok=True)
        with open(os.path.join(pasta, arquivo_bytes), "wb") as arquivo:
            arquivo.write(b"jogo inventado")
        self.criar(os.path.join("NES", "jogo bom.nes"))

    def indexar_sem_cair(self):
        try:
            return indexador.indexar(forcar=True)
        except UnicodeEncodeError as falha:
            self.fail("a lista inteira nao saiu: %s" % falha)

    def test_pasta_com_nome_latin1_nao_derruba_a_lista(self):
        self.criar_com_bytes(b"Cole\xe7\xe3o", b"jogo.nes")          # "Colecao" com cedilha gravado em Latin-1
        manifesto = self.indexar_sem_cair()
        self.assertIn("Jogo Bom", [j["titulo"] for j in manifesto["jogos"]])

    def test_arquivo_com_nome_latin1_nao_derruba_a_lista(self):
        self.criar_com_bytes(b"Varios", b"Cora\xe7\xe3o.nes")
        with open(indexador.arquivo_de_jogadores(), "w", encoding="utf-8") as arquivo:
            arquivo.write("# jogadores inventados\n")                 # ja existe: o erro cai no manifesto
        manifesto = self.indexar_sem_cair()
        self.assertIn("Jogo Bom", [j["titulo"] for j in manifesto["jogos"]])


class Suspeita4ZipComChdNoNomeFora(BaseDoIndexador):
    """Suspeita 4 (indexador.py:187-204, 1071 e 1085): o .zip com 'chd' no nome e so .chd dentro e' tratado como
    disco de fliperama em QUALQUER pasta. Esperado: na pasta do PlayStation ele aparece, como o mesmo zip sem 'chd'
    no nome (com o aviso para descompactar). Hoje: some da lista sem aviso nenhum."""

    def zip_com_chd(self, rel):
        caminho = self.criar(rel, b"")
        with zipfile.ZipFile(caminho, "w") as compactado:
            compactado.writestr("Jogo Inventado.chd", b"disco inventado")

    def test_zip_de_ps1_com_chd_no_nome_continua_na_lista(self):
        self.zip_com_chd(os.path.join("PlayStation", "Controle", "Jogo Inventado.zip"))
        self.zip_com_chd(os.path.join("PlayStation", "Suspeito", "Jogo Inventado-chd.zip"))
        nomes = self.por_arquivo(self.varrer())
        self.assertIn("Jogo Inventado.zip", nomes)                    # controle: o zip sem "chd" no nome aparece
        self.assertEqual(nomes["Jogo Inventado.zip"]["plataforma"], "ps1")
        self.assertIn("Jogo Inventado-chd.zip", sorted(nomes), "o zip de PS1 com 'chd' no nome sumiu da lista")


class Suspeita5ConsoleTxtComBom(BaseDoIndexador):
    """Suspeita 5 (indexador.py:969-973): o _console.txt salvo com BOM (o Bloco de Notas antigo grava assim).
    Esperado: 'ps1' com BOM vale como 'ps1'. Hoje: o strip() nao tira o U+FEFF e a marcacao e' ignorada."""

    def test_marcacao_com_bom_vale(self):
        pasta = os.path.join(self.pessoais, "Jogos Variados")
        self.criar(os.path.join("Jogos Variados", "_console.txt"), "ps1\r\n".encode("utf-8-sig"))
        self.criar(os.path.join("Jogos Variados", "Jogo Inventado.cue"), b"")
        self.assertEqual(indexador.ler_marcacao(pasta, self.por_id), "ps1")
        jogo, = self.varrer()
        self.assertEqual(jogo["plataforma"], "ps1")


@unittest.skipIf(os.name == "nt", "atalho de pasta (symlink) no Windows pede permissao de administrador")
class Suspeita6CapaDoGamelistPorAtalho(BaseDoIndexador):
    """Suspeita 6 (indexador.py:867-870 e 744; arena.py:1772-1774): a pasta de jogos do cartao do Android chega ao
    ARENA como atalho dentro de jogos\\ (armazenamento.py:346). A imagem do gamelist.xml e' guardada pelo realpath,
    e o relpath da capa sai com '../', fora de jogos\\. Esperado: a capa vem pelo caminho do atalho, como as outras
    capas, e a tela (arena.capa_permitida) aceita. Hoje: '../cartao/...', que a tela recusa."""

    def test_capa_do_gamelist_pelo_atalho_do_cartao(self):
        cartao = os.path.join(self.temp, "cartao", "Jogos")
        snes = os.path.join(cartao, "Super Nintendo")
        self.criar("jogo inventado.sfc", base=snes)
        self.criar(os.path.join("arte", "capa inventada.png"), b"\x89PNG\r\n\x1a\n", base=snes)
        self.criar("gamelist.xml", b'<?xml version="1.0"?><gameList><game><path>./jogo inventado.sfc</path>'
                                   b'<name>Jogo Inventado</name><image>./arte/capa inventada.png</image>'
                                   b'</game></gameList>', base=snes)
        atalho = os.path.join(self.raiz, "jogos", "cartao-teste")
        os.symlink(cartao, atalho, target_is_directory=True)
        jogo, = self.varrer(atalho, "cartao-teste")
        self.assertEqual(jogo["titulo"], "Jogo Inventado")             # o gamelist.xml foi lido
        self.assertEqual(jogo["capas"], ["jogos/cartao-teste/Super Nintendo/arte/capa inventada.png"])


@unittest.skip("decidido em 13/12/2026 (duet/UNIFICACAO.md): o id continua em minusculas, porque mudar perderia "
               "recordes e correcoes manuais ja guardados; o teste fica como registro do defeito conhecido")
class Suspeita7NomesQueSoDiferemNasMaiusculas(BaseDoIndexador):
    """Suspeita 7 (indexador.py:1106): o id do jogo e' o caminho em minusculas. No Linux e no Android 'Jogo.nes' e
    'jogo.nes' sao dois arquivos. Esperado: dois ids. Hoje: o mesmo id para os dois, e correcao manual, recorde e
    problema de um valem para o outro."""

    def test_dois_arquivos_dois_ids(self):
        self.criar(os.path.join("NES", "Jogo.nes"), b"um")
        self.criar(os.path.join("NES", "jogo.nes"), b"outro")
        if len(os.listdir(os.path.join(self.pessoais, "NES"))) < 2:
            self.skipTest("o sistema de arquivos daqui nao diferencia maiusculas")
        ids = [j["id"] for j in self.varrer()]
        self.assertEqual(len(ids), 2)
        self.assertEqual(len(set(ids)), 2, "os dois jogos ficaram com o mesmo id: %s" % ids)


class Suspeita8DoisDiscosComOMesmoNumero(BaseDoIndexador):
    """Suspeita 8 (indexador.py:140-147 e 156): 'X (Disc 1).chd' e 'X [Disc 1].chd' na mesma pasta entram os dois na
    lista de discos do cartao (a .m3u com o disco 1 duas vezes, e a troca de disco abre o mesmo disco). Esperado:
    nenhum numero de disco repetido na lista 'discos'. O nucleo do PS1 e' dado como aceitando .m3u (o .info dele
    nao vem no repositorio)."""

    def test_disco_repetido_nao_entra_duas_vezes(self):
        nucleo = self.por_id["ps1"]["core"].lower()
        remendo = mock.patch.dict(indexador._m3u_por_nucleo, {nucleo: True})
        remendo.start()
        self.addCleanup(remendo.stop)
        self.criar(os.path.join("PlayStation", "Jogo Inventado (Disc 1).chd"))
        self.criar(os.path.join("PlayStation", "Jogo Inventado [Disc 1].chd"))
        jogo, = self.varrer()                                          # os dois viraram um cartao so
        numeros = [int(indexador.RE_DISCO.match(os.path.splitext(os.path.basename(d))[0]).group("n"))
                   for d in jogo.get("discos", [jogo["arquivo"]])]
        self.assertEqual(len(numeros), len(set(numeros)), "disco repetido na lista do cartao: %s" % jogo.get("discos"))


class Suspeita9EditarNoLugarNaoMudaAAssinatura(BaseDoIndexador):
    """Suspeita 9 (indexador.py:607-628): a assinatura olha a data das PASTAS. O docstring promete que ela muda
    quando 'teve arquivo alterado'. Editar no lugar um _console.txt (sem criar nem apagar arquivo) nao muda a data
    da pasta. Esperado: a assinatura muda e o indexar() refaz a lista. Hoje: a lista guardada, com o console
    antigo, continua ate alguem apertar Atualizar lista."""

    def test_editar_console_txt_refaz_a_lista(self):
        pasta = os.path.join(self.pessoais, "Jogos Variados")
        marcacao = self.criar(os.path.join("Jogos Variados", "_console.txt"), b"ps1")
        self.criar(os.path.join("Jogos Variados", "Jogo Inventado.cue"), b"")
        antes, = indexador.indexar(forcar=True)["jogos"]
        self.assertEqual(antes["plataforma"], "ps1")
        datas = {p: os.stat(p).st_mtime_ns for p in (pasta, self.pessoais)}
        with open(marcacao, "r+b") as arquivo:                         # editado no lugar, como no Bloco de Notas
            arquivo.seek(0)
            arquivo.truncate()
            arquivo.write(b"saturn")
        os.utime(marcacao, ns=(datas[pasta] + 10 ** 10, datas[pasta] + 10 ** 10))
        for caminho, data in datas.items():                            # a data das pastas, como ficou na edicao
            os.utime(caminho, ns=(data, data))
        depois, = indexador.indexar()["jogos"]
        self.assertEqual(depois["plataforma"], "saturn", "a lista guardada continuou com o console antigo")


class Suspeita10CueComBarraInvertida(BaseDoIndexador):
    """Suspeita 10 (indexador.py:385-386): o .cue que aponta a trilha com caminho do Windows
    (FILE "D:\\Rips\\X (Track 1).bin"). No Windows o basename tira o caminho e a trilha fica escondida; no Linux e no
    Android nao tira, e a trilha aparece como um segundo jogo. Esperado: o mesmo nos dois, so o .cue na lista
    (o gamelist_da_pasta, linha 871, ja troca a '\\' por '/' antes do basename)."""

    def test_trilha_com_caminho_do_windows_fica_escondida(self):
        self.criar(os.path.join("PlayStation", "Jogo Inventado.cue"),
                   b'FILE "D:\\Rips\\Jogo Inventado (Track 1).bin" BINARY\r\n  TRACK 01 MODE2/2352\r\n'
                   b'    INDEX 01 00:00:00\r\n')
        self.criar(os.path.join("PlayStation", "Jogo Inventado (Track 1).bin"))
        nomes = sorted(self.por_arquivo(self.varrer()))
        self.assertEqual(nomes, ["Jogo Inventado.cue"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
