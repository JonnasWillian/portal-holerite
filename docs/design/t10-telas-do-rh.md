# T10 (#18): telas do RH (cadastro, carga, pendências e publicação)

- **Autor:** Design | 30/11/2026 | versão 1 (A6 do plano de 2026-11-30)
- **Situação:** especificado com suposições. As dúvidas **D-T10-n** dependem do P.O. (escopo e regra)
  ou do Back-end (o que a T7, a T8 e a T9 vão devolver). Nada aqui amplia o escopo da issue.
- **Escopo da issue:** "Telas do RH para cadastro, carga, pendências e publicação, em 2 entregas de
  código". Proposta de divisão: **entrega 1** = estrutura do RH (R-00), Funcionários (R-05, R-06);
  **entrega 2** = Holerites (R-02, R-03, R-04).
- **Fora desta especificação:** usuários do RH (T21), registro de acessos (T17), segundo fator (T15),
  comandos do administrador (T20). A navegação reserva lugar para T21 e T17, sem desenhá-las.
- **Identidade:** `DESIGN.md` da raiz. Componentes novos: tabela, resumo numérico, etiqueta de
  situação, campo de arquivo, diálogo e navegação do RH (todos descritos no `DESIGN.md`, seção 3).
- **Protótipo:** `docs/design/prototipos/t10-carga-direcao-a.html` (recomendada) e
  `t10-carga-direcao-b.html`. São protótipos, não código de produção. Dados fictícios.

## 0. Mapa

```mermaid
flowchart LR
  R01[R-01 Entrar do RH] --> R02[R-02 Holerites: cargas]
  R02 -->|Enviar holerites| R03[R-03 Enviar holerites]
  R03 -->|arquivo enviado| R04[R-04 Carga]
  R02 -->|Ver carga| R04
  R04 -->|Publicar N holerites| R04p[R-04 Publicada]
  R00{{R-00 Navegação}} --- R02
  R00 --- R05[R-05 Funcionários]
  R05 -->|Enviar planilha| R06[R-06 Enviar planilha]
  R06 -->|resultado| R06r[R-06 Resultado]
  R04 -.->|pendência: funcionário não cadastrado| R05
```

Pergunta que cada tela responde:

| Tela | Pergunta | O que vem primeiro e maior |
|---|---|---|
| R-02 Holerites | Tem carga esperando por mim? | aviso de carga aguardando conferência; depois a lista |
| R-04 Carga | Posso publicar? O que fica de fora? | resumo: prontos, substituições, pendências, recusados; botão "Publicar N holerites" |
| R-05 Funcionários | Quem está cadastrado e quem já tem acesso? | busca e a lista |
| R-06 Planilha | A planilha entrou? O que preciso corrigir? | resumo: novos, atualizados, recusados |

---

## R-00 Estrutura do RH

