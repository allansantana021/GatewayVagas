import 'dotenv/config';
import { criarApp } from './app.js';
import { carregarConfig } from './config.js';

const config = carregarConfig();
const app = criarApp(config);

const servidor = app.listen(config.porta, () => {
  console.log(`API Gateway rodando na porta ${config.porta}${config.prefixo ? ` (prefixo ${config.prefixo})` : ''}`);
  for (const [nome, url] of Object.entries(config.servicos)) {
    console.log(`  ${nome.padEnd(13)} -> ${url ?? 'NÃO CONFIGURADO'}`);
  }
  if (!config.contas.adminSenha) console.warn('Aviso: ADMIN_SENHA não definida; sem conta da empresa (só se já existir no arquivo de contas).');
  if (!config.validarJwt) console.warn('Aviso: validação de JWT no gateway DESATIVADA.');
});

// Encerramento limpo (Docker/Jenkins mandam SIGTERM)
for (const sinal of ['SIGTERM', 'SIGINT']) {
  process.on(sinal, () => servidor.close(() => process.exit(0)));
}
