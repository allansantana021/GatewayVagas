<<<<<<< HEAD
// Login e cadastro embutidos no gateway (substitui o antigo microsserviço de usuários).
// Contas ficam num arquivo JSON (CONTAS_ARQUIVO); a senha é guardada só como hash (scrypt).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import jwt from 'jsonwebtoken';

const EMPRESA = ['empresa', 'admin'];

// ---------- senha ----------
function gerarHash(senha) {
  const sal = crypto.randomBytes(16).toString('hex');
  return `scrypt$${sal}$${crypto.scryptSync(senha, sal, 64).toString('hex')}`;
}
const HASH_FALSO = gerarHash('senha-falsa-para-igualar-o-tempo');

function conferirSenha(senha, armazenado) {
  const [, sal, hash] = String(armazenado).split('$');
  const esperado = Buffer.from(hash ?? '', 'hex');
  const obtido = crypto.scryptSync(senha, sal ?? '', 64);
  return esperado.length === obtido.length && crypto.timingSafeEqual(esperado, obtido);
}

// ---------- armazenamento ----------
export function criarRepositorio({ arquivo, adminEmail, adminSenha, adminNome = 'Empresa' } = {}) {
  const emMemoria = !arquivo;
  let dados = { proximoId: 1, usuarios: [] };

  if (!emMemoria && fs.existsSync(arquivo)) dados = JSON.parse(fs.readFileSync(arquivo, 'utf8'));

  function salvar() {
    if (emMemoria) return;
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    const temporario = `${arquivo}.tmp`;
    fs.writeFileSync(temporario, JSON.stringify(dados, null, 2));
    fs.renameSync(temporario, arquivo); // troca atômica: nunca fica meio escrito
  }

  const buscarPorEmail = (email) => dados.usuarios.find((u) => u.email === email);

  function criar({ nome, email, senha, papel }) {
    const usuario = { id: dados.proximoId++, nome, email, papel, senhaHash: gerarHash(senha), criadoEm: new Date().toISOString() };
    dados.usuarios.push(usuario);
    salvar();
    return usuario;
  }

  // A conta da empresa nasce primeiro (id 1 = VITE_EMPRESA_ID do front)
  const normalizado = adminEmail?.trim().toLowerCase();
  if (normalizado && adminSenha && !buscarPorEmail(normalizado)) {
    criar({ nome: adminNome, email: normalizado, senha: adminSenha, papel: 'empresa' });
  }

  return {
    buscarPorEmail,
    buscarPorId: (id) => dados.usuarios.find((u) => u.id === id),
    criar,
    listar: () => dados.usuarios.map(({ id, nome, email, papel }) => ({ id, nome, email, papel })),
  };
}

// ---------- validação (mesmas regras do front) ----------
const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

=======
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
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
function validarCadastro({ nome, email, senha }) {
  const erros = [];
  if (typeof nome !== 'string' || nome.trim().length < 2) erros.push('Informe o seu nome');
  if (typeof email !== 'string' || !emailValido(email.trim())) erros.push('Informe um e-mail válido');
  if (typeof senha !== 'string' || senha.length < 8) erros.push('A senha deve ter pelo menos 8 caracteres');
  else if (senha.length > 72) erros.push('A senha pode ter no máximo 72 caracteres');
  else if (!/[A-Za-z]/.test(senha) || !/\d/.test(senha)) erros.push('A senha deve conter letras e números');
  return erros;
}

