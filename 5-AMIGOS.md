# 5 — Amigos, servidor e jogar a dois

Ver a pontuação dos colegas e jogar junto, com ou sem Wi-Fi.

**Neste documento:**

- Parte A — Servidor da sala e amigos
- Parte B — Jogar a dois e assistir

---

### Meu perfil

Dois botões no topo da tela (desde a versão 2026.11.13):

| Botão | O que tem |
|---|---|
| **o seu apelido** (gaveta **Perfil**) | Foto opcional (PNG, JPG ou WEBP, até 2 MB — o ARENA recorta e reduz sozinho pra 256×256, bem leve), **o apelido, que dá para trocar a qualquer hora** (campo + **Salvar apelido**), o código deste ARENA, os recordes guardados, o **Enviar recordes** e o **Começar do zero** |
| **Jogar junto** | Seu código de amigo, a lista de amigos, **Aceitar conexões da rede**, as partidas entre casas, seus endereços, a atividade na rede, o **Enviar recordes** e a troca pelo pen drive. O número amarelo no botão é o de recordes esperando para subir |

Os recordes da turma ficam em **Conquistas**, nas abas **Pontuação** e **Tempo de jogo**.

Tudo fica salvo em `dados\` (a foto em `dados\perfil\`), permanente —
sobrevive a fechar e abrir o ARENA, e trocar de pen drive não perde nada se
a pasta `dados` for junto.

Trocar o apelido vale para os recordes **dali em diante**: os antigos
continuam com o apelido da época. Aspas e barra invertida não entram (o
apelido vai para o arquivo do emulador na partida a dois, e uma aspa
quebraria a linha).

## Parte A — Servidor da sala e amigos

Ver a pontuação dos colegas, comparar tempo de jogo e jogar a dois.

**Funciona sem internet. Funciona sem roteador. Funciona sem Wi-Fi.**

---

### Como funciona

Todo ARENA é um **servidor**: um programa que guarda informações, como os
recordes, e responde quando outro computador pede. É como um balcão de
informações: alguém pergunta, ele responde.

Não precisa de um computador central. O seu ARENA fala direto com o do
colega.

O servidor da escola, quando existe, é só mais um amigo da lista. Se ele
estiver desligado, vocês continuam trocando entre si normalmente.

E tem um detalhe: o que a Marina mandou para o Lucas **chega à escola pelo
ARENA do Lucas**, mesmo sem a Marina conhecer a escola. A informação se
espalha sozinha por quem está conectado.

---

### Passo 1 — Escolha seu apelido

Na primeira vez que o ARENA abre, ele pergunta. Para trocar: botão
**Perfil**, no alto da tela → **Meu perfil** → **Salvar apelido** (ali
também aparece *Jogando como*). É por ele que os colegas vão te reconhecer.

Apelido, nunca nome completo.

---

### Passo 2 — Ligue duas máquinas na mesma rede

Você tem quatro jeitos. Escolha o primeiro que servir para o seu caso.

#### Jeito 1 — Já estão no mesmo Wi-Fi

Não precisa fazer nada. Vá para o passo 3.

#### Jeito 2 — Não tem Wi-Fi, mas tem um cabo de rede

**Ligue o cabo direto de um computador no outro.** Sem roteador, sem nada no
meio.

O Windows dá um endereço sozinho para cada um, em poucos segundos. Não
precisa configurar absolutamente nada.

No ARENA vai aparecer um endereço com a etiqueta **"Cabo direto entre dois
PCs"**. É esse que você passa para o colega.

Cabo de rede comum serve. Placa de rede de qualquer notebook dos últimos 15
anos faz a inversão sozinha — não precisa de cabo cruzado.

#### Jeito 3 — Não tem cabo nem Wi-Fi: um notebook vira a rede

1. Num dos computadores: **Configurações → Rede e Internet → Ponto de
   acesso móvel**.
2. Ligue. Anote o nome da rede e a senha que aparecem.
3. O outro conecta nessa rede como conectaria em qualquer Wi-Fi.

Não precisa de internet para isso funcionar. O notebook cria a rede do
nada.

No ARENA vai aparecer um endereço com a etiqueta **"Ponto de acesso do
Windows"**.

#### Jeito 4 — O celular vira a rede

Ligue o roteamento de Wi-Fi do celular (o mesmo que você usa para dar
internet ao notebook) e conecte os dois computadores nele.

**Não precisa ter internet no celular.** Ele cria a rede do mesmo jeito, e é
só isso que o ARENA precisa. Se você desligar os dados móveis, nem consome
seu pacote.

#### Jeito 5 — Sem rede nenhuma: a mala do pen drive

Se não dá para ligar as máquinas de jeito nenhum, os recordes ainda viajam.

1. No seu ARENA: **Jogar junto → Trocar pelo pen drive**.
2. Leve o pen drive até a máquina do colega.
3. No ARENA dele, o mesmo botão.
4. Volte e clique de novo no seu.

Pronto. Os dois ficam com os recordes dos dois, sem nunca terem se falado.

O ARENA guarda um arquivo chamado `ARENA-troca.json` na raiz da mídia — a
"mala". Cada máquina que a mala visita deixa o que tem de novo e leva o que
ainda não tinha.

**Passar a mala dez vezes não duplica nada**, pelo mesmo motivo da rede:
cada recorde tem identificação própria.

E ela funciona como ponte: se a mala passou pela máquina de um terceiro
colega antes de chegar em você, os recordes dele vêm junto.

#### Jeito 6 — Wi-Fi da escola que não deixa as máquinas se verem

Se o ping não responde entre dois computadores no mesmo Wi-Fi, é
**isolamento de cliente**: o roteador está configurado de propósito para os
aparelhos não conversarem. Não tem como desligar sem acesso ao equipamento.

Use o jeito 2 ou o jeito 3. Os dois criam uma rede própria, fora do
controle do roteador da escola.

---

### Passo 3 — Deixe o colega te achar

**Jogar junto → Aceitar conexões da rede.**

Ligue. **Vale na hora**: não precisa fechar o ARENA. (Até setembro de 2026
precisava fechar e abrir; se o seu ARENA for mais antigo, ainda precisa.)

**Isso é seguro?** Sim. Ligar essa chave abre para a rede só o que a
partida a dois e a troca de recordes precisam. Um colega na mesma rede não
consegue mudar as suas configurações, apagar os seus saves nem abrir jogo
no seu computador — o ARENA recusa esses pedidos quando eles vêm de outra
máquina. É como deixar o portão aberto para a festa, mas com a porta do
quarto trancada.

Logo abaixo aparece a lista de endereços do seu computador:

| Etiqueta | Quando usar |
|---|---|
| **Rede local** | Mesmo Wi-Fi ou mesmo switch |
| **Ponto de acesso do Windows** | Você criou a rede pelo notebook |
| **Cabo direto entre dois PCs** | Cabo ligado direto, sem roteador |
| **VPN** | Só se o colega estiver ligado na mesma VPN. Na mesma sala, use o de rede local |
| **Adaptador virtual** | Nunca. É uma rede de mentira que o Windows cria (Hyper-V, VirtualBox, Wi-Fi Direct) |
| **Só este computador** | A rede ainda não foi liberada |

O ARENA descobre o tipo pelo **nome** do adaptador de rede, não só pelo
número do endereço. Logo que abre, pode levar uns segundos para a etiqueta
certa aparecer.

Passe **um** deles para o colega. Se aparecer mais de um, tente o primeiro;
não funcionou, tente o próximo.

Na primeira vez o Windows pergunta se o Python pode se comunicar na rede.
**Marque "Redes privadas" e clique em Permitir acesso.**

---

### Passo 4 — Adicione o amigo

#### O jeito fácil: o código de amigo

Em **Jogar junto** (no alto) aparece o **seu código de amigo**, no formato
`ARENA-7YD1-R2VX`. Dite o seu para o colega (e anote o dele): ele digita em
**Código do amigo** e clica em **Adicionar pelo código**.

Pode digitar do jeito que sair: sem o `ARENA-`, sem os traços, em letra
minúscula. O código não tem as letras I, L, O e U, que se confundem com
números: se alguém digitar a letra O, o ARENA entende o zero; I ou L, o um.
(O código antigo, de 12 letras, também continua valendo.)

O código funciona como um apelido do computador: o ARENA avisa "estou
aqui" na rede a cada cinco segundos, com o código junto, e acha o colega
pelo código entre quem está avisando. Por isso os dois precisam estar na
mesma rede, com **Aceitar conexões da rede** ligado.

Quem abriu uma partida aparece sozinho em **Atividade na rede**, mais
abaixo, com o botão **Adicionar**: aí nem precisa do código.

Apareceu "Mais de um colega na rede com esse código"? Alguém na rede está
anunciando um código igual (a descoberta não tem senha, e um colega pode
inventar um). O ARENA não escolhe no chute: peça o endereço ao seu amigo e
use **Ou digite o endereço na mão**, logo abaixo.

**Não precisa digitar endereço nenhum** — e some de vez o erro de copiar o
endereço do adaptador virtual.

Adicionado assim, o amigo fica **permanente de verdade**: se o endereço
dele mudar depois (outro dia, outro Wi-Fi, o roteador deu um IP novo), o
ARENA percebe sozinho da próxima vez que ele aparecer na rede e corrige
— não precisa remover e adicionar de novo. Isso vale só pra quem foi
adicionado por aqui; amigo digitado na mão (endereço fixo, geralmente de
internet, "jogar de casa") continua com o endereço que foi digitado.

Funciona em qualquer rede compartilhada: Wi-Fi da escola, ponto de acesso do
notebook, roteamento do celular ou cabo direto. Os dois precisam estar com
*Aceitar conexões da rede* ligado. Leva uns segundos para aparecer.

O aviso é um pacotinho de cem letras com apelido, código do aparelho e a
porta. Não leva recorde, não leva nome, não sai da rede local.

#### O jeito manual

**Jogar junto**, no alto.

1. **Apelido do amigo** — o apelido dele.
2. **Endereço que ele te passou** — pode digitar só o número; o ARENA
   completa o resto.
3. **Testar** — confirma que ele está no ar e já preenche o apelido sozinho.
4. **Adicionar**.

Fica guardado. Não precisa repetir.

---

### Passo 5 — Sincronize

Clique em **Jogar junto**, no alto, e depois em **Enviar recordes** (o mesmo botão está
no seu **Perfil**).

O ARENA fala com todos os amigos de uma vez e mostra quem respondeu, quem
estava fora do ar, quanto foi enviado e quanto chegou.

Amigo fora do ar não é erro — fica para a próxima.

**Sincronizar dez vezes não duplica nada.** Cada registro tem identificação
própria e o outro lado reconhece o que já recebeu.

E toda vez que você fecha um jogo, se algum amigo estiver ligado, o ARENA
sincroniza sozinho.

---

### Ver as estatísticas dos amigos

Depois de sincronizar, clique em **Conquistas**, no alto. Os recordes estão nas abas
**Pontuação** e **Tempo de jogo**.

#### Aba Pontuação

Mostra os cinco primeiros de cada jogo, misturando você e seus amigos:

```
Arena do João
  1  marina    9.900
  2  lucas     4.500
  2  bia       4.500
  3  você      3.200
