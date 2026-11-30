#!/bin/sh
# ===========================================================================
#  ARENA - sincronizar com o GitHub no Linux (o mesmo que o SINCRONIZAR.bat;
#  para quem desenvolve o ARENA).
#  Puxa o que os outros computadores enviaram e envia o que foi feito aqui.
#  Nunca junta sozinho o que nao tem commit. Detalhes: docs/SINCRONIZAR-COM-O-GITHUB.md
#  Abrir, de dentro da pasta do ARENA:   sh SINCRONIZAR.sh [estado|puxar|enviar]
#  O login no GitHub, no Linux, e' o do "gh auth login" + "gh auth setup-git".
# ===========================================================================
cd "$(dirname "$0")" || exit 1
. ./servidor/achar_python.sh
printf '\033]0;ARENA - sincronizar com o GitHub\007'
achar_python || { pausar; exit 1; }
PYTHONIOENCODING=utf-8 "$PYTHON" ferramentas/sincronizar_github.py "$@"
codigo=$?
echo
pausar
exit $codigo