<<<<<<< HEAD
// ---------- rotas ----------
export function criarContas(config, repositorio) {
  const router = express.Router();
  const json = express.json({ limit: '10kb' }); // só nestas rotas: o resto o gateway repassa sem ler o corpo
  const { acessoSeg, refreshSeg } = config.contas;
  const segredoRefresh = `${config.jwtSecret}:refresh`; // refresh token não vale como token de acesso
  const revogados = new Set();

  const erro = (res, status, message) => res.status(status).json({ statusCode: status, message });

  function emitir(usuario) {
    const accessToken = jwt.sign(
      {
        sub: usuario.id,
        papel: usuario.papel,
        tipo: EMPRESA.includes(usuario.papel) ? 'recrutador' : 'candidato',
        nome: usuario.nome,
        email: usuario.email,
      },
      config.jwtSecret,
      { algorithm: 'HS256', expiresIn: acessoSeg },
    );
    const refreshToken = jwt.sign({ sub: usuario.id, typ: 'refresh', jti: crypto.randomUUID() }, segredoRefresh, {
      algorithm: 'HS256',
      expiresIn: refreshSeg,
    });
    return {
      accessToken,
      refreshToken,
      usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, papel: usuario.papel },
=======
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
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
    };
  }

  function lerRefresh(token) {
    try {
      const p = jwt.verify(token, segredoRefresh, { algorithms: ['HS256'] });
      return p.typ === 'refresh' && !revogados.has(p.jti) ? p : null;
<<<<<<< HEAD
    } catch {
=======
    } catch (e) {
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
      return null;
    }
  }

<<<<<<< HEAD
  router.use(['/auth', '/usuarios'], (_req, res, next) =>
    config.jwtSecret ? next() : erro(res, 503, 'JWT_SECRET não configurado no gateway'),
  );

  router.post('/auth/cadastro', json, (req, res) => {
    const corpo = req.body ?? {};
=======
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
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
    const erros = validarCadastro(corpo);
    if (erros.length) return res.status(400).json({ statusCode: 400, message: erros });

    const email = corpo.email.trim().toLowerCase();
    if (repositorio.buscarPorEmail(email)) return erro(res, 409, 'Já existe uma conta com este e-mail');

<<<<<<< HEAD
    // Quem se cadastra sempre vira candidato; a conta da empresa vem do ADMIN_EMAIL/ADMIN_SENHA
    const usuario = repositorio.criar({ nome: corpo.nome.trim(), email, senha: corpo.senha, papel: 'aluno' });
    res.status(201).json(emitir(usuario));
  });

  router.post('/auth/login', json, (req, res) => {
    const { email, senha } = req.body ?? {};
    const usuario = typeof email === 'string' ? repositorio.buscarPorEmail(email.trim().toLowerCase()) : null;
    const senhaOk = typeof senha === 'string' && conferirSenha(senha, usuario?.senhaHash ?? HASH_FALSO);
    if (!usuario || !senhaOk) return erro(res, 401, 'E-mail ou senha inválidos');
    res.json(emitir(usuario));
  });

  router.post('/auth/refresh', json, (req, res) => {
    const p = lerRefresh(req.body?.refreshToken);
    const usuario = p && repositorio.buscarPorId(Number(p.sub));
    if (!usuario) return erro(res, 401, 'Sessão expirada');
    revogados.add(p.jti); // cada refresh token só vale uma vez
    res.json(emitir(usuario));
  });

  router.post('/auth/logout', json, (req, res) => {
    const p = lerRefresh(req.body?.refreshToken);
    if (p) revogados.add(p.jti);
    res.status(204).end();
  });

  router.get('/auth/me', (req, res) => {
    const usuario = req.usuario && repositorio.buscarPorId(req.usuario.id);
    if (!usuario) return erro(res, 401, 'Token inválido ou expirado');
    res.json({ id: usuario.id, nome: usuario.nome, email: usuario.email, papel: usuario.papel });
  });

  // Lista usada pela empresa para ver o nome de quem se candidatou
  router.get('/usuarios', (req, res) => {
=======
    // Quem se cadastra sempre vira candidato; o papel nunca vem do corpo da requisição
    const usuario = repositorio.criar({ nome: corpo.nome.trim(), email, senha: corpo.senha });
    res.status(201).json(emitir({ id: usuario.id, nome: usuario.nome, email: usuario.email, papel: 'aluno' }));
  });

  // Lista usada pela empresa para ver o nome de quem se candidatou:
  // administradores (tabela "usuario" do Vagas) + candidatos cadastrados no gateway
  router.get('/usuarios', async (req, res) => {
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
    if (!req.usuario) return erro(res, 401, 'Token não informado');
    if (!EMPRESA.includes(req.usuario.papel)) {
      return erro(res, 403, 'Seu perfil não tem permissão para acessar este recurso');
    }
<<<<<<< HEAD
    res.json(repositorio.listar());
  });

  return router;
}
=======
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
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
