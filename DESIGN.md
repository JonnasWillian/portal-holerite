# DESIGN.md: portal-holerite

Identidade de interface do portal do colaborador (holerite). Vale para o PWA do funcionário e
para as telas do RH. Toda tela nova segue este arquivo; mudança aqui passa pelo Design.

- **Origem:** variáveis de design da T2 (especificação aprovada pelo QA em 28/11/2026, mantida fora
  do repositório), já aplicadas pela T6 em `web/src/estilos/variaveis.css`. Este arquivo documenta
  essa identidade; não cria marca nova.
- **Fonte da verdade no código:** `web/src/estilos/variaveis.css`. Se o código e este arquivo
  divergirem, o Design decide qual vale e corrige o outro.
- **Versão:** 1.2, 30/11/2026. A 1 saiu na A6; a 1.1 registra as variáveis criadas pela T6 no ajuste
  921f174 e a 1.2, a `--largura-esqueleto-acoes` do 96ebaed, confirmadas na revisão de interface da #35.

---

## 1. Variáveis

Nomes pela função, não pelo valor. Contraste medido contra o fundo indicado (WCAG 2.2 AA).

### 1.1 Cor

| Variável | Valor | Uso | Contraste |
|---|---|---|---|
| `--cor-texto` | `#1A1D23` | texto principal | 16,9:1 no branco |
| `--cor-texto-secundario` | `#4A5160` | metadados, ajuda, rodapé | 8,0:1 no branco; 7,3:1 no fundo da página |
| `--cor-fundo` | `#FFFFFF` | cartões, campos, diálogos, cabeçalho | — |
| `--cor-fundo-pagina` | `#F4F5F7` | fundo da página | — |
| `--cor-borda-campo` | `#6B7280` | borda de campo e de controle | 4,8:1 no branco |
| `--cor-borda-sutil` | `#DDE1E6` | divisórias decorativas; nunca a única borda de um controle | decorativa |
| `--cor-fundo-desabilitado` | `#E5E7EB` | esqueleto de carregamento, controle desabilitado | — |
| `--cor-texto-desabilitado` | `#6B7280` | texto de controle desabilitado (evite desabilitar) | isento |
| `--cor-fundo-neutro` | `#EEF0F3` | etiqueta neutra | — |
| `--cor-texto-neutro` | `#374151` | texto da etiqueta neutra | 9,0:1 no fundo neutro |
| `--cor-acao-principal` | `#1D5BBF` | botão principal (fundo), botão secundário (borda e texto) | branco sobre ela: 6,4:1 |
| `--cor-acao-principal-sobre` | `#164A9C` | botão principal em sobre e pressionado | 8,4:1 |
| `--cor-acao-texto` | `#FFFFFF` | texto do botão principal | — |
| `--cor-link` | `#1D5BBF` | link e botão de texto | 6,4:1 no branco; 5,8:1 no fundo da página |
| `--cor-foco` | `#1D5BBF` | anel de foco | 6,4:1 no branco |
| `--cor-erro` / `--cor-fundo-erro` | `#B42318` / `#FEF3F2` | erro | 6,6:1 no branco; 6,0:1 no fundo de erro |
| `--cor-sucesso` / `--cor-fundo-sucesso` | `#067647` / `#ECFDF3` | sucesso | 5,7:1 no branco; 5,4:1 no fundo de sucesso |
| `--cor-alerta` / `--cor-fundo-alerta` | `#93370D` / `#FFFAEB` | alerta, sem conexão, pendência | 7,5:1 no branco; 7,2:1 no fundo de alerta |
| `--cor-info` / `--cor-fundo-info` | `#1D5BBF` / `#EFF4FF` | informação; fundo do botão secundário em sobre | 5,8:1 no fundo de informação |
| `--cor-perigo` | `#B42318` | botão de ação destrutiva | branco sobre ela: 6,6:1 |

**Novas nesta versão (para as telas do RH; entram em `variaveis.css` com a primeira tarefa que as usar):**

| Variável | Valor | Uso | Contraste |
|---|---|---|---|
| `--cor-perigo-sobre` | `#912018` | botão de perigo em sobre e pressionado | branco sobre ela: 8,7:1 |
| `--cor-fundo-linha-sobre` | `#F9FAFB` | linha de tabela em sobre (só reforço; a linha nunca depende disso) | — |

### 1.2 Tipografia