```

Empate recebe a mesma posição — por isso aparecem dois segundos lugares.

#### Aba Tempo de jogo

Quanto tempo cada pessoa jogou cada jogo, e em quantas partidas:

```
Arena do João
  1  lucas     3 h 12 min · 27 partidas
  2  você      1 h 40 min · 14 partidas
```

É calculado sozinho. Você não precisa registrar nada.

Partida de menos de 30 segundos não conta — abrir e fechar não é jogar.

#### O que dá para descobrir olhando

| Pergunta | Onde ver |
|---|---|
| Quem é o melhor neste jogo? | Aba Pontuação, posição 1 |
| Quem jogou mais? | Aba Tempo de jogo |
| Que jogos meus amigos andam jogando? | Os títulos que aparecem nas duas abas |
| Meu recorde ainda está de pé? | Procure seu apelido na lista |
| Quantos recordes meus ainda não subiram? | O número amarelo no botão Jogar junto |

#### Por que um amigo não aparece

| Motivo | Como confirmar |
|---|---|
| Vocês ainda não sincronizaram | Clique em **Sincronizar agora** |
| Ele não registrou pontuação nenhuma | Só sessões acima de 30 s e pontos registrados aparecem |
| Vocês não jogaram o mesmo jogo | O ranking é por jogo. Sem jogo em comum, não há comparação |
| Ele estava fora do ar na hora | A lista de amigos mostra bolinha azul para quem está online |

#### Um detalhe que confunde

**O placar que você vê é o do SEU ARENA.** Ele tem o que você registrou mais
o que chegou dos amigos com quem você sincronizou.

Se o Lucas sincronizou com a Marina e você só sincronizou com o Lucas, você
vê os três — porque o que a Marina mandou passou pelo ARENA do Lucas.

Mas se você nunca sincronizou com ninguém, vê só o seu.

Para ver o placar completo da turma, abra **o endereço do servidor da
escola** no navegador e clique em Conquistas lá.

---

### Jogar a dois

Depois que vocês são amigos:

**Quem vai abrir:** clique na capa do jogo e, na página dele, em **Desafio em
rede** → **Eu abro a partida** → **Começar**. Você é o jogador 1. Aparece a
janela **Esperando o jogador 2**: o jogo só abre quando o amigo entrar, e aí
abre nos dois computadores ao mesmo tempo. Não quer esperar? **Começar sem
esperar** (os amigos entram depois, com o jogo andando). **Cancelar** (ou
Esc) desfaz a partida.

**Quem vai entrar:** clique em **Desafio em rede** no **mesmo jogo** →
**Entrar na partida do amigo**. Na lista **Amigo ou partida encontrada**,
escolha a partida dele (aparece *esperando você*) → **Começar**. Você é o
jogador 2.

Abrir a partida também se chama **hospedar**. É como emprestar a sua casa
para a festa: os amigos vêm até você. Por isso quem abre a partida vem
primeiro, e os outros entram depois.

**Na partida em rede, o jogo começa direto**, sem a abertura da BIOS (o logo
do PlayStation, o menu do Nintendo DS), igual nos dois computadores. Se um
começasse pela abertura e o outro não, os dois jogos sairiam diferentes.

**Botão apagado:** em jogo que não tem partida em dois computadores
(Nintendo 64, Dreamcast, PS2...), o **Desafio em rede** fica mais apagado.
Clicando nele, o ARENA explica como jogar junto no mesmo computador. Embaixo
do botão fica sempre a instrução curta de como jogar a dois no mesmo
computador.

**Jogos com mais de 2 jogadores:** quando o console permitir, cada amigo
que entra escolhe um número diferente — jogador 2, jogador 3, jogador 4
— numa lista que aparece na hora de entrar. Cada um joga na sua própria
máquina, sem dividir tela; o console é que trata todos como se
estivessem plugados ali. Quem abriu a partida continua sendo sempre o
jogador 1.

O Nintendo 64 já vinha de fábrica com 4 entradas de controle. Mas os 4 só
jogam juntos no mesmo computador: o núcleo dele não faz Jogar Junto entre
computadores. O RetroArch é como um celular, e cada **núcleo** é como um
aplicativo: um abre jogos de Super Nintendo, outro de Nintendo 64... Veja
a tabela "Nem todo console tem Jogar Junto", na Parte B.

**Super Bomberman (Super Nintendo) liga o Multitap sozinho.** Jogos dessa
série aceitam até 5 jogadores — o ARENA reconhece e libera as opções
"Jogador 2" até "Jogador 5" automaticamente, sem precisar configurar nada.
Testado de verdade com 4 jogadores juntos (hospedeiro + 3 convidados); o
5º jogador ainda não foi confirmado em máquinas separadas — se você testar
com 5 notebooks de verdade, veja se funciona e avise.

**Console que só joga junto no mesmo computador.** Alguns consoles não
conseguem deixar dois computadores iguais ao mesmo tempo: Nintendo 64,
Dreamcast, PSP, Commodore 64, Commodore 128, VIC-20, Plus/4, PET, ZX81, MSX,
Atari ST, Apple II, Thomson e Amiga (limite do emulador), e os que abrem
por outro programa: PlayStation 2, PlayStation 3, Xbox 360, GameCube e Wii.
Neles, o **Desafio em rede** abre uma janela curta que explica isso e mostra como
ligar até 4 jogadores no mesmo computador:

1. Ligue os controles **antes** de abrir o jogo: o 1º controle é o jogador
   1, o 2º é o jogador 2...
2. O teclado joga como o **primeiro jogador sem controle** (com 3 controles,
   o teclado é o jogador 4).
3. Dentro do jogo, escolha quantos vão jogar.

**Quantos jogadores cada jogo aceita** vem da lista `dados\jogadores.txt`,
uma linha por jogo (`Crash Nitro Kart = 4`; basta um pedaço do nome). É
dela que sai o número do cartão, e é com ela que o ARENA liga sozinho o
adaptador de controles (multitap) do Super Nintendo, do PlayStation, do PS2
e do Saturn. Jogo que não
está na lista usa o que o ARENA já sabe: os jogos testados com os controles
na mão (Crash Nitro Kart, Champions of Norrath, Marvel Ultimate Alliance,
CTR, Mario Kart Double Dash e Wii, Smash Bros...) já vêm com o número certo
em qualquer cópia do ARENA; o resto fica com o número do console ou 2.

**Ligar o multitap pelo menu do PCSX2 não adianta:** o ARENA refaz a
configuração dos controles a cada jogo, pelo número da lista. Para mudar,
escreva o número na lista e salve; a lista de jogos se atualiza sozinha.

**Até 8 jogadores no mesmo computador.** Com o número certo na lista, o
ARENA liga o adaptador sozinho, até onde cada console vai:

| Console | Até | Como |
|---|---|---|
| PlayStation | 8 | De 3 a 5 jogadores, o adaptador na porta 1; de 6 a 8, nas duas portas |
| Sega Saturn | 10 | Os dois adaptadores de 6 (o Saturn Bomberman aceita 10) |
| Super Nintendo | 5 | O Multitap (Super Bomberman) |
| PlayStation 2 | 5 | O adaptador na porta 1 e o 5º jogador na porta 2. O PCSX2 lê os controles pelo XInput, que o Windows limita a 4; o 5º é o teclado |
| Mega Drive | 4 | Team Player ou J-Cart, conforme o cartucho |
| Nintendo 64, Dreamcast, GameCube, Wii, Xbox 360 | 4 | As 4 entradas de fábrica |

O Windows só enxerga 4 controles do tipo Xbox de cada vez. Para passar de
4, ligue controles USB comuns, que não sejam do tipo Xbox, ou use o
teclado. (Nos consoles do RetroArch, com mais de 4 do tipo Xbox ligados, o
ARENA tenta o SDL2, que passa desse limite: veja o guia 3. Ainda sem teste
com 5 controles de verdade.) Para um jogo de 8, escreva, por exemplo, `Micro Machines V3 = 8`
na lista.

Alguns desses jogos têm **rede própria** (System Link), como Gears of War e
Left 4 Dead 2 (Xbox 360) e Gran Turismo 4 (PS2). Neles, a janela avisa: com
2 computadores, abra o jogo nos dois e use o menu de rede de **dentro** do
jogo. No Left 4 Dead 2, 4 jogadores = 2 computadores com 2 jogadores em
cada (tela dividida), ou 4 computadores; o próprio jogo não passa de 2 numa
tela só. O **Borderlands 2** é igual: a tela dividida vai até 2, então
4 jogadores = 2 computadores com 2 em cada, usando a versão de **Xbox 360**
(a de PS3 não tem rede local — os 4 dela são só online).

Os dois (ou mais) precisam do **mesmo arquivo de jogo**. Se um tiver a
versão americana e o outro a japonesa, a partida nem começa.

Pela rede não passa vídeo nem som, só *"o jogador 2 apertou soco"*. Por isso
funciona bem até em cabo direto entre dois computadores fracos.

Detalhes na **Parte B — Jogar a dois e assistir**, mais abaixo neste documento.

---

### O que é trocado

| Vai | Não vai |
|---|---|
| Apelido | Nome, matrícula, endereço |
| Pontuação registrada | Seus arquivos de jogo |
| Tempo de partida acima de 30 s | Jogos salvos |
| Nome do jogo e do console | Save states |
| Quando aconteceu | Fotos de tela |

São algumas centenas de bytes por registro.

**Só quem tem o ARENA participa.** Não existe site, conta nem cadastro em
lugar nenhum.

---

### Montar o servidor da sala

Para quem vai centralizar o placar na TV.

1. **Onde:** SSD por adaptador USB 3.2 é o melhor. Disco `C:` também serve.
   **Cartão SD não** — documento 1.
2. Ligue **Aceitar conexões da rede** (vale na hora).
3. Escreva o endereço na lousa.
4. Libere no firewall quando o Windows perguntar.

Para projetar: abra o endereço do servidor no navegador da TV e clique em
**Conquistas**.

#### Se o firewall não perguntou

1. Iniciar → **Firewall do Windows Defender com Segurança Avançada**
2. **Regras de Entrada → Nova Regra**
3. **Porta** → Avançar
4. **TCP**, portas locais específicas: `8777` → Avançar
5. **Permitir a conexão** → Avançar
6. Marque só **Particular** → Avançar
7. Nome: `ARENA` → Concluir

---

### Cada ARENA precisa do seu próprio código

Se a pasta do ARENA foi copiada para vários pen drives, **todos saem com o
mesmo código de aparelho** — e isso quebra tudo. Cada ARENA acha que o outro
é ele mesmo, a sincronização não sai do lugar e a partida a dois recusa a
conexão.

**O ARENA resolve sozinho na primeira abertura.** O código passou a nascer
da própria máquina, não do arquivo copiado.

Para conferir: **Perfil → Meu perfil → Código deste ARENA**. Dois colegas com o
mesmo código é sinal de problema.

E se mesmo assim dois computadores saírem iguais — acontece em laboratório
onde as máquinas vêm da mesma imagem, com o mesmo nome e o mesmo usuário —
o ARENA percebe na primeira sincronização, troca o dele e avisa. Basta
sincronizar de novo.

---

### O botão que diz onde está o problema

Na janela do **Desafio em rede** tem o botão **Testar antes de começar**. Escolha a
partida dele na lista e clique. Ele responde uma destas coisas:

| Resposta | O que fazer |
|---|---|
| ARENA responde, partida aberta | Está tudo certo. Pode começar |
| ARENA responde, partida fechada | Ele ainda não abriu a partida, ou o firewall dele bloqueia o `retroarch.exe`. Peça para ele clicar em **Eu abro a partida** e esperar o jogo aparecer. Se continuar, veja "O firewall pede permissão DUAS vezes", mais abaixo |
| **Arquivo: DIFERENTE** | Vocês têm o mesmo jogo, mas em arquivos diferentes. Assim a partida não começa. Um dos dois copia o arquivo do outro (veja a próxima seção) |
| Ele não tem esse jogo | Passe o arquivo antes de começar |
| ARENA não responde | O endereço está errado, ou ele não ligou **Aceitar conexões da rede**. Confira o endereço e peça para ele ligar essa chave |

---

### O arquivo tem que ser o MESMO, não só o mesmo jogo

Esta é a causa mais comum de "conecta e não começa", e a mais difícil de
perceber sozinho.

Versão americana e europeia, revisão 1 e revisão 2, com e sem cabeçalho: são
arquivos diferentes. O título na lista fica igual, e o RetroArch recusa a
conexão sem explicar.

O botão **Testar antes de começar** agora compara os dois arquivos e diz na
cara: *"Vocês têm o mesmo jogo, mas ARQUIVOS DIFERENTES"*.

Ele compara o começo, o fim e o tamanho do arquivo — dois arquivos
diferentes praticamente nunca batem nos três.

**Solução:** um dos dois copia o arquivo do outro. Use o pen drive, ou a
pasta compartilhada.

---

### Ordem importa: abra primeiro, entre depois

Quem hospeda clica **Eu abro a partida** primeiro; a partida só aparece na
lista do outro depois disso. Com a espera (o normal), o ARENA de quem entra
avisa o ARENA de quem abriu e espera o jogo dele abrir antes de conectar:
os dois começam juntos, sem pressa de ninguém.

Se quem abriu clicou em **Começar sem esperar**, quem entra cai no jogo que
já está andando. Se a conexão falhar, fechem os dois e comecem de novo, na
ordem.

---

### O firewall pede permissão DUAS vezes

Esse é um dos motivos mais comuns de "o ARENA conecta mas a partida não
começa".

O **firewall** é o porteiro do Windows: ele decide quais programas podem
conversar pela rede. Na primeira vez, cada programa pede passagem. O
Windows mostra uma caixa, e você responde.

Aqui são dois programas, e cada um usa a sua **porta**. A porta é como o
número do apartamento: o endereço leva até o prédio (o computador), e a
porta leva até o programa certo lá dentro. Os dois pedidos são estes:

| Programa | Porta | Quando o Windows pergunta |
|---|---|---|
| **Python** | 8777 e 55436 (a descoberta de colegas) | Ao ligar *Aceitar conexões* pela primeira vez, ou ao procurar a partida de um colega no **Jogar Junto** |
| **retroarch.exe** | 55435 | Ao **abrir uma partida** pela primeira vez |

Se você clicou em "Cancelar" na segunda, a partida nunca conecta — mesmo com
o ARENA funcionando perfeitamente.

Para liberar na mão, nos dois computadores:

1. Iniciar → **Firewall do Windows Defender com Segurança Avançada**
2. **Regras de Entrada → Nova Regra → Porta → TCP → 55435**
3. **Permitir a conexão** → marque só **Particular** → nome: `ARENA partida`

**Se a rede está marcada como "Pública"** (comum em rede de escola que
nunca foi configurada), o Windows fecha ainda mais e a caixa de permissão
passa a pedir **senha de administrador** — um aluno comum não consegue
aprovar sozinho. O `PARTIDA.bat` agora detecta isso sozinho e avisa; se
aparecer esse aviso, peça pro professor trocar a rede para "Privada" em
**Configurações → Rede e Internet → Wi-Fi → Propriedades**.

---

### Endereço certo e endereço que não serve

O ARENA lista mais de um endereço. Nem todos servem:

| Etiqueta | Serve? |
|---|---|
| Rede local | **Sim** |
| Ponto de acesso do Windows | **Sim** |
| Cabo direto entre dois PCs | **Sim** |
| **Adaptador virtual** | **Não.** É do WSL, VirtualBox ou máquina virtual. Ninguém alcança |

Os virtuais aparecem por último e vêm marcados. Se você copiou um deles por
engano, era esse o problema.

---

### Quando não conecta

Teste nesta ordem, sem pular etapa.

| Ordem | Teste | Se falhar |
|---|---|---|
| 1 | No ARENA dele, abrir `http://127.0.0.1:8777` | O ARENA dele não está aberto |
| 2 | Na janela preta dele, diz "Rede: LIBERADA"? | Ele não fez o passo 3, ou não reiniciou |
| 3 | No Prompt, `ping` no endereço dele | As máquinas não se enxergam. Volte ao passo 2 |
| 4 | Ping responde mas o ARENA não | É o firewall dele |

