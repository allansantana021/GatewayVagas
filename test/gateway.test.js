import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { criarApp } from '../src/app.js';
import { carregarConfig } from '../src/config.js';

const SEGREDO = 'segredo-de-teste';
const token = (papel = 'aluno', id = 1, extra = {}) => jwt.sign({ sub: id, papel, ...extra }, SEGREDO);
const comToken = (papel, id) => ({ Authorization: `Bearer ${token(papel, id)}` });

// Microsserviço de mentira: responde descrevendo o que recebeu.
// `resposta(req)` pode devolver um objeto para substituir o corpo padrão.
function criarServico(nome, { travar = false, resposta } = {}) {
  const chamadas = [];
  const servidor = http.createServer((req, res) => {
    const partes = [];
    req.on('data', (p) => partes.push(p));
    req.on('end', () => {
      const corpo = Buffer.concat(partes).toString();
      chamadas.push({ metodo: req.method, url: req.url, headers: req.headers, corpo });
      if (travar) return; // nunca responde (para testar timeout)
      res.setHeader('Content-Type', 'application/json');
      const especial = resposta?.(req);
      if (especial?.status) res.statusCode = especial.status;
      res.end(JSON.stringify(especial?.corpo ?? { servico: nome, metodo: req.method, url: req.url, corpo }));
    });
  });
  return new Promise((resolver) =>
    servidor.listen(0, '127.0.0.1', () =>
      resolver({ servidor, chamadas, url: `http://127.0.0.1:${servidor.address().port}` }),
    ),
  );
}

const fechar = (s) => new Promise((r) => { s.closeAllConnections?.(); s.close(r); });

function configurar(extra = {}, servicos = {}) {
  return carregarConfig({
    JWT_SECRET: SEGREDO,
    LOG: 'false',
    CORS_ORIGENS: 'http://front.teste',
    ...extra,
    ...servicos,
  });
}

