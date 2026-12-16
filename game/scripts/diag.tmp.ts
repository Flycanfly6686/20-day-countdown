import { aiPlayTurn } from '../src/engine/ai';
import { encounterFor, makeCalendar, BASE_TICKETS_BY_KIND } from '../src/engine/calendar';
import { createCombat, endTurn, getCard } from '../src/engine/combat';
import { battleConfig, START_DECK, gachaPull, isChore, ticketsFor, REST_HEAL, MAX_SANITY } from '../src/engine/run';
function play(s: any) { while (s.status === 'playing' && s.turn <= 40) s = endTurn(aiPlayTurn(s)); return s; }
const seed = 1003;
const cal = makeCalendar(seed);
let deck = [...START_DECK]; let sanity = 50;
for (let day = 0; day < 10; day++) {
  const p = cal[day];
  const node = p.fixed ?? (p.options!.includes('routine') ? 'routine' : p.options!.find(o => o === 'urgent') ?? 'routine');
  const enc = encounterFor(node as any, day, seed * 97 + day);
  const b = play(createCombat(battleConfig(deck, enc.enemies, sanity, seed * 97 + day, enc.scale)));
  const chores = [...b.drawPile, ...b.hand, ...b.discard].map((c: any) => c.cardId).filter(isChore);
  console.log(day, node, enc.enemies.join('+'), 'sanity', sanity, '->', b.sanity, b.status, 'turns', b.turn, 'chores+', chores.length, 'deck', deck.length);
  if (b.status !== 'won') break;
  sanity = Math.min(MAX_SANITY, b.sanity + REST_HEAL);
  deck = [...deck, ...chores, ...gachaPull(day + 99, ticketsFor(b, BASE_TICKETS_BY_KIND[node as 'routine']).total)];
}
console.log(deck.map(c => getCard(c).name).join('、'));