| Variável | Valor | Uso |
|---|---|---|
| `--fonte-base` | fonte do sistema (`-apple-system`, `Segoe UI`, `Roboto`…) | toda a interface. Sem download e sem licença a gerenciar |
| `--fonte-mono` | `ui-monospace`, `SFMono-Regular`… | só identificadores técnicos (nome de arquivo, código de verificação) |
| `--texto-pequeno` | 14 px / 20 px | metadados, ajuda, erro de campo |
| `--texto-base` | 16 px / 24 px | corpo e campos (16 px evita o zoom do Safari no iPhone) |
| `--texto-destaque` | 18 px / 28 px | título de cartão, título de estado vazio |
| `--titulo-secao` | 20 px / 28 px | H2 |
| `--titulo-pagina` | 24 px / 32 px | H1 até 1023 px |
| `--titulo-pagina-grande` | 28 px / 36 px | H1 a partir de 1024 px |
| `--titulo-numero` | 32 px / 40 px | números do resumo de carga (RH) |
| `--peso-normal` / `--peso-destaque` | 400 / 600 | dois pesos, nenhum outro |
| `--altura-linha-texto` / `--altura-linha-titulo` | 1,5 / 1,25 | — |
| `--altura-linha-destaque` | 28 px (1,75rem) | entrelinha fixa do `--texto-destaque` (título do cartão de holerite). Criada na T6 (921f174) |
| `--largura-leitura` | 640 px | conteúdo do funcionário e formulários |
| `--largura-rh` | 1200 px | conteúdo das telas do RH |

Números em tabela, contagem e resumo usam `font-variant-numeric: tabular-nums`.

### 1.3 Espaço (base 4 px)

`--espaco-1` 4 · `--espaco-2` 8 · `--espaco-3` 12 · `--espaco-4` 16 · `--espaco-6` 24 ·
`--espaco-8` 32 · `--espaco-12` 48.

Margem lateral da página: `--margem-pagina-pequena` 16 px (< 600 px), `--margem-pagina-media`
24 px (600 a 1023 px), `--margem-pagina-grande` 32 px (≥ 1024 px).

### 1.4 Tamanhos, formas, sombra e movimento

| Variável | Valor | Uso |
|---|---|---|
| `--altura-controle` | 48 px | botão e campo |
| `--alvo-minimo` | 48 px | botão de ícone, link de ação, item tocável. **Vale 48 px**, não 44 (resolve a divergência entre as seções 8 e 13 da T2) |
| `--altura-cabecalho` | 56 px; 64 px a partir de 1024 px | cabeçalho |
| `--logo-altura-max` / `--logo-largura-max` | 32 × 160 px; 40 × 200 px a partir de 1024 px | área do logo |

As três acima são redefinidas em `:root` dentro de `@media (min-width: 1024px)` no `variaveis.css`;
nenhum componente repete os valores de 1024 px.

| Variável | Valor | Uso |
|---|---|---|
| `--largura-botao-senha` | 88 px | botão "Mostrar"/"Ocultar" dentro do campo de senha; o recuo do texto do campo é `calc(var(--largura-botao-senha) + var(--espaco-2))` |
| `--altura-esqueleto-titulo` | 20 px (1,25rem) | barra de título do esqueleto de carregamento |
| `--altura-esqueleto-linha` | 14 px (0,875rem) | barra de texto do esqueleto de carregamento |
| `--largura-esqueleto-acoes` | 224 px (14rem) | bloco dos botões "Abrir" e "Baixar" no esqueleto, a partir de 600 px (88 + 8 + 127 px medidos com a fonte do sistema). Criada na T6 (96ebaed) |
| `--raio-controle` | 8 px | botão, campo, aviso |
| `--raio-cartao` | 12 px | cartão, diálogo |
| `--raio-etiqueta` | 999 px | etiqueta de situação |
| `--borda-controle` / `--borda-sutil` | 1 px | controle / divisória |
| `--sombra-dialogo` | `0 8px 24px rgba(16,24,40,.18)` | só diálogo. Cartão não tem sombra: tem borda sutil |
| `--foco` / `--foco-afastamento` | 2 px sólido `--cor-foco`, afastado 2 px | todo elemento interativo |
| `--duracao-rapida` | 150 ms; 0 com `prefers-reduced-motion` | troca de estado. Nada se move só para enfeitar |

**Larguras de bloco** (`--largura-formulario` e `--largura-estado` já estão na T6, 921f174; `--largura-dialogo` entra com o RH):

| Variável | Valor | Uso |
|---|---|---|
| `--largura-formulario` | 440 px (27,5rem) | cartão de formulário do funcionário a partir de 600 px (Entrar, Primeiro acesso, Recuperar senha) |
| `--largura-estado` | 480 px (30rem) | página de estado (suspensa, não encontrada, link vencido) |
| `--largura-dialogo` | 480 px (30rem) | diálogo de confirmação |

### 1.5 Pontos de quebra

