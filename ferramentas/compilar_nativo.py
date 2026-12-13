# -*- coding: utf-8 -*-
r"""Compila o servidor nativo do ARENA (Rust, pasta nativo\) para todos os sistemas e poe cada um no lugar.

Por que existe (14/11/2026, docs\MIGRACAO-RUST.md): o nativo vai na frente do servidor em Python no Windows, no Linux
(x86-64 e ARM64) e no Android. Quem compila e' o PC de quem monta o pacote; o aluno nunca compila nada.

  Windows       x86_64-pc-windows-gnullvm   -> servidor\arena-nativo.exe
  Linux x86-64  x86_64-unknown-linux-musl   -> servidor\arena-nativo-linux-x86_64   (e o APK x86_64)
  Linux ARM64   aarch64-unknown-linux-musl  -> servidor\arena-nativo-linux-aarch64  (e o APK arm64-v8a)

Os do Linux sao estaticos (musl): rodam em qualquer Linux e no Android sem depender das bibliotecas do sistema. O do
Windows usa so as DLLs que ja vem no Windows 10 e 11 (a UCRT). Ferramentas, todas gratuitas e sem administrador:
o Rust (rustup, com os tres alvos) e o llvm-mingw portatil (github.com/mstorsjo/llvm-mingw) em C:\Projetos\ferramentas,
que faz o papel do linker do Windows (sem o Visual Studio). Os do Linux ligam com o rust-lld, que vem com o Rust.

Desde 13/12/2026 (etapa R5) o nativo leva o SQLite dentro, que e' escrito em C: o clang do mesmo llvm-mingw compila os
tres. Para os do Linux ele precisa dos cabecalhos da musl (stdio.h e companhia), que vem prontos no Zig portatil
(ziglang.org/download), extraido na mesma pasta de ferramentas. So os cabecalhos: o Zig em si nao roda.

Desde 12/12/2026 (etapa R4) o nativo usa pacotes de fora (Axum, tokio): na primeira vez o cargo precisa de internet
para baixar; a versao exata de cada um fica travada no nativo\Cargo.lock (--locked).

Uso:  servidor\python\python.exe ferramentas\compilar_nativo.py [--sem-testes]
      python3 ferramentas/compilar_nativo.py       (no Linux, com o llvm-mingw para ubuntu na mesma pasta)
"""
import glob
import json
import os
import re
import shutil
import subprocess
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PASTA = os.path.join(RAIZ, "nativo")
ALVOS = [
    ("x86_64-pc-windows-gnullvm", "arena-nativo.exe", "arena-nativo.exe"),
    ("x86_64-unknown-linux-musl", "arena-nativo", "arena-nativo-linux-x86_64"),
    ("aarch64-unknown-linux-musl", "arena-nativo", "arena-nativo-linux-aarch64"),
]


def achar_cargo():
    for lugar in (shutil.which("cargo"), os.path.join(os.path.expanduser("~"), ".cargo", "bin", "cargo.exe")):
        if lugar and os.path.isfile(lugar):
            return lugar
    raise SystemExit("Falta o Rust neste computador (rustup.rs, gratuito). Instale e rode de novo.")


def achar_llvm_mingw():
    """O clang do llvm-mingw mais novo em Projetos\\ferramentas (ou no LLVM_MINGW), para este sistema."""
    nome = "x86_64-w64-mingw32-clang" + (".exe" if os.name == "nt" else "")
    candidatos = [os.environ.get("LLVM_MINGW", "")]
    candidatos += sorted(glob.glob(os.path.join(os.path.dirname(RAIZ), "ferramentas", "llvm-mingw-*")), reverse=True)
    for pasta in candidatos:
        clang = os.path.join(pasta, "bin", nome)
        if pasta and os.path.isfile(clang):
            return clang
    raise SystemExit("Falta o llvm-mingw (github.com/mstorsjo/llvm-mingw, o ucrt deste sistema) em Projetos\\ferramentas."
                     " Ele faz o papel do linker do Windows; baixe, extraia la e rode de novo.")


def achar_cabecalhos_da_musl():
    """A pasta lib/libc/include do Zig mais novo em Projetos\\ferramentas (ou no ZIG_PASTA)."""
    candidatos = [os.environ.get("ZIG_PASTA", "")]
    candidatos += sorted(glob.glob(os.path.join(os.path.dirname(RAIZ), "ferramentas", "zig-*")), reverse=True)
    for pasta in candidatos:
        cabecalhos = os.path.join(pasta, "lib", "libc", "include")
        if pasta and os.path.isfile(os.path.join(cabecalhos, "generic-musl", "stdio.h")):
            return cabecalhos
    raise SystemExit("Faltam os cabecalhos da musl: baixe o Zig (ziglang.org/download, o zip ou tar.xz deste sistema) e"
                     " extraia em Projetos\\ferramentas. Ele e' gratuito e nao precisa instalar.")


