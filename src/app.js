import cors from 'cors';
import express from 'express';
import { limitarTentativas } from './middlewares/limitador.js';
import { autenticar, limparCabecalhosInternos } from './middlewares/autenticacao.js';
import { autorizar } from './middlewares/autorizacao.js';
import { removerPrefixo } from './middlewares/prefixo.js';
import { registrarLogs, requisicaoId } from './middlewares/requisicao.js';
<<<<<<< HEAD
import { criarContas, criarRepositorio } from './contas.js';
=======
import { criarRepositorio } from './candidatos.js';
import { criarContas } from './contas.js';
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
import { criarProxy } from './proxy.js';
import { informacoes, saude, viva } from './saude.js';

// IMPORTANTE: o gateway não lê o corpo (body) das requisições; ele só repassa.
export function criarApp(config, { verificarServico, repositorio = criarRepositorio(config.contas) } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (config.confiarProxy) app.set('trust proxy', true);

  app.use(removerPrefixo(config.prefixo));
  app.use(limparCabecalhosInternos);
  app.use(cors({ origin: config.corsOrigens }));
  app.use(requisicaoId);
  app.use(registrarLogs(config.log));

  // Rotas do próprio gateway (sem token)
  app.get('/', informacoes);
  app.get('/live', viva);
  app.get('/health', saude(config, verificarServico));

  app.use(limitarTentativas(config.limiteLogin));
  if (config.validarJwt) {
    app.use(autenticar(config)); // 401: quem é você?
    app.use(autorizar(config)); // 403: o seu perfil pode fazer isto?
  }
<<<<<<< HEAD
  app.use(criarContas(config, repositorio)); // /auth/* e /usuarios
  app.use(criarProxy(config));
=======
  app.use(criarContas(config, repositorio)); // /auth/* e GET /usuarios
  app.use(criarProxy(config)); // o resto vai para o microsserviço certo
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)

  app.use((_req, res) =>
    res.status(404).json({ statusCode: 404, message: 'Rota não encontrada no gateway' }),
  );
  // eslint-disable-next-line no-unused-vars
  app.use((erro, _req, res, _next) => {
    if (erro.type === 'entity.parse.failed') {
      return res.status(400).json({ statusCode: 400, message: 'JSON inválido no corpo da requisição' });
    }
    if (erro.type === 'entity.too.large') {
      return res.status(413).json({ statusCode: 413, message: 'Corpo da requisição grande demais' });
    }
    console.error(erro);
    res.status(500).json({ statusCode: 500, message: 'Erro interno no gateway' });
  });
  return app;
<<<<<<< HEAD
}
=======
}
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