describe('API Gateway', () => {
  let vagas, candidaturas, urls, app;
  // candidaturas: a candidatura 5 é do usuário 7; a 6 é do usuário 999
  const donoDaCandidatura = { 5: 7, 6: 999 };

  before(async () => {
    [vagas, candidaturas] = await Promise.all([
      criarServico('vagas'),
      criarServico('candidaturas', {
        resposta: (req) => {
          const m = req.method === 'GET' && req.url.match(/^\/candidaturas\/(\d+)$/);
          if (m) {
            const dono = donoDaCandidatura[m[1]];
            return dono ? { corpo: { id: Number(m[1]), usuarioId: dono } } : { status: 404, corpo: { message: 'não existe' } };
          }
        },
      }),
    ]);
    urls = { VAGAS_URL: vagas.url, CANDIDATURAS_URL: candidaturas.url };
    app = criarApp(configurar({}, urls));
  });

  after(async () => {
    await Promise.all([vagas, candidaturas].map((s) => fechar(s.servidor)));
  });

  describe('roteamento', () => {
    it('manda cada caminho ao microsserviço certo, preservando caminho e filtros', async () => {
      const casos = [
        ['/vagas?areaId=1&q=dev', 'vagas'],
        ['/vagas/5', 'vagas'],
        ['/areas', 'vagas'],
        ['/requisitos?vagaId=2', 'vagas'],
        ['/candidaturas?vagaId=3', 'candidaturas'],
        ['/etapas-avaliacao?vagaId=3', 'candidaturas'],
        ['/avaliacoes', 'candidaturas'],
        ['/atividades', 'candidaturas'],
      ];
      for (const [caminho, esperado] of casos) {
        const res = await request(app).get(caminho).set(comToken('admin')).expect(200);
        assert.equal(res.body.servico, esperado, `${caminho} deveria ir para ${esperado}`);
        assert.equal(res.body.url, caminho, `${caminho} deve chegar igual ao serviço`);
      }
    });

    it('repassa o corpo, o método e o token ao microsserviço', async () => {
      await request(app).patch('/vagas/9').set(comToken('empresa')).send({ titulo: 'Novo título' }).expect(200);
      const ultima = vagas.chamadas.at(-1);
      assert.equal(ultima.metodo, 'PATCH');
      assert.deepEqual(JSON.parse(ultima.corpo), { titulo: 'Novo título' });
      assert.match(ultima.headers.authorization, /^Bearer /);
    });

    it('rota desconhecida dá 404 em JSON', async () => {
      const res = await request(app).get('/nao-existe').set(comToken('admin')).expect(404);
      assert.equal(res.body.statusCode, 404);
    });

    it('serviço sem endereço configurado dá 503', async () => {
      const semVagas = criarApp(configurar({}, { ...urls, VAGAS_URL: '' }));
      const res = await request(semVagas).get('/vagas').set(comToken('admin')).expect(503);
      assert.match(res.body.message, /vagas/);
    });
  });

  describe('autenticação no gateway', () => {
    it('sem token ou com token inválido: 401 e o microsserviço nem é chamado', async () => {
      const antes = vagas.chamadas.length;
      await request(app).get('/vagas').expect(401);
      await request(app).get('/vagas').set('Authorization', 'Bearer lixo').expect(401);
      const outroSegredo = jwt.sign({ sub: 1, papel: 'admin' }, 'outro-segredo');
      await request(app).get('/vagas').set('Authorization', `Bearer ${outroSegredo}`).expect(401);
      assert.equal(vagas.chamadas.length, antes);
    });

    it('token sem perfil válido também é recusado', async () => {
      const semPerfil = jwt.sign({ sub: 1, papel: 'hacker' }, SEGREDO);
      await request(app).get('/vagas').set('Authorization', `Bearer ${semPerfil}`).expect(401);
    });

    it('login, cadastro e refresh são públicos (não pedem token)', async () => {
<<<<<<< HEAD
      await request(app).post('/auth/login').send({ email: 'a@a.com', senha: 'Senha123' }).expect(401);
=======
      await request(app).post('/auth/login').send({}).expect(400);
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
      await request(app).post('/auth/cadastro').send({}).expect(400);
      await request(app).post('/auth/refresh').send({}).expect(401);
    });

    it('cabeçalhos de identidade e x-api-key vindos do cliente são descartados', async () => {
      await request(app)
        .get('/vagas')
        .set({ ...comToken('aluno'), 'x-usuario-papel': 'admin', 'x-usuario-id': '999', 'x-api-key': 'chave-roubada' })
        .expect(200);
      const recebido = vagas.chamadas.at(-1).headers;
      assert.equal(recebido['x-usuario-papel'], 'aluno');
      assert.equal(recebido['x-usuario-id'], '1');
      assert.equal(recebido['x-api-key'], undefined);
    });

    it('entende o token do serviço de candidaturas (campo "tipo": candidato/recrutador)', async () => {
      const tokenFelipe = (tipo) => ({ Authorization: `Bearer ${jwt.sign({ sub: 7, tipo }, SEGREDO)}` });
      await request(app).get('/candidaturas').set(tokenFelipe('candidato')).expect(200);
      await request(app).patch('/candidaturas/5').set(tokenFelipe('recrutador')).send({ situacao: 'Aprovado' }).expect(200);
      await request(app).patch('/candidaturas/5').set(tokenFelipe('candidato')).send({}).expect(403);
    });

    it('com GATEWAY_VALIDAR_JWT=false o gateway só repassa', async () => {
      const aberto = criarApp(configurar({ GATEWAY_VALIDAR_JWT: 'false' }, urls));
      await request(aberto).get('/vagas').expect(200);
    });
  });

  describe('permissões nas rotas de candidaturas (o serviço não confere perfil)', () => {
    it('candidato só consulta as PRÓPRIAS candidaturas: o usuarioId da consulta é trocado pelo do token', async () => {
      await request(app).get('/candidaturas?usuarioId=999&vagaId=3').set(comToken('aluno', 7)).expect(200);
      const url = candidaturas.chamadas.at(-1).url;
      assert.match(url, /usuarioId=7/);
      assert.doesNotMatch(url, /999/);
      assert.match(url, /vagaId=3/);
      // sem informar usuarioId, também passa a valer o dele
      await request(app).get('/candidaturas').set(comToken('aluno', 7)).expect(200);
      assert.match(candidaturas.chamadas.at(-1).url, /usuarioId=7/);
    });

    it('empresa consulta qualquer filtro sem alteração', async () => {
      await request(app).get('/candidaturas?vagaId=3').set(comToken('empresa', 1)).expect(200);
      assert.equal(candidaturas.chamadas.at(-1).url, '/candidaturas?vagaId=3');
    });

    it('candidato se candidata só em nome dele: o usuarioId do corpo é trocado pelo do token', async () => {
      const res = await request(app)
        .post('/candidaturas')
        .set(comToken('aluno', 7))
        .send({ usuarioId: 999, vagaId: 2 })
        .expect(200);
      assert.deepEqual(JSON.parse(res.body.corpo), { usuarioId: 7, vagaId: 2 });
    });

    it('corpo inválido ou sem JSON é recusado antes de chegar ao serviço', async () => {
      const antes = candidaturas.chamadas.length;
      await request(app).post('/candidaturas').set(comToken('aluno', 7)).set('Content-Type', 'application/json').send('{quebrado').expect(400);
      await request(app).post('/candidaturas').set(comToken('aluno', 7)).set('Content-Type', 'text/plain').send('oi').expect(415);
      assert.equal(candidaturas.chamadas.length, antes);
    });

    it('empresa não se candidata (403)', async () => {
      const antes = candidaturas.chamadas.length;
      await request(app).post('/candidaturas').set(comToken('empresa', 1)).send({ usuarioId: 1, vagaId: 2 }).expect(403);
      assert.equal(candidaturas.chamadas.length, antes);
    });

    it('candidato não muda situação da candidatura nem mexe em etapas, avaliações e atividades (403)', async () => {
      const antes = candidaturas.chamadas.length;
      await request(app).patch('/candidaturas/5').set(comToken('aluno', 7)).send({ situacao: 'Aprovado' }).expect(403);
      await request(app).get('/etapas-avaliacao').set(comToken('aluno', 7)).expect(403);
      await request(app).post('/avaliacoes').set(comToken('aluno', 7)).send({}).expect(403);
      await request(app).delete('/atividades/1').set(comToken('aluno', 7)).expect(403);
      assert.equal(candidaturas.chamadas.length, antes);
    });

    it('empresa e admin gerenciam situação, etapas e avaliações', async () => {
      await request(app).patch('/candidaturas/5').set(comToken('empresa', 1)).send({ situacao: 'Aprovado' }).expect(200);
      await request(app).get('/etapas-avaliacao').set(comToken('admin', 1)).expect(200);
      await request(app).post('/avaliacoes').set(comToken('empresa', 1)).send({ a: 1 }).expect(200);
    });

    it('candidato só cancela a PRÓPRIA candidatura (confere o dono antes)', async () => {
      const antes = candidaturas.chamadas.filter((c) => c.metodo === 'DELETE').length;
      await request(app).delete('/candidaturas/6').set(comToken('aluno', 7)).expect(403); // é do 999
      assert.equal(candidaturas.chamadas.filter((c) => c.metodo === 'DELETE').length, antes);

      await request(app).delete('/candidaturas/5').set(comToken('aluno', 7)).expect(200); // é dele
      assert.equal(candidaturas.chamadas.filter((c) => c.metodo === 'DELETE').length, antes + 1);
    });

    it('candidatura inexistente: o 404 vem do próprio serviço', async () => {
      await request(app).delete('/candidaturas/123').set(comToken('aluno', 7)).expect(200); // mock devolve 200 no DELETE
      const consulta = await request(app).get('/candidaturas/123').set(comToken('aluno', 7));
      assert.equal(consulta.status, 404);
    });

    it('se não der para conferir o dono, o candidato não consegue apagar (502)', async () => {
      const fora = criarApp(configurar({}, { ...urls, CANDIDATURAS_URL: 'http://127.0.0.1:1' }));
      await request(fora).delete('/candidaturas/5').set(comToken('aluno', 7)).expect(502);
    });
  });

  describe('prefixo público (/vagas/gateway)', () => {
    it('aceita o caminho com e sem o prefixo', async () => {
      const comPrefixo = criarApp(configurar({ GATEWAY_PREFIXO: '/vagas/gateway' }, urls));
      const a = await request(comPrefixo).get('/vagas/gateway/vagas?q=x').set(comToken('aluno')).expect(200);
      const b = await request(comPrefixo).get('/vagas?q=x').set(comToken('aluno')).expect(200);
      assert.equal(a.body.url, '/vagas?q=x');
      assert.equal(b.body.url, '/vagas?q=x');
<<<<<<< HEAD
      const c = await request(comPrefixo).post('/vagas/gateway/auth/login').send({ email: 'a@a.com' }).expect(200);
      assert.equal(c.body.url, '/auth/login');
=======
      // /auth é atendido pelo próprio gateway (corpo vazio -> 400 do login), com ou sem prefixo
      await request(comPrefixo).post('/vagas/gateway/auth/login').send({}).expect(400);
      await request(comPrefixo).post('/auth/login').send({}).expect(400);
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
    });

    it('as permissões também valem pelo caminho com prefixo', async () => {
      const comPrefixo = criarApp(configurar({ GATEWAY_PREFIXO: '/vagas/gateway' }, urls));
      await request(comPrefixo).get('/vagas/gateway/candidaturas?usuarioId=999').set(comToken('aluno', 7)).expect(200);
      assert.match(candidaturas.chamadas.at(-1).url, /usuarioId=7/);
      await request(comPrefixo).patch('/vagas/gateway/candidaturas/5').set(comToken('aluno', 7)).send({}).expect(403);
    });
  });

  describe('proteções e erros', () => {
    it('limita tentativas de login por IP (429)', async () => {
      const limitado = criarApp(configurar({ LIMITE_LOGIN_MAX: '3' }, urls));
<<<<<<< HEAD
      for (let i = 0; i < 3; i++) await request(limitado).post('/auth/login').send({}).expect(200);
=======
      for (let i = 0; i < 3; i++) await request(limitado).post('/auth/login').send({}).expect(400);
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
      const res = await request(limitado).post('/auth/login').send({}).expect(429);
      assert.ok(res.headers['retry-after']);
      await request(limitado).get('/vagas').set(comToken('aluno')).expect(200);
    });

    it('microsserviço fora do ar: 502 com mensagem clara', async () => {
      const fora = criarApp(configurar({}, { ...urls, VAGAS_URL: 'http://127.0.0.1:1' }));
      const res = await request(fora).get('/vagas').set(comToken('aluno')).expect(502);
      assert.match(res.body.message, /indisponível/);
    });

    it('microsserviço que não responde: 504 por tempo esgotado', async () => {
      const lento = await criarServico('lento', { travar: true });
      try {
        const app504 = criarApp(configurar({ TIMEOUT_MS: '300' }, { ...urls, VAGAS_URL: lento.url }));
        const res = await request(app504).get('/vagas').set(comToken('aluno')).expect(504);
        assert.match(res.body.message, /demorou/);
      } finally {
        await fechar(lento.servidor);
      }
    });

    it('CORS: libera a origem do front e recusa outras', async () => {
      const ok = await request(app)
        .options('/vagas')
        .set('Origin', 'http://front.teste')
        .set('Access-Control-Request-Method', 'GET')
        .expect(204);
      assert.equal(ok.headers['access-control-allow-origin'], 'http://front.teste');
      const negado = await request(app).options('/vagas').set('Origin', 'http://invasor.com').set('Access-Control-Request-Method', 'GET');
      assert.equal(negado.headers['access-control-allow-origin'], undefined);
    });

    it('todo retorno leva X-Request-Id, e ele é repassado ao serviço', async () => {
      const res = await request(app).get('/vagas').set(comToken('aluno')).set('x-request-id', 'abc-123').expect(200);
      assert.equal(res.headers['x-request-id'], 'abc-123');
      assert.equal(vagas.chamadas.at(-1).headers['x-request-id'], 'abc-123');
      const gerado = await request(app).get('/vagas').set(comToken('aluno')).expect(200);
      assert.ok(gerado.headers['x-request-id']);
    });
  });

<<<<<<< HEAD
  describe('contas (login e cadastro no gateway)', () => {
    const ADMIN = { ADMIN_EMAIL: 'empresa@empresa.com', ADMIN_SENHA: 'Empresa123' };
    const novoApp = () => criarApp(configurar({ ...ADMIN, CONTAS_ARQUIVO: '' }, urls));
=======
  describe('contas (administrador via Vagas + candidato cadastrado no gateway)', () => {
    // Vagas de mentira: confere o login do administrador e lista os administradores
    let vagasFalso, urlsContas;
    const ADMIN = { id: 1, nome: 'Maria Souza', email: 'maria@empresa.com' };
    let vagasNoAr = true;

    before(async () => {
      const servidor = http.createServer((req, res) => {
        const partes = [];
        req.on('data', (p) => partes.push(p));
        req.on('end', () => {
          res.setHeader('Content-Type', 'application/json');
          if (req.method === 'POST' && req.url === '/auth/login') {
            const { email, senha } = JSON.parse(Buffer.concat(partes).toString() || '{}');
            if (email === ADMIN.email && senha === 'Admin1234') return res.end(JSON.stringify({ usuario: ADMIN }));
            res.statusCode = 401;
            return res.end(JSON.stringify({ message: 'E-mail ou senha inválidos' }));
          }
          if (req.method === 'GET' && req.url === '/usuarios') {
            return res.end(JSON.stringify([{ id: ADMIN.id, nome: ADMIN.nome, email: ADMIN.email }]));
          }
          res.statusCode = 404;
          res.end('{}');
        });
      });
      await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
      vagasFalso = servidor;
      urlsContas = { ...urls, VAGAS_URL: `http://127.0.0.1:${servidor.address().port}` };
    });
    after(() => fechar(vagasFalso));

    const novoApp = (extra = {}) => criarApp(configurar({ CONTAS_ARQUIVO: '', ...extra }, urlsContas));
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
    const cadastro = { nome: 'Allan', email: 'Allan@Email.com', senha: 'Senha1234' };

    it('cadastro cria candidato, devolve tokens e o token passa no gateway', async () => {
      const a = novoApp();
      const res = await request(a).post('/auth/cadastro').send(cadastro).expect(201);
      const payload = jwt.verify(res.body.accessToken, SEGREDO);
      assert.equal(payload.papel, 'aluno');
      assert.equal(payload.tipo, 'candidato');
      assert.equal(payload.email, 'allan@email.com');
<<<<<<< HEAD
      assert.equal(payload.sub, 2); // 1 é a empresa
      assert.ok(res.body.refreshToken);
      await request(a).get('/vagas').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
=======
      assert.ok(payload.sub >= 1000, 'id de candidato começa alto para não colidir com os administradores');
      assert.ok(res.body.refreshToken);
      // o token emitido é aceito pelo gateway (app compartilhado, com o Vagas de mentira que responde 200)
      await request(app).get('/vagas').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
    });

    it('cadastro valida os campos e recusa e-mail repetido', async () => {
      const a = novoApp();
      const ruim = await request(a).post('/auth/cadastro').send({ nome: 'A', email: 'x', senha: '123' }).expect(400);
      assert.ok(Array.isArray(ruim.body.message) && ruim.body.message.length === 3);
      await request(a).post('/auth/cadastro').send(cadastro).expect(201);
      await request(a).post('/auth/cadastro').send({ ...cadastro, email: 'allan@email.com' }).expect(409);
    });

    it('ninguém vira empresa pelo cadastro, mesmo mandando papel no corpo', async () => {
<<<<<<< HEAD
      const res = await request(novoApp()).post('/auth/cadastro').send({ ...cadastro, papel: 'empresa' }).expect(201);
      assert.equal(jwt.verify(res.body.accessToken, SEGREDO).papel, 'aluno');
    });

    it('login: acerta com a senha certa e dá 401 com a errada ou com e-mail desconhecido', async () => {
      const a = novoApp();
      await request(a).post('/auth/cadastro').send(cadastro).expect(201);
      await request(a).post('/auth/login').send({ email: 'allan@email.com', senha: 'Senha1234' }).expect(200);
=======
      const res = await request(novoApp()).post('/auth/cadastro').send({ ...cadastro, papel: 'admin' }).expect(201);
      assert.equal(jwt.verify(res.body.accessToken, SEGREDO).papel, 'aluno');
    });

    it('login do candidato: acerta com a senha certa e dá 401 com a errada', async () => {
      const a = novoApp();
      await request(a).post('/auth/cadastro').send(cadastro).expect(201);
      const ok = await request(a).post('/auth/login').send({ email: 'ALLAN@email.com', senha: 'Senha1234' }).expect(200);
      assert.equal(jwt.verify(ok.body.accessToken, SEGREDO).papel, 'aluno');
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
      await request(a).post('/auth/login').send({ email: 'allan@email.com', senha: 'errada123' }).expect(401);
      await request(a).post('/auth/login').send({ email: 'ninguem@email.com', senha: 'Senha1234' }).expect(401);
    });

<<<<<<< HEAD
    it('a conta da empresa existe desde o início (id 1, perfil empresa)', async () => {
      const res = await request(novoApp()).post('/auth/login').send({ email: ADMIN.ADMIN_EMAIL, senha: ADMIN.ADMIN_SENHA }).expect(200);
      const payload = jwt.verify(res.body.accessToken, SEGREDO);
      assert.deepEqual([payload.sub, payload.papel, payload.tipo], [1, 'empresa', 'recrutador']);
    });

    it('refresh renova a sessão uma vez só; logout invalida; token de acesso não serve de refresh', async () => {
      const a = novoApp();
      const { body } = await request(a).post('/auth/cadastro').send(cadastro).expect(201);
      const novo = await request(a).post('/auth/refresh').send({ refreshToken: body.refreshToken }).expect(200);
=======
    it('login do administrador é conferido no serviço de Vagas (papel admin)', async () => {
      const a = novoApp();
      const res = await request(a).post('/auth/login').send({ email: ADMIN.email, senha: 'Admin1234' }).expect(200);
      const payload = jwt.verify(res.body.accessToken, SEGREDO);
      assert.deepEqual([payload.sub, payload.papel, payload.tipo], [1, 'admin', 'recrutador']);
      await request(a).post('/auth/login').send({ email: ADMIN.email, senha: 'errada' }).expect(401);
    });

    it('Vagas fora do ar: candidato ainda entra; senha errada continua sendo 401', async () => {
      const a = criarApp(configurar({ CONTAS_ARQUIVO: '' }, { ...urls, VAGAS_URL: 'http://127.0.0.1:1' }));
      await request(a).post('/auth/cadastro').send(cadastro).expect(201);
      await request(a).post('/auth/login').send({ email: 'allan@email.com', senha: 'Senha1234' }).expect(200);
      await request(a).post('/auth/login').send({ email: 'allan@email.com', senha: 'errada123' }).expect(401);
      await request(a).post('/auth/login').send({ email: ADMIN.email, senha: 'Admin1234' }).expect(502);
    });

    it('refresh mantém o papel, vale uma vez só; logout invalida; token de acesso não serve de refresh', async () => {
      const a = novoApp();
      const { body } = await request(a).post('/auth/cadastro').send(cadastro).expect(201);
      const novo = await request(a).post('/auth/refresh').send({ refreshToken: body.refreshToken }).expect(200);
      assert.equal(jwt.verify(novo.body.accessToken, SEGREDO).papel, 'aluno');
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
      await request(a).post('/auth/refresh').send({ refreshToken: body.refreshToken }).expect(401);
      await request(a).post('/auth/refresh').send({ refreshToken: body.accessToken }).expect(401);
      await request(a).post('/auth/logout').send({ refreshToken: novo.body.refreshToken }).expect(204);
      await request(a).post('/auth/refresh').send({ refreshToken: novo.body.refreshToken }).expect(401);
<<<<<<< HEAD
    });

    it('GET /usuarios: só empresa vê a lista, e sem senha', async () => {
=======
      const adm = await request(a).post('/auth/login').send({ email: ADMIN.email, senha: 'Admin1234' }).expect(200);
      const renovado = await request(a).post('/auth/refresh').send({ refreshToken: adm.body.refreshToken }).expect(200);
      assert.equal(jwt.verify(renovado.body.accessToken, SEGREDO).papel, 'admin');
    });

    it('GET /usuarios: só empresa/admin; junta administradores e candidatos, sem senha', async () => {
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
      const a = novoApp();
      const { body } = await request(a).post('/auth/cadastro').send(cadastro).expect(201);
      await request(a).get('/usuarios').expect(401);
      await request(a).get('/usuarios').set('Authorization', `Bearer ${body.accessToken}`).expect(403);
<<<<<<< HEAD
      const res = await request(a).get('/usuarios').set(comToken('empresa', 1)).expect(200);
      assert.equal(res.body.length, 2);
      assert.ok(res.body.every((u) => u.id && u.nome && u.email && !('senhaHash' in u) && !('senha' in u)));
    });

    it('as contas ficam salvas no arquivo e sobrevivem a reinício', async () => {
      const arquivo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'contas-')), 'contas.json');
      const abrir = () => criarApp(configurar({ ...ADMIN, CONTAS_ARQUIVO: arquivo }, urls));
      await request(abrir()).post('/auth/cadastro').send(cadastro).expect(201);
      await request(abrir()).post('/auth/login').send({ email: 'allan@email.com', senha: 'Senha1234' }).expect(200);
=======
      const res = await request(a).get('/usuarios').set(comToken('admin', 1)).expect(200);
      assert.equal(res.body.length, 2);
      assert.deepEqual(res.body.map((u) => u.email).sort(), ['allan@email.com', ADMIN.email].sort());
      assert.ok(res.body.every((u) => u.id && u.nome && !('senhaHash' in u) && !('senha' in u)));
    });

    it('os candidatos ficam salvos no arquivo e sobrevivem a reinício', async () => {
      const arquivo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'contas-')), 'contas.json');
      const abrir = () => criarApp(configurar({ CONTAS_ARQUIVO: arquivo }, urlsContas));
      await request(abrir()).post('/auth/cadastro').send(cadastro).expect(201);
      await request(abrir()).post('/auth/login').send({ email: 'allan@email.com', senha: 'Senha1234' }).expect(200);
      await request(abrir()).post('/auth/cadastro').send({ ...cadastro, email: 'outro@email.com' }).expect(201);
      const salvo = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
      assert.deepEqual(salvo.usuarios.map((u) => u.id), [1000, 1001]);
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
      assert.ok(!fs.readFileSync(arquivo, 'utf8').includes('Senha1234'), 'a senha não pode ficar em texto puro');
    });
  });

  describe('saúde', () => {
    it('GET /health agrega o estado dos microsserviços (sem exigir token)', async () => {
      const res = await request(app).get('/health').expect(200);
      assert.equal(res.body.status, 'ok');
      assert.equal(res.body.servicos.vagas.status, 'ok');
      assert.equal(res.body.servicos.candidaturas.status, 'ok');
      assert.equal(res.body.servicos.usuarios, undefined);
    });

    it('GET /health dá 503 quando um serviço cai', async () => {
      const fora = criarApp(configurar({}, { ...urls, VAGAS_URL: 'http://127.0.0.1:1' }));
      const res = await request(fora).get('/health').expect(503);
      assert.equal(res.body.status, 'degradado');
      assert.equal(res.body.servicos.vagas.status, 'indisponivel');
    });

    it('GET /live e GET / respondem sem token', async () => {
      await request(app).get('/live').expect(200);
      const res = await request(app).get('/').expect(200);
      assert.equal(res.body.servico, 'api-gateway');
    });
  });

  describe('configuração', () => {
    it('exige JWT_SECRET quando a validação está ligada', () => {
      assert.throws(() => carregarConfig({}), /JWT_SECRET/);
      assert.doesNotThrow(() => carregarConfig({ GATEWAY_VALIDAR_JWT: 'false' }));
    });

    it('tira a barra final dos endereços e não inventa endereço para serviço ausente', () => {
      const c = carregarConfig({ JWT_SECRET: 'x', VAGAS_URL: 'http://v:1/' });
      assert.equal(c.servicos.vagas, 'http://v:1');
      assert.equal(c.servicos.candidaturas, undefined);
    });
  });
});
