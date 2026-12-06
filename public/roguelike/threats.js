/* Threats and meta progression: mixed enemy formations from the real bestiary,
   elemental weaknesses, critical hits, elite/guardian skills, Crystal Levels
   (optional difficulty), a persistent bestiary and run records. */

// ---------- Elements ----------
const elementNames={fire:'Fogo',ice:'Gelo',lightning:'Raio',water:'Água',holy:'Sagrado',poison:'Veneno',wind:'Vento',earth:'Terra'};
const weaknessAliases={fire:'fire',ice:'ice',lightning:'lightning',thunder:'lightning',water:'water',holy:'holy',poison:'poison',wind:'wind',earth:'earth','地':'earth'};
const spellElements={
  spell_b001:'fire',spell_b002:'fire',spell_b003:'fire',
  spell_b004:'ice',spell_b005:'ice',spell_b006:'ice',
  spell_b007:'lightning',spell_b008:'lightning',spell_b009:'lightning',
  spell_s001:'fire',spell_s002:'ice',spell_s003:'lightning'
};
function monsterWeaknesses(monster){
  return [...new Set(String(monster?.weakness?.en||'').split(/[,/]/).map(s=>weaknessAliases[s.trim().toLowerCase()]).filter(Boolean))];
}
function actionElement(action){return action?.startsWith?.('spell:')?spellElements[action.slice(6)]||null:null;}
function weaknessLabel(monster){return monsterWeaknesses(monster).map(e=>elementNames[e]).join(', ')||'Nenhuma';}

// ---------- Persistent bestiary and records (stored in the profile) ----------
function ensureMeta(){
  profile.bestiary||={};
  profile.records||={runs:0,wins:0,bestFloor:0,bestHit:0,fastestWin:null,defeated:0};
  if(!Number.isInteger(profile.crystalLevel))profile.crystalLevel=0;
}
function bestiaryEntry(id){ensureMeta();return profile.bestiary[id]||={seen:0,defeated:0,weakKnown:false};}
function weaknessKnown(monster){return !!profile.bestiary?.[monster.id]?.weakKnown;}
function revealWeakness(monster){const entry=bestiaryEntry(monster.id);if(!entry.weakKnown){entry.weakKnown=true;saveProfile();return true;}return false;}

// ---------- Crystal Levels (optional difficulty) ----------
const crystalLevels=[
  {name:'Cristal sereno',detail:'Dificuldade padrão.'},
  {name:'Cristal inquieto',detail:'Inimigos com +15% HP e +10% dano.'},
  {name:'Cristal rachado',detail:'+30% HP, +20% dano. Elites agem mais rápido.'},
  {name:'Cristal sombrio',detail:'+45% HP, +30% dano. Acampamentos curam menos.'},
  {name:'Cristal em fúria',detail:'+60% HP, +40% dano. Guardiões começam furiosos.'},
  {name:'Cristal do Vazio',detail:'+75% HP, +50% dano. Para quem já domina a jornada.'}
];
let setupCrystalLevel=0;
function runLevel(){return Math.max(0,Math.min(crystalLevels.length-1,run?.crystalLevel||0));}
function levelHp(){return 1+.15*runLevel();}
function levelDamage(){return 1+.1*runLevel();}
function restFraction(){return runLevel()>=3?.35:.45;}

