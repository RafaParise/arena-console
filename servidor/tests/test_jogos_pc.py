# -*- coding: utf-8 -*-
"""O console PC (servidor\\jogos_pc.py): o tipo do programa pelo cabecalho, o programa principal da pasta, os jogos
das lojas e a linha de comando em cada sistema (Wine, WSL, atalho da loja)."""
import json
import os
import struct
import sys
import tempfile
import unittest
from unittest import mock

PASTA_SERVIDOR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PASTA_SERVIDOR not in sys.path:
    sys.path.insert(0, PASTA_SERVIDOR)
import jogos_pc  # noqa: E402

PASTA_TESTES = os.path.join(os.path.dirname(PASTA_SERVIDOR), "testes")
if PASTA_TESTES not in sys.path:
    sys.path.insert(0, PASTA_TESTES)
import limpeza  # noqa: E402

SO_WINDOWS = unittest.skipUnless(os.name == "nt", "cenário do Windows (caminhos C:\\ e .exe): roda só no Windows")


def pe(caminho, tamanho=200):
    """Um programa do Windows de mentira: MZ, o ponteiro no byte 60 e a marca PE."""
    cabecalho = bytearray(b"MZ" + b"\0" * 62)
    cabecalho[60:64] = struct.pack("<I", 128)
    with open(caminho, "wb") as arquivo:
        arquivo.write(bytes(cabecalho).ljust(128, b"\0") + b"PE\0\0" + b"\0" * tamanho)


def mz(caminho):
    with open(caminho, "wb") as arquivo:
        arquivo.write(b"MZ" + b"\x90" * 62 + b"\0" * 64)


def elf(caminho):
    with open(caminho, "wb") as arquivo:
        arquivo.write(b"\x7fELF" + b"\0" * 60)


class TipoDoPrograma(unittest.TestCase):
    def setUp(self):
        self.pasta = tempfile.mkdtemp(prefix="arena_pc_")

    def tearDown(self):
        limpeza.apagar_pasta(self.pasta)

    def test_pe_mz_elf_e_script(self):
        pe(os.path.join(self.pasta, "w.exe"))
        mz(os.path.join(self.pasta, "d.exe"))
        elf(os.path.join(self.pasta, "l"))
        open(os.path.join(self.pasta, "r.sh"), "w").close()
        open(os.path.join(self.pasta, "x.AppImage"), "w").close()
        open(os.path.join(self.pasta, "t.txt"), "w").close()
        self.assertEqual(jogos_pc.tipo_do_programa(os.path.join(self.pasta, "w.exe")), "windows")
        self.assertEqual(jogos_pc.tipo_do_programa(os.path.join(self.pasta, "d.exe")), "dos")
        self.assertEqual(jogos_pc.tipo_do_programa(os.path.join(self.pasta, "l")), "linux")
        self.assertEqual(jogos_pc.tipo_do_programa(os.path.join(self.pasta, "r.sh")), "script")
        self.assertEqual(jogos_pc.tipo_do_programa(os.path.join(self.pasta, "x.AppImage")), "linux")
        self.assertEqual(jogos_pc.tipo_do_programa(os.path.join(self.pasta, "t.txt")), "")
        self.assertTrue(jogos_pc.e_jogo_de_windows(os.path.join(self.pasta, "w.exe")))
        self.assertFalse(jogos_pc.e_jogo_de_windows(os.path.join(self.pasta, "d.exe")))

    def test_programa_principal_da_pasta(self):
        pasta = os.path.join(self.pasta, "Meu Jogo")
        os.makedirs(pasta)
        pe(os.path.join(pasta, "MeuJogo.exe"), 100)
        pe(os.path.join(pasta, "unins000.exe"), 900)
        pe(os.path.join(pasta, "UnityCrashHandler64.exe"), 900)
        pe(os.path.join(pasta, "Ajudante.exe"), 2000)
        arquivos = ["MeuJogo.exe", "unins000.exe", "UnityCrashHandler64.exe", "Ajudante.exe", "dados.pak"]
        self.assertEqual(jogos_pc.programa_principal(pasta, arquivos), ["MeuJogo.exe"])   # o nome da pasta vence o maior
        self.assertEqual(jogos_pc.so_o_jogo(pasta, arquivos), ["MeuJogo.exe", "dados.pak"])
        os.remove(os.path.join(pasta, "MeuJogo.exe"))
        self.assertEqual(jogos_pc.programa_principal(pasta, arquivos[1:]), ["Ajudante.exe"])   # senao, o maior
        self.assertEqual(jogos_pc.programa_principal(pasta, ["so.exe"]), ["so.exe"])


