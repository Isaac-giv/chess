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
import { getBestChessMove } from "../lib/chessAI";

const SQUARE_SIZE = 1;
const BOARD_OFFSET = 3.5;

// ─── Material factories ──────────────────────────────────────────────────────

function whitePieceMat() {
  return new THREE.MeshStandardMaterial({
    color: 0xfaf0dc,
    roughness: 0.25,
    metalness: 0.05,
    envMapIntensity: 1.2,
  });
}

function blackPieceMat() {
  return new THREE.MeshStandardMaterial({
    color: 0x1c1008,
    roughness: 0.3,
    metalness: 0.08,
    envMapIntensity: 1.2,
  });
}

// ─── Lathe profile helpers ───────────────────────────────────────────────────

function latheMesh(points, mat, segments = 32) {
  const pts = points.map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.Mesh(new THREE.LatheGeometry(pts, segments), mat);
}

// ─── Piece builders ──────────────────────────────────────────────────────────

function buildPawn(mat) {
  const pts = [
    [0.00, 0.00],[0.22, 0.00],[0.22, 0.06],[0.16, 0.08],
    [0.12, 0.18],[0.14, 0.28],[0.20, 0.36],[0.20, 0.44],
    [0.16, 0.50],[0.18, 0.54],[0.22, 0.60],[0.22, 0.70],
    [0.16, 0.76],[0.00, 0.76],
  ];
  return latheMesh(pts, mat);
}

function buildRook(mat) {
  const g = new THREE.Group();
  // shaft
  const shaft = latheMesh([
    [0.00,0.00],[0.26,0.00],[0.26,0.05],[0.20,0.07],
    [0.14,0.20],[0.16,0.55],[0.22,0.60],[0.22,0.70],[0.00,0.70],
  ], mat);
  g.add(shaft);
  // battlements
  for (let i = 0; i < 4; i++) {
    const turret = new THREE.Mesh(
      new THREE.BoxGeometry(0.10, 0.14, 0.10),
      mat
    );
    const angle = (i / 4) * Math.PI * 2;
    turret.position.set(Math.cos(angle) * 0.14, 0.77, Math.sin(angle) * 0.14);
    g.add(turret);
  }
  return g;
}

function buildKnight(mat) {
  const g = new THREE.Group();
  const base = latheMesh([
    [0.00,0.00],[0.26,0.00],[0.26,0.05],[0.18,0.08],[0.12,0.20],[0.14,0.40],[0.00,0.40],
  ], mat);
  g.add(base);

  // neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.10, 0.13, 0.22, 16),
    mat
  );
  neck.position.set(0.04, 0.51, 0);
  neck.rotation.z = -0.3;
  g.add(neck);

  // head (elongated box representing horse head)
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.20, 0.18),
    mat
  );
  head.position.set(0.08, 0.68, 0);
  head.rotation.z = -0.25;
  g.add(head);

  // snout
  const snout = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.11, 0.14),
    mat
  );
  snout.position.set(0.19, 0.62, 0);
  g.add(snout);

  // ear
  const ear = new THREE.Mesh(
    new THREE.ConeGeometry(0.04, 0.09, 8),
    mat
  );
  ear.position.set(0.01, 0.80, 0.06);
  g.add(ear);

  return g;
}

function buildBishop(mat) {
  const g = new THREE.Group();
  const body = latheMesh([
    [0.00,0.00],[0.26,0.00],[0.26,0.05],[0.18,0.08],
    [0.10,0.22],[0.13,0.55],[0.10,0.68],[0.10,0.78],[0.00,0.78],
  ], mat);
  g.add(body);
  // mitre ball on top
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.10, 16, 16), mat);
  ball.position.y = 0.84;
  g.add(ball);
  // spike
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 8), mat);
  spike.position.y = 0.98;
  g.add(spike);
  return g;
}

