// All game modules. New games: add the import here.
import ludo from './ludo.js';
import boards from './boards.js';
import football from './football.js';
import cards from './cards.js';
import extra from './extra.js';
export default function allGames() { return [ludo, ...boards, football, ...cards, ...extra]; }