// ---------- Formations ----------
const guardianOrder=['boss_315','boss_306','boss_132','boss_229'];
const guardianSkills={
  boss_315:{name:'Terremoto',power:.7},boss_306:{name:'Canhão Solar',power:.8},
  boss_132:{name:'Lâmina dupla',power:.75},boss_229:{name:'Maldição das Trevas',power:.85}
};
let formationCache=null;
function formationPool(){
  if(formationCache)return formationCache;
  const m=data.monsters,list=[...m.world_one_enemies,...m.world_two_enemies,...m.world_three_enemies];
  const seen=new Set();
  formationCache=list.filter(x=>validSpriteIds.has(x.id)&&!seen.has(x.id)&&seen.add(x.id)).sort((a,b)=>(a.level||0)-(b.level||0));
  return formationCache;
}
function guardianFor(floor){
  const all=Object.values(data.monsters.bosses).filter(Array.isArray).flat();
  const id=guardianOrder[Math.max(0,Math.min(3,Math.floor(floor/3)-1))];
  return all.find(b=>b.id===id)||all.find(b=>validSpriteIds.has(b.id))||all[0];
}
/** Picks distinct monsters near the current tier of the bestiary. */
function pickMonsters(count,kind,random=Math.random){
  const pool=formationPool();if(!pool.length)return [];
  const progress=Math.max(0,Math.min(1,(run.floor-1)/11));
  const center=Math.round(progress*(pool.length-1)*.85)+(kind==='elite'?3:0);
  const lo=Math.max(0,Math.min(pool.length-6,center-3)),window=pool.slice(lo,lo+7);
  const choices=[...window];
  for(let i=choices.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[choices[i],choices[j]]=[choices[j],choices[i]];}
  return Array.from({length:count},(_,i)=>choices[i%choices.length]);
}
function rankOf(monster,field){
  const pool=formationPool(),values=pool.map(m=>m[field]||0).sort((a,b)=>a-b);
  if(values.length<2)return .5;
  return values.filter(v=>v<(monster[field]||0)).length/(values.length-1);
}
function makeEnemy(monster,kind,count){
  const base=(55+run.floor*20)*(kind==='boss'?2.1:kind==='elite'?1.5:1);
  const share=count>=3?.72:count===2?.9:1;
  const hpVar=kind==='boss'?1:.85+.3*rankOf(monster,'hp');
  const party=1+(run.members.length-1)*.6;
  const hp=Math.max(1,Math.round(base*share*hpVar*party*levelHp()));
  const atkVar=kind==='boss'?1:.9+.2*rankOf(monster,'attack');
  const damage=Math.round((12+run.floor*3)*atkVar*(count>=3?.85:1)*levelDamage());
  const enemy={...monster,hp,maxHp:hp,atb:0,damage,stolen:false,rank:kind==='normal'?'normal':kind,actions:0,enraged:false};
  if(kind==='boss'){enemy.skill=guardianSkills[monster.id]||{name:'Fúria do Guardião',power:.75};if(runLevel()>=4)enemy.enraged=true;}
  return enemy;
}
function buildFormation(kind,random=Math.random){
  if(kind==='boss')return [makeEnemy(guardianFor(run.floor),'boss',1)];
  if(kind==='elite'){
    const [leader,minion]=pickMonsters(2,'elite',random);
    const list=[makeEnemy(leader,'elite',1)];
    if(run.floor>6&&minion&&minion.id!==leader.id)list.push(makeEnemy(minion,'normal',2));
    return list;
  }
  const count=run.floor<=2?1:run.floor<=6?2:(random()<.5?2:3);
  return pickMonsters(count,'normal',random).map(m=>makeEnemy(m,'normal',count));
}

