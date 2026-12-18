// All game modules. New games: add the import here.
import ludo from './ludo.js';
import boards from './boards.js';
import football from './football.js';
import cards from './cards.js';
import extra from './extra.js';
import casino from './casino.js';
import cards2 from './cards2.js';
import duel from './duel.js';
import quiz from './quiz.js';
import outdoor from './outdoor.js';
import prophunt from './prophunt.js';
export default function allGames() { return [ludo, ...boards, football, ...cards, ...casino, ...cards2, ...duel, ...quiz, ...extra, ...outdoor, ...prophunt]; }
