/** Quality shelf: exactly 7 featured games, covers exist, registry wired. */
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const hub = fs.readFileSync(path.join(root,'client/src/modules/coplay/CoPlayGamesHub.jsx'),'utf8');
const reg = fs.readFileSync(path.join(root,'client/src/modules/coplay/games/builtinGames.js'),'utf8');
const lazy = fs.readFileSync(path.join(root,'client/src/modules/coplay/games/BuiltinGame.jsx'),'utf8');
let p=0,f=0; const t=(n,c)=>{c?p++:(f++,console.log('FAIL',n))};
const m = hub.match(/FEATURED_GAME_IDS = \[([^\]]+)\]/);
const ids = m ? [...m[1].matchAll(/'([^']+)'/g)].map(x=>x[1]) : [];
t('exactly 7 featured', ids.length===7);
for (const id of ['metro-rush','pen-fight-3d','penguin-knockout','seven-stones'])
  t(`featured ${id}`, ids.includes(id));
for (const id of ids) {
  t(`cover ${id}`, fs.existsSync(path.join(root,`client/public/games/covers/${id}.svg`)));
  t(`catalog ${id}`, hub.includes(`id: '${id}'`));
  t(`builtin ${id}`, reg.includes(`'${id}'`));
  t(`lazy ${id}`, lazy.includes(`'${id}':`));
}
t('grid cards', hub.includes('coplay-shelf-grid') && hub.includes('coplay-thumb-card'));
t('webp covers', ['metro-rush','pen-fight-3d','penguin-knockout','seven-stones','lantern-dash','monsoon-circuit','kindred-elements'].every(id=>hub.includes(`/games/covers/${id}.webp`)));
t('categories', ['3d','multiplayer','casual','racing'].every(c=>hub.includes(`['${c}',`)));
t('search filters featured only', hub.includes('FEATURED_GAMES.filter'));
console.log(`quality_shelf: ${p} passed, ${f} failed`);
process.exit(f?1:0);
