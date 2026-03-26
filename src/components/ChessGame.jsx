"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  createInitialBoard,
  getLegalMoves,
  applyMove,
  getGameStatus,
  COLORS,
  PIECES,
} from "../lib/chessLogic";

const PIECE_SYMBOLS = {
  [COLORS.WHITE]: {
    [PIECES.KING]: '♔', [PIECES.QUEEN]: '♕', [PIECES.ROOK]: '♖',
    [PIECES.BISHOP]: '♗', [PIECES.KNIGHT]: '♘', [PIECES.PAWN]: '♙',
  },
  [COLORS.BLACK]: {
    [PIECES.KING]: '♚', [PIECES.QUEEN]: '♛', [PIECES.ROOK]: '♜',
    [PIECES.BISHOP]: '♝', [PIECES.KNIGHT]: '♞', [PIECES.PAWN]: '♟',
  },
};

const SQUARE_SIZE = 1;
const BOARD_OFFSET = 3.5;

function buildPieceMesh(piece) {
  const isWhite = piece.color === COLORS.WHITE;
  const color = isWhite ? 0xf5f0e8 : 0x1a1a2e;
  const emissive = isWhite ? 0x222222 : 0x000000;

  let geometry;
  switch (piece.type) {
    case PIECES.PAWN:
      geometry = new THREE.CylinderGeometry(0.18, 0.22, 0.55, 16);
      break;
    case PIECES.ROOK:
      geometry = new THREE.BoxGeometry(0.32, 0.65, 0.32);
      break;
    case PIECES.KNIGHT: {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.22, 0.6, 16),
        new THREE.MeshStandardMaterial({ color, emissive })
      );
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 12, 12),
        new THREE.MeshStandardMaterial({ color, emissive })
      );
      head.position.set(0.1, 0.45, 0);
      g.add(body, head);
      return g;
    }
    case PIECES.BISHOP:
      geometry = new THREE.CylinderGeometry(0.08, 0.22, 0.8, 16);
      break;
    case PIECES.QUEEN: {
      const g = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.3, 0.15, 16),
        new THREE.MeshStandardMaterial({ color, emissive })
      );
      const body2 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.26, 0.7, 16),
        new THREE.MeshStandardMaterial({ color, emissive })
      );
      body2.position.y = 0.42;
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 12, 12),
        new THREE.MeshStandardMaterial({ color, emissive })
      );
      crown.position.y = 0.9;
      g.add(base, body2, crown);
      return g;
    }
    case PIECES.KING: {
      const g = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.3, 0.15, 16),
        new THREE.MeshStandardMaterial({ color, emissive })
      );
      const body2 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.26, 0.75, 16),
        new THREE.MeshStandardMaterial({ color, emissive })
      );
      body2.position.y = 0.45;
      const crossV = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.35, 0.08),
        new THREE.MeshStandardMaterial({ color, emissive })
      );
      crossV.position.y = 0.95;
      const crossH = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.08, 0.08),
        new THREE.MeshStandardMaterial({ color, emissive })
      );
      crossH.position.y = 1.05;
      g.add(base, body2, crossV, crossH);
      return g;
    }
    default:
      geometry = new THREE.SphereGeometry(0.2, 12, 12);
  }

  const mat = new THREE.MeshStandardMaterial({ color, emissive, roughness: 0.4, metalness: 0.1 });
  return new THREE.Mesh(geometry, mat);
}

function boardToWorld(row, col) {
  return new THREE.Vector3(
    col * SQUARE_SIZE - BOARD_OFFSET,
    0,
    row * SQUARE_SIZE - BOARD_OFFSET
  );
}

