# T16 (#26): PWA, primeiro acesso, recuperação, bloqueio e páginas de empresa

- **Autor:** Design | 30/11/2026 | versão 1 (A6 do plano de 2026-11-30)
- **Situação:** especificado com suposições. As dúvidas marcadas **D-T16-n** dependem do P.O. ou do
  Tech Lead; nada aqui amplia o escopo da issue.
- **Critérios atendidos:** CA1 (primeiro acesso pelo endereço da empresa), CA5 (mensagem única e
  bloqueio), CA6 (link de uso único, 30 min, subdomínio gravado), CA16 (empresa suspensa).
  O texto completo dos CAs está no plano original, que não existe neste computador; usei o que as
  issues #20, #22, #23, #9 e o contrato `api/openapi.yaml` dizem deles.
- **Identidade:** `DESIGN.md` da raiz. Componentes da T6 reutilizados; nenhum componente novo além
  do campo de código (`DESIGN.md`, seção 3).
- **Protótipo:** `docs/design/prototipos/t16-acesso.html` (marcado como protótipo, não é código de
  produção).

## 0. Fluxo

```mermaid
flowchart TD
  F02[F-02 Entrar] -->|Criar meu acesso| F03a[F-03 Primeiro acesso: identificar]
  F03a -->|Continuar| F03b[F-03 Digite o código]
  EM1[E-mail com código e link] -.->|link| F03c
  F03b -->|Confirmar código| F03c[F-03 Crie sua senha]
  F03c -->|Criar senha e entrar| F10[F-10 Meus holerites + aviso de sucesso]
  F02 -->|Esqueci minha senha| F04a[F-04 Recuperar senha]
  F04a -->|Enviar link| F04b[F-04 Confira seu e-mail]
  EM2[E-mail com link de 30 min] -.->|link| F05[F-05 Crie uma nova senha]
  F05 -->|Salvar nova senha| F02s[F-02 + aviso Senha alterada]
  EM2 -.->|link vencido, usado ou de outra empresa| G07[G-07 Link não vale mais]
  G07 -->|Pedir novo link| F04a
```

Contagem: primeiro acesso em 3 telas (identificar, código, senha); recuperação em 2 telas mais o
e-mail. O link do e-mail do primeiro acesso pula a tela do código.

**Regra que vale para todas as telas (CA5, princípio 3 do `DESIGN.md`):** nenhuma resposta revela se
a conta existe, se já tem acesso, se tem e-mail ou se está bloqueada. As telas de confirmação dizem
"se" e mostram o mesmo texto em todos os casos.

**Estrutura comum:** `Leiaute` da T6 (pular, cabeçalho com logo, faixa de conexão, rodapé de ajuda),
conteúdo em `.formulario-cartao` (até `--largura-formulario` 440 px a partir de 600 px), sobretítulo
"Holerites da {empresa}", H1, aviso (se houver), formulário, ação principal em largura total, ação
secundária como `.botao-texto`. Título da janela: `{H1} – {empresa}`.

---

## F-02 Entrar: login por e-mail (T3c, #10)

Decisão do solicitante (plano v1.1, item 3): o funcionário entra com CPF, matrícula **ou e-mail**.
Esta seção é a fonte dos textos de F-02 para a T3c. O Front-end copia para `web/src/textos.ts`, e o
Back-end copia a mensagem do 400 para `api/src/contas/sessao.controller.ts`. Os demais textos de F-02
(título, senha, botões, avisos de desativado, de sessão encerrada e de saída) não mudam.

### Textos

| Chave em `textos.ts` (`entrar.`) | Hoje | Passa a ser (texto exato) |
|---|---|---|
| `rotuloIdentificador` | CPF ou matrícula | **CPF, matrícula ou e-mail** |
| `informeIdentificador` | Informe seu CPF ou sua matrícula. | **Informe seu CPF, sua matrícula ou seu e-mail.** |
| `erroTitulo` | Não foi possível entrar. | **Não foi possível entrar.** (sem mudança) |
| `erroTexto` | Confira o CPF ou a matrícula e a senha. Depois de várias tentativas erradas, o acesso fica bloqueado por um tempo. Se não lembra a senha, use "Esqueci minha senha". | **Confira a senha e o CPF, a matrícula ou o e-mail que você digitou. Depois de várias tentativas erradas, o acesso fica bloqueado por um tempo. Se não lembra a senha, use "Esqueci minha senha".** |

