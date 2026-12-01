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

function validarCadastro({ nome, email, senha }) {
  const erros = [];
  if (typeof nome !== 'string' || nome.trim().length < 2) erros.push('Informe o seu nome');
  if (typeof email !== 'string' || !emailValido(email.trim())) erros.push('Informe um e-mail válido');
  if (typeof senha !== 'string' || senha.length < 8) erros.push('A senha deve ter pelo menos 8 caracteres');
  else if (senha.length > 72) erros.push('A senha pode ter no máximo 72 caracteres');
  else if (!/[A-Za-z]/.test(senha) || !/\d/.test(senha)) erros.push('A senha deve conter letras e números');
  return erros;
}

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
    };
  }

  function lerRefresh(token) {
    try {
      const p = jwt.verify(token, segredoRefresh, { algorithms: ['HS256'] });
      return p.typ === 'refresh' && !revogados.has(p.jti) ? p : null;
    } catch {
      return null;
    }
  }

  router.use(['/auth', '/usuarios'], (_req, res, next) =>
    config.jwtSecret ? next() : erro(res, 503, 'JWT_SECRET não configurado no gateway'),
  );

  router.post('/auth/cadastro', json, (req, res) => {
    const corpo = req.body ?? {};
    const erros = validarCadastro(corpo);
    if (erros.length) return res.status(400).json({ statusCode: 400, message: erros });

    const email = corpo.email.trim().toLowerCase();
    if (repositorio.buscarPorEmail(email)) return erro(res, 409, 'Já existe uma conta com este e-mail');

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
    if (!req.usuario) return erro(res, 401, 'Token não informado');
    if (!EMPRESA.includes(req.usuario.papel)) {
      return erro(res, 403, 'Seu perfil não tem permissão para acessar este recurso');
    }
    res.json(repositorio.listar());
  });

  return router;
}
