// Chess game logic

export const PIECES = {
  PAWN: 'pawn',
  ROOK: 'rook',
  KNIGHT: 'knight',
  BISHOP: 'bishop',
  QUEEN: 'queen',
  KING: 'king',
};

export const COLORS = {
  WHITE: 'white',
  BLACK: 'black',
};

export function createInitialBoard() {
  const board = Array(8).fill(null).map(() => Array(8).fill(null));

  const backRank = [
    PIECES.ROOK, PIECES.KNIGHT, PIECES.BISHOP, PIECES.QUEEN,
    PIECES.KING, PIECES.BISHOP, PIECES.KNIGHT, PIECES.ROOK,
  ];

  for (let col = 0; col < 8; col++) {
    board[0][col] = { type: backRank[col], color: COLORS.BLACK };
    board[1][col] = { type: PIECES.PAWN, color: COLORS.BLACK };
    board[6][col] = { type: PIECES.PAWN, color: COLORS.WHITE };
    board[7][col] = { type: backRank[col], color: COLORS.WHITE };
  }

  return board;
}

function isInBounds(row, col) {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

export function getLegalMoves(board, row, col, lastMove, skipKingCheck = false) {
  const piece = board[row][col];
  if (!piece) return [];

  const moves = [];

  const addMove = (r, c) => {
    if (isInBounds(r, c)) {
      const target = board[r][c];
      if (!target || target.color !== piece.color) {
        moves.push([r, c]);
        return !target; // continue sliding if empty
      }
    }
    return false;
  };

  const slide = (dr, dc) => {
    let r = row + dr, c = col + dc;
    while (isInBounds(r, c)) {
      const target = board[r][c];
      if (!target) {
        moves.push([r, c]);
      } else {
        if (target.color !== piece.color) moves.push([r, c]);
        break;
      }
      r += dr;
      c += dc;
    }
  };

  if (piece.type === PIECES.PAWN) {
    const dir = piece.color === COLORS.WHITE ? -1 : 1;
    const startRow = piece.color === COLORS.WHITE ? 6 : 1;

    // Forward move
    if (isInBounds(row + dir, col) && !board[row + dir][col]) {
      moves.push([row + dir, col]);
      // Double advance from start
      if (row === startRow && !board[row + 2 * dir][col]) {
        moves.push([row + 2 * dir, col]);
      }
    }

    // Captures
    for (const dc of [-1, 1]) {
      const nr = row + dir, nc = col + dc;
      if (isInBounds(nr, nc)) {
        const target = board[nr][nc];
        if (target && target.color !== piece.color) {
          moves.push([nr, nc]);
        }
        // En passant
        if (lastMove && !target) {
          const { from, to, piece: lp } = lastMove;
          if (
            lp.type === PIECES.PAWN &&
            to[0] === row && to[1] === nc &&
            Math.abs(from[0] - to[0]) === 2
          ) {
            moves.push([nr, nc]);
          }
        }
      }
    }
  }

  if (piece.type === PIECES.ROOK || piece.type === PIECES.QUEEN) {
    for (const [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1]]) slide(dr, dc);
  }

  if (piece.type === PIECES.BISHOP || piece.type === PIECES.QUEEN) {
    for (const [dr, dc] of [[1,1],[1,-1],[-1,1],[-1,-1]]) slide(dr, dc);
  }

  if (piece.type === PIECES.KNIGHT) {
    for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
      addMove(row + dr, col + dc);
    }
  }

  if (piece.type === PIECES.KING) {
    for (const [dr, dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
      addMove(row + dr, col + dc);
    }
    // Castling
    if (!skipKingCheck && !piece.hasMoved) {
      const backRow = piece.color === COLORS.WHITE ? 7 : 0;
      if (row === backRow) {
        // Kingside
        const kRook = board[backRow][7];
        if (kRook && kRook.type === PIECES.ROOK && !kRook.hasMoved &&
            !board[backRow][5] && !board[backRow][6]) {
          if (!isSquareAttacked(board, backRow, 4, piece.color) &&
              !isSquareAttacked(board, backRow, 5, piece.color) &&
              !isSquareAttacked(board, backRow, 6, piece.color)) {
            moves.push([backRow, 6]);
          }
        }
        // Queenside
        const qRook = board[backRow][0];
        if (qRook && qRook.type === PIECES.ROOK && !qRook.hasMoved &&
            !board[backRow][1] && !board[backRow][2] && !board[backRow][3]) {
          if (!isSquareAttacked(board, backRow, 4, piece.color) &&
              !isSquareAttacked(board, backRow, 3, piece.color) &&
              !isSquareAttacked(board, backRow, 2, piece.color)) {
            moves.push([backRow, 2]);
          }
        }
      }
    }
  }

  if (skipKingCheck) return moves;

  // Filter moves that leave king in check
  return moves.filter(([tr, tc]) => {
    const newBoard = applyMove(board, [row, col], [tr, tc], lastMove);
    return !isKingInCheck(newBoard, piece.color);
  });
}

export function isSquareAttacked(board, row, col, byColor) {
  const opponentColor = byColor === COLORS.WHITE ? COLORS.BLACK : COLORS.WHITE;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === opponentColor) {
        const moves = getLegalMoves(board, r, c, null, true);
        if (moves.some(([mr, mc]) => mr === row && mc === col)) return true;
      }
    }
  }
  return false;
}

export function isKingInCheck(board, color) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === PIECES.KING) {
        return isSquareAttacked(board, r, c, color);
      }
    }
  }
  return false;
}

export function applyMove(board, from, to, lastMove) {
  const newBoard = board.map(row => row.map(cell => cell ? { ...cell } : null));
  const [fr, fc] = from;
  const [tr, tc] = to;
  const piece = { ...newBoard[fr][fc], hasMoved: true };

  // En passant capture
  if (piece.type === PIECES.PAWN && fc !== tc && !newBoard[tr][tc]) {
    newBoard[fr][tc] = null;
  }

  // Castling rook move
  if (piece.type === PIECES.KING && Math.abs(tc - fc) === 2) {
    const backRow = fr;
    if (tc === 6) {
      newBoard[backRow][5] = { ...newBoard[backRow][7], hasMoved: true };
      newBoard[backRow][7] = null;
    } else if (tc === 2) {
      newBoard[backRow][3] = { ...newBoard[backRow][0], hasMoved: true };
      newBoard[backRow][0] = null;
    }
  }

  // Pawn promotion to queen
  if (piece.type === PIECES.PAWN && (tr === 0 || tr === 7)) {
    piece.type = PIECES.QUEEN;
  }

  newBoard[tr][tc] = piece;
  newBoard[fr][fc] = null;
  return newBoard;
}

export function hasAnyLegalMoves(board, color, lastMove) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color) {
        const moves = getLegalMoves(board, r, c, lastMove);
        if (moves.length > 0) return true;
      }
    }
  }
  return false;
}

export function getGameStatus(board, currentTurn, lastMove) {
  const inCheck = isKingInCheck(board, currentTurn);
  const hasMoves = hasAnyLegalMoves(board, currentTurn, lastMove);

  if (!hasMoves) {
    if (inCheck) return { status: 'checkmate', winner: currentTurn === COLORS.WHITE ? COLORS.BLACK : COLORS.WHITE };
    return { status: 'stalemate', winner: null };
  }
  if (inCheck) return { status: 'check', winner: null };
  return { status: 'playing', winner: null };
}
