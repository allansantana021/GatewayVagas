// Login do gateway. Há dois tipos de conta:
//   - ADMINISTRADOR/EMPRESA: tabela "usuario" do serviço de Vagas. O gateway pergunta ao Vagas se
//     e-mail e senha conferem e, se conferirem, emite o token. Não há cadastro: são criados direto
//     no banco (Swagger/Postman do Vagas).
//   - CANDIDATO: quem se cadastra pelo site (POST /auth/cadastro). Fica guardado no gateway
//     (src/candidatos.js) e recebe papel "aluno".
import crypto from 'node:crypto';
import express from 'express';
import jwt from 'jsonwebtoken';
import { conferirSenha } from './candidatos.js';

const PAPEL = 'admin'; // todo usuário da tabela "usuario" do Vagas é administrador
const EMPRESA = ['empresa', 'admin'];

const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

// Mesmas regras do formulário do front
function validarCadastro({ nome, email, senha }) {
  const erros = [];
  if (typeof nome !== 'string' || nome.trim().length < 2) erros.push('Informe o seu nome');
  if (typeof email !== 'string' || !emailValido(email.trim())) erros.push('Informe um e-mail válido');
  if (typeof senha !== 'string' || senha.length < 8) erros.push('A senha deve ter pelo menos 8 caracteres');
  else if (senha.length > 72) erros.push('A senha pode ter no máximo 72 caracteres');
  else if (!/[A-Za-z]/.test(senha) || !/\d/.test(senha)) erros.push('A senha deve conter letras e números');
  return erros;
}

// Pergunta ao serviço de Vagas se as credenciais conferem.
// Devolve { usuario } se conferirem, { usuario: null } se não, ou { erro, mensagem } se o serviço falhar.
async function conferirNoVagas(config, email, senha, requisicaoId) {
  const base = config.servicos.vagas;
  if (!base) return { erro: 503, mensagem: 'O serviço "vagas" não está configurado no gateway' };
  try {
    const resposta = await fetch(base + '/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-request-id': String(requisicaoId ?? '') },
      body: JSON.stringify({ email: email, senha: senha }),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
    if (resposta.status === 400 || resposta.status === 401) return { usuario: null };
    if (!resposta.ok) return { erro: 502, mensagem: 'Não foi possível conferir o login agora' };
    const dados = await resposta.json();
    const usuario = dados ? dados.usuario : undefined;
    return usuario && usuario.id
      ? { usuario: usuario }
      : { erro: 502, mensagem: 'Resposta inesperada do serviço de Vagas' };
  } catch (e) {
    return { erro: 502, mensagem: 'Não foi possível conferir o login agora' };
  }
}

