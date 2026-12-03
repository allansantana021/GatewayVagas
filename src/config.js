// Lê as configurações do ambiente (.env). Nada de endereço ou segredo fica escrito no código.

const semBarraFinal = (texto) => (texto ? texto.trim().replace(/\/+$/, '') : undefined);

function normalizarPrefixo(prefixo) {
  const limpo = (prefixo ?? '').trim().replace(/\/+$/, '');
  if (!limpo) return '';
  return limpo.startsWith('/') ? limpo : `/${limpo}`;
}

export function carregarConfig(env = process.env) {
  const config = {
    porta: Number(env.PORT ?? 7531),
    // Prefixo público do gateway (ex.: /vagas/gateway). Se o servidor da escola repassar o
    // caminho com ou sem o prefixo, o gateway entende os dois casos.
    prefixo: normalizarPrefixo(env.GATEWAY_PREFIXO),
    // Endereços PRIVADOS dos microsserviços (login/cadastro são do próprio gateway)
    servicos: {
      vagas: semBarraFinal(env.VAGAS_URL),
      candidaturas: semBarraFinal(env.CANDIDATURAS_URL),
    },
<<<<<<< HEAD
    // Contas (login/cadastro) guardadas pelo próprio gateway
    contas: {
      arquivo: env.CONTAS_ARQUIVO ?? './dados/contas.json', // vazio = só em memória
      adminEmail: env.ADMIN_EMAIL,
      adminSenha: env.ADMIN_SENHA,
      adminNome: env.ADMIN_NOME ?? 'Empresa',
=======
    // Candidatos cadastrados pelo site (administradores ficam na tabela "usuario" do Vagas)
    contas: {
      arquivo: env.CONTAS_ARQUIVO ?? './dados/contas.json', // vazio = só em memória
      idInicial: Number(env.CANDIDATO_ID_INICIAL ?? 1000), // evita colidir com os ids dos administradores
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
      acessoSeg: Number(env.ACESSO_SEG ?? 3600),
      refreshSeg: Number(env.REFRESH_SEG ?? 7 * 24 * 3600),
    },
    jwtSecret: env.JWT_SECRET,
    validarJwt: (env.GATEWAY_VALIDAR_JWT ?? 'true') !== 'false',
    corsOrigens: (env.CORS_ORIGENS ?? 'http://localhost:5173')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    limiteLogin: {
      max: Number(env.LIMITE_LOGIN_MAX ?? 10),
      janelaMs: Number(env.LIMITE_LOGIN_JANELA_SEG ?? 60) * 1000,
    },
    timeoutMs: Number(env.TIMEOUT_MS ?? 15000),
    // Atrás do servidor da escola, o IP real do cliente vem em X-Forwarded-For
    confiarProxy: (env.TRUST_PROXY ?? 'true') !== 'false',
    log: (env.LOG ?? 'true') !== 'false',
  };

  if (config.validarJwt && !config.jwtSecret) {
    throw new Error(
      'JWT_SECRET não definido. Use o MESMO segredo dos microsserviços (ou GATEWAY_VALIDAR_JWT=false).',
    );
  }
  return config;
}