def compilador_c(alvo, clang):
    """As variaveis que o pacote "cc" do Rust le para compilar o SQLite (C) para o alvo."""
    sufixo = alvo.replace("-", "_")
    if "windows" in alvo:
        return {"CC_" + sufixo: clang}
    processador = alvo.split("-")[0]
    cabecalhos = achar_cabecalhos_da_musl()
    opcoes = []
    for parte in (processador + "-linux-musl", "generic-musl", processador + "-linux-any", "any-linux-any"):
        pasta = os.path.join(cabecalhos, parte)
        if os.path.isdir(pasta):
            # Barra normal e aspas: o caminho pode ter espaco ("Area de trabalho").
            opcoes.append("-isystem '%s'" % pasta.replace("\\", "/"))
    pasta_bin = os.path.dirname(clang)
    fim = ".exe" if os.name == "nt" else ""
    return {
        "CC_" + sufixo: os.path.join(pasta_bin, "clang" + fim),
        "AR_" + sufixo: os.path.join(pasta_bin, "llvm-ar" + fim),
        "CFLAGS_" + sufixo: " ".join(opcoes),
        "CC_SHELL_ESCAPED_FLAGS": "1",                  # respeita as aspas do CFLAGS
    }


def ambiente(alvo, clang):
    extra = dict(os.environ)
    extra.update(compilador_c(alvo, clang))
    if "windows" in alvo:
        extra["CARGO_TARGET_X86_64_PC_WINDOWS_GNULLVM_LINKER"] = clang
        extra["PATH"] = os.path.dirname(clang) + os.pathsep + extra.get("PATH", "")      # o dlltool mora ao lado
    else:
        extra["CARGO_TARGET_%s_LINKER" % alvo.upper().replace("-", "_")] = "rust-lld"
    return extra


def rodar(comando, extra):
    feito = subprocess.run(comando, cwd=PASTA, env=extra, capture_output=True, text=True, encoding="utf-8",
                           errors="replace")
    if feito.returncode != 0:
        raise SystemExit("Falhou: %s\n%s" % (" ".join(comando), (feito.stdout + feito.stderr)[-3000:]))
    return feito.stdout + feito.stderr


def gravar_licencas(cargo):
    """servidor\\arena-nativo-licencas.txt: o texto da licenca de cada pacote que vai dentro do executavel (a MIT e as
    outras pedem que ele acompanhe o programa)."""
    pacotes = {}
    for alvo, _, _ in ALVOS:
        saida = subprocess.run([cargo, "metadata", "--locked", "--format-version", "1", "--filter-platform", alvo],
                               cwd=PASTA, capture_output=True, check=True).stdout
        dados = json.loads(saida.decode("utf-8"))
        usados = {no["id"] for no in dados["resolve"]["nodes"]}
        pacotes.update({p["id"]: p for p in dados["packages"] if p["id"] in usados and p["source"]})
    partes = ["Pacotes de outros autores dentro do servidor nativo do ARENA (gerado por ferramentas/compilar_nativo.py).\n"]
    for p in sorted(pacotes.values(), key=lambda p: p["name"]):
        partes.append("%s\n%s %s | %s | %s\n" % ("=" * 100, p["name"], p["version"], p["license"], p["repository"] or ""))
        pasta = os.path.dirname(p["manifest_path"])
        textos = [n for n in sorted(os.listdir(pasta)) if n.upper().startswith(("LICENSE", "LICENCE", "COPYING", "NOTICE"))
                  and os.path.isfile(os.path.join(pasta, n))]
        if not textos:
            print("  ATENCAO: o pacote %s nao traz o texto da licenca (%s)." % (p["name"], p["license"]), flush=True)
        for nome in textos:
            with open(os.path.join(pasta, nome), encoding="utf-8", errors="replace") as arquivo:
                partes.append("--- %s\n%s\n" % (nome, arquivo.read().strip()))
    with open(os.path.join(RAIZ, "servidor", "arena-nativo-licencas.txt"), "w", encoding="utf-8", newline="\n") as saida:
        saida.write("\n".join(partes))
    print("  licencas de %d pacotes -> servidor\\arena-nativo-licencas.txt" % len(pacotes), flush=True)


def principal():
    cargo = achar_cargo()
    clang = achar_llvm_mingw()
    instalados = subprocess.run(["rustup", "target", "list", "--installed"], capture_output=True, text=True).stdout
    for alvo, _, _ in ALVOS:
        if alvo not in instalados:
            rodar(["rustup", "target", "add", alvo], dict(os.environ))
    if "--sem-testes" not in sys.argv:
        deste_pc = ALVOS[0 if os.name == "nt" else 1][0]
        saida = rodar([cargo, "test", "--locked", "--workspace", "--target", deste_pc], ambiente(deste_pc, clang))
        passaram = sum(int(n) for n in re.findall(r"^test result: ok\. (\d+) passed", saida, re.M))
        print("  testes do nativo: %d passaram" % passaram, flush=True)
    for alvo, nome, destino in ALVOS:
        rodar([cargo, "build", "--locked", "--release", "--target", alvo], ambiente(alvo, clang))
        origem = os.path.join(PASTA, "target", alvo, "release", nome)
        final = os.path.join(RAIZ, "servidor", destino)
        shutil.copyfile(origem, final + ".parcial")
        if os.name != "nt":
            os.chmod(final + ".parcial", 0o755)
        os.replace(final + ".parcial", final)
        print("  %-28s -> servidor\\%s (%d KB)" % (alvo, destino, os.path.getsize(final) // 1024), flush=True)
    gravar_licencas(cargo)
    print("Pronto. O ARENA.bat, o ARENA.sh e o APK (montar_android.py) passam a abrir pelo nativo.")
    return 0


if __name__ == "__main__":
    sys.exit(principal())
