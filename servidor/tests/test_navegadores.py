# -*- coding: utf-8 -*-
"""Em que navegador a tela do ARENA abre (servidor\\navegadores.py, item 11).

Pedido do Rafael (15/10/2026): "rodar em qualquer navegador padrao que o
aluno tenha". Aqui so a logica (a escolha e o comando), sem abrir navegador:
o teste de verdade, com a tela aberta em cada navegador, e'
testes\\teste_navegadores.py.
"""
import os
import sys
import unittest

PASTA_SERVIDOR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PASTA_SERVIDOR not in sys.path:
    sys.path.insert(0, PASTA_SERVIDOR)

import navegadores  # noqa: E402

PASTA_TESTES = os.path.join(os.path.dirname(PASTA_SERVIDOR), "testes")
if PASTA_TESTES not in sys.path:
    sys.path.insert(0, PASTA_TESTES)
import limpeza  # noqa: E402

EDGE = {"codigo": "edge", "nome": "Microsoft Edge", "familia": "chromium", "programa": r"C:\E\msedge.exe"}
FIREFOX = {"codigo": "firefox", "nome": "Mozilla Firefox", "familia": "firefox", "programa": r"C:\F\firefox.exe"}
OPERA = {"codigo": "opera", "nome": "Opera", "familia": "opera", "programa": r"C:\O\opera.exe"}


class Leitura(unittest.TestCase):
    def test_programa_do_comando(self):
        self.assertEqual(navegadores.programa_do_comando(
            '"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --single-argument %1'),
            "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe")
        self.assertEqual(navegadores.programa_do_comando(
            "C:\\Program Files\\Mozilla Firefox\\firefox.exe -osint -url \"%1\""),
            "C:\\Program Files\\Mozilla Firefox\\firefox.exe")

    def test_codigo_do_programa(self):
        self.assertEqual(navegadores.codigo_do_programa(r"C:\x\Google\Chrome\Application\chrome.exe"), "chrome")
        self.assertEqual(navegadores.codigo_do_programa(r"C:\x\Chromium\Application\chrome.exe"), "chromium")
        self.assertEqual(navegadores.codigo_do_programa(r"C:\x\Mozilla Firefox\firefox.exe"), "firefox")
        self.assertEqual(navegadores.codigo_do_programa("/usr/bin/firefox-esr"), "firefox")
        self.assertIsNone(navegadores.codigo_do_programa(r"C:\x\navegador_novo.exe"))

    def test_codigo_do_programa_no_linux(self):
        """Item 13: o do sistema, o do Snap e o do Flatpak."""
        casos = {"/usr/bin/google-chrome-stable": "chrome", "/snap/bin/chromium": "chromium",
                 "/usr/bin/microsoft-edge": "edge", "/var/lib/flatpak/exports/bin/com.google.Chrome": "chrome",
                 "/home/aluno/.local/share/flatpak/exports/bin/org.mozilla.firefox": "firefox",
                 "/var/lib/flatpak/exports/bin/com.brave.Browser": "brave", "/usr/bin/navegador-novo": None}
        for programa, esperado in casos.items():
            with self.subTest(programa=programa):
                self.assertEqual(navegadores.codigo_do_programa(programa), esperado)

    def test_padrao_do_linux_pelo_mimeapps(self):
        import tempfile
        from unittest import mock
        with tempfile.TemporaryDirectory() as pasta:
            with open(os.path.join(pasta, "mimeapps.list"), "w", encoding="utf-8") as lista:
                lista.write("[Added Associations]\nx-scheme-handler/http=org.mozilla.firefox.desktop;\n"
                            "[Default Applications]\ntext/html=firefox.desktop\n"
                            "x-scheme-handler/http=com.google.Chrome.desktop;firefox.desktop;\n")
            with mock.patch.dict(os.environ, {"XDG_CONFIG_HOME": pasta}):
                self.assertEqual(navegadores._padrao_do_mimeapps(), "com.google.Chrome.desktop")

    def test_progid_do_padrao(self):
        casos = {"MSEdgeHTM": "edge", "ChromeHTML": "chrome", "FirefoxURL-308046B0AF4A39CB": "firefox",
                 "BraveHTML": "brave", "VivaldiHTM.AB12CD": "vivaldi", "OperaStable": "opera",
                 "AppXq0fevzme2pys62n3e0fbqa7peapykr8v": None}
        for progid, esperado in casos.items():
            with self.subTest(progid=progid):
                self.assertEqual(navegadores.codigo_do_progid(progid), esperado)


