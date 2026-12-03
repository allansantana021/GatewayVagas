// Contas de CANDIDATOS: quem se cadastra pelo site. Ficam num arquivo JSON do próprio gateway
// (CONTAS_ARQUIVO). A senha só existe como hash (scrypt). Os administradores/empresa continuam
// na tabela "usuario" do serviço de Vagas (veja contas.js).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function gerarHash(senha) {
  const sal = crypto.randomBytes(16).toString('hex');
  return `scrypt$${sal}$${crypto.scryptSync(senha, sal, 64).toString('hex')}`;
}

export function conferirSenha(senha, armazenado) {
  const [, sal, hash] = String(armazenado).split('$');
  const esperado = Buffer.from(hash ?? '', 'hex');
  const obtido = crypto.scryptSync(senha, sal ?? '', 64);
  return esperado.length === obtido.length && crypto.timingSafeEqual(esperado, obtido);
}

// Ids de candidato começam alto (padrão 1000) para nunca colidir com os ids dos administradores
// da tabela "usuario" do Vagas (1, 2, 3...): o token e as candidaturas usam só o número.
export function criarRepositorio({ arquivo, idInicial = 1000 } = {}) {
  const emMemoria = !arquivo;
  let dados = { proximoId: idInicial, usuarios: [] };
  if (!emMemoria && fs.existsSync(arquivo)) dados = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  dados.proximoId = Math.max(dados.proximoId ?? idInicial, idInicial);

  function salvar() {
    if (emMemoria) return;
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    const temporario = `${arquivo}.tmp`;
    fs.writeFileSync(temporario, JSON.stringify(dados, null, 2));
    fs.renameSync(temporario, arquivo); // troca atômica: nunca fica meio escrito
  }

  return {
    buscarPorEmail: (email) => dados.usuarios.find((u) => u.email === email),
    buscarPorId: (id) => dados.usuarios.find((u) => u.id === id),
    criar({ nome, email, senha }) {
      const usuario = {
        id: dados.proximoId++,
        nome,
        email,
        papel: 'aluno', // quem se cadastra é sempre candidato
        senhaHash: gerarHash(senha),
        criadoEm: new Date().toISOString(),
      };
      dados.usuarios.push(usuario);
      salvar();
      return usuario;
    },
    listar: () => dados.usuarios.map(({ id, nome, email, papel }) => ({ id, nome, email, papel })),
  };
}
