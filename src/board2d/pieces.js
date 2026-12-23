// The flat pieces: short, chubby shapes with dot eyes. Colors come from the CSS.

export const PIECE_NAMES = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

const foot = '<rect x="22" y="74" width="56" height="15" rx="7.5"/>';
const waist = '<path d="M35 78C39 68 41 62 41 54H59C59 62 61 68 65 78Z"/>';

const eyes = (y, spread = 7) =>
  `<ellipse cx="${50 - spread}" cy="${y}" rx="3" ry="4.2"/><ellipse cx="${50 + spread}" cy="${y}" rx="3" ry="4.2"/>`;

// "body" gets the piece color and an outline, "face" gets the eye color
const SHAPES = {
  p: {
    body: `<rect x="27" y="74" width="46" height="15" rx="7.5"/>${waist}<circle cx="50" cy="43" r="19"/>`,
    face: eyes(43),
  },
  n: {
    body: `${foot}<path d="M33 79C33 67 44 63 46 54 39 59 31 62 24 58 16 53 17 45 23 40 30 34 32 24 43 18L44 9C51 10 55 13 57 17 77 23 81 49 72 79Z"/>`,
    face: '<ellipse cx="45" cy="34" rx="3.4" ry="4.6"/><circle cx="25" cy="48" r="1.8"/>',
  },
  b: {
    body: `${foot}${waist}<circle cx="50" cy="14" r="6"/><path d="M50 17C64 27 71 39 68 49 64 60 36 60 32 49 29 39 36 27 50 17Z"/>`,
    face: `${eyes(46)}<path class="slit" d="M60 26 54 35"/>`,
  },
  r: {
    body: `${foot}<path d="M33 79 37 44H63L67 79Z"/><rect x="27" y="29" width="46" height="24" rx="7"/><rect x="27" y="17" width="12" height="20" rx="4"/><rect x="44" y="17" width="12" height="20" rx="4"/><rect x="61" y="17" width="12" height="20" rx="4"/>`,
    face: eyes(42),
  },
  q: {
    body: `${foot}${waist}<circle cx="50" cy="48" r="19"/><path d="M30 37 24 16 38 26 50 11 62 26 76 16 70 37Z"/><circle cx="24" cy="15" r="5"/><circle cx="50" cy="10" r="5"/><circle cx="76" cy="15" r="5"/>`,
    face: eyes(47),
  },
  k: {
    body: `${foot}${waist}<circle cx="50" cy="48" r="20"/><rect x="31" y="24" width="38" height="12" rx="6"/><rect x="45.5" y="3" width="9" height="26" rx="4.5"/><rect x="38" y="9" width="24" height="9" rx="4.5"/>`,
    face: eyes(48),
  },
};

// The body is drawn twice, outline first, so no lines show where shapes overlap
export function pieceSvg(type, color) {
  const { body, face } = SHAPES[type];
  return `<svg class="piece ${color === 'w' ? 'white' : 'black'}" viewBox="0 0 100 100" aria-hidden="true"><g class="outline">${body}</g><g class="body">${body}</g><g class="face">${face}</g></svg>`;
}
