// All game modules. New games: add the import here.
import ludo from './ludo.js';
import boards from './boards.js';
import football from './football.js';
import uno from './uno.js';
import extra from './extra.js';
export default function allGames() { return [ludo, ...boards, football, uno, ...extra]; }