function buildQueen(mat) {
  const g = new THREE.Group();
  const body = latheMesh([
    [0.00,0.00],[0.28,0.00],[0.28,0.05],[0.20,0.08],
    [0.12,0.22],[0.15,0.60],[0.20,0.70],[0.20,0.80],[0.16,0.86],[0.00,0.86],
  ], mat);
  g.add(body);
  // crown points
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), mat);
    ball.position.set(Math.cos(angle) * 0.14, 0.92, Math.sin(angle) * 0.14);
    g.add(ball);
  }
  const topBall = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 12), mat);
  topBall.position.y = 0.99;
  g.add(topBall);
  return g;
}

function buildKing(mat) {
  const g = new THREE.Group();
  const body = latheMesh([
    [0.00,0.00],[0.28,0.00],[0.28,0.05],[0.20,0.08],
    [0.12,0.22],[0.15,0.64],[0.20,0.74],[0.20,0.84],[0.00,0.84],
  ], mat);
  g.add(body);
  // cross
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.30, 0.07), mat);
  crossV.position.y = 0.99;
  g.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.07), mat);
  crossH.position.y = 1.06;
  g.add(crossH);
  return g;
}

function buildPieceMesh(piece) {
  const mat = piece.color === COLORS.WHITE ? whitePieceMat() : blackPieceMat();
  let mesh;
  switch (piece.type) {
    case PIECES.PAWN:   mesh = buildPawn(mat);   break;
    case PIECES.ROOK:   mesh = buildRook(mat);   break;
    case PIECES.KNIGHT: mesh = buildKnight(mat); break;
    case PIECES.BISHOP: mesh = buildBishop(mat); break;
    case PIECES.QUEEN:  mesh = buildQueen(mat);  break;
    case PIECES.KING:   mesh = buildKing(mat);   break;
    default:
      mesh = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), mat);
  }
  return mesh;
}

// ─── Coordinate helpers ──────────────────────────────────────────────────────

function boardToWorld(row, col) {
  return new THREE.Vector3(
    col * SQUARE_SIZE - BOARD_OFFSET,
    0,
    row * SQUARE_SIZE - BOARD_OFFSET
  );
}

// ─── Procedural textures ─────────────────────────────────────────────────────

