import { randomUUID } from 'node:crypto';

// Dá um ID a cada requisição (X-Request-Id) para acompanhar o caminho nos logs de todos os serviços.
export function requisicaoId(req, res, next) {
  req.id = req.headers['x-request-id'] || randomUUID();
  res.setHeader('x-request-id', req.id);
  next();
}

export function registrarLogs(ativo) {
  return (req, res, next) => {
    if (!ativo) return next();
    const inicio = Date.now();
    res.on('finish', () => {
      const destino = res.locals.servico ? ` -> ${res.locals.servico}` : '';
      console.log(
        `${new Date().toISOString()} [${req.id}] ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - inicio}ms${destino}`,
      );
    });
    next();
  };
}