- **Dica abaixo do campo: nenhuma.** O rótulo já diz o que vale. Uma dica a mais ("com ou sem
  pontuação") empurra o botão para baixo no celular, e o servidor já normaliza a pontuação.
- **400 da API** (`POST /api/sessao`, campo `identificador` vazio): a mensagem é a mesma da tela,
  **"Informe seu CPF, sua matrícula ou seu e-mail."** A interface não lê esse texto (decide pelo
  `status` e pelo `type`); ele precisa ser igual para quem lê a resposta e para os testes.
- **Mensagem única (CA5):** o mesmo `erroTexto` para senha errada, conta inexistente, e-mail não
  cadastrado, conta sem primeiro acesso, conta bloqueada e limite por IP. A frase não diz qual dado
  errou nem se a conta existe; "que você digitou" vale para os três tipos de identificador. O
  `title` do 401/429 da API continua "Não foi possível entrar".
- **Por que "a senha e o CPF, a matrícula ou o e-mail", nessa ordem:** em "Confira o CPF, a matrícula
  ou o e-mail e a senha", o "ou … e" dá duas leituras. Com a senha primeiro, a frase tem uma só.

### Campo (tipo e teclado)

| Atributo | Valor | Motivo |
|---|---|---|
| `type` | `text` (não `email`) | o campo também recebe CPF e matrícula; `type="email"` rejeitaria e trocaria o teclado |
| `inputmode` | `text` (sem mudança) | o teclado de texto tem números e `@` à mão; o numérico atrapalharia o e-mail, e o de e-mail atrapalharia o CPF |
| `autocomplete` | `username` (sem mudança) | o gerenciador de senhas oferece o que a pessoa já salvou, seja CPF, matrícula ou e-mail |
| `autocapitalize` | `none` (sem mudança) | e-mail não começa com maiúscula |
| `autocorrect` | `off` (**novo**) | o corretor do iPhone troca partes do e-mail |
| `spellcheck` | `false` (sem mudança) | — |
| `maxlength` | `254` (**novo**) | o mesmo limite do contrato (`identificador`, maxLength 254); evita um erro que a pessoa não entenderia |

### Acessibilidade

- O rótulo visível e o nome acessível do campo passam a ser "CPF, matrícula ou e-mail". Os testes
  que procuram o campo pelo rótulo (`getByLabel('CPF ou matrícula')`, no E2E e nos testes da web)
  mudam junto.
- O erro de campo vazio continua ligado ao campo por `aria-describedby`; o aviso de credencial
  continua recebendo o foco.
- O rótulo novo tem 24 caracteres. Pela estimativa, cabe numa linha em 320 px (16 px, peso 600,
  em 288 px úteis). Ainda não foi renderizado; a revisão de interface da T3c confere.

---

## F-03 Primeiro acesso

**Objetivo do usuário:** criar a senha para ver os holerites pela primeira vez.
**Entrada:** "Criar meu acesso" em F-02, ou o link do e-mail. **Saída:** F-10 já com sessão.
**Rota:** `/primeiro-acesso` (o link do e-mail leva ao subdomínio gravado, CA1).

### F-03.1 Identificar

| Elemento | Texto |
|---|---|
| Sobretítulo | Holerites da {empresa} |
| H1 | Criar meu acesso |
| Texto | Informe seu CPF ou sua matrícula. Vamos enviar um código para o e-mail que o RH cadastrou. |
| Campo | **CPF ou matrícula** (`autocomplete="username"`, `autocapitalize="none"`) |
| Ação principal | **Continuar** (carregando: "Enviando código…") |
| Secundária | Já tenho acesso → F-02 |

Validação no envio: vazio → "Informe seu CPF ou sua matrícula." (mesmo texto de F-02).

### F-03.2 Digite o código

| Elemento | Texto |
|---|---|
| H1 | Digite o código |
| Aviso (informação, `role="status"`) | Se houver um acesso a criar com esses dados, enviamos um código de 6 dígitos para o e-mail cadastrado pelo RH. |
| Campo | **Código** (`inputmode="numeric"`, `autocomplete="one-time-code"`, `maxlength="6"`, `--fonte-mono`, aceita colar com espaços) |
| Ajuda abaixo do campo | O código vale por {validade}. Confira também a caixa de spam. |
| Ação principal | **Confirmar código** (carregando: "Confirmando…") |
| Secundárias | Enviar outro código (desabilitado por 60 s com o texto "Enviar outro código em {s} s"; ao reenviar, aviso de informação "Enviamos outro código.") · Usar outro CPF ou matrícula → F-03.1 |
| Rodapé do cartão | Não recebeu? O RH da sua empresa confere o e-mail cadastrado. |

Erros:
- Vazio ou menos de 6 dígitos: "Digite os 6 dígitos do código." (no campo).
- Código errado, vencido ou tentativas demais (mensagem única, aviso de erro com foco):
  **"Código inválido ou vencido."** / "Confira o e-mail mais recente ou peça outro código."

### F-03.3 Crie sua senha

| Elemento | Texto |
|---|---|
| H1 | Crie sua senha |
| Campo | **Senha** (`CampoSenha`, `autocomplete="new-password"`) |
| Regra, sempre visível abaixo do campo (antes do erro) | Use pelo menos {minimo} caracteres. |
| Ação principal | **Criar senha e entrar** (carregando: "Criando…") |

- Um só campo de senha com "Mostrar", sem "Confirmar senha": o botão de mostrar resolve o erro de
  digitação com um campo a menos.
- `{minimo}` vem de `SENHA_MINIMA` (hoje 8; o P.O. decide entre 8 e 15). Nunca escrever o número fixo.
- Erros: curta → "A senha precisa ter pelo menos {minimo} caracteres."; sessão do passo vencida
  (servidor recusa) → G-07 na variante de primeiro acesso.
- Sucesso: sessão criada, vai para F-10 com aviso de sucesso no topo do conteúdo:
  **"Acesso criado. Seus holerites ficam aqui."** (`role="status"`, some ao trocar de tela).

---

## F-04 Recuperar senha

**Rota:** `/recuperar-senha` ("Esqueci minha senha" em F-02, já existente na T6).

### F-04.1 Pedir o link

| Elemento | Texto |
|---|---|
| H1 | Recuperar senha |
| Texto | Informe seu CPF ou sua matrícula. Vamos enviar um link para criar uma nova senha no e-mail cadastrado pelo RH. |
| Campo | **CPF ou matrícula** |
| Ação principal | **Enviar link** (carregando: "Enviando…") |
| Secundária | Voltar para Entrar → F-02 |

### F-04.2 Confira seu e-mail

Mesma tela, conteúdo trocado; o foco vai para o H1.

| Elemento | Texto |
|---|---|
| Ícone | `mail` (Lucide), 48 px, decorativo |
| H1 | Confira seu e-mail |
| Texto | Se houver um acesso com esses dados, enviamos um link para o e-mail cadastrado pelo RH. O link vale 30 minutos e só pode ser usado uma vez. |
| Ação principal | **Voltar para Entrar** |
| Secundária | Não recebeu? Enviar de novo (desabilitado por 60 s: "Enviar de novo em {s} s") |

O mesmo texto aparece para conta existente, inexistente, sem e-mail e bloqueada (CA5).

---

## F-05 Crie uma nova senha

**Entrada:** link do e-mail (subdomínio gravado, uso único, 30 min, CA6).

1. **Ao abrir:** valida o link. Até 300 ms, nada; depois, "Conferindo o link…" (`role="status"`).
2. Link válido:

| Elemento | Texto |
|---|---|
| H1 | Crie uma nova senha |
| Campo | **Nova senha** (`CampoSenha`, `autocomplete="new-password"`), regra "Use pelo menos {minimo} caracteres." |
| Ação principal | **Salvar nova senha** (carregando: "Salvando…") |

3. Sucesso: vai para F-02 com aviso de sucesso **"Senha alterada. Entre com a nova senha."**
   Não entra direto: o login fica num só lugar e a pessoa confirma que sabe a senha nova.
4. Link inválido ao abrir ou ao salvar → G-07.

---

## G-07 Link não vale mais

Página de estado dentro do `Leiaute` (a empresa é conhecida), como G-03.

| Variante | H1 | Texto | Ação principal |
|---|---|---|---|
| Recuperação | Este link não vale mais | Links de recuperação valem 30 minutos e só podem ser usados uma vez. Peça um novo. | Pedir novo link → F-04.1 |
| Primeiro acesso | Este link não vale mais | O link pode ter vencido ou já ter sido usado. Peça um novo código. | Pedir novo código → F-03.1 |

Link de uma empresa aberto no endereço de outra cai aqui, com o mesmo texto (não revela nada).

---

## Bloqueio por tentativas (CA5)

**Não existe tela de bloqueio própria.** O contrato da T6 responde igual para senha errada, conta
inexistente, conta bloqueada e limite por IP (401 ou 429, `credenciais-invalidas`). F-02 já mostra o
texto da mensagem única, que a T3c atualiza para o login por e-mail (seção "F-02 Entrar: login por
e-mail"). A T16 não muda F-02.

O mesmo vale para F-03.2 (código) e F-04.1 (pedir link): excesso de tentativas recebe a mesma
resposta da tentativa comum. Ver D-T16-3.

---

## Páginas de empresa (CA16 e G-02) nas rotas novas

- **G-01 Empresa suspensa** e **G-02 Endereço não encontrado** já existem na T6 e valem, sem
  mudança, para `/primeiro-acesso`, `/recuperar-senha` e o link de F-05: a empresa é resolvida
  antes de qualquer tela. Textos exatos: "Acesso suspenso." / "Procure o RH da sua empresa."
  (sem logo, sem formulário, sem links).
- Se a empresa for suspensa no meio de um fluxo (resposta 403 `empresa-suspensa` em qualquer envio),
  a tela inteira troca para G-01.

---

## Estados comuns a F-03, F-04 e F-05

| Estado | O que aparece |
|---|---|
| Carregando o envio | botão principal com ícone girando e verbo no gerúndio; `aria-busy`; segundo toque ignorado; campos continuam editáveis |
| Sem conexão ao enviar | aviso de erro com foco: "Sem conexão com a internet. Confira sua conexão e tente de novo." O que foi digitado fica (inclusive a senha nova) |
| Sem conexão parado | faixa G-05 da T6 abaixo do cabeçalho |
| Erro inesperado | aviso de erro: "Algo deu errado do nosso lado. Tente de novo em alguns minutos." |
| Sucesso | aviso de sucesso na tela seguinte, como em cada tela acima |
| Vazio | não se aplica (formulários) |
| Sem permissão | com sessão ativa de funcionário, `/primeiro-acesso` e `/recuperar-senha` levam a F-10 (como `/entrar` na T6) |

### Novo: abrir o portal sem conexão (G-05 em tela inteira)

Hoje, se `/api/contexto` falha por falta de rede, a T6 mostra G-06 ("Algo deu errado do nosso
lado"), que culpa o servidor por um problema da conexão da pessoa. Especificação:

| Elemento | Texto |
|---|---|
| Ícone | `wifi-off` (Lucide), 48 px |
| H1 | Sem conexão com a internet |
| Texto | Confira sua conexão e tente de novo. |
| Ação principal | **Tentar de novo** (refaz a carga do contexto sem recarregar a página) |
| Título da janela | Sem conexão |

Página de estado sem cabeçalho de empresa (a empresa ainda não é conhecida). Ao voltar a rede, não
tenta sozinho: a pessoa toca em "Tentar de novo" (evita a tela trocar sem aviso). Ver D-T16-4 sobre
o PWA instalado aberto sem rede.

---

## Responsivo

| | 390 px | 768 px | 1440 px |
|---|---|---|---|
| Cartão | sem cartão: fundo da página, margem 16 px | cartão branco de até 440 px, centralizado, borda sutil, 32 px de respiro vertical | igual a 768; cabeçalho de 64 px; H1 de 28 px |
| Botões | largura total | largura total do cartão | largura total do cartão |
| Página de estado | centralizada, até 480 px, margem 24 px | igual | igual |
| Teclado aberto (celular) | o botão principal fica logo abaixo do último campo, sem nada fixo no rodapé; a página rola | — | — |

## Acessibilidade

- Ordem de foco: pular → logo → (Sair) → H1 → aviso → campos → ação principal → secundárias → rodapé.
- Troca de passo (F-03.1 → F-03.2 → F-03.3, F-04.1 → F-04.2): foco no H1 novo; o título da janela muda.
- Contador de reenvio: o texto do botão muda, mas **não** é região viva (não anuncia a cada segundo);
  ao liberar, nada é anunciado.
- Regra da senha ligada ao campo por `aria-describedby` junto com o erro, quando houver.
- Código: um só campo, rótulo visível, sem avanço automático de foco.
- Contrastes: só combinações do `DESIGN.md`.

## Suposições

- **S-1:** o canal do primeiro acesso é o e-mail cadastrado pelo RH, com código e link (CA1 fala em
  "link e código"; a decisão de produto P4 citada na #20 não está disponível).
- **S-2:** o código tem 6 dígitos; a validade aparece como `{validade}` até o Back-end definir.
- **S-3:** reenvio liberado depois de 60 s (proteção visível contra toque repetido; o limite real é
  do servidor, T13).
- **S-4:** depois de criar a senha no primeiro acesso, a pessoa já entra; depois de recuperar, volta
  para F-02.

## Dúvidas (levar ao P.O. e ao Tech Lead)

- **D-T16-1 (P.O., P4):** como a pessoa prova quem é no primeiro acesso? Se não for por e-mail
  (ex.: data de nascimento, código entregue pelo RH), F-03.1 e F-03.2 mudam. E quem não tem e-mail
  cadastrado (o e-mail do funcionário é opcional na T3c)?
- **D-T16-2 (resolvida em 30/11/2026, plano v1.1, item 3):** o login por e-mail entra. Os textos de
  F-02 estão na seção "F-02 Entrar: login por e-mail".
- **D-T16-7 (P.O., nova):** o primeiro acesso (F-03.1) e a recuperação de senha (F-04.1) também
  aceitam e-mail como identificador? Depende da T11 e da T14 procurarem a conta pelo e-mail. Se
  aceitarem, os rótulos e as mensagens de campo vazio dessas telas recebem os mesmos textos de F-02;
  até lá, ficam "CPF ou matrícula".
- **D-T16-3 (P.O. e Back-end, T13):** recuperar a senha desbloqueia a conta bloqueada? Se sim, o
  texto de F-02 já indica o caminho; se não, falta dizer quanto tempo dura o bloqueio.
- **D-T16-4 (Tech Lead):** a T6 não tem service worker. O PWA instalado aberto sem rede mostra a
  página de erro do navegador, não G-05. Uma página offline mínima pede service worker; é decisão
  técnica e de escopo.
- **D-T16-5 (P.O.):** tamanho mínimo da senha (8 ou 15), pendente desde a T2.
- **D-T16-6 (T12):** o texto dos e-mails (código e link) não está nesta especificação; é da T12.
  Ele precisa usar os mesmos termos ("código", "link", "30 minutos") e o nome da empresa como
  remetente.