**Porta reservada pelo Windows.** O Windows separa faixas de porta para o
Hyper-V, o WSL e o Docker, e elas mudam a cada vez que ele liga. Se a porta
da partida (55435) ou a da descoberta dos colegas (55436) cair numa dessas
faixas, ninguém consegue usá-la naquele dia: a partida não abre, sem
explicar. O `PARTIDA.bat` e o `VERIFICAR.bat` conferem isso (sem senha de
administrador), e a janela preta avisa ao abrir o ARENA. O que fazer:
reiniciar o computador. Se acontecer sempre, o professor, com a senha de
administrador, muda a faixa de portas do Windows para depois das do ARENA,
uma vez só: `netsh int ipv4 set dynamic tcp start=56000 num=9536`, o mesmo
com `udp`, e reinicia.

---

### Problemas

| Sintoma | Solução |
|---|---|
| "Este endereço é o próprio computador" | Você digitou o seu. Use o do amigo |
| "Já existe um amigo com esse apelido" | Remova o antigo, ou use outro apelido |
| "Não respondeu" ao testar | O ARENA dele está fechado ou a rede não foi liberada |
| Só aparece "Só este computador" | Passo 3 não foi feito, ou o ARENA não foi reiniciado |
| Só aparece "Cabo direto" | Normal, e está certo. Use esse endereço |
| Sincronizou e o placar não mudou | `recebidos: 0` quer dizer que nada era novo |
| A escola não vê minha pontuação | Cadastre a escola como amigo, ou peça a um colega que já a tenha para sincronizar com você |

