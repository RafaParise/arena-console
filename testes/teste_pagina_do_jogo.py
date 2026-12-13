# -*- coding: utf-8 -*-
r"""As quatro ideias que vieram do Atlas Games (aluno DOOK3DS, 12/12/2026), na tela de verdade e numa COPIA do ARENA:
a pagina do jogo, a ficha do console, a lista ou grade e os numeros da abertura. No PC, no celular de pe e deitado.

Uso:  servidor\python\python.exe testes\teste_pagina_do_jogo.py [pasta para as fotos]
"""
import os
import sqlite3
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, AQUI)
import copia_do_arena as copia  # noqa: E402
import limpeza  # noqa: E402
import teste_nativo  # noqa: E402
from tela_sem_janela import Navegador  # noqa: E402

falhas = []


def conferir(certo, texto):
    print("  %s %s" % ("ok    " if certo else "FALHOU", texto), flush=True)
    if not certo:
        falhas.append(texto)


ABERTA = "document.querySelector('#detalhesJogo').classList.contains('detalhes--aberto')"
VISIVEL = "(function(s){const e=document.querySelector(s);return !!e&&!e.closest('[hidden]')&&e.offsetHeight>0&&" \
          "getComputedStyle(e).visibility==='visible'})('%s')"
TEXTO = "document.querySelector('%s').textContent"
SEM_ROLAGEM_DE_LADO = "document.documentElement.scrollWidth<=innerWidth&&" \
                      "document.querySelector('#detalhesJogo').scrollWidth<=document.querySelector('#detalhesJogo').clientWidth+1"