export function criarContas(config, repositorio) {
  const router = express.Router();
  const json = express.json({ limit: '10kb' }); // só nestas rotas: o resto o gateway repassa sem ler o corpo
  const acessoSeg = config.contas.acessoSeg;
  const refreshSeg = config.contas.refreshSeg;
  const segredoRefresh = config.jwtSecret + ':refresh'; // refresh token não vale como token de acesso
  const revogados = new Set();

  const erro = (res, status, message) => res.status(status).json({ statusCode: status, message: message });

  // "tipo" é o valor que o serviço de candidaturas recebe: candidato ou recrutador (empresa/admin)
  function emitir(dados) {
    const papel = dados.papel ?? PAPEL;
    const tipo = papel === 'aluno' ? 'candidato' : 'recrutador';
    const accessToken = jwt.sign(
      { sub: dados.id, papel, tipo, nome: dados.nome, email: dados.email },
      config.jwtSecret,
      { algorithm: 'HS256', expiresIn: acessoSeg },
    );
    const refreshToken = jwt.sign(
      { sub: dados.id, typ: 'refresh', jti: crypto.randomUUID(), papel, nome: dados.nome, email: dados.email },
      segredoRefresh,
      { algorithm: 'HS256', expiresIn: refreshSeg },
    );
    return {
      accessToken: accessToken,
      refreshToken: refreshToken,
      usuario: { id: dados.id, nome: dados.nome, email: dados.email, papel },
    };
  }

  function lerRefresh(token) {
    try {
      const p = jwt.verify(token, segredoRefresh, { algorithms: ['HS256'] });
      return p.typ === 'refresh' && !revogados.has(p.jti) ? p : null;
    } catch (e) {
      return null;
    }
  }

  router.use('/auth', (_req, res, next) =>
    config.jwtSecret ? next() : erro(res, 503, 'JWT_SECRET não configurado no gateway'),
  );

  router.post('/auth/login', json, async (req, res) => {
    const corpo = req.body || {};
    const email = corpo.email;
    const senha = corpo.senha;
    if (typeof email !== 'string' || !email.trim() || typeof senha !== 'string' || !senha) {
      return erro(res, 400, 'Informe o e-mail e a senha');
    }
    const emailNormalizado = email.trim().toLowerCase();

    // 1) candidato cadastrado pelo site (conferência local, sem rede)
    const candidato = repositorio.buscarPorEmail(emailNormalizado);
    if (candidato && conferirSenha(senha, candidato.senhaHash)) {
      return res.json(emitir({ id: candidato.id, nome: candidato.nome, email: candidato.email, papel: 'aluno' }));
    }

    // 2) administrador/empresa: quem confere a senha é o serviço de Vagas
    const resultado = await conferirNoVagas(config, emailNormalizado, senha, req.id);
    if (resultado.erro) {
      // e-mail de candidato com senha errada e Vagas fora do ar: é senha errada, não falha do sistema
      return candidato ? erro(res, 401, 'E-mail ou senha inválidos') : erro(res, resultado.erro, resultado.mensagem);
    }
    if (!resultado.usuario) return erro(res, 401, 'E-mail ou senha inválidos');

    const u = resultado.usuario;
    res.json(emitir({ id: Number(u.id), nome: u.nome, email: u.email, papel: PAPEL }));
  });

  // O refresh não consulta o banco: confia no que está assinado no próprio token
  router.post('/auth/refresh', json, (req, res) => {
    const p = lerRefresh((req.body || {}).refreshToken);
    if (!p) return erro(res, 401, 'Sessão expirada');
    revogados.add(p.jti); // cada refresh token só vale uma vez
    res.json(emitir({ id: Number(p.sub), nome: p.nome, email: p.email, papel: p.papel ?? PAPEL }));
  });

  router.post('/auth/logout', json, (req, res) => {
    const p = lerRefresh((req.body || {}).refreshToken);
    if (p) revogados.add(p.jti);
    res.status(204).end();
  });

  router.post('/auth/cadastro', json, (req, res) => {
    const corpo = req.body || {};
    const erros = validarCadastro(corpo);
    if (erros.length) return res.status(400).json({ statusCode: 400, message: erros });

    const email = corpo.email.trim().toLowerCase();
    if (repositorio.buscarPorEmail(email)) return erro(res, 409, 'Já existe uma conta com este e-mail');

    // Quem se cadastra sempre vira candidato; o papel nunca vem do corpo da requisição
    const usuario = repositorio.criar({ nome: corpo.nome.trim(), email, senha: corpo.senha });
    res.status(201).json(emitir({ id: usuario.id, nome: usuario.nome, email: usuario.email, papel: 'aluno' }));
  });

  // Lista usada pela empresa para ver o nome de quem se candidatou:
  // administradores (tabela "usuario" do Vagas) + candidatos cadastrados no gateway
  router.get('/usuarios', async (req, res) => {
    if (!req.usuario) return erro(res, 401, 'Token não informado');
    if (!EMPRESA.includes(req.usuario.papel)) {
      return erro(res, 403, 'Seu perfil não tem permissão para acessar este recurso');
    }
    let administradores = [];
    if (config.servicos.vagas) {
      try {
        const resposta = await fetch(`${config.servicos.vagas}/usuarios`, {
          headers: { authorization: req.headers.authorization ?? '', 'x-request-id': String(req.id ?? '') },
          signal: AbortSignal.timeout(config.timeoutMs),
        });
        const dados = resposta.ok ? await resposta.json() : null;
        if (Array.isArray(dados)) administradores = dados.map((u) => ({ ...u, papel: u.papel ?? PAPEL }));
      } catch {
        // Vagas fora do ar: ainda devolvemos os candidatos
      }
    }
    res.json([...administradores, ...repositorio.listar()]);
  });

  return router;
}
