# Final Fantasy V API

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green.svg)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4-blue.svg)](https://expressjs.com/)

API REST com os dados de **Final Fantasy V**: jobs, personagens, magias, equipamentos, itens, monstros e habilidades. Os textos estão em **português e inglês**.

| Página | Endereço | O que é |
|--------|----------|---------|
| Início | `/` | Página inicial com links e um explorador de endpoints ao vivo |
| Documentação | `/api` | Lista de endpoints e totais em JSON |
| Wiki | `/wiki/` | Enciclopédia interativa (bestiário, jobs, magias...) |
| Roguelike | `/roguelike/` | *Caminho dos Cristais*, um jogo de demonstração feito com os dados da API ([detalhes](docs/ROGUELIKE.md)) |

## Dados disponíveis

| Categoria | Registros | Endpoint base |
|-----------|-----------|---------------|
| Jobs | 26 | `/api/jobs` |
| Personagens + NPCs | 5 + 8 | `/api/characters` |
| Magias (7 escolas) | 125 | `/api/magic` |
| Equipamentos | 200 | `/api/equipment` |
| Itens | 64 | `/api/items` |
| Monstros (inimigos, chefes, invocações, especiais) | 360 | `/api/monsters` |
| Habilidades | 71 | `/api/abilities` |

Os totais atualizados ficam em `GET /api` e `GET /api/stats`.

## Instalação

```bash
git clone https://github.com/paulor8bit/ff5-api.git
cd ff5-api
npm install
npm start          # http://localhost:3000
npm run dev        # com auto-reload (nodemon)
```

A porta pode ser alterada com a variável `PORT`.

## Convenções

- **Busca**: ignora maiúsculas e acentos e considera os nomes em pt-BR e em inglês (`?q=pocao` encontra "Poção").
- **Paginação**: `?limit=N&offset=N` nas rotas `/all` e em `/api/search`.
- **Ordenação**: `?sort=campo&order=asc|desc` nas rotas `/all` (ex.: `sort=hp`, `sort=attack`, `sort=name`).
- **Faixas numéricas**: `?min_<campo>=` e `?max_<campo>=` (ex.: `min_level=30`, `max_mp_cost=10`).
- **IDs amigáveis**: muitas rotas aceitam o ID ou o nome, como `/api/jobs/job_002`, `/api/jobs/knight` e `/api/jobs/cavaleiro`.
- **Erros**: recursos inexistentes devolvem `404` em JSON; parâmetros inválidos devolvem `400`.

Rotas de lista com filtros respondem no formato:

```json
{ "total": 86, "count": 3, "offset": 0, "limit": 3, "results": [ ... ] }
```

## Endpoints

### Geral

```
GET /api                         Documentação e totais
GET /api/health                  Status do servidor
GET /api/stats                   Estatísticas (maior HP, armas mais fortes, fraquezas...)
GET /api/id/:id                  Qualquer registro pelo ID (ex: monster_004, spell_w001)
GET /api/random/:type?count=N    Registro aleatório (jobs, monsters, spells, items...)
GET /api/search?q=termo          Busca global
GET /api/search?q=termo&type=monsters&limit=10
```

Tipos aceitos na busca: `jobs`, `characters`, `npcs`, `monsters`, `bosses`, `magic`, `equipment`, `weapons`, `armor`, `items`, `abilities`.

### Jobs

```
GET /api/jobs?crystal=&q=        Todos os jobs, com filtros opcionais
GET /api/jobs/:id                Por ID ou nome (job_002, knight, cavaleiro)
GET /api/jobs/crystal/:crystal   vento|wind, agua|water, fogo|fire, terra|earth, padrao, gba
GET /api/jobs/:id/abilities      Habilidades do job
GET /api/jobs/:id/equipment      Equipamentos que o job pode usar
```

### Personagens

```
GET /api/characters              Personagens jogáveis
GET /api/characters/:id          Por ID ou nome (char_001, bartz)
GET /api/characters/npcs         NPCs
GET /api/characters/npcs/:id     NPC específico
```

### Magias

```
GET /api/magic                   Resumo das escolas
GET /api/magic/all               Todas, com filtros: school, q, level, min_mp_cost, max_mp_cost
GET /api/magic/:school           white, black, time, summon, blue, song, terrain
GET /api/magic/spell/:id         Por ID ou nome (spell_w001, cure)
```

### Equipamentos

```
GET /api/equipment               Resumo
GET /api/equipment/all           Filtros: category (weapon|armor|legendary), type, job, q,
                                 min_attack, min_defense, min_evasion, max_price...
GET /api/equipment/weapons       Armas agrupadas por tipo
GET /api/equipment/weapons/:type swords, katanas, spears, axes, daggers, rods, staves, bells,
                                 whips, bows, harp, fists, boomerangs, throwing
GET /api/equipment/armor         Armaduras agrupadas por tipo
GET /api/equipment/armor/:type   shields, helmets, armor_body (ou body), accessories
GET /api/equipment/legendary     Armas lendárias
GET /api/equipment/item/:id      Equipamento específico
```

### Itens

```
GET /api/items                   Resumo das categorias
GET /api/items/all?category=&q=  Todos os itens
GET /api/items/:category         recovery, offensive (ou battle), stat (ou boosters), key, elemental, rare
GET /api/items/:id               Item específico (item_r001)
```

### Monstros

```
GET /api/monsters                Resumo
GET /api/monsters/all            Filtros: world, kind (enemy|boss|summon|special), q, weakness,
                                 location, min_level, max_level, min_hp, max_hp, min_exp, min_gil
GET /api/monsters/world/:n       Inimigos do mundo 1, 2 ou 3
GET /api/monsters/bosses         Chefes agrupados
GET /api/monsters/bosses/world/:n  1, 2, 3 ou optional
GET /api/monsters/notable        Monstros notáveis
GET /api/monsters/summons        Invocações
GET /api/monsters/special        Encontros especiais
GET /api/monsters/:id            Por ID ou nome em inglês (boss_001, omega)
```

### Habilidades

```
GET /api/abilities               Resumo
GET /api/abilities/all           Filtros: category (command|support|innate), job, q, max_abp_cost
GET /api/abilities/command       Comandos
GET /api/abilities/support       Suporte
GET /api/abilities/innate        Inatas
GET /api/abilities/job/:job      Por job
GET /api/abilities/:id           Habilidade específica
```

### Imagens e arquivos brutos

```
GET /api/images/id/:image_id     Resolve o image_id dos registros para o sprite
GET /api/images/map              Mapa image_id → arquivo
GET /api/images/list             Imagens disponíveis
GET /api/images/:pasta/:arquivo  Arquivo de imagem
GET /data/:arquivo.json          JSON bruto da pasta json/
GET /img/:caminho                Imagem bruta da pasta images/
```

Registros individuais (`/api/jobs/:id`, `/api/monsters/:id`...) incluem `image_url` quando têm `image_id`.

**Situação dos sprites:** 36 monstros têm GIF próprio e há 227 recortes da folha de inimigos (`img_enemy_*`), ainda sem ligação com os IDs de monstro. 324 entradas do `image_map.json` estão `null`, porque o arquivo baixado era uma página de erro 404. Também faltam as animações de Aventureiro, Mago Branco, Mago Negro, Mago Azul, Mago Vermelho, Mago do Tempo e Cavaleiro Místico em `images/jobs/`.

## Exemplos

```bash
# Os 3 chefes com mais HP
curl "http://localhost:3000/api/monsters/all?kind=boss&sort=hp&order=desc&limit=3"

# Monstros do mundo 2 fracos contra fogo
curl "http://localhost:3000/api/monsters/all?world=2&weakness=fire"

# Melhores armas para Samurai
curl "http://localhost:3000/api/equipment/all?job=samurai&sort=attack&order=desc&limit=5"

# Magias negras até 10 MP
curl "http://localhost:3000/api/magic/all?school=black&max_mp_cost=10"
```

```javascript
const res = await fetch('http://localhost:3000/api/search?q=bahamut');
const { total_results, results } = await res.json();
```

```python
import requests
bosses = requests.get('http://localhost:3000/api/monsters/bosses/world/3').json()
print(bosses['total'])
```

## Testes

```bash
npm test                 # API + roguelike (não precisa do servidor rodando)
npm run test:api         # só a API
npm run test:roguelike   # só o jogo
npm run test:live        # smoke test contra um servidor já iniciado em :3000
```

## Docker e deploy

```bash
docker build -t ff5-api . && docker run -p 3000:3000 ff5-api
docker-compose up -d
```

O `server.js` exporta o app Express, então funciona na Vercel (`vercel --prod`, usando o `vercel.json` incluído), além de Railway e Render (`npm install` / `npm start`).

## Estrutura

```
ff5-api/
├── server.js          Rotas da API e servidor
├── lib/data.js        Carrega os JSONs e monta índices de busca
├── json/              Dados do jogo
├── images/            Sprites
├── public/            Página inicial e roguelike (public/roguelike/)
├── wiki/              Wiki estática
├── docs/              Documentação extra
└── tests/             Testes (node:test)
```

## Licença e créditos

Código sob licença MIT ([LICENSE](LICENSE)).

Final Fantasy V é marca registrada da Square Enix. Este é um projeto de fã, não oficial, para fins educacionais e de preservação. Dados compilados pela comunidade (FFSKY, Final Fantasy Wiki); sprites de VideoGameSprites.net e The Spriters Resource.
