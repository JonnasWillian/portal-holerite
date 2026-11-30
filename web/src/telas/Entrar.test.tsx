import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aplicacaoFalsa, problema, renderizarCom, simularApi } from '../teste-apoio';
import { Entrar } from './Entrar';

const P = 'urn:portal-holerite:problema:';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function preencher(identificador: string, senha: string) {
  fireEvent.change(screen.getByLabelText('CPF, matrícula ou e-mail'), { target: { value: identificador } });
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: senha } });
}

const enviar = () => fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

describe('F-02 Entrar', () => {
  it('mostra a estrutura e os textos da especificação', () => {
    renderizarCom(aplicacaoFalsa(), <Entrar aviso={null} />);
    expect(screen.getByText('Holerites da Horizon')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeTruthy();
    const campo = screen.getByLabelText('CPF, matrícula ou e-mail');
    // Campo de F-02 com e-mail (T3c): texto, sem corretor e com o limite do contrato.
    expect((campo as HTMLInputElement).type).toBe('text');
    expect(campo.getAttribute('autocomplete')).toBe('username');
    expect(campo.getAttribute('inputmode')).toBe('text');
    expect(campo.getAttribute('autocapitalize')).toBe('none');
    expect(campo.getAttribute('autocorrect')).toBe('off');
    expect(campo.getAttribute('spellcheck')).toBe('false');
    expect(campo.getAttribute('maxlength')).toBe('254');
    expect(screen.getByLabelText('Senha').getAttribute('autocomplete')).toBe('current-password');
    expect(screen.getByRole('link', { name: 'Esqueci minha senha' })).toBeTruthy();
    expect(screen.getByText('Primeiro acesso?')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Criar meu acesso' })).toBeTruthy();
    expect(screen.getByText('Precisa de ajuda? Procure o RH da sua empresa.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Acesso do RH' })).toBeTruthy();
    expect(document.title).toBe('Entrar – Horizon');
  });

  it('valida no envio os campos vazios, sem chamar a API, e foca o primeiro', () => {
    const fetchFalso = simularApi({});
    renderizarCom(aplicacaoFalsa(), <Entrar aviso={null} />);
    enviar();
    const campo = screen.getByLabelText('CPF, matrícula ou e-mail');
    expect(campo.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(campo.getAttribute('aria-describedby')!)?.textContent).toBe('Informe seu CPF, sua matrícula ou seu e-mail.');
    expect(screen.getByText('Informe sua senha.')).toBeTruthy();
    expect(document.activeElement).toBe(campo);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it('mensagem única de credencial (CA5): mantém o identificador, limpa a senha e foca o aviso', async () => {
    simularApi({ 'POST /api/sessao': problema(401, `${P}credenciais-invalidas`) });
    renderizarCom(aplicacaoFalsa(), <Entrar aviso={null} />);
    preencher('111.444.777-35', 'errada');
    enviar();
    const aviso = await screen.findByRole('alert');
    expect(aviso.textContent).toContain('Não foi possível entrar.');
    expect(aviso.textContent).toContain('Confira a senha e o CPF, a matrícula ou o e-mail que você digitou.');
    // O aviso recebe o foco num useEffect, que pode rodar depois de o aviso aparecer.
    await waitFor(() => expect(document.activeElement).toBe(aviso));
    expect((screen.getByLabelText('CPF, matrícula ou e-mail') as HTMLInputElement).value).toBe('111.444.777-35');
    expect((screen.getByLabelText('Senha') as HTMLInputElement).value).toBe('');
  });

  it('conta desativada com senha correta (CA8)', async () => {
    simularApi({ 'POST /api/sessao': problema(403, `${P}acesso-desativado`) });
    renderizarCom(aplicacaoFalsa(), <Entrar aviso={null} />);
    preencher('2002', 'x');
    enviar();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Seu acesso foi desativado.Se precisar de um holerite, procure o RH da sua empresa.',
    );
  });

  it('sem conexão mostra o texto de G-05; erro do servidor, o de G-06', async () => {
    simularApi({ 'POST /api/sessao': 'falha-de-rede' });
    renderizarCom(aplicacaoFalsa(), <Entrar aviso={null} />);
    preencher('1001', 'x');
    enviar();
    expect((await screen.findByRole('alert')).textContent).toBe('Sem conexão com a internet. Confira sua conexão e tente de novo.');
    cleanup();
    simularApi({ 'POST /api/sessao': problema(500) });
    renderizarCom(aplicacaoFalsa(), <Entrar aviso={null} />);
    preencher('1001', 'x');
    enviar();
    expect((await screen.findByRole('alert')).textContent).toBe('Algo deu errado do nosso lado. Tente de novo em alguns minutos.');
  });

  it('empresa suspensa durante o login vai para G-01', async () => {
    simularApi({ 'POST /api/sessao': problema(403, `${P}empresa-suspensa`) });
    const aplicacao = aplicacaoFalsa();
    renderizarCom(aplicacao, <Entrar aviso={null} />);
    preencher('1001', 'x');
    enviar();
    await waitFor(() => expect(aplicacao.aoFalhaGeral).toHaveBeenCalledWith('empresa-suspensa'));
  });

  it('mostra "Entrando…" e não envia duas vezes; no sucesso, entra', async () => {
    let responder: (r: Response) => void = () => {};
    const fetchFalso = vi.fn(() => new Promise<Response>((r) => (responder = r)));
    vi.stubGlobal('fetch', fetchFalso);
    const aplicacao = aplicacaoFalsa();
    renderizarCom(aplicacao, <Entrar aviso={null} />);
    preencher(' 1001 ', 'senha');
    enviar();
    const botao = screen.getByRole('button', { name: 'Entrando…' });
    expect(botao.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(botao);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    responder(new Response(JSON.stringify({ perfil: 'funcionario' }), { status: 200 }));
    await waitFor(() => expect(aplicacao.aoEntrar).toHaveBeenCalled());
  });

  it.each([
    ['sessao-encerrada' as const, 'Sua sessão terminou. Entre de novo para continuar.'],
    ['saiu' as const, 'Você saiu da sua conta.'],
  ])('aviso de entrada %s', (aviso, texto) => {
    renderizarCom(aplicacaoFalsa(), <Entrar aviso={aviso} />);
    expect(screen.getByText(texto).closest('[role="status"]')).toBeTruthy();
  });

  it('botão Mostrar/Ocultar alterna o tipo do campo e aria-pressed', () => {
    renderizarCom(aplicacaoFalsa(), <Entrar aviso={null} />);
    const botao = screen.getByRole('button', { name: 'Mostrar' });
    expect(botao.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(botao);
    expect(screen.getByLabelText('Senha').getAttribute('type')).toBe('text');
    expect(screen.getByRole('button', { name: 'Ocultar' }).getAttribute('aria-pressed')).toBe('true');
  });
});
