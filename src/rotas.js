// Tabela de roteamento: qual microsserviço atende cada caminho.

export const ROTAS = [
  // /auth NÃO passa por aqui: login, cadastro, refresh e logout são atendidos pelo gateway (src/contas.js).
  // Administradores: a senha é conferida no serviço de Vagas (tabela "usuario"). Candidatos: ficam no gateway.
  // GET /usuarios também é atendido pelo gateway (junta administradores e candidatos).
  {
    servico: 'vagas',
    prefixos: ['/vagas', '/usuarios', '/requisitos', '/habilidades', '/areas', '/niveis', '/status'],
  },
  // Candidaturas, etapas de avaliação, avaliações e atividades
  { servico: 'candidaturas', prefixos: ['/candidaturas', '/etapas-avaliacao', '/avaliacoes', '/atividades'] },
];

const casa = (caminho, prefixo) => caminho === prefixo || caminho.startsWith(prefixo + '/');

export function resolverServico(caminho) {
  const rota = ROTAS.find((r) => r.prefixos.some((p) => casa(caminho, p)));
  return rota?.servico ?? null;
}

// Rotas que NÃO exigem token (o resto exige JWT válido)
export const ROTAS_PUBLICAS = [
  { metodo: 'POST', caminho: '/auth/login' },
  { metodo: 'POST', caminho: '/auth/cadastro' },
  { metodo: 'POST', caminho: '/auth/refresh' },
  { metodo: 'POST', caminho: '/auth/logout' },
];
