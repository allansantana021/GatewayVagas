import { ROTAS } from './rotas.js';

export async function verificarServico(url, timeoutMs = 3000) {
  if (!url) return { status: 'nao-configurado' };
  const controle = new AbortController();
  const espera = setTimeout(() => controle.abort(), timeoutMs);
  try {
    const resposta = await fetch(new URL('/health', url), { signal: controle.signal });
    // Qualquer resposta abaixo de 500 (até 401/404) prova que o serviço está de pé
    return resposta.status < 500
      ? { status: 'ok', http: resposta.status }
      : { status: 'erro', http: resposta.status };
  } catch {
    return { status: 'indisponivel' };
  } finally {
    clearTimeout(espera);
  }
}

// GET /health: estado do gateway e de cada microsserviço
export function saude(config, verificar = verificarServico) {
  return async (_req, res) => {
    const nomes = Object.keys(config.servicos);
    const resultados = await Promise.all(
      nomes.map(async (nome) => [nome, await verificar(config.servicos[nome])]),
    );
    const servicos = Object.fromEntries(resultados);
    const ok = Object.values(servicos).every((s) => s.status === 'ok' || s.status === 'nao-configurado');
    res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'degradado', gateway: 'ok', servicos });
  };
}

export const informacoes = (_req, res) =>
  res.json({
    servico: 'api-gateway',
    rotas: ROTAS.map((r) => ({ servico: r.servico, prefixos: r.prefixos })),
    saude: '/health',
  });

export const viva = (_req, res) => res.json({ status: 'ok' });
