// Tabela de roteamento: qual microsserviço atende cada caminho.

export const ROTAS = [
  // /auth e /usuarios NÃO passam por aqui: login e cadastro são atendidos pelo próprio gateway (src/contas.js)
  // Vagas (backend de vagas)
  { servico: 'vagas', prefixos: ['/vagas', '/requisitos', '/habilidades', '/areas', '/niveis', '/status'] },
  // Candidaturas, etapas de avaliação, avaliações e atividades (serviço do Felipe)
  { servico: 'candidaturas', prefixos: ['/candidaturas', '/etapas-avaliacao', '/avaliacoes', '/atividades'] },
];

const casa = (caminho, prefixo) => caminho === prefixo || caminho.startsWith(`${prefixo}/`);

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
