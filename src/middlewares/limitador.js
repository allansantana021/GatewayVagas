// Limita tentativas de login/cadastro por IP (proteção simples contra força bruta).
export function limitarTentativas({ max, janelaMs }, caminhos = ['/auth/login', '/auth/cadastro']) {
  const registros = new Map(); // ip -> { contagem, reinicia }

  return (req, res, next) => {
    if (req.method !== 'POST' || !caminhos.includes(req.path)) return next();

    const agora = Date.now();
    if (registros.size > 5000) {
      for (const [ip, r] of registros) if (r.reinicia <= agora) registros.delete(ip);
    }

    let registro = registros.get(req.ip);
    if (!registro || registro.reinicia <= agora) {
      registro = { contagem: 0, reinicia: agora + janelaMs };
      registros.set(req.ip, registro);
    }
    registro.contagem += 1;

    if (registro.contagem > max) {
      res.setHeader('Retry-After', Math.ceil((registro.reinicia - agora) / 1000));
      return res.status(429).json({
        statusCode: 429,
        message: 'Muitas tentativas. Aguarde um pouco e tente de novo.',
      });
    }
    next();
  };
}