// ---------- Enemy turns ----------
function enemySpeed(enemy){
  return 22*(enemy.slow?.5:1)*(enemy.enraged?1.3:1)*(enemy.rank==='elite'&&runLevel()>=2?1.15:1);
}
/** Resolves one enemy action. Returns false when the party was wiped. */
function enemyAct(enemy){
  enemy.actions=(enemy.actions||0)+1;
  const alive=run.members.filter(m=>m.hp>0);if(!alive.length)return false;
  let skill=null;
  if(enemy.rank==='boss'&&enemy.actions%3===0)skill={...enemy.skill,all:true};
  else if(enemy.rank==='elite'&&enemy.actions%3===0)skill={name:'Golpe furioso',power:1.7};
  const victims=skill?.all?alive:[alive[Math.floor(Math.random()*alive.length)]];
  const targets=victims.map(victim=>{
    const stats=playerStats(victim);
    const miss=!skill?.all&&Math.random()*100<stats.evasion;
    const d=miss?0:E.damage(enemy.damage,stats.defense,(skill?.power||1)*(victim.guard?.4:1));
    victim.hp=Math.max(0,victim.hp-d);
    return {side:'ally',index:run.members.indexOf(victim),hp:-d,mp:0,label:d?String(d):'ERROU'};
  });
  const name=nameOf(enemy.name);
  queueBattleEffect({source:{side:'enemy',index:run.enemies.indexOf(enemy)},name,command:skill?skill.name:'Ataque',kind:'attack',targets});
  if(skill)log(`${name} usa ${skill.name}! ${targets.map(t=>`${run.members[t.index].name}: ${-t.hp}`).join(', ')}.`);
  else log(`${name} ataca ${run.members[targets[0].index].name}: ${-targets[0].hp} de dano.`);
  return !run.members.every(m=>m.hp===0);
}
/** Guardians become furious under half HP. */
function checkEnrage(){
  for(const enemy of run.enemies)if(enemy.rank==='boss'&&!enemy.enraged&&enemy.hp>0&&enemy.hp<enemy.maxHp/2){enemy.enraged=true;log(`${nameOf(enemy.name)} fica furioso! Sua velocidade aumenta.`);}
}

// ---------- Player damage modifiers ----------
let hitTags={};
function critChance(stats){return Math.min(.25,.06+(stats.agility||0)*.004);}
/** Applies critical hits (physical) or weakness (elemental) to raw damage. */
function modifyDamage(action,enemy,d,stats){
  const element=actionElement(action);
  const index=run.enemies.indexOf(enemy);
  if(element&&monsterWeaknesses(enemy).includes(element)){
    d=Math.round(d*2);hitTags[index]='FRACO!';run.stats.weakHits++;
    if(revealWeakness(enemy))log(`Fraqueza descoberta: ${nameOf(enemy.name)} é fraco contra ${elementNames[element]}.`);
  }else if(action==='attack'&&Math.random()<critChance(stats)){
    d=Math.round(d*2);hitTags[index]='CRÍTICO!';run.stats.crits++;
  }
  recordHit(d);return d;
}
function tagLastEffect(){
  const effect=battleEffects[battleEffects.length-1];
  if(effect)effect.targets.forEach(t=>{if(t.side==='enemy'&&hitTags[t.index])t.label=`${t.label} ${hitTags[t.index]}`;});
  hitTags={};
}

// ---------- Run statistics ----------
function ensureStats(state){state.stats||={battles:0,damage:0,maxHit:0,crits:0,weakHits:0,defeated:0,gil:0,startedAt:Date.now()};return state.stats;}
function recordHit(d){ensureStats(run);run.stats.damage+=Math.max(0,d);run.stats.maxHit=Math.max(run.stats.maxHit,d);}
function recordVictory(){
  ensureStats(run);run.stats.battles++;
  for(const enemy of run.enemies){const entry=bestiaryEntry(enemy.id);entry.defeated++;entry.weakKnown=true;run.stats.defeated++;}
  saveProfile();
}
function recordEncounterSeen(){for(const enemy of run.enemies)bestiaryEntry(enemy.id).seen++;saveProfile();}
function finishRun(){
  ensureMeta();ensureStats(run);
  if(run.recorded||!['won','lost'].includes(run.phase))return;
  run.recorded=true;const r=profile.records,elapsed=Math.round((Date.now()-run.stats.startedAt)/1000);
  r.runs++;r.bestFloor=Math.max(r.bestFloor,run.phase==='won'?12:Math.max(0,run.floor-1));r.bestHit=Math.max(r.bestHit,run.stats.maxHit);r.defeated+=run.stats.defeated;
  run.stats.elapsed=elapsed;
  if(run.phase==='won'){
    r.wins++;if(!r.fastestWin||elapsed<r.fastestWin)r.fastestWin=elapsed;
    if(runLevel()>=profile.crystalLevel&&profile.crystalLevel<crystalLevels.length-1){profile.crystalLevel++;run.levelUnlocked=profile.crystalLevel;}
  }
  saveProfile();save();
}
function formatTime(seconds){if(!seconds&&seconds!==0)return '—';const m=Math.floor(seconds/60),s=seconds%60;return `${m}min ${String(s).padStart(2,'0')}s`;}
function runSummary(){
  ensureMeta();const s=ensureStats(run),r=profile.records;
  const unlocked=run.levelUnlocked?`<p class="level-unlocked">Novo nível desbloqueado: ${escapeHtml(crystalLevels[run.levelUnlocked].name)}!</p>`:'';
  return `${unlocked}<dl class="run-stats"><dt>Batalhas vencidas</dt><dd>${s.battles}</dd><dt>Inimigos derrotados</dt><dd>${s.defeated}</dd><dt>Dano causado</dt><dd>${s.damage}</dd><dt>Maior golpe</dt><dd>${s.maxHit}</dd><dt>Críticos / Fraquezas</dt><dd>${s.crits} / ${s.weakHits}</dd><dt>Tempo</dt><dd>${formatTime(s.elapsed)}</dd><dt>Nível de cristal</dt><dd>${escapeHtml(crystalLevels[runLevel()].name)}</dd></dl><p class="dialog-note">Recordes: ${r.wins}/${r.runs} jornadas vencidas · melhor golpe ${r.bestHit} · vitória mais rápida ${formatTime(r.fastestWin)}</p>`;
}