- **Rota base:** `/rh` no subdomínio da empresa. Sem sessão de RH → R-01. Com sessão de funcionário
  em `/rh` → R-01 (a sessão de funcionário não serve para o RH). Com sessão de RH em `/` → `/rh`
  (resolve a sugestão do Tech Lead na revisão da #35).
- **Cabeçalho** (o da T6, mais a navegação): logo da empresa (link para `/rh`) · navegação ·
  "{Nome do RH}" em `--texto-pequeno` secundário (só ≥ 1024 px) · "Sair".
- **Navegação (`nav` com `aria-label="Área do RH"`):** **Holerites** (`/rh`) · **Funcionários**
  (`/rh/funcionarios`). Depois, na mesma ordem: Usuários do RH (T21), Registro de acessos (T17).
- **Conteúdo:** até `--largura-rh` (1200 px), margens da página. Linha de título: H1 à esquerda,
  ação principal da tela à direita (≥ 768 px); abaixo de 768 px, a ação vai sob o H1 em largura total.
- **Rodapé:** sem o texto de ajuda do funcionário; vazio no piloto.
- **Título da janela:** `{H1} – RH – {empresa}`.

| | 390 px | 768 px | 1440 px |
|---|---|---|---|
| Navegação | botão "Menu" (48 px, ícone `menu` + texto) à direita do logo, antes de "Sair"; abre a lista abaixo do cabeçalho, itens de 48 px, empurra o conteúdo (não sobrepõe) | igual a 390 | links no cabeçalho, ao lado do logo; item atual com sublinhado de 3 px em `--cor-acao-principal` e `aria-current="page"` |
| Nome do RH | não aparece | não aparece | aparece antes de "Sair" |

## R-01 Entrar (RH)

Rota `/rh/entrar`, já citada pela T6 ("Acesso do RH" no rodapé de F-02). Mesma estrutura de F-02.

| Elemento | Texto |
|---|---|
| Sobretítulo | Área do RH da {empresa} |
| H1 | Entrar |
| Campos | **E-mail** (`type="email"`, `autocomplete="username"`) · **Senha** (`CampoSenha`) |
| Ação principal | **Entrar** (carregando: "Entrando…") |
| Secundárias | Esqueci minha senha · Sou funcionário → F-02 |
| Erro (mensagem única, CA5) | **"Não foi possível entrar."** / "Confira o e-mail e a senha. Depois de várias tentativas erradas, o acesso fica bloqueado por um tempo." |

A etapa do código do segundo fator é da T15 e entra entre "Entrar" e R-02. Ver D-T10-1.

---

## R-02 Holerites (lista de cargas)

**Objetivo:** ver o que já foi enviado e o que espera conferência. **Ação principal:** Enviar holerites.

**Estrutura (de cima para baixo):**
1. H1 **Holerites** · botão principal **Enviar holerites** (ícone `upload`).
2. Se houver carga aguardando conferência: aviso de alerta **"1 carga aguarda sua conferência."**
   com o link "Conferir carga de {Novembro de 2026}" (para várias: "{n} cargas aguardam sua
   conferência." e o link vai para a mais antiga).
3. Tabela de cargas, da mais recente para a mais antiga, 20 por página.

| Coluna | Conteúdo | Alinhamento |
|---|---|---|
| Enviada em | 30/11/2026 às 14:05 | esquerda |
| Competência | Novembro de 2026 (várias: "Out. e nov. de 2026") | esquerda |
| Arquivo | `holerites-nov.zip` (`--fonte-mono`, corta com reticências, nome inteiro no `title`) | esquerda |
| Holerites | 42 | direita, tabular |
| Pendências | 3 (0 aparece como "—") | direita, tabular |
| Situação | etiqueta | esquerda |
| (ação) | link **Ver carga** com complemento oculto "de 30/11/2026 às 14:05" | direita |

**Etiquetas de situação:**

| Situação | Etiqueta | Cor |
|---|---|---|
| Processando | Processando | info |
| Aguardando conferência | Aguarda conferência | alerta |
| Publicada | Publicada | sucesso |
| Recusada | Recusada | erro |

**Estados:**

| Estado | O que aparece |
|---|---|
| Carregando | esqueleto de 5 linhas no formato da tabela (cartões abaixo de 768 px), depois de 300 ms; `role="status"` "Carregando cargas…" |
| Vazio | ícone `file-up`, **"Nenhuma carga enviada ainda"**, "Envie o arquivo ZIP com os holerites e o índice. O formato está em 'Formato da carga'.", botão **Enviar holerites** e link **Formato da carga** (documento da T23) |
| Erro | aviso de erro "Não foi possível carregar as cargas. Confira sua conexão e tente de novo." + botão secundário **Tentar de novo** |
| Sem conexão | faixa G-05 da T6 |
| Sem permissão | sessão vencida ou de outro perfil → R-01 com aviso "Sua sessão terminou. Entre de novo para continuar." |
| Cheio | paginação abaixo da tabela: "Mostrando 1–20 de 57" · **Anterior** · **Próxima** (botões secundários; desabilitados nas pontas com `aria-disabled`) |

**Responsivo:** < 768 px cada carga vira um cartão: linha 1 competência (`--texto-destaque`) +
etiqueta; linha 2 "Enviada em 30/11/2026 às 14:05"; linha 3 "42 holerites · 3 pendências"; o cartão
inteiro é o link "Ver carga" (alvo do tamanho do cartão). 1440 px: tabela com as 7 colunas.

---

## R-03 Enviar holerites

**Rota:** `/rh/cargas/nova`. **Objetivo:** mandar o ZIP do mês. **Ação principal:** Enviar arquivo.

| Elemento | Texto |
|---|---|
| H1 | Enviar holerites |
| Texto | Envie um arquivo ZIP com os PDFs dos holerites e o índice. Depois do envio, você confere tudo antes de publicar: nada fica visível para os funcionários sem a sua publicação. |
| Link | Formato da carga (documento da T23, abre na mesma aba) |
| Campo de arquivo | rótulo **Arquivo ZIP**; área tracejada com ícone `file-up`, "Arraste o arquivo para cá ou" + botão secundário **Escolher arquivo**; ajuda: "Somente .zip, até {limite}." (`accept=".zip,application/zip"`) |
| Arquivo escolhido | nome (`--fonte-mono`) · tamanho ("18,4 MB") · botão de texto **Trocar arquivo** |
| Ação principal | **Enviar arquivo** |
| Secundária | Cancelar → R-02 |

**Comportamento:**
1. Escolher o arquivo não envia; a pessoa confere o nome e toca em "Enviar arquivo".
2. Enviando: barra de progresso (`<progress>`, rótulo "Enviando holerites-nov.zip", texto "45%"
   ao lado), botão "Enviando…" com `aria-busy`, "Cancelar envio" como botão de texto. Leitor de tela:
   anuncia "Enviando arquivo" no início e "Arquivo enviado" no fim, não cada porcentagem.
3. Envio concluído: vai para R-04 da carga nova, no estado "Processando".

**Erros (junto ao campo, com ícone; o arquivo continua escolhido quando faz sentido):**

| Caso | Texto |
|---|---|
| Nenhum arquivo | Escolha o arquivo ZIP com os holerites. |
| Não é ZIP | Este arquivo não é um ZIP. Envie o arquivo .zip gerado pela folha de pagamento. |
| Maior que o limite | O arquivo tem {tamanho} e o limite é {limite}. Divida a carga em dois arquivos. |
| Sem conexão no envio | O envio parou por falta de conexão. Confira sua conexão e toque em "Enviar arquivo" de novo. |
| Erro inesperado | Algo deu errado do nosso lado. Tente de novo em alguns minutos. |

**Responsivo:** 390 px sem área de arrastar (só o botão "Escolher arquivo", largura total);
768 e 1440 px com a área de arrastar, coluna de até 640 px (formulário, não tabela).

---

## R-04 Carga (tela nova e importante: direções A e B)

**Rota:** `/rh/cargas/{id}`. **Objetivo:** conferir o resultado do processamento e publicar.
**Ação principal:** **Publicar {n} holerites** (n = prontos + substituições).

### Direção A, recomendada: página única da carga

Uma página por carga, que muda de estado (Processando → Aguarda conferência → Publicada). Topo com o
resumo numérico; abaixo, uma seção por grupo, do que exige atenção para o que está certo.

```
H1  Carga de Novembro de 2026                         [ Publicar 39 holerites ]
    Enviada em 30/11/2026 às 14:05 por Carla Exemplo · holerites-nov.zip
    Etiqueta: Aguarda conferência
┌─────────────┬──────────────┬─────────────┬────────────┐
│ 37          │ 2            │ 3           │ 1          │
│ prontos     │ substituem   │ pendências  │ recusado   │
│             │ uma versão   │             │            │
└─────────────┴──────────────┴─────────────┴────────────┘
Aviso (alerta): 3 pendências e 1 recusado não serão publicados. Você pode publicar os
                outros 39 agora e enviar os que faltam numa nova carga.
H2 Pendências (3)        tabela: linha · matrícula · CPF · motivo · como resolver
H2 Recusados (1)         tabela: linha ou arquivo · motivo
H2 Substituições (2)     tabela: funcionário · competência · tipo · "versão 2 substitui a 1"
H2 Prontos (37)          primeiros 10 + botão "Ver todos os 37"
```

**Por que A:** a carga é processada em segundo plano (T8), então o RH pode sair e voltar; uma página
com endereço próprio continua válida depois e serve de registro do que foi publicado. O resumo
numérico responde "posso publicar?" em um olhar, e a ordem das seções põe o que precisa de ação
primeiro (lei 9, o essencial no começo). É a mais simples: uma tela, uma ação.

### Direção B: assistente em 3 passos

Indicador de progresso "1 Enviar · 2 Conferir · 3 Publicar" no topo; cada grupo em uma aba
(Pendências | Recusados | Substituições | Prontos); o passo 3 é uma tela de revisão final com o
botão "Publicar".

**Por que não B:** o passo a passo quebra quando o processamento demora e a pessoa sai (volta para
qual passo?); abas escondem a pendência atrás de um clique (lei 19 usada ao contrário); e acrescenta
uma tela (revisão) que o diálogo de confirmação já cobre. B serve se o P.O. quiser obrigar a pessoa
a abrir cada grupo antes de publicar.

### Especificação (direção A)

**Cabeçalho da carga:** H1 "Carga de {competência}" (várias: "Carga de outubro e novembro de
2026"); linha de metadados em `--texto-pequeno` secundário: "Enviada em {data} às {hora} por {nome do RH}"
· `{arquivo}` (`--fonte-mono`; abaixo de 768 px o arquivo vai para a linha de baixo, sem o "·"); etiqueta de
situação.

**Resumo numérico** (`.resumo`, 4 blocos em cartão branco com borda sutil, números em
`--titulo-numero` tabular). Cada bloco é link para a sua seção (`#pendencias`…). Bloco com zero
mostra "0" em `--cor-texto-secundario` e não é link. Pendências e recusados com valor > 0 levam o
ícone `triangle-alert` ou `circle-alert` ao lado do número (não só a cor).

**Seções:**

| Seção | Colunas (≥ 768 px) | Texto vazio (a seção some quando é 0, exceto Prontos) |
|---|---|---|
| Pendências (`id="pendencias"`) | Linha do índice · Matrícula · CPF (`***.444.777-**`, sem quebra de linha) · Motivo · Como resolver | — |
| Recusados | Linha ou arquivo · Motivo (CA19, texto vindo da T8) | — |
| Substituições | Funcionário (nome) · Competência · Tipo · Versão ("Versão 2 substitui a 1") | — |
| Prontos | Funcionário · Matrícula · Competência · Tipo | "Nenhum holerite pronto para publicar." |

Motivos e "como resolver" das pendências (texto final; o motivo exato vem da T8):

| Motivo | Como resolver |
|---|---|
| Funcionário não encontrado nesta empresa | Cadastre o funcionário em Funcionários e envie estes holerites numa nova carga. |
| Matrícula e CPF não batem | Confira a matrícula e o CPF no índice e envie de novo. |
| PDF citado no índice não está no ZIP | Inclua o arquivo no ZIP e envie de novo. |

"Funcionários" na coluna é link para R-05.

**Prontos:** mostra os 10 primeiros e o botão secundário **Ver todos os {n}** (expande na própria
página; sem rolagem dentro de caixa).

**Publicar:**
1. Botão principal **Publicar {n} holerites** (topo, na linha do H1; abaixo de 768 px, sob o resumo,
   largura total). Com n = 0: o botão não aparece e o aviso diz "Nenhum holerite pronto para
   publicar. Corrija as pendências e envie uma nova carga."
2. Abre o diálogo de confirmação:

| Elemento | Texto |
|---|---|
| Título | Publicar {n} holerites? |
| Texto | Os funcionários passam a ver estes holerites no portal. |
| Linha condicional (substituições > 0) | {s} substituem versões anteriores: o funcionário passa a ver a versão nova. |
| Linha condicional (pendências + recusados > 0) | {p} pendências e {r} recusado não serão publicados. |
| Botões | **Publicar {n} holerites** (principal) · **Cancelar** (secundário) |

3. Publicando: botão "Publicando…" com `aria-busy`; Esc e Cancelar ficam inativos até a resposta.
4. Sucesso: fecha o diálogo, a etiqueta vira "Publicada", o botão some e aparece no topo o aviso de
   sucesso **"{n} holerites publicados em 30/11/2026 às 14:05."** (foco nele). As seções continuam,
   só leitura.
5. Erro: o diálogo fica aberto com aviso de erro dentro: "Não foi possível publicar. Nada foi
   publicado. Tente de novo." (Se a T9 não garantir publicação tudo-ou-nada, ver D-T10-6.)

**Estados da página:**

| Estado | O que aparece |
|---|---|
| Carregando | esqueleto do resumo (4 blocos) e de 5 linhas; "Carregando carga…" |
| Processando | etiqueta "Processando"; no lugar do resumo, aviso de informação com ícone girando: **"Estamos lendo o arquivo. Isso leva alguns minutos."** e "Você pode sair desta tela; a carga continua e aparece em Holerites." A página consulta a situação a cada 5 s e troca sozinha, anunciando "Carga pronta para conferência." |
| Recusada (arquivo inteiro, CA19) | etiqueta "Recusada"; aviso de erro **"Este arquivo não pôde ser lido."** + motivo vindo da T8 + "Corrija o arquivo e envie de novo."; botão principal **Enviar outro arquivo** → R-03 |
| Aguarda conferência | especificação acima |
| Publicada | aviso de sucesso com data e responsável; sem botão de publicar |
| Erro ao carregar | aviso de erro "Não foi possível carregar esta carga. Confira sua conexão e tente de novo." + **Tentar de novo** |
| Não encontrada / de outra empresa | G-03 da T6 ("Página não encontrada"), com "Ir para o início" → `/rh` |
| Sem conexão | faixa G-05; o botão Publicar continua, e o envio sem rede mostra o erro de conexão no diálogo |

**Responsivo (direção A):**

| | 390 px | 768 px | 1440 px |
|---|---|---|---|
| Resumo | grade 2 × 2 | 4 em linha | 4 em linha |
| Botão Publicar | sob o resumo, largura total | na linha do H1, à direita | na linha do H1, à direita |
| Tabelas | cartões: linha 1 o dado principal (matrícula ou nome), linha 2 o motivo, linha 3 "Como resolver" | tabela | tabela |
| Diálogo | largura da tela menos 16 px de cada lado, botões empilhados (principal em cima) | até 480 px, botões lado a lado à direita | igual a 768 |

---

## R-05 Funcionários

**Rota:** `/rh/funcionarios`. **Objetivo:** ver quem está cadastrado e quem já criou o acesso.
**Ação principal:** **Enviar planilha** (cadastro em lote, T7).

**Estrutura:**
1. H1 **Funcionários** · contagem "1.250 funcionários" em `--texto-pequeno` · botão principal
   **Enviar planilha** (ícone `upload`).
2. Busca: campo **Buscar funcionário** (`type="search"`), ajuda "Nome, matrícula ou CPF". Filtra ao
   digitar, 300 ms depois da última tecla; resultado anunciado em região viva: "{n} funcionários
   encontrados".
3. Filtro de acesso (opcional, ver D-T10-4): seleção **Acesso** com "Todos", "Com acesso",
   "Sem primeiro acesso", "Desativados".
4. Tabela, 50 por página, ordem alfabética por nome.

| Coluna | Conteúdo | Alinhamento |
|---|---|---|
| Nome | Ana Exemplo | esquerda |
| Matrícula | 1001 | direita, tabular |
| CPF | `***.444.777-**` | esquerda, tabular |
| Acesso | etiqueta: **Com acesso** (sucesso) · **Sem primeiro acesso** (neutra) · **Desativado** (erro) | esquerda |
| Holerites | 12 | direita, tabular |

Sem ação por linha nesta entrega (desativar e detalhe do funcionário não estão no escopo da #18; ver D-T10-3).

**Estados:**

| Estado | O que aparece |
|---|---|
| Carregando | esqueleto de 8 linhas |
| Vazio | ícone `users`, **"Nenhum funcionário cadastrado"**, "Envie a planilha de funcionários (CSV) para cadastrar todos de uma vez.", botão **Enviar planilha** e link **Baixar modelo da planilha** (modelo fictício da T23) |
| Busca sem resultado | "Nenhum funcionário encontrado para “{busca}”." + botão de texto **Limpar busca** |
| Erro | "Não foi possível carregar os funcionários. Confira sua conexão e tente de novo." + **Tentar de novo** |
| Sem conexão | faixa G-05 |
| Cheio | paginação "Mostrando 1–50 de 1.250" · Anterior · Próxima |

**Responsivo:** < 768 px cada funcionário vira um cartão: nome (`--texto-destaque`) + etiqueta;
"Matrícula 1001 · CPF ***.444.777-**"; "12 holerites". Busca e filtro em largura total, empilhados.
≥ 768 px: busca (até 400 px) e filtro lado a lado acima da tabela.

---

## R-06 Enviar planilha de funcionários

**Rota:** `/rh/funcionarios/planilha`. Mesmo padrão de R-03, com:

| Elemento | Texto |
|---|---|
| H1 | Enviar planilha de funcionários |
| Texto | Envie a planilha em CSV (UTF-8) com uma linha por funcionário. Quem já está cadastrado é atualizado pela matrícula; quem é novo é cadastrado. |
| Links | Baixar modelo da planilha · Formato da planilha (documentos da T23) |
| Campo | **Arquivo CSV**, ajuda "Somente .csv, até {limite}." |
| Ação principal | **Enviar planilha** |
| Não é CSV | Este arquivo não é um CSV. Salve a planilha como "CSV UTF-8" e envie de novo. |

**Resultado** (mesma página, depois do processamento; "Processando" igual a R-04):
- H1 vira **Resultado da planilha**; metadados "{arquivo} · enviada em {data} às {hora}".
- Resumo numérico: **Novos** · **Atualizados** · **Sem mudança** · **Recusados**.
- Recusados > 0: aviso de alerta "{r} linhas não foram aplicadas. Corrija e envie só essas linhas
  de novo." + tabela **Linha · Coluna · Motivo** (ex.: "Linha 14 · cpf · CPF inválido.";
  "Linha 22 · matricula · Matrícula repetida na planilha.").
- Recusados = 0: aviso de sucesso "Planilha aplicada. {novos} novos e {atualizados} atualizados."
- Ação principal: **Ver funcionários** → R-05. Secundária: Enviar outra planilha.
- Planilha inteira recusada (cabeçalho errado, codificação): aviso de erro com o motivo e
  **Enviar outra planilha**.

---

## Acessibilidade (todas as telas do RH)

- Tabela com `<caption>` oculto ("Cargas enviadas", "Pendências da carga"…), `<th scope="col">`;
  número com `tabular-nums`; a versão em cartões usa `<ul>` com o mesmo conteúdo e rótulos visíveis.
- Etiqueta sempre com texto; ícone de alerta junto aos números de pendência e recusado.
- Diálogo nativo (`<dialog>` + `showModal()`): foco no título ao abrir, Tab preso dentro, Esc fecha,
  foco volta ao botão "Publicar" ao fechar.
- Ordem de foco de R-04: H1 → Publicar → resumo (links) → seções na ordem visual.
- Processamento: só dois anúncios (início e fim), nunca a cada consulta.
- Menu do celular: botão com `aria-expanded` e `aria-controls`; Esc fecha e devolve o foco ao botão.

## Suposições

- **S-1:** a competência e o tipo de cada holerite vêm do índice dentro do ZIP (T23); por isso R-03
  não pede competência.
- **S-2:** a publicação é parcial: publica prontos e substituições; pendências e recusados ficam de
  fora e voltam numa nova carga (a issue #17 fala em "publicação após conferência de prontos,
  substituições e pendentes").
- **S-3:** a planilha é aplicada direto, com resultado depois (sem tela de prévia).
- **S-4:** o CPF aparece mascarado nas telas do RH (princípio 4 do `DESIGN.md`); o RH identifica a
  pessoa pelo nome e pela matrícula.
- **S-5:** o nome de quem enviou e de quem publicou aparece na carga (vem da auditoria da T5).

## Dúvidas (levar ao P.O. e ao Back-end)

- **D-T10-1 (Tech Lead):** quem implementa R-01 (entrar do RH): a T10, a T15 (que acrescenta o código)
  ou outra tarefa? A T6 já aponta para `/rh/entrar`.
- **D-T10-2 (P.O.):** como se resolve uma pendência: nova carga só com os que faltaram (como está
  aqui) ou um botão "Reprocessar pendências" depois de cadastrar o funcionário?
- **D-T10-3 (P.O.):** desativar funcionário (o estado "Desativado" existe na T3) e ver o detalhe de
  um funcionário entram na T10? Hoje a lista não tem ação por linha.
- **D-T10-4 (P.O.):** o filtro "Acesso" (quem não fez o primeiro acesso) entra? É útil para o RH
  cobrar o primeiro acesso, mas não está escrito na issue.
- **D-T10-5 (P.O.):** a publicação pode ser desfeita? Se puder, falta a ação "Despublicar" e a
  confirmação dela; se não, o texto do diálogo deve dizer "Não dá para desfazer."
- **D-T10-6 (Back-end, T9):** a publicação é tudo ou nada? O texto de erro "Nada foi publicado"
  depende disso.
- **D-T10-7 (P.O.):** uma carga recusada ou com pendências pode ser descartada pelo RH? Hoje ela fica
  na lista com a sua situação.
- **D-T10-8 (P.O., T12):** o funcionário recebe e-mail quando o holerite é publicado? Se sim, o
  diálogo de publicação deve dizer isso.
- **D-T10-9 (Back-end, T8):** limites do ZIP e do CSV (`{limite}`), lista final de motivos de recusa
  (CA19) e se a resposta traz linha e coluna do erro.
- **D-T10-10 (P.O.):** a planilha pode remover ou desativar quem não está nela? Assumi que não (S-3).