class Lojas(unittest.TestCase):
    def setUp(self):
        self.pasta = tempfile.mkdtemp(prefix="arena_pc_")

    def tearDown(self):
        limpeza.apagar_pasta(self.pasta)

    def test_steam(self):
        steamapps = os.path.join(self.pasta, "steamapps")
        os.makedirs(steamapps)
        with open(os.path.join(steamapps, "appmanifest_220.acf"), "w", encoding="utf-8") as arquivo:
            arquivo.write('"AppState"\n{\n\t"appid"\t\t"220"\n\t"name"\t\t"Half-Life 2"\n\t"installdir"\t\t"Half-Life 2"\n}\n')
        with open(os.path.join(steamapps, "appmanifest_1493710.acf"), "w", encoding="utf-8") as arquivo:
            arquivo.write('"AppState"\n{\n\t"appid"\t\t"1493710"\n\t"name"\t\t"Proton Experimental"\n\t"installdir"\t\t"Proton"\n}\n')
        with open(os.path.join(steamapps, "appmanifest_993090.acf"), "w", encoding="utf-8") as arquivo:
            arquivo.write('"AppState"\n{\n\t"appid"\t\t"993090"\n\t"name"\t\t"Lossless Scaling"\n\t"installdir"\t\t"Lossless Scaling"\n}\n')
        jogos = jogos_pc.jogos_da_steam([steamapps])
        self.assertEqual([j["titulo"] for j in jogos], ["Half-Life 2"])   # o Proton e o Lossless Scaling nao sao jogos
        self.assertEqual(jogos[0]["abrir"], "steam://rungameid/220")
        self.assertEqual(jogos[0]["pasta"], os.path.join(steamapps, "common", "Half-Life 2"))

    def test_gog(self):
        pasta = os.path.join(self.pasta, "GOG Games", "Jogo")
        os.makedirs(pasta)
        with open(os.path.join(pasta, "goggame-123.info"), "w", encoding="utf-8") as arquivo:
            json.dump({"name": "Jogo da GOG", "gameId": "123", "playTasks": [
                {"isPrimary": True, "path": "bin/jogo.exe", "arguments": "-tela"}, {"path": "manual.pdf"}]}, arquivo)
        jogos = jogos_pc.jogos_da_gog([os.path.join(self.pasta, "GOG Games")])
        self.assertEqual(jogos[0]["titulo"], "Jogo da GOG")
        self.assertEqual(jogos[0]["abrir"], os.path.join(pasta, "bin", "jogo.exe"))
        self.assertEqual(jogos[0]["argumentos"], "-tela")

    def test_epic(self):
        pasta = os.path.join(self.pasta, "Manifests")
        os.makedirs(pasta)
        with open(os.path.join(pasta, "a.item"), "w", encoding="utf-8") as arquivo:
            json.dump({"DisplayName": "Jogo da Epic", "AppName": "Abc", "InstallLocation": "C:\\J"}, arquivo)
        with open(os.path.join(pasta, "b.item"), "w", encoding="utf-8") as arquivo:
            json.dump({"DisplayName": "Pela metade", "AppName": "Def", "bIsIncompleteInstall": True}, arquivo)
        jogos = jogos_pc.jogos_da_epic(pasta)
        self.assertEqual([j["titulo"] for j in jogos], ["Jogo da Epic"])
        self.assertTrue(jogos[0]["abrir"].startswith("com.epicgames.launcher://apps/Abc"))

    def test_heroic(self):
        pasta = os.path.join(self.pasta, "heroic", "gog_store")
        os.makedirs(pasta)
        with open(os.path.join(pasta, "installed.json"), "w", encoding="utf-8") as arquivo:
            json.dump({"installed": [{"appName": "1", "title": "Jogo", "install_path": "/j", "executable": "jogo.sh"}]}, arquivo)
        jogos = jogos_pc.jogos_do_heroic(os.path.join(self.pasta, "heroic"))
        self.assertEqual(jogos[0]["abrir"], os.path.join("/j", "jogo.sh"))

    def test_entradas_do_manifesto(self):
        with mock.patch.object(jogos_pc, "instalados_no_computador", return_value=[
                {"titulo": "Half-Life 2", "loja": "steam", "chave": "220", "pasta": "P", "abrir": "steam://rungameid/220"}]):
            entradas = jogos_pc.entradas_do_manifesto({"id": "pc", "nome": "PC"})
        self.assertEqual(entradas[0]["id"], "computador/steam/220")
        self.assertEqual(entradas[0]["origem"], "computador")
        self.assertEqual(entradas[0]["origem_rotulo"], "Instalado pela Steam")
        self.assertEqual(entradas[0]["arquivo"], "steam://rungameid/220")

    def test_jogos_do_celular(self):
        entradas = jogos_pc.entradas_do_aparelho({"id": "android", "nome": "Jogos de Android"}, [
            {"pacote": "com.exemplo.corrida", "nome": "Corrida"}, {"pacote": "", "nome": "sem pacote"},
            {"pacote": "com.mal;rm -rf", "nome": "Estranho"}])
        self.assertEqual([e["titulo"] for e in entradas], ["Corrida", "Estranho"])
        self.assertEqual(entradas[0]["arquivo"], "android://com.exemplo.corrida")
        self.assertEqual(entradas[0]["origem_rotulo"], "Instalado no celular")
        self.assertEqual(jogos_pc.pacote_do_arquivo(entradas[1]["arquivo"]), "com.malrm-rf".replace("-", ""))
        self.assertEqual(jogos_pc.pacote_do_arquivo("C:/jogo.exe"), "")
        with mock.patch.object(jogos_pc.plataforma_do_sistema, "ANDROID", False):
            self.assertEqual(jogos_pc.entradas_do_aparelho({"id": "android", "nome": "A"}), [])   # no computador, nada

    def test_no_android_nada(self):
        with mock.patch.object(jogos_pc.plataforma_do_sistema, "ANDROID", True):
            self.assertEqual(jogos_pc.entradas_do_manifesto({"id": "pc", "nome": "PC"}), [])