def principal():
    fotos = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else None
    trabalho, pasta = copia.nova_pasta()
    porta = copia._porta_da_copia(8798)
    processo = saida = None
    try:
        livres = os.path.join(RAIZ, "jogos", "livres")
        jogos = {}
        for console in ("NES", "Game Boy", "Game Boy Advance", "Mega Drive", "CHIP-8", "MSX"):
            onde = os.path.join(livres, console)
            if os.path.isdir(onde):
                jogos[console] = [os.path.join(onde, n) for n in os.listdir(onde)
                                  if os.path.isfile(os.path.join(onde, n)) and not n.lower().endswith((".txt", ".md~"))]
        copia.montar(pasta, [], jogos)
        processo, saida, _ = teste_nativo.abrir(pasta, porta, None, os.path.join(trabalho, "servidor.txt"))

        teste_nativo.pedir(porta, "POST", "/api/config", {"Host": "127.0.0.1:%d" % porta,
                                                          "Content-Type": "application/json"}, b'{"apelido": "Teste"}')

        with Navegador() as nav:
            def foto(nome):
                if fotos:
                    nav.foto(os.path.join(fotos, nome + ".png"))

            def clicar(seletor, espera=0.8):
                nav.avaliar("document.querySelector(%r).click()" % seletor)
                nav.esperar(espera)

            nav.abrir("http://127.0.0.1:%d/" % porta, 1366, 768, espera=4)
            nav.avaliar("document.querySelectorAll('.gaveta:not([hidden]),.modal:not([hidden])').forEach(e=>e.hidden=true)")
            quantos = nav.avaliar("estado.jogos.length")
            conferir(quantos >= 5, "a copia tem jogos (%s)" % quantos)
            # Um aluno que ja jogou: o primeiro jogo com ficha, 3 vezes, 1h05 ao todo.
            jogo = nav.avaliar("estado.jogos.find(j=>FICHAS_DOS_CONSOLES[j.plataforma]).id")
            apelido = nav.avaliar("estado.config.apelido")
            with sqlite3.connect(os.path.join(pasta, "dados", "arena.db")) as banco:
                for n, (segundos, fechada) in enumerate(((1800, 1), (1800, 1), (300, 1), (9999, 0))):
                    banco.execute("INSERT INTO sessao (uuid, apelido, jogo_id, jogo_titulo, inicio, segundos, encerrada, "
                                  "dispositivo) VALUES (?, ?, ?, 'x', '2026-12-1%d 10:00:00', ?, ?, 'teste')"
                                  % n, ("teste-%d" % n, apelido, jogo, segundos, fechada))
            item = '.jogo[data-jogo="%s"]' % jogo.replace('"', '\\"')

            # Os numeros da abertura.
            conferir(nav.avaliar(VISIVEL % "#numerosDaBiblioteca"), "os numeros aparecem na abertura")
            conferir(nav.avaliar(TEXTO % "#numeroJogos") == str(quantos), "o numero de jogos confere")
            foto("1-abertura")
            clicar("#numerosDaBiblioteca [data-filtro=favoritos]")
            conferir(not nav.avaliar(VISIVEL % "#numerosDaBiblioteca"), "com filtro, os numeros saem")
            clicar("#btnTodosJogos")

            # A pagina do jogo.
            conferir(not nav.avaliar(ABERTA), "a pagina comeca fechada")
            clicar(item + " .jogo-cover", 1.5)
            conferir(nav.avaliar(ABERTA) and nav.avaliar(VISIVEL % "#btnJogarSelecionado"), "a capa abre a pagina do jogo")
            conferir(nav.avaliar("document.querySelector('.conteudo').inert") is True, "a lista atras nao recebe o Tab")
            conferir(nav.avaliar(TEXTO % "#detalhesTempo") == nav.avaliar("formatarTempo(3900)") + " em 3 vezes",
                     "o tempo jogado soma so as partidas encerradas (%s)" % nav.avaliar(TEXTO % "#detalhesTempo"))
            conferir(nav.avaliar(TEXTO % "#detalhesUltima") == "12/12/2026", "a ultima vez confere")
            conferir(nav.avaliar("document.querySelectorAll('#fichaDados dd').length") >= 4, "a ficha do console aparece")
            conferir(nav.avaliar(SEM_ROLAGEM_DE_LADO), "nada rola de lado (1366)")
            foto("2-pagina-do-jogo")
            clicar("#btnFavoritarSelecionado")
            conferir(nav.avaliar("estado.config.favoritos.length") == 1 and "Tirar" in
                     nav.avaliar(TEXTO % "#btnFavoritarSelecionado"), "favoritar pela pagina funciona")
            nav.avaliar("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))")
            nav.esperar(0.5)
            conferir(not nav.avaliar(ABERTA) and nav.avaliar("document.querySelector('.conteudo').inert") is False,
                     "o Esc fecha e devolve a lista")
            nav.avaliar("(function(){const e=document.querySelector(%r);e.focus();"
                        "e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()" % item)
            nav.esperar(0.6)
            conferir(nav.avaliar(ABERTA), "o Enter tambem abre a pagina")
            clicar(".trilho-item--todos")
            conferir(not nav.avaliar(ABERTA), "escolher um console fecha a pagina")

            # Lista ou grade, e a escolha fica guardada.
            clicar("#btnListaOuGrade")
            alturas = nav.avaliar("Math.max(...[...document.querySelectorAll('#listaJogos .jogo')].map(e=>e.offsetHeight))")
            conferir(nav.avaliar("document.querySelector('#listaJogos').classList.contains('jogos--lista')") and alturas < 130,
                     "a lista fica compacta (linha de %s px)" % alturas)
            foto("3-lista")
            nav.abrir("http://127.0.0.1:%d/" % porta, 1366, 768, espera=3)
            conferir(nav.avaliar("document.querySelector('#listaJogos').classList.contains('jogos--lista')"),
                     "a escolha continua depois de recarregar")

            # Celular de pe e deitado.
            for nome, largura, altura in (("4-celular-em-pe", 412, 915), ("5-celular-deitado", 915, 412)):
                nav.abrir("http://127.0.0.1:%d/" % porta, largura, altura, espera=3)
                conferir(nav.avaliar("document.documentElement.scrollWidth<=innerWidth"), "%s: a tela nao rola de lado" % nome)
                foto(nome + "-lista")
                clicar(item + " .jogo-cover", 1.2)
                conferir(nav.avaliar(ABERTA) and nav.avaliar(SEM_ROLAGEM_DE_LADO), "%s: a pagina do jogo cabe" % nome)
                conferir(nav.avaliar("document.querySelector('.conteudo').inert") is False, "%s: a lista continua viva" % nome)
                foto(nome + "-jogo")
            clicar("#btnFecharDetalhes")
            clicar("#btnListaOuGrade")
            conferir(not nav.avaliar("document.querySelector('#listaJogos').classList.contains('jogos--lista')"), "volta a grade")
    finally:
        if processo:
            teste_nativo.fechar(processo, saida, pasta)
        limpeza.apagar_pasta(trabalho)
    print("\n%s" % ("OK" if not falhas else "%d falha(s)" % len(falhas)))
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.exit(principal())
