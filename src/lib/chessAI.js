// Chess AI — iterative-deepening minimax with alpha-beta pruning
// Piece-square tables from Tomasz Michniewski's simplified evaluation

import { getLegalMoves, applyMove, isKingInCheck, COLORS, PIECES } from './chessLogic';

// ─── Piece values ─────────────────────────────────────────────────────────────

const PIECE_VALUE = {
  [PIECES.PAWN]:   100,
  [PIECES.KNIGHT]: 320,
  [PIECES.BISHOP]: 330,
  [PIECES.ROOK]:   500,
  [PIECES.QUEEN]:  900,
  [PIECES.KING]:  20000,
};

// ─── Piece-square tables (from White's perspective, row 0 = rank 8) ──────────

const PST = {
  [PIECES.PAWN]: [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
     5,  5, 10, 25, 25, 10,  5,  5,
     0,  0,  0, 20, 20,  0,  0,  0,
     5, -5,-10,  0,  0,-10, -5,  5,
     5, 10, 10,-20,-20, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0,
  ],
  [PIECES.KNIGHT]: [
    -50,-40,-30,-30,-30,-30,-40,-50,
    -40,-20,  0,  0,  0,  0,-20,-40,
    -30,  0, 10, 15, 15, 10,  0,-30,
    -30,  5, 15, 20, 20, 15,  5,-30,
    -30,  0, 15, 20, 20, 15,  0,-30,
    -30,  5, 10, 15, 15, 10,  5,-30,
    -40,-20,  0,  5,  5,  0,-20,-40,
    -50,-40,-30,-30,-30,-30,-40,-50,
  ],
  [PIECES.BISHOP]: [
    -20,-10,-10,-10,-10,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5, 10, 10,  5,  0,-10,
    -10,  5,  5, 10, 10,  5,  5,-10,
    -10,  0, 10, 10, 10, 10,  0,-10,
    -10, 10, 10, 10, 10, 10, 10,-10,
    -10,  5,  0,  0,  0,  0,  5,-10,
    -20,-10,-10,-10,-10,-10,-10,-20,
  ],
  [PIECES.ROOK]: [
     0,  0,  0,  0,  0,  0,  0,  0,
     5, 10, 10, 10, 10, 10, 10,  5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
     0,  0,  0,  5,  5,  0,  0,  0,
  ],
  [PIECES.QUEEN]: [
    -20,-10,-10, -5, -5,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5,  5,  5,  5,  0,-10,
     -5,  0,  5,  5,  5,  5,  0, -5,
      0,  0,  5,  5,  5,  5,  0, -5,
    -10,  5,  5,  5,  5,  5,  0,-10,
    -10,  0,  5,  0,  0,  0,  0,-10,
    -20,-10,-10, -5, -5,-10,-10,-20,
  ],
  [PIECES.KING]: [
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -20,-30,-30,-40,-40,-30,-30,-20,
    -10,-20,-20,-20,-20,-20,-20,-10,
     20, 20,  0,  0,  0,  0, 20, 20,
     20, 30, 10,  0,  0, 10, 30, 20,
  ],
};

// ─── Static evaluation ────────────────────────────────────────────────────────

function evaluate(board) {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const val = PIECE_VALUE[p.type];
      // PST: white uses rows as-is (row 0 = opponent's back rank), black mirrors
      const pstIdx = p.color === COLORS.WHITE ? r * 8 + c : (7 - r) * 8 + c;
      const pst = (PST[p.type]?.[pstIdx] ?? 0);
      if (p.color === COLORS.WHITE) score += val + pst;
      else score -= val + pst;
    }
  }
  return score; // positive = white winning
}

// ─── Move ordering (captures first, then by PST gain) ────────────────────────

function orderMoves(board, moves, color) {
  return moves
    .map(([fr, fc, tr, tc]) => {
      const captured = board[tr][tc];
      let score = 0;
      if (captured) score += PIECE_VALUE[captured.type] * 10 - PIECE_VALUE[board[fr][fc].type];
      return { fr, fc, tr, tc, score };
    })
    .sort((a, b) => b.score - a.score)
    .map(({ fr, fc, tr, tc }) => [fr, fc, tr, tc]);
}

function getAllMovesFlat(board, color, lastMove) {
  const moves = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color) {
        const targets = getLegalMoves(board, r, c, lastMove);
        for (const [tr, tc] of targets) moves.push([r, c, tr, tc]);
      }
    }
  }
  return moves;
}

// ─── Alpha-beta minimax ───────────────────────────────────────────────────────

const INF = 1e9;

function alphabeta(board, depth, alpha, beta, maximizing, lastMove) {
  if (depth === 0) return evaluate(board);

  const color = maximizing ? COLORS.WHITE : COLORS.BLACK;
  const rawMoves = getAllMovesFlat(board, color, lastMove);

  if (rawMoves.length === 0) {
    if (isKingInCheck(board, color)) {
      return maximizing ? -INF + 1 : INF - 1; // checkmate
    }
    return 0; // stalemate
  }

  const ordered = orderMoves(board, rawMoves, color);

  if (maximizing) {
    let best = -INF;
    for (const [fr, fc, tr, tc] of ordered) {
      const nb = applyMove(board, [fr, fc], [tr, tc], lastMove);
      const nm = { from: [fr, fc], to: [tr, tc], piece: board[fr][fc] };
      const val = alphabeta(nb, depth - 1, alpha, beta, false, nm);
      best = Math.max(best, val);
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = INF;
    for (const [fr, fc, tr, tc] of ordered) {
      const nb = applyMove(board, [fr, fc], [tr, tc], lastMove);
      const nm = { from: [fr, fc], to: [tr, tc], piece: board[fr][fc] };
      const val = alphabeta(nb, depth - 1, alpha, beta, true, nm);
      best = Math.min(best, val);
      beta = Math.min(beta, best);
      if (beta <= alpha) break;
    }
    return best;
  }
}

// ─── Public: get best move for AI (plays BLACK) ───────────────────────────────

export function getBestChessMove(board, lastMove, difficulty = 'medium') {
  const depthMap = { easy: 1, medium: 2, hard: 3 };
  const depth = depthMap[difficulty] ?? 2;

  const moves = getAllMovesFlat(board, COLORS.BLACK, lastMove);
  if (moves.length === 0) return null;

  // Easy: pick randomly from top ~40% of moves
  if (difficulty === 'easy') {
    // shallow eval + noise
    const scored = moves.map(([fr, fc, tr, tc]) => {
      const nb = applyMove(board, [fr, fc], [tr, tc], lastMove);
      return { move: [fr, fc, tr, tc], val: evaluate(nb) + (Math.random() - 0.5) * 80 };
    });
    scored.sort((a, b) => a.val - b.val);
    const pick = Math.floor(Math.random() * Math.max(1, Math.floor(scored.length * 0.4)));
    return scored[pick].move;
  }

  const ordered = orderMoves(board, moves, COLORS.BLACK);
  let bestVal = INF;
  let bestMove = ordered[0];

  for (const [fr, fc, tr, tc] of ordered) {
    const nb = applyMove(board, [fr, fc], [tr, tc], lastMove);
    const nm = { from: [fr, fc], to: [tr, tc], piece: board[fr][fc] };
    const val = alphabeta(nb, depth - 1, -INF, INF, true, nm);
    if (val < bestVal) {
      bestVal = val;
      bestMove = [fr, fc, tr, tc];
    }
  }

  return bestMove;
}