---

### Privacidade

O banco guarda **apelido, jogo, pontos e tempo**. Nada além disso.

Dado de estudante menor de idade é dado pessoal sob a LGPD, e o artigo 14
exige tratamento no melhor interesse do adolescente. A forma mais segura de
proteger um dado é não coletá-lo.

Se alguém pedir nome completo no ranking, a resposta é não.


---

## Parte B — Jogar a dois e assistir

Dois jogando o mesmo jogo, como se estivessem no mesmo sofá — só que cada um
no seu computador.

---

### Como funciona

Os dois computadores rodam **o mesmo jogo ao mesmo tempo**. Pela rede não
passa vídeo nem som: passa só *"o jogador 2 apertou soco"*.

É exatamente assim que funcionavam os arcades ligados em rede, e é por isso
que funciona bem até em Wi-Fi fraco — são poucos bytes por quadro.

**Quem abre a partida é o jogador 1. Quem entra é o jogador 2.**

### Passo a passo

**No computador de quem vai abrir:**

1. Ache o jogo na lista.
2. Clique na capa do jogo e, na página dele, em **Desafio em rede**.
3. Escolha **Eu abro a partida**.
4. **Começar**. Aparece **Esperando o jogador 2**, e o jogo abre quando o
   amigo entrar (ou em **Começar sem esperar**). A partida fica anunciada
   para os colegas enquanto espera e enquanto o jogo estiver aberto; fechou
   o jogo, o anúncio some.

