// Uso: node dist/banco/migrar.js <up|down|latest|reset|status>  (lê DATABASE_URL_DONO)
import { COMANDOS, type ComandoDeMigracao, migrar } from './migrador.js';

const comando = process.argv[2] as ComandoDeMigracao;
const url = process.env.DATABASE_URL_DONO;

if (!COMANDOS.includes(comando)) {
  console.error(`Comando inválido. Use: ${COMANDOS.join(' | ')}`);
  process.exit(2);
}
if (!url) {
  console.error('Variável de ambiente obrigatória ausente: DATABASE_URL_DONO');
  process.exit(2);
}

try {
  const resultado = await migrar(url, comando);
  if (resultado.comando === 'status') {
    if (resultado.migracoes.length === 0) console.log('Nenhuma migração encontrada.');
    for (const m of resultado.migracoes) {
      console.log(`${m.aplicadaEm ? 'aplicada ' : 'pendente '} ${m.nome}`);
    }
  } else if (resultado.aplicadas.length === 0) {
    console.log('Nada a fazer.');
  } else {
    for (const m of resultado.aplicadas) console.log(`${m.direcao === 'Up' ? '↑' : '↓'} ${m.nome}`);
  }
} catch (erro) {
  console.error(erro);
  process.exit(1);
}