Não dá para usar variável em `@media`; os valores são estes, e só estes:

| Faixa | Largura | Conferência obrigatória |
|---|---|---|
| pequena | < 600 px (referência 360 px; funciona em 320 px) | 390 px |
| média | 600 a 1023 px | 768 px |
| grande | ≥ 1024 px | 1440 px |

Exceção registrada: **tabelas do RH viram cartões abaixo de 768 px** (a tabela precisa de 768 px
para caber sem rolagem horizontal).

---

## 2. Princípios deste projeto

1. **O holerite em três toques.** O funcionário entra, vê o mais recente no topo e abre. Nada
   disputa com isso.
2. **A empresa é do endereço.** Cada tela mostra o logo (ou o nome) da empresa do subdomínio; a
   plataforma não tem marca própria na tela. Sem cores por cliente no piloto: a única
   personalização é o logo.
3. **Nunca revelar quem existe.** Erro de acesso tem mensagem única (CA5): a tela não diz se a conta
   existe, se está bloqueada ou se a senha errou. Primeiro acesso e recuperação seguem a mesma
   regra.
4. **Dado pessoal fora da vista.** CPF aparece mascarado nas telas do RH (`***.444.777-**`), nunca
   em nome de arquivo, título de janela ou endereço.
5. **Claro, sóbrio e de sistema.** Fundo claro, uma cor de ação, cores de estado com significado
   fixo. É um produto de RH usado por quem não é técnico: nada de fundo escuro, degradê ou enfeite.

---

## 3. Componentes

Todos já existem na T6 (`web/src/componentes/`, estilos em `web/src/estilos/base.css`), salvo os
marcados como **novo**. Componente novo nasce com todos os estados abaixo.

| Componente | Classe ou arquivo | Estados | Regras |
|---|---|---|---|
| Botão principal | `.botao.botao--principal` | normal, sobre, pressionado, foco, carregando (ícone girando + verbo no gerúndio, `aria-busy`, `aria-disabled`) | **um por tela**; 48 px; largura total em formulário do funcionário |
| Botão secundário | `.botao.botao--secundario` | idem | borda e texto em `--cor-acao-principal`; fundo `--cor-fundo-info` em sobre |
| Botão de perigo (**novo**) | `.botao.botao--perigo` | idem | fundo `--cor-perigo`, texto branco; só dentro de diálogo de confirmação |
| Botão de texto | `.botao-texto` | normal, sobre (sublinhado 2 px), foco | link de ação secundária; alvo de 48 px |
| Campo de texto | `CampoTexto` | normal, foco (borda 2 px de foco), erro (borda 2 px de erro + mensagem com ícone, `aria-invalid`, `aria-describedby`) | rótulo visível acima; nunca só placeholder |
| Campo de senha | `CampoSenha` | idem + "Mostrar"/"Ocultar" com `aria-pressed` | — |
| Campo de código (**novo**) | `CampoTexto` com `inputmode="numeric"`, `autocomplete="one-time-code"`, `--fonte-mono` | idem | um único campo de 6 dígitos, não 6 caixas |
| Campo de arquivo (**novo**) | `<input type="file">` estilizado como área de envio | vazio, arrastando sobre (só ≥ 1024 px), escolhido, enviando (barra de progresso), erro | o botão "Escolher arquivo" sempre existe; arrastar é atalho |
| Aviso | `Aviso` (`erro`, `sucesso`, `informacao`, `alerta`) | — | sempre ícone + texto; erro com `role="alert"` e foco após envio; demais com `role="status"` |
| Página de estado | `PaginaDeEstado` | — | ícone decorativo 48 px, H1, texto, no máximo uma ação |
| Cartão de holerite | `.cartao-holerite` | carregando (esqueleto), normal, abrindo, baixando, erro no cartão | — |
| Faixa de conexão | `FaixaDeConexao` | sem conexão (aviso de alerta), restabelecida (anúncio só para leitor de tela) | abaixo do cabeçalho, não fixa |
| Esqueleto | `.esqueleto` | — | só aparece depois de 300 ms; no formato do conteúdo; sem brilho animado |
| Estado vazio | `.vazio` | — | ícone, título, texto e, quando a pessoa pode agir, um botão |
| Etiqueta de situação (**novo**) | `.etiqueta` (`--neutra`, `--sucesso`, `--alerta`, `--erro`, `--info`) | — | pílula 24 px de altura, texto 14 px peso 600, **sempre com texto**; ícone opcional de 16 px |
| Tabela do RH (**novo**) | `.tabela` | carregando, vazia, erro, cheia | ≥ 768 px tabela; < 768 px lista de cartões com os mesmos dados; número à direita, texto à esquerda, ação no fim da linha; cabeçalho com `scope="col"` |
| Resumo numérico (**novo**) | `.resumo` | — | número em `--titulo-numero`, rótulo em `--texto-pequeno` abaixo; até 4 por linha |
| Diálogo de confirmação (**novo**) | `<dialog>` nativo com `showModal()` | aberto, confirmando (botão carregando), erro dentro do diálogo | foco no título ao abrir; Esc e "Cancelar" fecham; o botão repete o verbo |
| Navegação do RH (**novo**) | `.nav-rh` | item atual (`aria-current="page"`, sublinhado 3 px em `--cor-acao-principal`), sobre, foco | ≥ 1024 px links no cabeçalho; < 1024 px botão "Menu" que abre a lista abaixo do cabeçalho (`aria-expanded`) |