**No computador de quem vai entrar:**

1. Ache **o mesmo jogo** na lista.
2. Clique em **Desafio em rede**.
3. Escolha **Entrar na partida do amigo** (ou **Só assistir**).
4. Na lista **Amigo ou partida encontrada**, escolha a partida dele — por
   exemplo *"Rafael · Super Bomberman 4 · esperando você"*. A lista se atualiza sozinha a
   cada 4 segundos: se o amigo abrir a partida agora, ela aparece em
   seguida, sem fechar a janela. Se aparecer **OUTRO JOGO**, vocês abriram
   jogos diferentes.
5. **Começar**.

A tela abre e vocês estão jogando juntos.

**Como o ARENA acha a partida do amigo.** Por dois caminhos ao mesmo tempo:
o aviso automático na rede (o mesmo de "Colegas encontrados na rede") e uma
pergunta direta a cada amigo salvo — o mesmo caminho que os recordes usam.
Se os recordes passam, a partida também aparece. Os dois lados precisam de
**Aceitar conexões da rede** ligado.

### Precisa ser o mesmo arquivo

Os dois precisam ter **o mesmo jogo, com o mesmo arquivo**. Se um tiver a
versão americana e o outro a japonesa, a partida nem começa — o RetroArch
compara os arquivos antes de conectar.

