import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
const folder = process.argv[2];
if (!folder) throw new Error('From web run node scripts/seed-menu.mjs /path/to/twiggy_genie_v1');
const read = name => JSON.parse(readFileSync(join(folder,name+'.json'),'utf8'));
const restaurants = read('restaurants').map(r => {
  const copy = {...r};
  delete copy.description;
  return copy;
});
const dishes = read('dishes');
if (restaurants.length!==120 || dishes.length!==3000) throw new Error('Expected v1 dataset');
writeFileSync('src/app/catalogue.json',JSON.stringify({restaurants,dishes}),{flag:'wx'});
