// Checkers game logic (standard 8x8 American checkers)

export const COLORS = {
  RED: 'red',
  BLACK: 'black',
};

export function createInitialBoard() {
  const board = Array(8).fill(null).map(() => Array(8).fill(null));
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) {
        if (r < 3) board[r][c] = { color: COLORS.BLACK, king: false };
        if (r > 4) board[r][c] = { color: COLORS.RED, king: false };
      }
    }
  }
  return board;
}

function isInBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

// Get all jump sequences from a position (multi-jump support)
function getJumps(board, r, c, piece, visited = []) {
  const dirs = piece.king
    ? [[1,1],[1,-1],[-1,1],[-1,-1]]
    : piece.color === COLORS.RED
      ? [[-1,1],[-1,-1]]
      : [[1,1],[1,-1]];

  const jumps = [];
  for (const [dr, dc] of dirs) {
    const mr = r + dr, mc = c + dc;   // middle (enemy)
    const lr = r + 2*dr, lc = c + 2*dc; // landing
    if (isInBounds(lr, lc)) {
      const mid = board[mr]?.[mc];
      const landing = board[lr][lc];
      if (mid && mid.color !== piece.color && !landing) {
        const key = `${mr},${mc}`;
        if (!visited.includes(key)) {
          // Simulate the jump and look for further jumps
          const newBoard = board.map(row => [...row]);
          newBoard[lr][lc] = { ...piece };
          newBoard[r][c] = null;
          newBoard[mr][mc] = null;
          // Check for king promotion mid-jump
          if ((piece.color === COLORS.RED && lr === 0) || (piece.color === COLORS.BLACK && lr === 7)) {
            newBoard[lr][lc] = { ...piece, king: true };
          }
          const further = getJumps(newBoard, lr, lc, newBoard[lr][lc], [...visited, key]);
          if (further.length === 0) {
            jumps.push({ path: [[r, c], [lr, lc]], captures: [[mr, mc]] });
          } else {
            for (const f of further) {
              jumps.push({
                path: [[r, c], ...f.path.slice(1)],
                captures: [[mr, mc], ...f.captures],
              });
            }
          }
        }
      }
    }
  }
  return jumps;
}

export function getLegalMoves(board, r, c) {
  const piece = board[r][c];
  if (!piece) return [];

  const jumps = getJumps(board, r, c, piece);
  if (jumps.length > 0) return jumps;

  const dirs = piece.king
    ? [[1,1],[1,-1],[-1,1],[-1,-1]]
    : piece.color === COLORS.RED
      ? [[-1,1],[-1,-1]]
      : [[1,1],[1,-1]];

  return dirs
    .filter(([dr, dc]) => isInBounds(r + dr, c + dc) && !board[r + dr][c + dc])
    .map(([dr, dc]) => ({
      path: [[r, c], [r + dr, c + dc]],
      captures: [],
    }));
}

export function getAllMoves(board, color) {
  const allMoves = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color) {
        const moves = getLegalMoves(board, r, c);
        for (const m of moves) allMoves.push({ from: [r, c], ...m });
      }
    }
  }

  // If any jumps exist, only jumps are legal
  const hasJump = allMoves.some(m => m.captures.length > 0);
  if (hasJump) return allMoves.filter(m => m.captures.length > 0);
  return allMoves;
}

export function applyMove(board, move) {
  const newBoard = board.map(row => [...row]);
  const path = move.path;
  const piece = { ...newBoard[path[0][0]][path[0][1]] };

  for (const [cr, cc] of move.captures) {
    newBoard[cr][cc] = null;
  }

  const [tr, tc] = path[path.length - 1];
  newBoard[path[0][0]][path[0][1]] = null;

  // King promotion
  if ((piece.color === COLORS.RED && tr === 0) || (piece.color === COLORS.BLACK && tr === 7)) {
    piece.king = true;
  }

  newBoard[tr][tc] = piece;
  return newBoard;
}

export function getGameStatus(board, currentTurn) {
  const moves = getAllMoves(board, currentTurn);
  if (moves.length === 0) {
    const winner = currentTurn === COLORS.RED ? COLORS.BLACK : COLORS.RED;
    return { status: 'gameover', winner };
  }
  return { status: 'playing', winner: null };
}
