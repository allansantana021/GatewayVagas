import jwt from 'jsonwebtoken';
import { ROTAS_PUBLICAS } from '../rotas.js';

const negar = (res, mensagem) => res.status(401).json({ statusCode: 401, message: mensagem });

// O sistema só tem dois perfis: candidato (aluno) e empresa (empresa/admin).
// O serviço de candidaturas escreve "tipo: candidato|recrutador" no token; o de login, "papel".
const SINONIMOS = {
  aluno: 'aluno',
  candidato: 'aluno',
  empresa: 'empresa',
  recrutador: 'empresa',
  admin: 'admin',
  administrador: 'admin',
};
export const normalizarPapel = (valor) => SINONIMOS[String(valor ?? '').toLowerCase()] ?? null;

// Cabeçalhos "internos" nunca podem vir do cliente: só o gateway cria os de identidade,
// e a chave de serviço (x-api-key) não deve passar pelo navegador.
export function limparCabecalhosInternos(req, _res, next) {
  delete req.headers['x-usuario-id'];
  delete req.headers['x-usuario-papel'];
  delete req.headers['x-api-key'];
  next();
}

// Confere o JWT no gateway: requisições sem token válido nem chegam aos microsserviços.
// (Os microsserviços continuam conferindo o token também.)
export function autenticar({ jwtSecret }) {
  return (req, res, next) => {
    if (req.method === 'OPTIONS') return next();
    if (ROTAS_PUBLICAS.some((r) => r.metodo === req.method && r.caminho === req.path)) return next();

    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) return negar(res, 'Token não informado');

    let payload;
    try {
      payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
    } catch {
      return negar(res, 'Token inválido ou expirado');
    }

    const id = Number(payload.sub);
    const papel = normalizarPapel(payload.papel ?? payload.role ?? payload.perfil ?? payload.tipo);
    if (!Number.isInteger(id) || !papel) return negar(res, 'Token inválido ou expirado');

    req.usuario = { id, papel };
    req.headers['x-usuario-id'] = String(id);
    req.headers['x-usuario-papel'] = papel;
    next();
  };
}
