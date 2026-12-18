// Rules for every game (shown via "Rules" in the games menu and in the game windows)
export const RULES = {
  ludo: `Goal: bring all 3 of your pieces from your house into your goal.
• Right-click the die in the middle to roll, then right-click the piece you want to move (auto-move).
• You need a 6 to bring a piece out onto your start field. If none of your pieces is on the board, you get 2 tries to roll the 6.
• Pity rule: if you had no piece on the board for 3 turns in a row, one piece comes out by itself at the start of your 4th turn.
• A 6 lets you roll again.
• Landing on an opponent kicks him back into his house. You cannot land on your own piece.
• In the goal you must hit the field exactly and cannot jump over pieces.
• Seats: in the Games panel choose Me / Bot / free for each colour. As soon as somebody sits you play in turns – the banner at the top shows whose turn it is. After 60 seconds without playing, the next one goes.`,
  schach: `Normal chess rules, white starts. It is a real board: you drag the pieces yourself and the game does not check the moves – play fair.
• Pawns that reach the last row become a queen: take one from the side.
• Check, checkmate, castling and en passant work like in real chess – you do them by hand.
• The game ends with checkmate or when someone gives up.`,
  muehle: `Mill (Nine Men's Morris). Real board: you move the stones yourself, the game does not check the moves.
• Take turns placing your 9 stones on free points, then move them along the lines to a neighbouring free point.
• Three in a row along a line = a mill: remove one stone of your opponent (if possible not one from a mill).
• With only 3 stones left you may jump anywhere.
• Whoever has only 2 stones left or cannot move loses.`,
  reversi: `Reversi / Othello. Right-click an empty field to place a stone of the colour whose turn it is (or drag one from the piles). Black starts.
• You may only place where you enclose at least one line of the other colour (horizontal, vertical or diagonal) – everything enclosed flips to your colour automatically.
• Rings on the board show where the colour whose turn it is may place a stone.
• Turns alternate automatically (banner at the top). If you cannot move, the other colour plays again. After 60 seconds the other colour may move.
• When nobody can move anymore, the colour with more stones wins.`,
  ttt: `Tic-Tac-Toe: X and O take turns placing on the 3×3 field. Three in a row (row, column or diagonal) wins. Full board without a row = draw.`,
  '4gewinnt': `Connect Four: drop red and yellow discs in turns. The first one with 4 in a row (horizontal, vertical or diagonal) wins.`,
  fussball: `Football: score in the opponent's goal.
• Walk into the ball to dribble it 1 field.
• Right-click the ball = long shot (5 fields) away from you.
• With the auto-kick lever on, the ball is kicked automatically when you run into it.`,
  uno: `UNO: get rid of all your cards.
• Play a card with the same colour or number/symbol as the top card. Wild cards fit always (choose a colour).
• +2 / +4: the next player draws, Skip and Reverse do what they say.
• Cannot play? Draw a card.
• House rules (set before the round): draw until you can play, stacking +2/+4, 7-0 swap, jump-in, forced play.
• Add bots with "+ Bot".`,
  maumau: `Mau Mau: get rid of all your cards.
• Play the same suit or the same rank as the top card.
• 7 = the next player draws 2 (can be stacked with another 7), 8 = the next player is skipped, Jack = play on anything and wish a suit.
• Cannot play? Draw one card.`,
  schwimmen: `Schwimmen (31): collect cards of one suit worth as close to 31 as possible.
• On your turn swap one card or all three with the open cards on the table, or pass.
• When you are happy, knock – everybody gets one more turn.
• Ace = 11, pictures = 10. Three of a kind = 30.5. Lowest hand loses a life.`,
  blackjack: `Blackjack: get closer to 21 than the dealer without going over.
• Hit = take a card, Stand = stop.
• Ace = 1 or 11, pictures = 10.
• The dealer draws until he has at least 17. Over 21 = bust.`,
  kniffel: `Kniffel (Yahtzee): roll 5 dice up to 3 times per turn, keep the ones you want between the rolls.
• After the rolls you must fill one box of your score sheet (or cross one out).
• Upper section: sum of the chosen number (63+ points there = 35 bonus). Lower section: 3/4 of a kind, full house (25), small straight (30), large straight (40), Kniffel = 5 equal (50), chance.
• Highest total after all boxes wins.`,
  battleship: `Battleship: place your fleet on your grid, then take turns shooting at the enemy grid.
• A hit means you shoot again. A ship is sunk when all its fields are hit.
• Whoever sinks the whole enemy fleet first wins.`,
  poker: `Poker (Texas Hold'em): everybody gets 2 hidden cards, 5 community cards are opened (3 + 1 + 1).
• Betting rounds: check, call, raise or fold. Blinds 10/20, everybody starts with 1000 chips.
• Best 5-card hand out of your 2 cards and the 5 on the table wins the pot.
• Ranking: high card < pair < two pair < three of a kind < straight < flush < full house < four of a kind < straight flush.`,
  skipbo: `Skip-Bo: be the first to empty your stock pile.
• Build the 4 piles in the middle from 1 up to 12 (a full pile is cleared).
• Play from your hand, the top of your stock pile or your 4 discard piles. Skip-Bo cards are jokers.
• End your turn by putting one hand card on one of your discard piles. You refill to 5 cards at the start of your turn.`,
  phase10: `Phase 10: complete the 10 phases in order.
• Draw a card (deck or discard pile), try to lay down your current phase (sets, runs or one colour), then discard one card.
• After laying down your phase you may add cards to any laid group.
• The round ends when someone has no cards left. Who finished their phase moves on. First to complete phase 10 wins.`,
  duel: `Tibia Duel: 2 players (or you vs. a bot). Every round both choose a spell secretly, then both are cast at once.
• Spells cost mana, you regain 8 mana every round. Mana potion = +mana.
• Attack spells deal damage, heal restores HP, Magic Shield halves damage (not twice in a row), Haste lets you dodge.
• Bring the other one to 0 HP to win.`,
  hangman: `Hangman: guess the word letter by letter.
• A correct letter scores points and you guess again, a wrong letter passes the turn.
• You can try to solve the whole word – a wrong guess costs 2 mistakes.
• 8 mistakes and the man hangs. Someone can set a secret word before the round.`,
  rps: `Rock Paper Scissors: both players choose secretly, then it is revealed.
• Rock beats scissors, scissors beat paper, paper beats rock. Same choice = draw.
• First to 3 points wins. Play against a bot with "+ Bot".`,
  quiz: `Quiz Show: pull the lever in the quiz hall to start.
• A question with 4 answers appears. Stand on field A, B, C or D before the time runs out.
• Right answer = points. Most points after all questions wins.`,
  memory: `Memory: flip two cards per turn. A pair stays open and you may go again, otherwise the cards turn back and the next player goes.
• Most pairs wins. Can be played from anywhere via the games menu (Open).`,
  mines: `Minesweeper: right-click a field to open it. The number shows how many mines touch that field.
• Ctrl+right-click (or /flag) puts a flag on a suspected mine.
• Open every field without a mine to win – opening a mine ends the round.`,
  dame: `Checkers: pieces move diagonally forward one field. Jump over an enemy piece to capture it (several jumps in a row are allowed).
• Reaching the last row makes a king (right-click = crown), kings move forward and backward.
• Whoever has no pieces or moves left loses.`,
  gomoku: `Five in a Row (Gomoku): 2 players, one takes the white stones, the other the black stones.
• Take turns placing one stone on a free field.
• The first one with 5 stones in a row (horizontal, vertical or diagonal) wins.`,
  bomber: `Bomberman: press SPACE in the arena to drop a bomb.
• Bombs explode after a short time in a cross and destroy crates.
• Don't get hit by an explosion – the last one standing wins. Pull the lever for a new round.`,
  tag: `Tag (catch me): /tag start begins the game. The tagged player has to touch someone else – then that player is "it". /tag stop ends it.`,
  fishing: `Fishing: right-click the pond water to cast. When the water bubbles, right-click again quickly to catch the fish.
• Lever = 2-minute contest, most fish wins.
• Fishing duel lever: first to 10 fish wins.`,
  maze: `Maze race: pull the lever at the entrance. The first one who reaches the treasure chest wins. Every round has a new maze.`,
  race: `Race track: pull the lever to start. Drive 2 laps around the track through all checkpoints.
• Everybody drives at the same race speed (the overworld walking speed does not count here). Mud slows you down, energy fields give a boost. First over the finish line wins.`,
  snake: `Snake / Tron: you move by yourself, steer with the arrow keys.
• Tron mode: you leave an endless trail – whoever hits a trail or wall is out.
• Snake mode: eat apples to grow. Last one alive wins.`,
  prophunt: `Prop Hunt: hiders and seekers.
• Hiders: right-click furniture in the house to turn into it and stay still.
• Seekers wait in the cage at first, then right-click suspicious objects to find the hiders.
• Seekers win if they find everybody in time, otherwise the hiders win.`,
};
export function rulesFor(id, help) { return RULES[id] || help || 'No rules written yet.'; }
