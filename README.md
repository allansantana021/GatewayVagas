# API Gateway — Site de Vagas

Ponto **único de entrada** do sistema. O front-end fala só com o gateway, e o gateway encaminha cada chamada ao microsserviço certo pelo endereço **privado** dele, conferindo antes **quem é** o usuário e **o que o perfil dele pode fazer**.

<<<<<<< HEAD
> **Sem microsserviço de usuários.** O grupo ficou só com **Vagas** e **Candidaturas**. Login e cadastro (`/auth/*`, `/usuarios`) são atendidos **pelo próprio gateway** (`src/contas.js`), que guarda as contas num arquivo JSON e assina os JWT com o mesmo `JWT_SECRET` dos serviços.

**Tecnologias:** Node 20 · Express · http-proxy-middleware · JWT · testes com `node:test` (32 testes)
=======
> **Sem microsserviço de usuários.** O grupo ficou só com **Vagas** e **Candidaturas**. Login e cadastro (`/auth/*`) são atendidos **pelo próprio gateway** (`src/contas.js`), que assina os JWT com o mesmo `JWT_SECRET` dos serviços. **Administradores/empresa** fazem login com a tabela `usuario` do Vagas (o gateway pergunta ao Vagas). **Candidatos** se cadastram pelo site e ficam guardados no gateway (arquivo JSON).

**Tecnologias:** Node 20 · Express · http-proxy-middleware · JWT · testes com `node:test` (41 testes)
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)

## Onde ele fica na arquitetura
```
Navegador ──► Front-end (7530)
    │
    └──────► Gateway (7531) ──┬──► Candidaturas (7532)  serviço do Felipe
              /vagas/gateway  ├──► Vagas        (7533)  backend de vagas
<<<<<<< HEAD
                              └── /auth e /usuarios: atendidos aqui mesmo (contas.js)
=======
                              └── /auth e GET /usuarios: atendidos aqui mesmo (contas.js)
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
```
| Peça | Endereço público | Porta privada |
|---|---|---|
| Front-end | `http://academico3.rj.senac.br/vagas` | 7530 |
| **Gateway** | `http://academico3.rj.senac.br/vagas/gateway` | **7531** |
| Candidaturas | `.../vagas/candidaturas` | 7532 |
| Vagas | `.../vagas/vagas` | 7533 |

## Tabela de rotas
| Caminho | Vai para |
|---|---|
<<<<<<< HEAD
| `/auth/**`, `/usuarios` | **O próprio gateway** (src/contas.js) |
=======
| `/auth/**` e `GET /usuarios` | **O próprio gateway** (src/contas.js) |
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
| `/vagas/**`, `/requisitos/**`, `/habilidades/**`, `/areas/**`, `/niveis/**`, `/status/**` | Vagas (7533) |
| `/candidaturas/**`, `/etapas-avaliacao/**`, `/avaliacoes/**`, `/atividades/**` | Candidaturas (7532) |

Rotas **públicas** (sem token): `POST /auth/login`, `/auth/cadastro`, `/auth/refresh`, `/auth/logout`, e as do próprio gateway: `GET /`, `/live`, `/health`.

<<<<<<< HEAD
## Login e cadastro (embutidos)
| Rota | O que faz |
|---|---|
| `POST /auth/cadastro` | `{nome, email, senha}` → cria **candidato** (senha: 8+ caracteres, letras e números). 201 com `accessToken` e `refreshToken`; 409 se o e-mail já existe |
| `POST /auth/login` | `{email, senha}` → 200 com os tokens; 401 se errar |
| `POST /auth/refresh` | `{refreshToken}` → novo par de tokens (cada refresh vale uma vez) |
| `POST /auth/logout` | `{refreshToken}` → invalida o refresh (204) |
| `GET /auth/me` | dados de quem está logado |
| `GET /usuarios` | lista de contas (id, nome, e-mail, perfil); **só empresa** |

- A **conta da empresa** nasce sozinha na primeira subida, com `ADMIN_EMAIL`/`ADMIN_SENHA` (id **1**, igual ao `VITE_EMPRESA_ID` do front). Candidatos têm id 2, 3...
- Token de acesso: `sub` (id), `papel`, `tipo`, `nome`, `email`; dura 1 h (`ACESSO_SEG`). Refresh: 7 dias (`REFRESH_SEG`).
- Senhas só existem como hash (scrypt). Os refresh tokens revogados ficam em memória (reiniciar o gateway zera essa lista).
=======
## Login e cadastro
| Rota | O que faz |
|---|---|
| `POST /auth/cadastro` | `{nome, email, senha}` → cria **candidato** (senha: 8+ caracteres, letras e números). 201 com `accessToken` e `refreshToken`; 409 se o e-mail já existe. O perfil nunca vem do corpo da requisição |
| `POST /auth/login` | `{email, senha}` → 200 com os tokens; 401 se errar. Primeiro confere os candidatos do gateway; se não for um deles, pergunta ao Vagas (administrador/empresa) |
| `POST /auth/refresh` | `{refreshToken}` → novo par de tokens, mantendo o perfil (cada refresh vale uma vez) |
| `POST /auth/logout` | `{refreshToken}` → invalida o refresh (204) |
| `GET /usuarios` | administradores (do Vagas) + candidatos (do gateway): id, nome, e-mail, perfil; **só empresa/admin** |

