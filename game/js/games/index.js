// All game modules. New games: add the import here.
import ludo from './ludo.js';
import boards from './boards.js';
import football from './football.js';
import cards from './cards.js';
import extra from './extra.js';
import casino from './casino.js';
import quiz from './quiz.js';
import outdoor from './outdoor.js';
import prophunt from './prophunt.js';
export default function allGames() { return [ludo, ...boards, football, ...cards, ...casino, ...quiz, ...extra, ...outdoor, ...prophunt]; }
