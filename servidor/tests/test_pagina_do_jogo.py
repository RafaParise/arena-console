# -*- coding: utf-8 -*-
"""O que o servidor da a pagina do jogo (12/12/2026): o tempo jogado do aluno e a escolha entre lista e grade."""
import json
import os
import re
import sqlite3
import sys
import unittest
from unittest import mock

PASTA_SERVIDOR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PASTA_SERVIDOR not in sys.path:
    sys.path.insert(0, PASTA_SERVIDOR)
import arena  # noqa: E402


class TempoJogado(unittest.TestCase):
    def test_so_as_partidas_encerradas_deste_aluno_e_deste_jogo(self):
        banco = sqlite3.connect(":memory:")
        self.addCleanup(banco.close)
        banco.execute("CREATE TABLE sessao (apelido, jogo_id, inicio, segundos, encerrada)")
        banco.executemany("INSERT INTO sessao VALUES (?, ?, ?, ?, ?)", [
            ("Ana", "j1", "2026-12-10 10:00:00", 60, 1), ("Ana", "j1", "2026-12-11 10:00:00", 40, 1),
            ("Ana", "j1", "2026-12-12 10:00:00", 999, 0), ("Ana", "j2", "2026-12-12 10:00:00", 5, 1),
            ("Bia", "j1", "2026-12-12 10:00:00", 7, 1)])
        with mock.patch.object(arena, "banco", return_value=banco):
            self.assertEqual(arena.quanto_jogou("Ana", "j1"),
                             {"vezes": 2, "segundos": 100, "ultima": "2026-12-11 10:00:00"})
            self.assertEqual(arena.quanto_jogou("Ana", "nunca"), {"vezes": 0, "segundos": 0, "ultima": ""})


class FichasDosConsoles(unittest.TestCase):
    def test_toda_ficha_e_de_um_console_que_existe_e_tem_seis_dados(self):
        with open(os.path.join(os.path.dirname(PASTA_SERVIDOR), "launcher", "fichas.js"), encoding="utf-8") as arquivo:
            bloco = arquivo.read().split("FICHAS_DOS_CONSOLES = {", 1)[1].split("\n};", 1)[0]
        consoles = {p["id"] for p in arena.carregar_catalogo()}
        fichas = re.findall(r"^  (\w+): (\[.*?\]),$", bloco, re.M | re.S)
        self.assertGreater(len(fichas), 50)
        for console, dados in fichas:
            dados = json.loads(dados)
            self.assertIn(console, consoles)
            self.assertEqual(len(dados), 6, console)
            self.assertTrue(1970 < dados[0] < 2030, console)


if __name__ == "__main__":
    unittest.main()