Combine antes quem passa o arquivo para quem.

### Jogos que funcionam

Qualquer jogo de **dois jogadores no mesmo console**: luta, corrida,
esporte, plataforma cooperativa. Se dava para jogar com dois controles no
aparelho de verdade, dá para jogar assim.

Não funciona em jogo de um jogador só. Nesse caso o segundo entra como
espectador.

### Nem todo console tem Jogar Junto

Alguns emuladores simplesmente não sabem jogar em rede — não é falta de
configuração, é limitação do programa. O ARENA avisa antes: se o botão
**Jogar Junto** aparecer apagado, é por isso, e o motivo aparece se você
passar o mouse em cima.

| Console | Jogar Junto |
|---|---|
| Super Nintendo, Mega Drive/Master System/Game Gear, a maioria dos consoles 2D | Funciona normal |
| PlayStation 1 | Funciona, mas usa um emulador diferente por baixo (PCSX ReARMed) só enquanto durar o Jogar Junto — jogando sozinho, o emulador de sempre continua sendo o usado. O memory card é o de sempre de quem abriu a partida, e quem entra joga com uma cópia dele: o cartão de quem entrou fica como estava |
| Nintendo 64, Dreamcast, PSP | Não dá. O emulador de cada um não tem esse recurso |
| PS2, PS3, Xbox 360 | Não dá pelo Jogar Junto normal — esses usam um programa à parte (PCSX2, RPCS3, Xenia), sem esse recurso em rede pronto do jeito do RetroArch. Alguns jogos de PS2 têm rede de um outro jeito — ver abaixo |

### Computador com celular (testado em 07/11/2026)

