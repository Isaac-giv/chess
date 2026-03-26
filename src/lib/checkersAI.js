// Checkers AI — minimax with alpha-beta pruning
// AI plays BLACK

import { getAllMoves, applyMove, COLORS } from './checkersLogic';

const INF = 1e9;

// ─── Static evaluation ────────────────────────────────────────────────────────
// Positive = good for black, negative = good for red

function evaluate(board) {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      let val = p.king ? 3 : 1;
      // Positional bonus: advance towards promotion
      if (!p.king) {
        if (p.color === COLORS.BLACK) val += r * 0.05;    // black moves down
        else val += (7 - r) * 0.05;                       // red moves up
      }
      // Back-row bonus (defensive)
      if (p.color === COLORS.BLACK && r === 0) val += 0.3;
      if (p.color === COLORS.RED && r === 7) val += 0.3;

      if (p.color === COLORS.BLACK) score += val;
      else score -= val;
    }
  }
  return score;
}

// ─── Alpha-beta ───────────────────────────────────────────────────────────────

function alphabeta(board, depth, alpha, beta, maximizing) {
  const color = maximizing ? COLORS.BLACK : COLORS.RED;
  const moves = getAllMoves(board, color);

  if (moves.length === 0) return maximizing ? -INF : INF;
  if (depth === 0) return evaluate(board);

  if (maximizing) {
    let best = -INF;
    for (const move of moves) {
      const nb = applyMove(board, move);
      best = Math.max(best, alphabeta(nb, depth - 1, alpha, beta, false));
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = INF;
    for (const move of moves) {
      const nb = applyMove(board, move);
      best = Math.min(best, alphabeta(nb, depth - 1, alpha, beta, true));
      beta = Math.min(beta, best);
      if (beta <= alpha) break;
    }
    return best;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

export function getBestCheckersMove(board, difficulty = 'medium') {
  const depthMap = { easy: 1, medium: 3, hard: 5 };
  const depth = depthMap[difficulty] ?? 3;

  const moves = getAllMoves(board, COLORS.BLACK);
  if (moves.length === 0) return null;

  // Easy: pick a random legal move
  if (difficulty === 'easy') {
    return moves[Math.floor(Math.random() * moves.length)];
  }

  let bestVal = -INF;
  let bestMove = moves[0];

  for (const move of moves) {
    const nb = applyMove(board, move);
    const val = alphabeta(nb, depth - 1, -INF, INF, false);
    if (val > bestVal) {
      bestVal = val;
      bestMove = move;
    }
  }

  return bestMove;
}