export default function ChessGame() {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const controlsRef = useRef(null);
  const pieceMeshesRef = useRef({}); // key: "r,c"
  const squareMeshesRef = useRef([]); // flat array [r][c]
  const highlightMeshesRef = useRef([]);
  const raycasterRef = useRef(new THREE.Raycaster());
  const mouseRef = useRef(new THREE.Vector2());
  const animFrameRef = useRef(null);

  const [board, setBoard] = useState(() => createInitialBoard());
  const [currentTurn, setCurrentTurn] = useState(COLORS.WHITE);
  const [selected, setSelected] = useState(null); // [row, col]
  const [legalMoves, setLegalMoves] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const [gameStatus, setGameStatus] = useState({ status: 'playing', winner: null });
  const [message, setMessage] = useState('');

  // Keep refs in sync
  const boardRef = useRef(board);
  const turnRef = useRef(currentTurn);
  const selectedRef = useRef(selected);
  const legalMovesRef = useRef(legalMoves);
  const lastMoveRef = useRef(lastMove);
  const gameStatusRef = useRef(gameStatus);

  useEffect(() => { boardRef.current = board; }, [board]);
  useEffect(() => { turnRef.current = currentTurn; }, [currentTurn]);
  useEffect(() => { selectedRef.current = selected; }, [selected]);
  useEffect(() => { legalMovesRef.current = legalMoves; }, [legalMoves]);
  useEffect(() => { lastMoveRef.current = lastMove; }, [lastMove]);
  useEffect(() => { gameStatusRef.current = gameStatus; }, [gameStatus]);

  // Update game message
  useEffect(() => {
    if (gameStatus.status === 'checkmate') {
      setMessage(`Checkmate! ${gameStatus.winner === COLORS.WHITE ? 'White' : 'Black'} wins!`);
    } else if (gameStatus.status === 'stalemate') {
      setMessage('Stalemate! Draw.');
    } else if (gameStatus.status === 'check') {
      setMessage(`${currentTurn === COLORS.WHITE ? 'White' : 'Black'} is in check!`);
    } else {
      setMessage(`${currentTurn === COLORS.WHITE ? 'White' : 'Black'}'s turn`);
    }
  }, [gameStatus, currentTurn]);

  // Init Three.js scene
  useEffect(() => {
    const mount = mountRef.current;
    const w = mount.clientWidth;
    const h = mount.clientHeight;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera.position.set(0, 10, 10);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 5;
    controls.maxDistance = 25;
    controls.maxPolarAngle = Math.PI / 2.1;
    controlsRef.current = controls;

    // Lights
    const ambient = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(5, 12, 8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0x8888ff, 0.3);
    fillLight.position.set(-5, 5, -5);
    scene.add(fillLight);

    // Board base
    const baseGeo = new THREE.BoxGeometry(9, 0.3, 9);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x5c3d1e, roughness: 0.8 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -0.2;
    base.receiveShadow = true;
    scene.add(base);

    // Board squares
    const squares = [];
    for (let r = 0; r < 8; r++) {
      squares[r] = [];
      for (let c = 0; c < 8; c++) {
        const isLight = (r + c) % 2 === 0;
        const geo = new THREE.BoxGeometry(SQUARE_SIZE, 0.1, SQUARE_SIZE);
        const mat = new THREE.MeshStandardMaterial({
          color: isLight ? 0xf0d9b5 : 0xb58863,
          roughness: 0.8,
        });
        const mesh = new THREE.Mesh(geo, mat);
        const pos = boardToWorld(r, c);
        mesh.position.set(pos.x, 0, pos.z);
        mesh.receiveShadow = true;
        mesh.userData = { type: 'square', row: r, col: c };
        scene.add(mesh);
        squares[r][c] = mesh;
      }
    }
    squareMeshesRef.current = squares;

    // Board edge labels
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#5c3d1e';
    ctx.fillRect(0, 0, 512, 512);
    const texture = new THREE.CanvasTexture(canvas);

    // Animate
    const animate = () => {
      animFrameRef.current = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // Resize
    const handleResize = () => {
      const w2 = mount.clientWidth;
      const h2 = mount.clientHeight;
      camera.aspect = w2 / h2;
      camera.updateProjectionMatrix();
      renderer.setSize(w2, h2);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animFrameRef.current);
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  // Sync piece meshes to board state
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    // Remove old pieces
    Object.values(pieceMeshesRef.current).forEach(m => scene.remove(m));
    pieceMeshesRef.current = {};

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece) {
          const mesh = buildPieceMesh(piece);
          const pos = boardToWorld(r, c);
          if (mesh.isGroup) {
            mesh.position.set(pos.x, 0.05, pos.z);
          } else {
            mesh.position.set(pos.x, 0.38, pos.z);
          }
          mesh.castShadow = true;
          mesh.userData = { type: 'piece', row: r, col: c, piece };
          // Propagate userData to children
          mesh.traverse(child => {
            child.userData = { type: 'piece', row: r, col: c, piece };
          });
          scene.add(mesh);
          pieceMeshesRef.current[`${r},${c}`] = mesh;
        }
      }
    }
  }, [board]);

  // Update square highlights
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    // Remove old highlights
    highlightMeshesRef.current.forEach(m => scene.remove(m));
    highlightMeshesRef.current = [];

    const addHighlight = (r, c, color, opacity = 0.55) => {
      const geo = new THREE.PlaneGeometry(0.92, 0.92);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
      const mesh = new THREE.Mesh(geo, mat);
      const pos = boardToWorld(r, c);
      mesh.position.set(pos.x, 0.06, pos.z);
      mesh.rotation.x = -Math.PI / 2;
      scene.add(mesh);
      highlightMeshesRef.current.push(mesh);
    };

    if (selected) {
      addHighlight(selected[0], selected[1], 0xffff00, 0.6);
    }

    for (const [mr, mc] of legalMoves) {
      addHighlight(mr, mc, 0x00ff88, 0.45);
    }

    if (lastMove) {
      addHighlight(lastMove.from[0], lastMove.from[1], 0x5599ff, 0.3);
      addHighlight(lastMove.to[0], lastMove.to[1], 0x5599ff, 0.3);
    }
  }, [selected, legalMoves, lastMove]);

  // Click handler
  const handleClick = useCallback((e) => {
    const mount = mountRef.current;
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    const scene = sceneRef.current;
    if (!mount || !renderer || !camera || !scene) return;

    if (gameStatusRef.current.status === 'checkmate' || gameStatusRef.current.status === 'stalemate') return;

    const rect = mount.getBoundingClientRect();
    mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouseRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycasterRef.current.setFromCamera(mouseRef.current, camera);

    // Check squares and pieces
    const allObjects = [];
    squareMeshesRef.current.forEach(row => row.forEach(sq => allObjects.push(sq)));
    Object.values(pieceMeshesRef.current).forEach(m => {
      m.traverse(child => { if (child.isMesh) allObjects.push(child); });
    });

    const intersects = raycasterRef.current.intersectObjects(allObjects, false);
    if (intersects.length === 0) return;

    const hit = intersects[0].object;
    const { row, col } = hit.userData;
    if (row === undefined || col === undefined) return;

    const curBoard = boardRef.current;
    const curTurn = turnRef.current;
    const curSelected = selectedRef.current;
    const curLegal = legalMovesRef.current;
    const curLastMove = lastMoveRef.current;

    // If a move target is clicked
    if (curSelected && curLegal.some(([mr, mc]) => mr === row && mc === col)) {
      const newBoard = applyMove(curBoard, curSelected, [row, col], curLastMove);
      const newLastMove = { from: curSelected, to: [row, col], piece: curBoard[curSelected[0]][curSelected[1]] };
      const nextTurn = curTurn === COLORS.WHITE ? COLORS.BLACK : COLORS.WHITE;
      const status = getGameStatus(newBoard, nextTurn, newLastMove);

      setBoard(newBoard);
      setLastMove(newLastMove);
      setCurrentTurn(nextTurn);
      setSelected(null);
      setLegalMoves([]);
      setGameStatus(status);
      return;
    }

    // Select a piece
    const piece = curBoard[row][col];
    if (piece && piece.color === curTurn) {
      const moves = getLegalMoves(curBoard, row, col, curLastMove);
      setSelected([row, col]);
      setLegalMoves(moves);
      return;
    }

    // Deselect
    setSelected(null);
    setLegalMoves([]);
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    mount.addEventListener('click', handleClick);
    return () => mount.removeEventListener('click', handleClick);
  }, [handleClick]);

  const resetGame = () => {
    setBoard(createInitialBoard());
    setCurrentTurn(COLORS.WHITE);
    setSelected(null);
    setLegalMoves([]);
    setLastMove(null);
    setGameStatus({ status: 'playing', winner: null });
  };

  return (
    <div className="flex flex-col h-screen bg-neutral-900">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-3 bg-neutral-800 border-b border-neutral-700">
        <Link href="/" className="text-neutral-400 hover:text-white transition-colors text-sm">← Back</Link>
        <h1 className="text-white font-bold text-xl">3D Chess</h1>
        <div className="flex items-center gap-4">
          <span className={`text-sm font-medium px-3 py-1 rounded-full ${
            gameStatus.status === 'checkmate' ? 'bg-red-600 text-white' :
            gameStatus.status === 'stalemate' ? 'bg-yellow-600 text-black' :
            gameStatus.status === 'check' ? 'bg-orange-500 text-white' :
            currentTurn === COLORS.WHITE ? 'bg-white text-black' : 'bg-neutral-700 text-white'
          }`}>
            {message}
          </span>
          <button
            onClick={resetGame}
            className="text-sm px-3 py-1 bg-neutral-700 hover:bg-neutral-600 text-white rounded transition-colors"
          >
            New Game
          </button>
        </div>
      </div>

      {/* Piece legend */}
      <div className="flex gap-4 justify-center py-2 bg-neutral-800 border-b border-neutral-700 text-sm">
        {Object.values(PIECES).map(p => (
          <span key={p} className="text-neutral-300">
            <span className="text-white">{PIECE_SYMBOLS[COLORS.WHITE][p]}</span>
            <span className="text-neutral-500">{PIECE_SYMBOLS[COLORS.BLACK][p]}</span>
            {' '}{p}
          </span>
        ))}
      </div>

      {/* 3D Viewport */}
      <div ref={mountRef} className="flex-1 cursor-pointer" />
    </div>
  );
}