- **Administrador/empresa:** conta da tabela `usuario` do Vagas (criada com `npm run admin:criar` no Vagas ou pelo Swagger dele). Perfil `admin`. Não há cadastro para esse perfil.
- **Candidato:** perfil `aluno`, guardado em `CONTAS_ARQUIVO` (no Docker, o volume `/data`). Os ids começam em `CANDIDATO_ID_INICIAL` (padrão **1000**) para nunca colidir com os ids dos administradores.
- Token de acesso: `sub` (id), `papel`, `tipo` (`candidato` ou `recrutador`), `nome`, `email`; dura 1 h (`ACESSO_SEG`). Refresh: 7 dias (`REFRESH_SEG`).
- Senhas de candidato só existem como hash (scrypt). Os refresh tokens revogados ficam em memória (reiniciar o gateway zera essa lista).
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)

## O que o gateway faz
| Função | Como |
|---|---|
| **Roteamento** | Cada caminho vai para o serviço dono (tabela acima) |
<<<<<<< HEAD
| **Contas** | Cadastro, login, refresh e logout (veja acima) |
=======
| **Contas** | Cadastro de candidato, login (candidato e administrador), refresh e logout (veja acima) |
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
| **Autenticação** | Confere o JWT; sem token válido a chamada nem chega aos serviços (401) |
| **Autorização por perfil** | Regras abaixo (403) |
| **Proteção do login** | Máximo de tentativas de login/cadastro por IP (padrão 10 por minuto → 429) |
| **CORS** | Só as origens de `CORS_ORIGENS` |
| **Rastreio** | `X-Request-Id` em toda requisição, repassado aos serviços e usado nos logs |
| **Health agregado** | `GET /health` mostra o gateway e cada microsserviço |
| **Erros claros** | Serviço fora do ar → 502; demorou demais → 504; não configurado → 503 |
| **Prefixo público** | Entende `/vagas/gateway/...` e também o caminho sem o prefixo |

## Permissões nas rotas de candidaturas
O serviço de candidaturas só confere se o token é válido (não olha o perfil nem o dono). Por isso o **gateway** é quem impede abusos:

| Quem | Pode | O gateway garante |
|---|---|---|
| **Candidato** | `POST /candidaturas` (se candidatar) | O `usuarioId` do corpo é **trocado pelo do token** |
| **Candidato** | `GET /candidaturas` | O filtro `usuarioId` é **trocado pelo do token** (só vê as dele) |
| **Candidato** | `GET`/`DELETE /candidaturas/:id` | Só se a candidatura for **dele** (o gateway confere com o serviço antes) |
| **Candidato** | `PATCH /candidaturas/:id`, etapas, avaliações, atividades | **Bloqueado (403)** |
| **Empresa/Admin** | Tudo de candidaturas, etapas, avaliações e atividades | Sem restrição extra |
| **Empresa** | `POST /candidaturas` | **Bloqueado (403)**: só candidato se candidata |

As rotas de vagas e de login têm as próprias regras de perfil nos respectivos serviços.

O token pode trazer o perfil em `papel` (serviço de login) ou em `tipo` (serviço de candidaturas: `candidato` ou `recrutador`). `candidato`/`aluno` viram **candidato**; `recrutador`/`empresa`/`admin` viram **empresa**.

## Como configurar cada serviço na escola
| Serviço | Porta | Variáveis importantes |
|---|---|---|
<<<<<<< HEAD
| **Gateway** | 7531 | `PORT`, `GATEWAY_PREFIXO=/vagas/gateway`, `CANDIDATURAS_URL`, `VAGAS_URL` (endereços **privados**), `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_SENHA`, `CONTAS_ARQUIVO`, `CORS_ORIGENS` |
=======
| **Gateway** | 7531 | `PORT`, `GATEWAY_PREFIXO=/vagas/gateway`, `CANDIDATURAS_URL`, `VAGAS_URL` (endereços **privados**), `JWT_SECRET`, `CONTAS_ARQUIVO`, `CORS_ORIGENS` |
>>>>>>> 062c213 (chore: sincroniza codigo do gateway)
| **Candidaturas** | 7532 | `PORT=7532`, **`HOST=0.0.0.0`** (senão só aceita conexões da própria máquina), `JWT_SECRET`, `API_KEY`, banco |
| **Vagas** | 7533 | `PORT=7533`, `JWT_SECRET`, `DATABASE_URL` |

**O `JWT_SECRET` precisa ser exatamente o mesmo no gateway, em Vagas e em Candidaturas.** Cada serviço usa o **próprio banco**; as contas ficam em `CONTAS_ARQUIVO` (no Docker, o volume `/data`).

## Como rodar
```bash
npm install
copy .env.example .env      # Linux/Mac: cp .env.example .env   (e preencha o .env)
npm start                   # ou: npm run dev (reinicia ao salvar)
```

### Teste rápido
```bash
curl http://localhost:7531/health                         # estado de cada serviço
curl -i http://localhost:7531/vagas                       # 401: sem token
curl -X POST http://localhost:7531/auth/login -H "Content-Type: application/json" \
     -d "{\"email\":\"empresa@empresa.com\",\"senha\":\"...\"}"
```

## Testes
```bash
npm test      # 32 testes: sobem microsserviços de mentira e conferem rotas, token, permissões,
              # prefixo, 429, 502/504, CORS e health
```

## Docker e Jenkins
```bash
docker build --target test -t api-gateway:test .     # roda os testes dentro do Docker
docker compose up -d --build                         # sobe o gateway (usa o .env)
```
O `Jenkinsfile` faz: testes → imagem → deploy. Crie no Jenkins as credenciais (Secret text): `gateway-jwt-secret`, `gateway-admin-senha`, `gateway-vagas-url`, `gateway-candidaturas-url`.

## Segurança
- Segredos e endereços ficam no `.env` (fora do Git);
- Cabeçalhos `X-Usuario-*` e `x-api-key` vindos do cliente são descartados; só o gateway cria os de identidade;
- Algoritmo do JWT fixado em HS256;
- O gateway só lê o corpo de `POST /candidaturas` feito por candidato (limite de 10 KB), para garantir o `usuarioId`.
