# Caminho dos Cristais (roguelike de demonstração)

Jogo de navegador feito com os dados e sprites desta API. Com o servidor rodando, abra `http://localhost:3000/roguelike/`.

É um projeto de fã com fórmulas simplificadas. Não reproduz todas as mecânicas de Final Fantasy V.

## A jornada

- Cada run tem 12 encontros num mapa com rotas ramificadas: batalhas, elites (★), acampamentos, lojas, eventos, tesouros e aliados.
- Os encontros 3, 6, 9 e 12 são guardiões de cristal, sempre na mesma ordem.
- Bartz começa sozinho como Aventureiro. Lenna, Faris e Krile podem ser recrutados no mapa, até quatro integrantes.
- O combate usa ATB: quando a barra enche, escolha Atacar, Magia, Habilidades, Item ou Defender e confirme o alvo. O tempo para enquanto alguém está pronto.

## Combate

- **Formações variadas**: os inimigos vêm do bestiário real e ficam mais fortes conforme a run avança. A partir do encontro 3 aparecem grupos com monstros diferentes. HP e dano variam conforme os status originais do monstro.
- **Fraquezas elementais**: Fogo, Gelo e Raio (magias negras e as invocações Ifrit, Shiva e Ramuh) causam dano dobrado contra monstros fracos a esse elemento. A fraqueza aparece no painel de inimigos depois de descoberta ou depois que o monstro é derrotado.
- **Críticos**: ataques físicos podem causar dano dobrado. A chance aumenta com a agilidade.
- **Elites** usam *Golpe furioso* a cada três ações. **Guardiões** usam um ataque em área próprio a cada três ações e ficam furiosos (mais rápidos) abaixo de metade do HP.

## Progressão

- **Durante a run**: gil, itens, equipamentos, relíquias, magias compradas ou ganhas em pergaminhos e ABP. Com 30 ABP, um personagem pode levar o comando daquele job para outro.
- **Entre runs**: Pontos de Job (PJ), jobs aprendidos por personagem, aliados registrados e vagas iniciais. Guardiões revelam jobs, que depois são comprados com PJ no menu *Aprender jobs / Vagas*.
- **Níveis de Cristal**: vencer uma jornada desbloqueia o próximo nível de dificuldade (até 5), escolhido em *Nova jornada*. Cada nível aumenta HP e dano dos inimigos e acrescenta regras, como acampamentos que curam menos e guardiões que começam furiosos.
- **Bestiário e recordes** (menu do título): monstros encontrados e derrotados, fraquezas conhecidas, jornadas vencidas, maior golpe e vitória mais rápida. A tela final de cada run mostra batalhas, dano causado, críticos, fraquezas exploradas e tempo.

## Controles

| Tecla | Ação |
|-------|------|
| ↑ ↓ ← → | Navegar |
| Enter | Confirmar |
| Esc | Pausar / voltar |
| I | Mochila e equipamento |
| J | Jobs entre encontros |
| M | Mapa (pausa o combate) |

## Detalhes técnicos

- Arquivos em `public/roguelike/`. O jogo lê `/data/*.json` e `/img/*` do próprio servidor.
- `threats.js` contém formações, fraquezas, habilidades inimigas, Níveis de Cristal, bestiário e recordes.
- O save da run, o perfil (PJ, jobs, bestiário, recordes) e as configurações ficam no `localStorage`, em chaves separadas. Saves antigos são migrados automaticamente.
- Os personagens usam a animação do job atual (Cavaleiro, Monge, Ladrão, Invocador, Ninja, Dragoon e Samurai) em `images/jobs/<job>/charN_<pose>.gif`. Magos Branco, Negro, Vermelho e do Tempo ainda usam o sprite de Aventureiro, porque os GIFs desses jobs no repositório são páginas de erro.
- Apenas os GIFs de monstros com cabeçalho válido são usados. Muitos arquivos em `images/monsters/` são páginas HTML salvas por engano.
- Os nomes exibidos dos personagens ficam em `public/roguelike/config.js`, separados dos IDs e das pastas de sprites.
- Testes: `npm run test:roguelike`.
- Sons de menu são sintetizados. Não há áudio extraído do jogo original. A fonte VT323 usa licença OFL (`public/roguelike/assets/OFL.txt`) e o visual das janelas toma como referência o [Final-Fantasy-CSS](https://github.com/cafeTechne/Final-Fantasy-CSS).
