/**
 * Textos finais da especificação de design da fatia 1 (T2), copiados como estão.
 * Ficam juntos para a conferência com a especificação ser direta. `{...}` é valor dinâmico.
 */
export const TEXTOS = {
  geral: {
    pularParaConteudo: 'Pular para o conteúdo',
    carregando: 'Carregando…',
    ajuda: 'Precisa de ajuda? Procure o RH da sua empresa.',
    acessoDoRh: 'Acesso do RH',
    sair: 'Sair',
    mostrar: 'Mostrar',
    ocultar: 'Ocultar',
    tentarDeNovo: 'Tentar de novo',
  },
  entrar: {
    titulo: 'Entrar',
    holeritesDa: (empresa: string) => `Holerites da ${empresa}`,
    rotuloIdentificador: 'CPF, matrícula ou e-mail',
    rotuloSenha: 'Senha',
    esqueciSenha: 'Esqueci minha senha',
    botao: 'Entrar',
    botaoCarregando: 'Entrando…',
    primeiroAcesso: 'Primeiro acesso?',
    criarAcesso: 'Criar meu acesso',
    informeIdentificador: 'Informe seu CPF, sua matrícula ou seu e-mail.',
    informeSenha: 'Informe sua senha.',
    erroTitulo: 'Não foi possível entrar.',
    erroTexto:
      'Confira a senha e o CPF, a matrícula ou o e-mail que você digitou. Depois de várias tentativas erradas, o acesso fica bloqueado por um tempo. Se não lembra a senha, use "Esqueci minha senha".',
    desativadoTitulo: 'Seu acesso foi desativado.',
    desativadoTexto: 'Se precisar de um holerite, procure o RH da sua empresa.',
    sessaoEncerrada: 'Sua sessão terminou. Entre de novo para continuar.',
    saiu: 'Você saiu da sua conta.',
  },
  holerites: {
    titulo: 'Meus holerites',
    carregando: 'Carregando seus holerites…',
    vazioTitulo: 'Nenhum holerite disponível ainda',
    vazioTexto: 'Quando o RH publicar seu holerite, ele aparece aqui.',
    erroLista: 'Não foi possível carregar seus holerites. Confira sua conexão e tente de novo.',
    abrir: 'Abrir',
    abrindo: 'Abrindo…',
    baixar: 'Baixar',
    baixando: 'Baixando…',
    complementoAbrir: (competencia: string, tipo: string) => `holerite de ${competencia}, ${tipo} (abre em nova aba)`,
    complementoBaixar: (competencia: string, tipo: string) => `holerite de ${competencia}, ${tipo}`,
    erroAbrir: 'Não foi possível abrir este holerite. Tente de novo em instantes.',
  },
  /** G-01 */
  empresaSuspensa: { titulo: 'Acesso suspenso.', texto: 'Procure o RH da sua empresa.', tituloJanela: 'Acesso suspenso' },
  /** G-02 */
  enderecoNaoEncontrado: {
    titulo: 'Endereço não encontrado',
    texto: 'Confira se o endereço foi digitado corretamente. O endereço do portal é informado pelo RH da sua empresa.',
  },
  /** G-03 */
  naoEncontrado: {
    titulo: 'Página não encontrada',
    texto: 'O endereço pode estar incorreto, ou o conteúdo não está disponível.',
    irParaInicio: 'Ir para o início',
  },
  /** G-05 */
  semConexao: {
    texto: 'Sem conexão com a internet. Confira sua conexão e tente de novo.',
    restabelecida: 'Conexão restabelecida.',
  },
  /** G-06 */
  erroInesperado: {
    texto: 'Algo deu errado do nosso lado. Tente de novo em alguns minutos.',
    // Tela inteira: a especificação dá só "o mesmo texto". Suposição da T6: a frase vira H1 + texto,
    // como em G-01; a leitura em sequência é exatamente o texto especificado.
    tituloPagina: 'Algo deu errado do nosso lado.',
    textoPagina: 'Tente de novo em alguns minutos.',
    tituloJanela: 'Algo deu errado',
    recarregar: 'Recarregar a página',
  },
  tipos: {
    mensal: 'Mensal',
    adiantamento: 'Adiantamento',
    'decimo-terceiro-1': '13º salário – 1ª parcela',
    'decimo-terceiro-2': '13º salário – 2ª parcela',
  } as Record<string, string>,
} as const;

/** Título da janela: "{Nome da tela} – {Nome da empresa}" (design 6.0). */
export const tituloDaJanela = (tela: string, empresa: string) => `${tela} – ${empresa}`;
