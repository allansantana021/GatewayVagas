import { createProxyMiddleware, fixRequestBody } from 'http-proxy-middleware';
import { resolverServico } from './rotas.js';

const silencioso = { info() {}, warn() {}, error() {} };

// Encaminha a requisição ao microsserviço dono do caminho (resolvido em rotas.js).
export function criarProxy(config) {
  const proxy = createProxyMiddleware({
    target: 'http://localhost', // o destino real é escolhido por requisição em "router"
    router: (req) => config.servicos[resolverServico(req.url.split('?')[0])],
    changeOrigin: true,
    xfwd: true, // acrescenta X-Forwarded-For/Host/Proto
    // Só proxyTimeout (espera pelo microsserviço). A opção "timeout" derrubaria a conexão do cliente.
    proxyTimeout: config.timeoutMs,
    logger: silencioso,
    on: {
      proxyReq: (proxyReq, req) => {
        proxyReq.setHeader('x-request-id', req.id);
        // O corpo já foi lido e reescrito (usuarioId do candidato): precisa ser enviado de novo
        if (req.corpoReescrito) fixRequestBody(proxyReq, req);
      },
      error: (erro, req, res) => {
        if (typeof res.writeHead !== 'function' || res.headersSent) return;
        const demorou = Date.now() - (req._inicio ?? Date.now()) >= config.timeoutMs - 50;
        const status = demorou || erro.code === 'ETIMEDOUT' ? 504 : 502;
        const nome = res.locals?.servico ?? 'destino';
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            statusCode: status,
            message:
              status === 504
                ? `O serviço "${nome}" demorou demais para responder`
                : `O serviço "${nome}" está indisponível no momento`,
          }),
        );
      },
    },
  });

  return (req, res, next) => {
    const nome = resolverServico(req.url.split('?')[0]);
    if (!nome) return next();

    res.locals.servico = nome;
    if (!config.servicos[nome]) {
      return res.status(503).json({
        statusCode: 503,
        message: `O serviço "${nome}" não está configurado no gateway`,
      });
    }
    req._inicio = Date.now();
    return proxy(req, res, next);
  };
}