O computador abriu a partida e o celular entrou, pelo cabo USB, console por console. Entraram como jogador 2:
**Super Nintendo, NES, Mega Drive, Sega CD, 32X, fliperama (FBNeo), Neo Geo, Atari 2600, ColecoVision e
PlayStation**.

- No **Mega Drive e no Sega CD**, o Jogar Junto usa o **PicoDrive** por baixo (o emulador de sempre, o Genesis Plus GX,
  recusa jogar entre aparelhos diferentes). A exceção é o jogo de 4 com adaptador (Mega Bomberman, Micro Machines 2):
  esse continua no emulador de sempre e funciona entre computadores, não com o celular.
- **Saturn**: entre computador e celular **não conecta**, e o motivo é do próprio emulador. O Beetle Saturn avisa ao
  RetroArch que o "salvamento rápido" dele só vale no mesmo tipo de aparelho (conferido em 08/11/2026, perguntando ao
  próprio núcleo), e o Jogar Junto começa justamente mandando um salvamento rápido do computador para o celular. É o
  mesmo caso do Mega Drive, mas no Saturn não há um emulador reserva que sirva sem perder: os da família Yabause
  aceitariam, porém acertam menos jogos e têm outra limitação no salvamento. Entre dois computadores, o Saturn funciona.
  Desde 08/11/2026 o Saturn **do celular** roda no YabaSanshiro (da família Yabause): no Galaxy A12 o Beetle dava 21
  quadros por segundo e o YabaSanshiro, 56. Os botões ficam no mesmo lugar que no computador, mas o save de um não
  abre no outro (cada emulador guarda do seu jeito), e por isso o computador continua no Beetle.
- Os dois lados precisam de versões próximas do ARENA: o aviso "versão diferente do núcleo" aparece e não atrapalha.

### PS2 em rede de verdade (system link)

Uns poucos jogos de PS2 (a lista cresce conforme forem testados — hoje só
o *Gran Turismo 4*) têm rede de verdade, do jeito que tinham no console
físico: dois PS2 ligados por cabo ou no mesmo roteador. Não é o botão
Jogar Junto — é o **próprio jogo** que hospeda ou entra numa partida,
pelo menu de rede dele mesmo, dentro do jogo.

O ARENA prepara a rede sozinho quando você abre um desses jogos — nada
para configurar. Só tem uma diferença:

- **Com o driver de rede instalado (Npcap):** dá para hospedar e entrar.
- **Sem o driver:** só dá para entrar numa partida de outra máquina que
  já tenha o driver (ou de um PS2 de verdade).

O driver é opcional porque instalar ele pede a senha de administrador do
Windows — o ARENA nunca pede isso sozinho para nada. Quem quiser tentar
instalar encontra o status e o link oficial em **Ajustes → Emuladores**,
seção "PS2 em rede (system link)".

### Xbox 360 em rede de verdade (Systemlink)

Alguns jogos de Xbox 360 (hoje *Gears of War*, *Left 4 Dead 2* e
*Borderlands 2*) também têm rede
local de verdade — e aqui **não precisa de driver nenhum**. O Xenia tem
um segundo programa, dedicado a isso (o "Xenia Netplay"), que o ARENA usa
só quando abre um desses jogos — jogando sozinho, continua o Xenia de
sempre. Mesma ideia do PS2: é o próprio jogo que hospeda ou entra, pelo
menu de rede dele.

### PS3 online (RPCN)

O RPCS3 tem acesso a um servidor comunitário chamado RPCN, que devolve
partida online de verdade (não só rede local) pra jogos de PS3
compatíveis. Diferente do PS2 e do Xbox 360, aqui **precisa de uma
conta** — feita por você mesmo, pela tela do RPCS3 (botão RPCN na barra
de ferramentas → Account → Create Account), com confirmação por e-mail.
O ARENA nunca cria essa conta sozinho.

Depois que a conta existir, ligue em **Ajustes → Emuladores → PS3
online (RPCN)**. Fica desligado por padrão.

A chave vale nos dois sentidos: **desligada, o ARENA desliga a internet
do RPCS3** a cada jogo de PS3, mesmo que alguém tenha ligado o RPCN pela
tela do próprio RPCS3. A conta continua salva; é só religar a chave.
Motivo: com o RPCN ligado, o **Minecraft** dá "falhou no carregamento" ao
criar o mundo — desligado, funciona com 4 jogadores.

### Dreamcast online (DCNet): desligado

O emulador do Dreamcast vem de fábrica com o **DCNet** ligado — um serviço
na nuvem que deixa os jogos online do Dreamcast (Phantasy Star Online,
Quake III...) jogarem pela internet com qualquer pessoa. Pelo mesmo motivo
do RPCN (aluno menor de idade, jogo online com desconhecidos), **o ARENA
desliga o DCNet em toda partida**. Jogar com vários controles no mesmo
computador continua normal (o Dreamcast não tem Jogar Junto entre
computadores: o núcleo recusa). Se o professor quiser ligar, é uma linha em
`servidor\graficos.json` (`reicast_dcnet`).

### Como a tela fica em cada um

Isto costuma surpreender, então vale explicar antes.

**Os dois computadores rodam o mesmo console emulado.** Cada um desenha a
mesma imagem que o outro. Por isso:

| Tipo de jogo | O que cada um vê |
|---|---|
| **Tela única** — luta, esporte, quebra-cabeça | Tela cheia, imagem completa. Fica perfeito |
| **Tela dividida** — corrida, tiro em primeira pessoa | A mesma tela dividida ao meio, nos dois |

Killer Instinct, Street Fighter, futebol: cada um na sua tela cheia, imagem
idêntica, do jeito que você espera.

Twisted Metal 2 em dois jogadores, Top Gear, Mario Kart: **os dois veem a
tela dividida**, com as duas metades. Não dá para separar.