// ---------- UI helpers ----------
function enemyWeakTag(enemy){
  if(!weaknessKnown(enemy))return '<small class="enemy-weak unknown">Fraqueza: ???</small>';
  return `<small class="enemy-weak">Fraqueza: ${escapeHtml(weaknessLabel(enemy))}</small>`;
}
function crystalLevelSelect(){
  ensureMeta();if(profile.crystalLevel<1)return '<p class="dialog-note">Vença uma jornada para desbloquear os Níveis de Cristal (dificuldade extra).</p>';
  setupCrystalLevel=Math.min(setupCrystalLevel,profile.crystalLevel);
  return `<label class="setup-level">Nível de cristal<select id="crystal-level">${crystalLevels.slice(0,profile.crystalLevel+1).map((l,i)=>`<option value="${i}" ${i===setupCrystalLevel?'selected':''}>${i} · ${escapeHtml(l.name)}</option>`).join('')}</select></label><p class="dialog-note">${escapeHtml(crystalLevels[setupCrystalLevel].detail)}</p>`;
}
function bindCrystalLevel(){const el=app.querySelector('#crystal-level');if(el)el.onchange=()=>{setupCrystalLevel=Math.max(0,Math.min(profile.crystalLevel,Number(el.value)||0));render();};}
function bestiaryContent(){
  ensureMeta();const pool=[...formationPool(),...guardianOrder.map(id=>Object.values(data.monsters.bosses).filter(Array.isArray).flat().find(b=>b.id===id)).filter(Boolean)];
  const known=pool.filter(m=>profile.bestiary[m.id]?.seen||profile.bestiary[m.id]?.defeated);
  const r=profile.records;
  return `<p class="meta-wallet">${known.length}/${pool.length} monstros registrados · ${r.wins}/${r.runs} jornadas vencidas</p><div class="bestiary-grid">${pool.map(m=>{const e=profile.bestiary[m.id];if(!e?.seen&&!e?.defeated)return `<div class="bestiary-card unknown"><span class="bestiary-sprite">?</span><b>???</b></div>`;return `<div class="bestiary-card"><img src="/img/monsters/${escapeHtml(m.id)}.gif" alt=""><b>${escapeHtml(nameOf(m.name))}</b><small>Derrotado ${e.defeated}× · Fraqueza: ${e.weakKnown?escapeHtml(weaknessLabel(m)):'???'}</small></div>`;}).join('')}</div>${shellButton('back','Voltar')}`;
}