function makeWoodTexture(lightColor, darkColor, width = 256, height = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Base fill
  ctx.fillStyle = lightColor;
  ctx.fillRect(0, 0, width, height);

  // Wood grain lines
  ctx.strokeStyle = darkColor;
  ctx.lineWidth = 1;
  for (let i = 0; i < 40; i++) {
    const y = (i / 40) * height + Math.random() * 4;
    ctx.globalAlpha = 0.12 + Math.random() * 0.15;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= width; x += 8) {
      ctx.lineTo(x, y + Math.sin(x * 0.08 + i) * 3);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeEnvMap() {
  // Simple gradient sky for env reflections
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = y / size;
      const r = Math.floor(30 + t * 160);
      const gv = Math.floor(30 + t * 160);
      const b = Math.floor(60 + t * 180);
      const idx = (y * size + x) * 4;
      data[idx] = r; data[idx+1] = gv; data[idx+2] = b; data[idx+3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

// ─── Component ───────────────────────────────────────────────────────────────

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

export default function ChessGame() {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const controlsRef = useRef(null);
  const pieceMeshesRef = useRef({});
  const squareMeshesRef = useRef([]);
  const highlightMeshesRef = useRef([]);
  const raycasterRef = useRef(new THREE.Raycaster());
  const mouseRef = useRef(new THREE.Vector2());
  const animFrameRef = useRef(null);

  const [board, setBoard] = useState(() => createInitialBoard());
  const [currentTurn, setCurrentTurn] = useState(COLORS.WHITE);
  const [selected, setSelected] = useState(null);
  const [legalMoves, setLegalMoves] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const [gameStatus, setGameStatus] = useState({ status: 'playing', winner: null });
  const [message, setMessage] = useState('');

  // AI state
  const [vsAI, setVsAI] = useState(false);
  const [difficulty, setDifficulty] = useState('medium');
  const [aiThinking, setAiThinking] = useState(false);

  const boardRef = useRef(board);
  const turnRef = useRef(currentTurn);
  const selectedRef = useRef(selected);
  const legalMovesRef = useRef(legalMoves);
  const lastMoveRef = useRef(lastMove);
  const gameStatusRef = useRef(gameStatus);
  const vsAIRef = useRef(vsAI);
  const difficultyRef = useRef(difficulty);

  useEffect(() => { boardRef.current = board; }, [board]);
  useEffect(() => { turnRef.current = currentTurn; }, [currentTurn]);
  useEffect(() => { selectedRef.current = selected; }, [selected]);
  useEffect(() => { legalMovesRef.current = legalMoves; }, [legalMoves]);
  useEffect(() => { lastMoveRef.current = lastMove; }, [lastMove]);
  useEffect(() => { gameStatusRef.current = gameStatus; }, [gameStatus]);
  useEffect(() => { vsAIRef.current = vsAI; }, [vsAI]);
  useEffect(() => { difficultyRef.current = difficulty; }, [difficulty]);

  // ── AI turn trigger ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!vsAI) return;
    if (currentTurn !== COLORS.BLACK) return;
    if (gameStatus.status === 'checkmate' || gameStatus.status === 'stalemate') return;

    setAiThinking(true);
    const timer = setTimeout(() => {
      const move = getBestChessMove(board, lastMove, difficulty);
      if (move) {
        const [fr, fc, tr, tc] = move;
        const newBoard = applyMove(board, [fr, fc], [tr, tc], lastMove);
        const newLastMove = { from: [fr, fc], to: [tr, tc], piece: board[fr][fc] };
        const newStatus = getGameStatus(newBoard, COLORS.WHITE, newLastMove);
        setBoard(newBoard);
        setLastMove(newLastMove);
        setCurrentTurn(COLORS.WHITE);
        setSelected(null);
        setLegalMoves([]);
        setGameStatus(newStatus);
      }
      setAiThinking(false);
    }, 300); // small delay so the board update renders first

    return () => clearTimeout(timer);
  }, [vsAI, currentTurn, board, lastMove, difficulty, gameStatus.status]);

  useEffect(() => {
    if (gameStatus.status === 'checkmate') {
      setMessage(`Checkmate! ${gameStatus.winner === COLORS.WHITE ? 'White' : 'Black'} wins!`);
    } else if (gameStatus.status === 'stalemate') {
      setMessage('Stalemate! Draw.');
    } else if (gameStatus.status === 'check') {
      setMessage(`${currentTurn === COLORS.WHITE ? 'White' : 'Black'} is in check!`);
    } else if (vsAI && currentTurn === COLORS.BLACK) {
      setMessage('AI is thinking…');
    } else {
      setMessage(`${currentTurn === COLORS.WHITE ? 'White' : 'Black'}'s turn`);
    }
  }, [gameStatus, currentTurn, vsAI]);

  // ── Init Three.js scene ──────────────────────────────────────────────────
  useEffect(() => {
    const mount = mountRef.current;
    const w = mount.clientWidth;
    const h = mount.clientHeight;

    // Scene + fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d1117);
    scene.fog = new THREE.FogExp2(0x0d1117, 0.045);
    sceneRef.current = scene;

    // Environment map for reflections
    const envMap = makeEnvMap();
    scene.environment = envMap;

    // Camera
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 120);
    camera.position.set(0, 11, 11);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 5;
    controls.maxDistance = 22;
    controls.maxPolarAngle = Math.PI / 2.05;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // ── Lighting ──────────────────────────────────────────────────────────

    // Warm key light from above-right (like a studio lamp)
    const keyLight = new THREE.DirectionalLight(0xfff5e0, 2.2);
    keyLight.position.set(6, 14, 8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 4096;
    keyLight.shadow.mapSize.height = 4096;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 40;
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    // Cool fill light from opposite side
    const fillLight = new THREE.DirectionalLight(0xc0d8ff, 0.6);
    fillLight.position.set(-6, 6, -6);
    scene.add(fillLight);

    // Warm rim light from behind
    const rimLight = new THREE.DirectionalLight(0xffddaa, 0.4);
    rimLight.position.set(0, 4, -10);
    scene.add(rimLight);

    // Ambient to lift shadows
    const ambient = new THREE.AmbientLight(0x334466, 0.8);
    scene.add(ambient);

    // Point light above center (chandelier-like)
    const pointLight = new THREE.PointLight(0xffe8c0, 1.2, 20);
    pointLight.position.set(0, 8, 0);
    pointLight.castShadow = true;
    pointLight.shadow.mapSize.width = 1024;
    pointLight.shadow.mapSize.height = 1024;
    scene.add(pointLight);

    // ── Table surface ─────────────────────────────────────────────────────

    const tableTex = makeWoodTexture('#7a4f2a', '#5a3418');
    tableTex.repeat.set(3, 3);
    const tableMat = new THREE.MeshStandardMaterial({
      map: tableTex,
      roughness: 0.55,
      metalness: 0.0,
      envMapIntensity: 0.4,
    });
    const table = new THREE.Mesh(new THREE.BoxGeometry(18, 0.4, 18), tableMat);
    table.position.y = -0.55;
    table.receiveShadow = true;
    scene.add(table);

    // ── Board frame ───────────────────────────────────────────────────────

    const frameTex = makeWoodTexture('#8b5e3c', '#5a3a1a');
    const frameMat = new THREE.MeshStandardMaterial({
      map: frameTex,
      roughness: 0.45,
      metalness: 0.02,
      envMapIntensity: 0.6,
    });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.22, 9.6), frameMat);
    frame.position.y = -0.11;
    frame.receiveShadow = true;
    frame.castShadow = true;
    scene.add(frame);

    // ── Board squares ─────────────────────────────────────────────────────

    const lightTex = makeWoodTexture('#f0d9b5', '#d4b896');
    lightTex.repeat.set(1, 1);
    const darkTex = makeWoodTexture('#b58863', '#8a6340');
    darkTex.repeat.set(1, 1);

    const squares = [];
    for (let r = 0; r < 8; r++) {
      squares[r] = [];
      for (let c = 0; c < 8; c++) {
        const isLight = (r + c) % 2 === 0;
        const geo = new THREE.BoxGeometry(SQUARE_SIZE, 0.06, SQUARE_SIZE);
        const mat = new THREE.MeshStandardMaterial({
          map: isLight ? lightTex : darkTex,
          roughness: isLight ? 0.55 : 0.65,
          metalness: 0.0,
          envMapIntensity: 0.5,
        });
        const mesh = new THREE.Mesh(geo, mat);
        const pos = boardToWorld(r, c);
        mesh.position.set(pos.x, 0.01, pos.z);
        mesh.receiveShadow = true;
        mesh.userData = { type: 'square', row: r, col: c };
        scene.add(mesh);
        squares[r][c] = mesh;
      }
    }
    squareMeshesRef.current = squares;

    // ── Rank/file labels ──────────────────────────────────────────────────

    const files = ['a','b','c','d','e','f','g','h'];
    const ranks = ['8','7','6','5','4','3','2','1'];
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 64; labelCanvas.height = 64;
    const lctx = labelCanvas.getContext('2d');

    const addLabel = (text, x, z) => {
      lctx.clearRect(0, 0, 64, 64);
      lctx.fillStyle = 'rgba(0,0,0,0)';
      lctx.fillRect(0, 0, 64, 64);
      lctx.font = 'bold 32px serif';
      lctx.fillStyle = '#c8a87a';
      lctx.textAlign = 'center';
      lctx.textBaseline = 'middle';
      lctx.fillText(text, 32, 32);
      const tex = new THREE.CanvasTexture(labelCanvas);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.45), mat);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(x, 0.02, z);
      scene.add(plane);
    };

    for (let i = 0; i < 8; i++) {
      addLabel(files[i], i * SQUARE_SIZE - BOARD_OFFSET, -BOARD_OFFSET - 0.55);
      addLabel(ranks[i], -BOARD_OFFSET - 0.55, i * SQUARE_SIZE - BOARD_OFFSET);
    }

    // ── Animate ───────────────────────────────────────────────────────────

    const animate = () => {
      animFrameRef.current = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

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
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, []);

  // ── Sync piece meshes ────────────────────────────────────────────────────
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    Object.values(pieceMeshesRef.current).forEach(m => scene.remove(m));
    pieceMeshesRef.current = {};

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (!piece) continue;
        const mesh = buildPieceMesh(piece);
        const pos = boardToWorld(r, c);
        mesh.position.set(pos.x, 0.04, pos.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { type: 'piece', row: r, col: c, piece };
        mesh.traverse(child => {
          if (child.isMesh || child.isGroup) {
            child.userData = { type: 'piece', row: r, col: c, piece };
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
            }
          }
        });
        scene.add(mesh);
        pieceMeshesRef.current[`${r},${c}`] = mesh;
      }
    }
  }, [board]);

  // ── Highlights ───────────────────────────────────────────────────────────
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    highlightMeshesRef.current.forEach(m => scene.remove(m));
    highlightMeshesRef.current = [];

    const addHighlight = (r, c, color, opacity = 0.55, ring = false) => {
      let geo, mat;
      if (ring) {
        // Ring indicator for legal moves
        geo = new THREE.RingGeometry(0.28, 0.40, 32);
        mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
      } else {
        geo = new THREE.PlaneGeometry(0.94, 0.94);
        mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
      }
      const mesh = new THREE.Mesh(geo, mat);
      const pos = boardToWorld(r, c);
      mesh.position.set(pos.x, 0.08, pos.z);
      mesh.rotation.x = -Math.PI / 2;
      scene.add(mesh);
      highlightMeshesRef.current.push(mesh);
    };

    if (lastMove) {
      addHighlight(lastMove.from[0], lastMove.from[1], 0x88aaff, 0.22);
      addHighlight(lastMove.to[0], lastMove.to[1], 0x88aaff, 0.22);
    }

    if (selected) {
      addHighlight(selected[0], selected[1], 0xffdd00, 0.55);
    }

    for (const [mr, mc] of legalMoves) {
      const hasEnemy = board[mr][mc] !== null;
      if (hasEnemy) {
        // Capture: full red square
        addHighlight(mr, mc, 0xff4444, 0.40);
      } else {
        // Empty square: dot ring
        addHighlight(mr, mc, 0x44ff88, 0.80, true);
      }
    }
  }, [selected, legalMoves, lastMove, board]);

  // ── Click handler ────────────────────────────────────────────────────────
  const handleClick = useCallback((e) => {
    const mount = mountRef.current;
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    const scene = sceneRef.current;
    if (!mount || !renderer || !camera || !scene) return;

    const status = gameStatusRef.current.status;
    if (status === 'checkmate' || status === 'stalemate') return;
    // Block clicks when AI is thinking or it's AI's turn
    if (vsAIRef.current && turnRef.current === COLORS.BLACK) return;

    const rect = mount.getBoundingClientRect();
    mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouseRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycasterRef.current.setFromCamera(mouseRef.current, camera);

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

    if (curSelected && curLegal.some(([mr, mc]) => mr === row && mc === col)) {
      const newBoard = applyMove(curBoard, curSelected, [row, col], curLastMove);
      const newLastMove = { from: curSelected, to: [row, col], piece: curBoard[curSelected[0]][curSelected[1]] };
      const nextTurn = curTurn === COLORS.WHITE ? COLORS.BLACK : COLORS.WHITE;
      const newStatus = getGameStatus(newBoard, nextTurn, newLastMove);
      setBoard(newBoard);
      setLastMove(newLastMove);
      setCurrentTurn(nextTurn);
      setSelected(null);
      setLegalMoves([]);
      setGameStatus(newStatus);
      return;
    }

    const piece = curBoard[row][col];
    if (piece && piece.color === curTurn) {
      const moves = getLegalMoves(curBoard, row, col, curLastMove);
      setSelected([row, col]);
      setLegalMoves(moves);
      return;
    }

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
    setAiThinking(false);
  };

  const isOver = gameStatus.status === 'checkmate' || gameStatus.status === 'stalemate';

  const statusBg =
    gameStatus.status === 'checkmate' ? 'rgba(180,30,30,0.75)' :
    gameStatus.status === 'stalemate' ? 'rgba(160,140,0,0.75)' :
    gameStatus.status === 'check' ? 'rgba(200,100,0,0.75)' :
    aiThinking ? 'rgba(80,60,160,0.75)' :
    currentTurn === COLORS.WHITE ? 'rgba(250,240,220,0.12)' : 'rgba(30,30,50,0.75)';

  return (
    <div className="flex flex-col h-screen" style={{ background: '#0d1117' }}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-2.5" style={{ background: 'rgba(255,255,255,0.04)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <Link href="/" className="text-sm font-medium" style={{ color: '#8b9ab0' }}>← Back</Link>
        <div className="flex items-center gap-2">
          <span style={{ color: '#c8a87a', fontSize: 18 }}>♟</span>
          <span className="font-bold text-lg" style={{ color: '#e8d5b0', letterSpacing: '0.04em' }}>3D Chess</span>
        </div>
        <div className="flex items-center gap-3">
          {/* Mode toggle */}
          <div className="flex rounded overflow-hidden text-xs font-semibold" style={{ border: '1px solid rgba(255,255,255,0.12)' }}>
            <button
              onClick={() => { setVsAI(false); resetGame(); }}
              style={{
                padding: '4px 10px',
                background: !vsAI ? 'rgba(200,168,120,0.3)' : 'transparent',
                color: !vsAI ? '#e8d5b0' : '#667',
                transition: 'all 0.15s',
              }}
            >2P</button>
            <button
              onClick={() => { setVsAI(true); resetGame(); }}
              style={{
                padding: '4px 10px',
                background: vsAI ? 'rgba(100,80,200,0.4)' : 'transparent',
                color: vsAI ? '#ccbbff' : '#667',
                transition: 'all 0.15s',
              }}
            >vs AI</button>
          </div>

          {/* Difficulty */}
          {vsAI && (
            <select
              value={difficulty}
              onChange={e => { setDifficulty(e.target.value); resetGame(); }}
              style={{
                background: 'rgba(255,255,255,0.07)',
                color: '#c8b8a0',
                border: '1px solid rgba(255,255,255,0.12)',
                borderRadius: 4,
                padding: '3px 6px',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          )}

          <span className="text-sm font-semibold px-3 py-1 rounded-full" style={{
            background: statusBg,
            color: gameStatus.status === 'checkmate' ? '#ffaaaa' :
                   gameStatus.status === 'stalemate' ? '#ffe680' :
                   gameStatus.status === 'check' ? '#ffd0a0' :
                   aiThinking ? '#ccbbff' :
                   currentTurn === COLORS.WHITE ? '#fff8ee' : '#aaaacc',
            border: '1px solid rgba(255,255,255,0.1)',
            minWidth: 120,
            textAlign: 'center',
          }}>
            {aiThinking ? '🤖 Thinking…' : message}
          </span>
          <button
            onClick={resetGame}
            className="text-sm px-3 py-1 rounded font-medium transition-all"
            style={{ background: 'rgba(255,255,255,0.07)', color: '#c8b8a0', border: '1px solid rgba(255,255,255,0.12)' }}
          >
            New Game
          </button>
        </div>
      </div>

      {/* Piece reference bar */}
      <div className="flex gap-5 justify-center py-1.5 text-sm" style={{ background: 'rgba(0,0,0,0.3)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
        {Object.values(PIECES).map(p => (
          <span key={p} className="flex items-center gap-1" style={{ color: '#7a8898' }}>
            <span style={{ color: '#ddd', fontSize: 16 }}>{PIECE_SYMBOLS[COLORS.WHITE][p]}</span>
            <span style={{ color: '#555', fontSize: 16 }}>{PIECE_SYMBOLS[COLORS.BLACK][p]}</span>
            <span style={{ fontSize: 11, color: '#566' }}>{p}</span>
          </span>
        ))}
      </div>

      {/* 3D Viewport */}
      <div ref={mountRef} className="flex-1" style={{ cursor: isOver ? 'default' : 'pointer' }} />
    </div>
  );
}
