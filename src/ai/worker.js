// Runs the search away from the page, so that animation stays smooth.
// It gets a save and answers with a move. See pick-move.js for the other side.

import { chooseMove } from './choose-move.js';

self.addEventListener('message', ({ data }) => self.postMessage(chooseMove(data)));