class ComoAbrir(unittest.TestCase):
    def setUp(self):
        self.pasta = tempfile.mkdtemp(prefix="arena_pc_")
        self.exe = os.path.join(self.pasta, "j.exe")
        pe(self.exe)
        self.bin = os.path.join(self.pasta, "j")
        elf(self.bin)

    def tearDown(self):
        limpeza.apagar_pasta(self.pasta)

    def test_windows_no_windows_e_linux_no_linux(self):
        self.assertEqual(jogos_pc.comando_para(self.exe, "-x", "windows"), ([self.exe, "-x"], ""))
        with mock.patch.object(jogos_pc.plataforma_do_sistema, "programa_que_roda", side_effect=lambda c, n: c):
            self.assertEqual(jogos_pc.comando_para(self.bin, "", "linux"), ([self.bin], ""))

    def test_windows_no_linux_pelo_wine_ou_explica(self):
        with mock.patch.object(jogos_pc, "wine", return_value=["/usr/bin/wine"]):
            comando, aviso = jogos_pc.comando_para(self.exe, "", "linux")
        self.assertEqual(comando, ["/usr/bin/wine", self.exe])
        self.assertIn("Wine", aviso)
        with mock.patch.object(jogos_pc, "wine", return_value=None):
            with self.assertRaises(jogos_pc.NaoDaParaAbrir) as erro:
                jogos_pc.comando_para(self.exe, "", "linux")
        self.assertIn("Wine", str(erro.exception))

    def test_proton_vem_antes_do_wine_no_linux(self):
        """29/11/2026: no Linux, o Proton (com o DXVK: DirectX vira Vulkan) vem antes do Wine puro, que deixa jogo
        DirectX lento em placa integrada. Ordem: umu-run, Proton da Steam, Wine do ARENA, Wine do sistema."""
        steam = os.path.join(self.pasta, "Steam", "steamapps")
        for nome in ("Proton 8.0", "Proton 9.0", "Proton - Experimental", "Proton Hotfix"):
            os.makedirs(os.path.join(steam, "common", nome))
            open(os.path.join(steam, "common", nome, "proton"), "w").close()
        ge = os.path.join(self.pasta, "Steam", "compatibilitytools.d", "GE-Proton9-20")
        os.makedirs(ge)
        open(os.path.join(ge, "proton"), "w").close()
        com_tudo = {"which": lambda n: "/usr/bin/" + n, "steam": [steam]}

        with mock.patch.object(jogos_pc.plataforma_do_sistema, "WINDOWS", False), \
                mock.patch.object(jogos_pc, "_pastas_da_steam", return_value=com_tudo["steam"]), \
                mock.patch.object(jogos_pc, "wine_do_arena", return_value="/arena/emuladores/Wine/bin/wine"):
            # 1. com o umu-run: ele, e o Proton do disco vai no PROTONPATH (sem baixar nada)
            with mock.patch.object(jogos_pc.shutil, "which", side_effect=lambda n: "/usr/bin/umu-run" if n == "umu-run" else None):
                camada = jogos_pc.wine()
                self.assertEqual(camada, ["/usr/bin/umu-run"])
                ambiente = jogos_pc.ambiente_da_camada(camada)
            self.assertEqual(ambiente["PROTONPATH"], ge)                    # o GE-Proton é o preferido
            self.assertEqual(ambiente["GAMEID"], "umu-default")
            self.assertTrue(ambiente["WINEPREFIX"].endswith(os.path.join("dados", "proton", "pfx")))
            # 2. sem o umu-run: o Proton da Steam, com as duas variáveis que o script dele exige
            with mock.patch.object(jogos_pc.shutil, "which", return_value=None):
                camada = jogos_pc.wine()
                self.assertEqual(camada, [os.path.join(ge, "proton"), "run"])
                ambiente = jogos_pc.ambiente_da_camada(camada)
            self.assertEqual(ambiente["STEAM_COMPAT_CLIENT_INSTALL_PATH"], os.path.join(self.pasta, "Steam"))
            self.assertTrue(ambiente["STEAM_COMPAT_DATA_PATH"].endswith(os.path.join("dados", "proton")))
            # 3. sem Proton nenhum: o Wine do ARENA, com o C: dele em dados/wine
            with mock.patch.object(jogos_pc, "_pastas_da_steam", return_value=[]), \
                    mock.patch.object(jogos_pc.shutil, "which", return_value=None):
                camada = jogos_pc.wine()
                self.assertEqual(camada, ["/arena/emuladores/Wine/bin/wine"])
                self.assertTrue(jogos_pc.ambiente_da_camada(camada)["WINEPREFIX"].endswith(os.path.join("dados", "wine")))
        # a escolha do Proton da Steam: GE, Experimental, o de número maior; o Hotfix por último
        caminhos = [os.path.join(steam, "common", n, "proton") for n in ("Proton Hotfix", "Proton 8.0", "Proton 9.0", "Proton - Experimental")]
        self.assertEqual([os.path.basename(os.path.dirname(c)) for c in sorted(caminhos + [os.path.join(ge, "proton")], key=jogos_pc._ordem_do_proton)],
                         ["GE-Proton9-20", "Proton - Experimental", "Proton 9.0", "Proton 8.0", "Proton Hotfix"])

    def test_aviso_do_proton_e_do_wine(self):
        with mock.patch.object(jogos_pc, "wine", return_value=["/usr/bin/umu-run"]):
            comando, aviso = jogos_pc.comando_para(self.exe, "", "linux")
        self.assertEqual(comando, ["/usr/bin/umu-run", self.exe])
        self.assertIn("Proton", aviso)
        with mock.patch.object(jogos_pc, "wine", return_value=["/usr/bin/wine"]):
            _, aviso = jogos_pc.comando_para(self.exe, "", "linux")
        self.assertIn("Proton", aviso)          # explica como ficar mais leve
        self.assertIn("Wine", aviso)

    @SO_WINDOWS
    def test_linux_no_windows_pelo_wsl_ou_explica(self):
        with mock.patch.object(jogos_pc, "wsl", return_value="C:\\Windows\\wsl.exe"):
            comando, aviso = jogos_pc.comando_para("C:\\Jogos\\j", "", "windows", tipo="linux")
        self.assertEqual(comando[0], "C:\\Windows\\wsl.exe")
        self.assertIn("/mnt/c/Jogos/j", comando)
        self.assertIn("WSL", aviso)
        with mock.patch.object(jogos_pc, "wsl", return_value=None):
            with self.assertRaises(jogos_pc.NaoDaParaAbrir):
                jogos_pc.comando_para("C:\\Jogos\\j", "", "windows", tipo="linux")

    def test_atalho_da_loja_e_android(self):
        comando, aviso = jogos_pc.comando_para("steam://rungameid/220", "", "windows")
        self.assertEqual(comando[-1], "steam://rungameid/220")
        self.assertIn("Steam", aviso)
        with self.assertRaises(jogos_pc.NaoDaParaAbrir):
            jogos_pc.comando_para(self.exe, "", "android")

    def test_atalho_da_epic_sem_passar_pelo_cmd(self):
        """Revisao de seguranca de 12/11/2026: o '&' do endereco da Epic, no 'cmd /c start', viraria outro comando."""
        url = "com.epicgames.launcher://apps/Abc.1-x?action=launch&silent=true"
        comando, _ = jogos_pc.comando_para(url, "", "windows")
        self.assertNotIn("cmd", os.path.basename(comando[0]).lower())
        self.assertEqual(comando[1:], ["url.dll,FileProtocolHandler", url])
        for estranho in ("com.epicgames.launcher://apps/a&calc?action=launch&silent=true", "steam://rungameid/1&x",
                         "steam://run/220"):
            with self.assertRaises(jogos_pc.NaoDaParaAbrir):
                jogos_pc.comando_para(estranho, "", "windows")

    def test_epic_com_nome_estranho_fica_de_fora(self):
        pasta = os.path.join(self.pasta, "Manifests")
        os.makedirs(pasta)
        with open(os.path.join(pasta, "a.item"), "w", encoding="utf-8") as arquivo:
            json.dump({"DisplayName": "Mal", "AppName": "x&calc"}, arquivo)
        self.assertEqual(jogos_pc.jogos_da_epic(pasta), [])

    def test_dos_vai_para_o_dosbox(self):
        dos = os.path.join(self.pasta, "d.exe")
        mz(dos)
        with self.assertRaises(jogos_pc.NaoDaParaAbrir) as erro:
            jogos_pc.comando_para(dos, "", "windows")
        self.assertIn("MS-DOS", str(erro.exception))

    @SO_WINDOWS
    def test_caminho_no_wsl(self):
        self.assertEqual(jogos_pc.caminho_no_wsl("C:\\Jogos\\Meu Jogo\\j"), "/mnt/c/Jogos/Meu Jogo/j")

    def test_externo_para_leva_a_pasta_do_jogo(self):
        externo, aviso = jogos_pc.externo_para({"pasta_do_jogo": self.pasta, "argumentos_do_jogo": "-a"}, self.exe) \
            if jogos_pc.plataforma_do_sistema.WINDOWS else (None, "")
        if externo:
            self.assertEqual(externo["caminho"], self.exe)
            self.assertEqual(externo["dados"]["argumentos"], ["-a"])
            self.assertEqual(externo["dados"]["pasta_trabalho"], self.pasta)


if __name__ == "__main__":
    unittest.main()