class Escolha(unittest.TestCase):
    def test_o_escolhido_vence_o_padrao(self):
        self.assertEqual(navegadores.escolher("firefox", [EDGE, FIREFOX], padrao="edge")["codigo"], "firefox")

    def test_sem_escolha_vale_o_padrao_do_computador(self):
        self.assertEqual(navegadores.escolher("automatico", [EDGE, FIREFOX], padrao="firefox")["codigo"],
                         "firefox")

    def test_escolhido_que_sumiu_vale_o_padrao(self):
        self.assertEqual(navegadores.escolher("brave", [EDGE, FIREFOX], padrao="firefox")["codigo"], "firefox")

    def test_padrao_desconhecido_vale_o_primeiro_da_lista(self):
        # padrao=None pergunta ao computador: aqui o computador "nao sabe" (num Linux com o Firefox como
        # padrao, o teste dava firefox sem mentir).
        from unittest import mock
        with mock.patch.object(navegadores, "padrao_do_computador", return_value=None):
            self.assertEqual(navegadores.escolher("automatico", [EDGE, FIREFOX], padrao=None)["codigo"], "edge")

    def test_nenhum_navegador(self):
        self.assertIsNone(navegadores.escolher("automatico", [], padrao=None))


class Comando(unittest.TestCase):
    def test_chromium_em_janela_de_aplicativo(self):
        linha = navegadores.comando(EDGE, "http://127.0.0.1:8777/")
        self.assertEqual(linha[:2], [EDGE["programa"], "--app=http://127.0.0.1:8777/"])
        self.assertIn("--window-size=1180,760", linha)

    def test_janela_leve_com_perfil_proprio(self):
        sem = navegadores.comando(EDGE, "http://127.0.0.1:8777/")
        self.assertFalse(any(o.startswith("--user-data-dir") for o in sem))
        com = navegadores.comando(EDGE, "http://127.0.0.1:8777/", perfil="C:/perfil")
        self.assertEqual(com[:2], sem[:2])
        self.assertIn("--user-data-dir=C:/perfil", com)
        self.assertIn("--disable-extensions", com)
        self.assertIn("--disable-sync", com)
        # A protecao contra download perigoso continua ligada.
        self.assertFalse(any("SmartScreen" in o for o in com))
        # Firefox e Opera nao mudam.
        self.assertEqual(navegadores.comando(FIREFOX, "http://x/", perfil="C:/perfil"),
                         [FIREFOX["programa"], "-new-window", "http://x/"])

    @unittest.skipUnless(os.name == "nt", "a trava do perfil do Windows")
    def test_navegador_ja_aberto_pela_trava_do_perfil(self):
        import tempfile
        from unittest import mock
        pasta = tempfile.mkdtemp(prefix="arena_trava_")
        try:
            with mock.patch.dict(os.environ, {"LOCALAPPDATA": pasta}):
                self.assertFalse(navegadores.ja_aberto(EDGE))          # sem trava: fechado
                trava = os.path.join(pasta, "Microsoft", "Edge", "User Data")
                os.makedirs(trava)
                open(os.path.join(trava, "lockfile"), "wb").close()
                self.assertFalse(navegadores.ja_aberto(EDGE))          # trava solta: fechado
                with mock.patch("builtins.open", side_effect=PermissionError):
                    self.assertTrue(navegadores.ja_aberto(EDGE))       # trava presa: aberto
                self.assertFalse(navegadores.ja_aberto(FIREFOX))
        finally:
            limpeza.apagar_pasta(pasta)

    def test_firefox_em_janela_nova(self):
        self.assertEqual(navegadores.comando(FIREFOX, "http://127.0.0.1:8777/"),
                         [FIREFOX["programa"], "-new-window", "http://127.0.0.1:8777/"])

    def test_opera_em_janela_nova(self):
        self.assertEqual(navegadores.comando(OPERA, "http://x/")[1:], ["--new-window", "http://x/"])


class Configuracao(unittest.TestCase):
    def test_a_configuracao_aceita_os_conhecidos(self):
        import arena
        self.assertEqual(arena.config_padrao()["navegador"], "automatico")
        for codigo in ("automatico", "edge", "chrome", "firefox", "brave"):
            self.assertIn(codigo, arena.NAVEGADORES_ACEITOS)
        self.assertNotIn("qualquer", arena.NAVEGADORES_ACEITOS)


if __name__ == "__main__":
    unittest.main()
