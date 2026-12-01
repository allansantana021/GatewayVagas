import express from 'express';
import { resolverServico } from '../rotas.js';

const negar = (res) =>
  res.status(403).json({ statusCode: 403, message: 'Seu perfil não tem permissão para acessar este recurso' });

const TODOS = ['aluno', 'empresa', 'admin'];
const EMPRESA = ['empresa', 'admin'];

/**
 * Permissões das rotas do serviço de candidaturas.
 * Esse serviço só confere se o token é válido (não olha o perfil), então o gateway é quem
 * impede, por exemplo, que um candidato aprove a própria candidatura.
 *
 * `aluno` diz o que fazer quando quem chama é candidato:
 *   consulta -> força ?usuarioId=<id do token>    corpo -> força usuarioId no JSON
 *   dono     -> só se a candidatura for dele
 */
export const REGRAS = [
  { metodo: 'POST', caminho: /^\/candidaturas$/, papeis: ['aluno'], aluno: 'corpo' },
  { metodo: 'GET', caminho: /^\/candidaturas$/, papeis: TODOS, aluno: 'consulta' },
  { metodo: 'GET', caminho: /^\/candidaturas\/\d+$/, papeis: TODOS, aluno: 'dono' },
  { metodo: 'PATCH', caminho: /^\/candidaturas\/\d+$/, papeis: EMPRESA },
  { metodo: 'DELETE', caminho: /^\/candidaturas\/\d+$/, papeis: TODOS, aluno: 'dono' },
  // Etapas, avaliações e atividades: gestão da empresa
  { metodo: '*', caminho: /^\/(etapas-avaliacao|avaliacoes|atividades)(\/|$)/, papeis: EMPRESA },
];

function forcarUsuarioNaConsulta(req, usuarioId) {
  const url = new URL(req.url, 'http://gateway');
  url.searchParams.set('usuarioId', String(usuarioId));
  req.url = `${url.pathname}${url.search}`;
  req.originalUrl = req.url; // o proxy monta o caminho a partir de originalUrl
}

// Pergunta ao serviço de candidaturas de quem é a candidatura antes de deixar o candidato mexer nela
async function conferirDono(config, req, usuario) {
  const base = config.servicos.candidaturas;
  if (!base) return 'ok'; // o proxy vai responder 503 "não configurado"
  try {
    const resposta = await fetch(`${base}${req.path}`, {
      headers: { authorization: req.headers.authorization, 'x-request-id': req.id },
      signal: AbortSignal.timeout(config.timeoutMs),
    });
    if (resposta.status === 404) return 'ok'; // não existe: o serviço responde o 404 normalmente
    if (!resposta.ok) return 'erro';
    const candidatura = await resposta.json();
    return Number(candidatura.usuarioId) === usuario.id ? 'ok' : 'negado';
  } catch {
    return 'erro';
  }
}

export function autorizar(config) {
  const lerJson = express.json({ limit: '10kb' });

  return async (req, res, next) => {
    const usuario = req.usuario;
    if (!usuario) return next();

    const regra = REGRAS.find((r) => (r.metodo === '*' || r.metodo === req.method) && r.caminho.test(req.path));
    if (!regra) {
      // Rota do serviço de candidaturas sem regra: só a empresa chega nela
      const doServico = resolverServico(req.path) === 'candidaturas';
      return doServico && usuario.papel === 'aluno' ? negar(res) : next();
    }
    if (!regra.papeis.includes(usuario.papel)) return negar(res);
    if (usuario.papel !== 'aluno' || !regra.aluno) return next();

    if (regra.aluno === 'consulta') {
      forcarUsuarioNaConsulta(req, usuario.id);
      return next();
    }

    if (regra.aluno === 'corpo') {
      if (!req.is('application/json')) {
        return res.status(415).json({ statusCode: 415, message: 'Envie o corpo como application/json' });
      }
      return lerJson(req, res, (erro) => {
        if (erro) return next(erro);
        const corpo = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
        // O candidato só se candidata em nome dele mesmo, não importa o que o front enviar
        req.body = { ...corpo, usuarioId: usuario.id };
        req.corpoReescrito = true;
        next();
      });
    }

    // dono
    const situacao = await conferirDono(config, req, usuario);
    if (situacao === 'negado') return negar(res);
    if (situacao === 'erro') {
      return res.status(502).json({ statusCode: 502, message: 'Não foi possível conferir a candidatura agora' });
    }
    return next();
  };
}