Por quê: o PlayStation de verdade gerava **um** sinal de vídeo, com as duas
metades dentro. A divisão está na imagem que o jogo desenha, não em como
ela é mostrada. Não existe configuração de emulador que separe isso — nem
no ARENA, nem no RetroArch, nem em nenhum outro.

Se você quer que cada aluno tenha a tela inteira só para ele, escolha jogos
de tela única. Numa aula de dois computadores, jogo de luta funciona melhor
que corrida.

### Trocar quem é o 1 e quem é o 2

Dentro do jogo: `Esc → Rede → Trocar dispositivos`. Ou fechem tudo e abram
de novo invertendo quem hospeda.

### Só na mesma rede

Funciona no laboratório da escola, ou na mesma casa, ou no mesmo Wi-Fi.

**De uma casa para outra, direto pela internet, não funciona.** No Brasil,
a internet de casa usa **CGNAT**: muitas casas dividem um mesmo endereço
na internet. Então a sua casa não tem endereço próprio. Sem ele, o amigo
não acha uma porta para chegar até você.

É como um prédio em que todo mundo tem o mesmo número e não existe número
de apartamento: a carta chega na portaria e não sabe para quem ir. Não é
limitação do ARENA. É assim que a internet de casa funciona aqui.

A chave **"Estamos em casas diferentes"** saiu da tela (09/10/2026). Ela
ligava o repasse da internet do RetroArch, mas, testado de verdade, o
colega nunca entrava: o ARENA ainda não passa para ele o "código da sala"
do repasse. Ela volta quando isso funcionar.

**Voltou em 10/11/2026, pelo repasse da turma.** O professor deixa ligado um
aparelho com o repasse do ARENA (`servidor\repasse_proprio.py`): é ele quem
passa os dados de uma casa para a outra. Ninguém aparece em lista nenhuma
da internet. Funciona assim:

1. Uma vez só: botão **Jogar junto**, no alto → **Partidas entre casas** →
   escreva o endereço que o professor passou → **Testar** → **Guardar**.
2. Quem abre: **Jogar junto** → **Eu abro a partida** → ligue **Estamos em
   casas diferentes** → **Começar**. No alto da tela aparece o **código da
   sala**, com 6 números. Passe esse código ao amigo.
3. Quem entra: **Jogar junto** → **Entrar na partida do amigo** → ligue **Estamos em casas
   diferentes** → digite o código → **Começar**.

O código só vale enquanto o jogo de quem abriu estiver aberto.

**Dois repasses, um de reserva do outro (14/11/2026).** O endereço aceita até 4
repasses separados por vírgula (exemplo: `repasse.bancada.lan, repasse-pc.bancada.lan`).
Quem abre a partida usa o primeiro que responder, e quem entra procura a sala em
todos: se um aparelho do professor sair do ar, a próxima partida já vai pelo outro,
sem mexer em nada. A partida que já está rodando não troca de repasse no meio.
Para quem monta o repasse (o professor): `docs\REPASSE-PROPRIO.md`.

**Sem o repasse da turma, pelo retransmissor da internet (13/11/2026).**
Agora a chave aparece sempre. Se não há repasse em Amigos, o ARENA usa o retransmissor
público do RetroArch em São Paulo. Os dois computadores ligam para fora,
então **funciona até com CGNAT dos dois lados**:

1. Quem abre: **Jogar junto** → **Eu abro a partida** → ligue **Estamos em
   casas diferentes** → **Começar**. Aparece um **código de 20 letras e
   números** (ex.: `ABCD-EFGH-IJKL-MNOP-QRST`), que já vai copiado: cole no
   grupo da turma.
2. Quem entra: **Entrar na partida do amigo** → ligue **Estamos em casas
   diferentes** → cole o código → **Começar**. Pode colar com ou sem
   tracinhos, em maiúscula ou minúscula.

A sala **não aparece em lista nenhuma**: o ARENA conversa com o
retransmissor por uma ponte só deste computador e mostra o código só para
quem abriu. O retransmissor vê o endereço de internet de quem joga, como
qualquer site. Precisa de internet nos dois lados.

**Minha internet serve?** Em **🧰 Equipamentos → Partidas pela internet →
Conferir minha internet**, o ARENA olha sozinho o caminho até a internet e
o roteador e diz, em palavras simples, se a casa tem CGNAT. Sem CGNAT e com
o roteador aceitando, o botão **Abrir as portas sozinho (por 4 horas)** pede
ao roteador a porta da partida para este computador.

Se as máquinas da escola não se enxergam, é isolamento de cliente no
roteador. As saídas estão na Parte A deste mesmo documento.

### Quando dá problema

| O que aconteceu | O que fazer |
|---|---|
| Não conecta | Confira se os dois têm o mesmo arquivo de jogo |
| "Aguardando" e não sai disso | O endereço está errado, ou o firewall bloqueou a porta 55435. Fechem os dois e confiram o endereço. Se continuar, veja "O firewall pede permissão DUAS vezes", na Parte A |
| Conectou mas está travando | No jogo: `Esc → Rede → Atraso de Entrada`, e suba um ou dois |
| Está lento em máquina fraca | É normal: a partida a dois pesa o dobro. O ARENA já desliga filtros e efeitos durante a partida. Se ainda pesar, escolha um jogo com a etiqueta **Roda bem** (documento 3, "Partida a dois pesa o dobro") |
| Os dois controlam o jogador 1 | Quem entrou não pediu o jogador 2. Fechem e abram de novo |
| Dessincronizou no meio | `Esc → Rede → Desconectar` e entrem de novo |

---

Configuração de controle: **documento 3**.


---
