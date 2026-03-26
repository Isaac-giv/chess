"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  createInitialBoard,
  getAllMoves,
  applyMove,
  getGameStatus,
  COLORS,
} from "../lib/checkersLogic";
import { getBestCheckersMove } from "../lib/checkersAI";

const SQUARE_SIZE = 1;
const BOARD_OFFSET = 3.5;

function boardToWorld(row, col) {
  return new THREE.Vector3(
    col * SQUARE_SIZE - BOARD_OFFSET,
    0,
    row * SQUARE_SIZE - BOARD_OFFSET
  );
}

// ─── Procedural textures ─────────────────────────────────────────────────────

function makeWoodTexture(lightColor, darkColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = lightColor;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = darkColor;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 40; i++) {
    const y = (i / 40) * 256 + Math.random() * 4;
    ctx.globalAlpha = 0.10 + Math.random() * 0.14;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 256; x += 8) {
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

// ─── Checkers piece mesh ─────────────────────────────────────────────────────

function buildPieceMesh(piece) {
  const isRed = piece.color === COLORS.RED;
  const group = new THREE.Group();

  // Main disc with slight bevel feel via 3 stacked cylinders
  const discMat = new THREE.MeshStandardMaterial({
    color: isRed ? 0xbb1f1f : 0x1a1410,
    roughness: isRed ? 0.30 : 0.35,
    metalness: isRed ? 0.12 : 0.10,
    envMapIntensity: 1.4,
  });

  // Bottom edge bevel
  const bevel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.36, 0.05, 48),
    discMat
  );
  bevel.position.y = -0.055;
  group.add(bevel);

  // Main body
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.38, 0.10, 48),
    discMat
  );
  group.add(body);

  // Top edge bevel
  const topBevel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.38, 0.05, 48),
    discMat
  );
  topBevel.position.y = 0.075;
  group.add(topBevel);

  // Shiny top face
  const topFaceMat = new THREE.MeshStandardMaterial({
    color: isRed ? 0xdd3333 : 0x2a2018,
    roughness: isRed ? 0.18 : 0.22,
    metalness: 0.15,
    envMapIntensity: 2.0,
  });
  const topFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.34, 0.005, 48),
    topFaceMat
  );
  topFace.position.y = 0.100;
  group.add(topFace);

  if (piece.king) {
    // Crown ring
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xd4a017,
      roughness: 0.15,
      metalness: 0.85,
      envMapIntensity: 2.5,
    });
    const crown = new THREE.Mesh(
      new THREE.TorusGeometry(0.20, 0.045, 12, 32),
      crownMat
    );
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 0.18;
    group.add(crown);

    // 4 crown points
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2;
      const point = new THREE.Mesh(
        new THREE.ConeGeometry(0.04, 0.12, 8),
        crownMat
      );
      point.position.set(Math.cos(angle) * 0.20, 0.30, Math.sin(angle) * 0.20);
      group.add(point);
    }

    // Center gem
    const gemMat = new THREE.MeshStandardMaterial({
      color: isRed ? 0xff8888 : 0x88aaff,
      roughness: 0.05,
      metalness: 0.0,
      envMapIntensity: 3.0,
    });
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 12), gemMat);
    gem.position.y = 0.26;
    group.add(gem);
  }

  return group;
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function CheckersGame() {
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
  const [currentTurn, setCurrentTurn] = useState(COLORS.RED);
  const [selected, setSelected] = useState(null);
  const [legalMovesForSelected, setLegalMovesForSelected] = useState([]);
  const [allLegalMoves, setAllLegalMoves] = useState(() => getAllMoves(createInitialBoard(), COLORS.RED));
  const [gameStatus, setGameStatus] = useState({ status: 'playing', winner: null });
  const [message, setMessage] = useState("Red's turn");

  // AI state
  const [vsAI, setVsAI] = useState(false);
  const [difficulty, setDifficulty] = useState('medium');
  const [aiThinking, setAiThinking] = useState(false);

  const boardRef = useRef(board);
  const turnRef = useRef(currentTurn);
  const selectedRef = useRef(selected);
  const legalMovesForSelectedRef = useRef(legalMovesForSelected);
  const allLegalMovesRef = useRef(allLegalMoves);
  const gameStatusRef = useRef(gameStatus);
  const vsAIRef = useRef(vsAI);
  const difficultyRef = useRef(difficulty);

  useEffect(() => { boardRef.current = board; }, [board]);
  useEffect(() => { turnRef.current = currentTurn; }, [currentTurn]);
  useEffect(() => { selectedRef.current = selected; }, [selected]);
  useEffect(() => { legalMovesForSelectedRef.current = legalMovesForSelected; }, [legalMovesForSelected]);
  useEffect(() => { allLegalMovesRef.current = allLegalMoves; }, [allLegalMoves]);
  useEffect(() => { gameStatusRef.current = gameStatus; }, [gameStatus]);
  useEffect(() => { vsAIRef.current = vsAI; }, [vsAI]);
  useEffect(() => { difficultyRef.current = difficulty; }, [difficulty]);

  // ── AI turn trigger ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!vsAI) return;
    if (currentTurn !== COLORS.BLACK) return;
    if (gameStatus.status === 'gameover') return;

    setAiThinking(true);
    const timer = setTimeout(() => {
      const move = getBestCheckersMove(board, difficulty);
      if (move) {
        const newBoard = applyMove(board, move);
        const nextTurn = COLORS.RED;
        const status = getGameStatus(newBoard, nextTurn);
        const newAllMoves = getAllMoves(newBoard, nextTurn);
        setBoard(newBoard);
        setCurrentTurn(nextTurn);
        setSelected(null);
        setLegalMovesForSelected([]);
        setAllLegalMoves(newAllMoves);
        setGameStatus(status);
      }
      setAiThinking(false);
    }, 300);

    return () => clearTimeout(timer);
  }, [vsAI, currentTurn, board, difficulty, gameStatus.status]);

  useEffect(() => {
    if (gameStatus.status === 'gameover') {
      setMessage(`${gameStatus.winner === COLORS.RED ? 'Red' : 'Black'} wins!`);
    } else if (vsAI && currentTurn === COLORS.BLACK) {
      setMessage('AI is thinking…');
    } else {
      setMessage(`${currentTurn === COLORS.RED ? 'Red' : 'Black'}'s turn`);
    }
  }, [gameStatus, currentTurn, vsAI]);

  // ── Init scene ───────────────────────────────────────────────────────────
  useEffect(() => {
    const mount = mountRef.current;
    const w = mount.clientWidth;
    const h = mount.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d1117);
    scene.fog = new THREE.FogExp2(0x0d1117, 0.042);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 120);
    camera.position.set(0, 11, 11);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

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

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 5;
    controls.maxDistance = 22;
    controls.maxPolarAngle = Math.PI / 2.05;
    controlsRef.current = controls;

    // ── Lighting ──────────────────────────────────────────────────────────

    const keyLight = new THREE.DirectionalLight(0xfff5e0, 2.2);
    keyLight.position.set(6, 14, 8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 4096;
    keyLight.shadow.mapSize.height = 4096;
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xc0d8ff, 0.6);
    fillLight.position.set(-6, 6, -6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffddaa, 0.4);
    rimLight.position.set(0, 4, -10);
    scene.add(rimLight);

    const ambient = new THREE.AmbientLight(0x334466, 0.8);
    scene.add(ambient);

    const pointLight = new THREE.PointLight(0xffe8c0, 1.2, 20);
    pointLight.position.set(0, 8, 0);
    pointLight.castShadow = true;
    scene.add(pointLight);

    // ── Table ─────────────────────────────────────────────────────────────

    const tableTex = makeWoodTexture('#7a4f2a', '#5a3418');
    tableTex.repeat.set(3, 3);
    const tableMat = new THREE.MeshStandardMaterial({ map: tableTex, roughness: 0.55, metalness: 0.0 });
    const table = new THREE.Mesh(new THREE.BoxGeometry(18, 0.4, 18), tableMat);
    table.position.y = -0.55;
    table.receiveShadow = true;
    scene.add(table);

    // ── Board frame ───────────────────────────────────────────────────────

    const frameTex = makeWoodTexture('#6e3e1c', '#4a2810');
    const frameMat = new THREE.MeshStandardMaterial({ map: frameTex, roughness: 0.45, metalness: 0.02 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.22, 9.6), frameMat);
    frame.position.y = -0.11;
    frame.receiveShadow = true;
    frame.castShadow = true;
    scene.add(frame);

    // ── Board squares ─────────────────────────────────────────────────────

    const lightTex = makeWoodTexture('#e8d5b5', '#c8b090');
    const darkTex = makeWoodTexture('#5a2800', '#3c1800');

    const squares = [];
    for (let r = 0; r < 8; r++) {
      squares[r] = [];
      for (let c = 0; c < 8; c++) {
        const isLight = (r + c) % 2 === 0;
        const geo = new THREE.BoxGeometry(SQUARE_SIZE, 0.06, SQUARE_SIZE);
        const mat = new THREE.MeshStandardMaterial({
          map: isLight ? lightTex : darkTex,
          roughness: isLight ? 0.60 : 0.50,
          metalness: 0.0,
          envMapIntensity: 0.4,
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

  // ── Sync pieces ──────────────────────────────────────────────────────────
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
        mesh.position.set(pos.x, 0.10, pos.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { type: 'piece', row: r, col: c };
        mesh.traverse(child => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            child.userData = { type: 'piece', row: r, col: c };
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

    const addFlat = (r, c, color, opacity) => {
      const geo = new THREE.PlaneGeometry(0.94, 0.94);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
      const mesh = new THREE.Mesh(geo, mat);
      const pos = boardToWorld(r, c);
      mesh.position.set(pos.x, 0.08, pos.z);
      mesh.rotation.x = -Math.PI / 2;
      scene.add(mesh);
      highlightMeshesRef.current.push(mesh);
    };

    const addRing = (r, c, color, opacity) => {
      const geo = new THREE.RingGeometry(0.28, 0.42, 36);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      const pos = boardToWorld(r, c);
      mesh.position.set(pos.x, 0.08, pos.z);
      mesh.rotation.x = -Math.PI / 2;
      scene.add(mesh);
      highlightMeshesRef.current.push(mesh);
    };

    // Selectable pieces
    const selectableSet = new Set(allLegalMoves.map(m => `${m.from[0]},${m.from[1]}`));
    if (!selected) {
      for (const key of selectableSet) {
        const [r, c] = key.split(',').map(Number);
        addRing(r, c, 0x66aaff, 0.55);
      }
    }

    if (selected) {
      addFlat(selected[0], selected[1], 0xffdd00, 0.50);
      for (const move of legalMovesForSelected) {
        const [tr, tc] = move.path[move.path.length - 1];
        if (move.captures.length > 0) {
          addFlat(tr, tc, 0xff5533, 0.40);
        } else {
          addRing(tr, tc, 0x44ff88, 0.80);
        }
      }
    }
  }, [selected, legalMovesForSelected, allLegalMoves]);

  // ── Click handler ────────────────────────────────────────────────────────
  const handleClick = useCallback((e) => {
    const mount = mountRef.current;
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    const scene = sceneRef.current;
    if (!mount || !renderer || !camera || !scene) return;
    if (gameStatusRef.current.status === 'gameover') return;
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
    const curMovesForSelected = legalMovesForSelectedRef.current;
    const curAllMoves = allLegalMovesRef.current;

    if (curSelected) {
      const matchingMove = curMovesForSelected.find(m => {
        const [tr, tc] = m.path[m.path.length - 1];
        return tr === row && tc === col;
      });

      if (matchingMove) {
        const newBoard = applyMove(curBoard, matchingMove);
        const nextTurn = curTurn === COLORS.RED ? COLORS.BLACK : COLORS.RED;
        const status = getGameStatus(newBoard, nextTurn);
        const newAllMoves = getAllMoves(newBoard, nextTurn);
        setBoard(newBoard);
        setCurrentTurn(nextTurn);
        setSelected(null);
        setLegalMovesForSelected([]);
        setAllLegalMoves(newAllMoves);
        setGameStatus(status);
        return;
      }
    }

    const piece = curBoard[row]?.[col];
    if (piece && piece.color === curTurn) {
      const canSelect = curAllMoves.some(m => m.from[0] === row && m.from[1] === col);
      if (canSelect) {
        const movesForPiece = curAllMoves.filter(m => m.from[0] === row && m.from[1] === col);
        setSelected([row, col]);
        setLegalMovesForSelected(movesForPiece);
        return;
      }
    }

    setSelected(null);
    setLegalMovesForSelected([]);
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    mount.addEventListener('click', handleClick);
    return () => mount.removeEventListener('click', handleClick);
  }, [handleClick]);

  const resetGame = () => {
    const initial = createInitialBoard();
    setBoard(initial);
    setCurrentTurn(COLORS.RED);
    setSelected(null);
    setLegalMovesForSelected([]);
    setAllLegalMoves(getAllMoves(initial, COLORS.RED));
    setGameStatus({ status: 'playing', winner: null });
    setAiThinking(false);
  };

  let redCount = 0, blackCount = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p) { if (p.color === COLORS.RED) redCount++; else blackCount++; }
    }
  }

  const isOver = gameStatus.status === 'gameover';

  const statusBg =
    isOver ? 'rgba(180,150,0,0.65)' :
    aiThinking ? 'rgba(80,60,160,0.75)' :
    currentTurn === COLORS.RED ? 'rgba(160,30,30,0.65)' : 'rgba(20,20,40,0.75)';

  const statusColor =
    isOver ? '#ffe680' :
    aiThinking ? '#ccbbff' :
    currentTurn === COLORS.RED ? '#ffaaaa' : '#aaaacc';

  return (
    <div className="flex flex-col h-screen" style={{ background: '#0d1117' }}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-2.5" style={{ background: 'rgba(255,255,255,0.04)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <Link href="/" className="text-sm font-medium" style={{ color: '#8b9ab0' }}>← Back</Link>
        <div className="flex items-center gap-2">
          <span style={{ color: '#cc4444', fontSize: 18 }}>●</span>
          <span className="font-bold text-lg" style={{ color: '#e8d5b0', letterSpacing: '0.04em' }}>3D Checkers</span>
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
            color: statusColor,
            border: '1px solid rgba(255,255,255,0.1)',
            minWidth: 120,
            textAlign: 'center',
          }}>
            {aiThinking ? '🤖 Thinking…' : message}
          </span>
          <button
            onClick={resetGame}
            className="text-sm px-3 py-1 rounded font-medium"
            style={{ background: 'rgba(255,255,255,0.07)', color: '#c8b8a0', border: '1px solid rgba(255,255,255,0.12)' }}
          >
            New Game
          </button>
        </div>
      </div>

      {/* Score bar */}
      <div className="flex gap-8 justify-center items-center py-1.5 text-sm" style={{ background: 'rgba(0,0,0,0.3)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
        <span className="flex items-center gap-1.5" style={{ color: '#cc7777' }}>
          <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: '50%', background: '#bb2222' }} />
          Red: {redCount}
        </span>
        <span style={{ color: '#555' }}>|</span>
        <span className="flex items-center gap-1.5" style={{ color: '#9999bb' }}>
          <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: '50%', background: '#1a1410', border: '1px solid #555' }} />
          Black: {blackCount}
        </span>
        {vsAI && <span style={{ color: '#7766aa', fontSize: 11 }}>You play Red · AI plays Black</span>}
        {!vsAI && <span style={{ color: '#445', fontSize: 11 }}>Blue ring = selectable · Green = move · Red = capture</span>}
      </div>

      {/* 3D Viewport */}
      <div ref={mountRef} className="flex-1" style={{ cursor: (isOver || (vsAI && currentTurn === COLORS.BLACK)) ? 'default' : 'pointer' }} />
    </div>
  );
}