**Ícones:** só Lucide (licença ISC, aviso em `web/src/componentes/Icone.tsx`), traço 2, 20 px no
corpo, 16 px em erro de campo e etiqueta, 48 px em página de estado. Sempre decorativos
(`aria-hidden`), sempre com texto ao lado.

---

## 4. Estrutura das telas

- **Funcionário:** pular para o conteúdo → cabeçalho (logo à esquerda; "Sair" à direita com
  sessão) → faixa de conexão → conteúdo em coluna única de até 640 px → rodapé ("Precisa de ajuda?
  Procure o RH da sua empresa."). Formulários em cartão de até 440 px a partir de 600 px.
- **RH:** mesmo cabeçalho, com a navegação do RH e "Sair"; o interior do cabeçalho fica alinhado à
  coluna de 1200 px do conteúdo (no funcionário, o cabeçalho ocupa a largura toda, como na T6); conteúdo de até 1200 px; H1 + ação
  principal da tela na mesma linha a partir de 768 px (abaixo, a ação vai sob o H1, em largura
  total).
- **Página de estado** (sem empresa, empresa suspensa, erro geral, link vencido): sem cabeçalho de
  empresa quando a empresa não pode ser mostrada (G-01, G-02); centralizada, até 480 px.
- **Título da janela:** `{Nome da tela} – {Nome da empresa}`. Em página sem empresa, só o nome da
  tela.
- **Foco:** ao trocar de tela, o foco vai para o H1. Erro de envio recebe o foco.
- **Tema:** só claro. O tema do aparelho não troca as cores. `theme-color` branco.

---

## 5. Texto de interface

- Português do Brasil, frases curtas, voz ativa, você. Sem jargão do sistema ("tenant", "upload",
  "job", "status 422").
- Botão diz o que acontece: "Criar meu acesso", "Publicar 42 holerites", nunca "OK" ou "Enviar" solto.
- Mesmo termo para a mesma coisa: **holerite** (nunca "contracheque" ou "documento"), **carga**
  (o envio de holerites do RH), **pendência** (holerite que não achou o funcionário), **publicar**
  (tornar visível ao funcionário), **acesso** (conta do funcionário).
- Erro: o que houve e o que fazer, sem culpar. Ação destrutiva: diz o que muda e o botão repete o
  verbo.
- Formatos: data `30/11/2026`; data e hora `30/11/2026 às 14:05`; competência `Novembro de 2026`;
  CPF `000.000.000-00` (mascarado no RH: `***.000.000-**`); moeda `R$ 1.234,56`; números com ponto
  de milhar (`1.250`).
- Textos já aprovados (T2) estão em `web/src/textos.ts`. Texto novo entra lá, com o código da tela.
- Exemplos em documento e protótipo usam só dados fictícios (empresa "Empresa Exemplo", pessoas
  "Ana Exemplo", CPF de teste).

---

## 6. Acessibilidade (WCAG 2.2 AA)

- Contraste conferido nas tabelas acima; nenhuma combinação nova sem medir.
- Informação nunca só por cor: etiqueta com texto, aviso com ícone e texto, campo com mensagem.
- Alvo de 48 px; 8 px entre alvos vizinhos.
- Tudo por teclado, foco visível com `--foco`; ordem de foco igual à de leitura.
- Região viva: avisos de status com `role="status"`, erro com `role="alert"`; progresso de carga
  anunciado a cada etapa, não a cada porcentagem.
- Zoom de 200% e texto aumentado não podem cortar nem sobrepor conteúdo.
- Movimento só em `--duracao-rapida`, desligado com `prefers-reduced-motion`.

---

## 7. Conferência

Toda tela é conferida renderizada em **390, 768 e 1440 px**, rolando até o fim, com a ação
principal acionada e os estados percorridos, com capturas no relato. Especificações e protótipos
ficam em `docs/design/`.
