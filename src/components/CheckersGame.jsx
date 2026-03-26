"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  createInitialBoard,
  getLegalMoves,
  getAllMoves,
  applyMove,
  getGameStatus,
  COLORS,
} from "../lib/checkersLogic";

const SQUARE_SIZE = 1;
const BOARD_OFFSET = 3.5;

function boardToWorld(row, col) {
  return new THREE.Vector3(
    col * SQUARE_SIZE - BOARD_OFFSET,
    0,
    row * SQUARE_SIZE - BOARD_OFFSET
  );
}

function buildPieceMesh(piece) {
  const isRed = piece.color === COLORS.RED;
  const color = isRed ? 0xcc2222 : 0x111111;
  const emissive = isRed ? 0x440000 : 0x000000;

  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, emissive, roughness: 0.4, metalness: 0.2 });

  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.14, 32), mat);
  group.add(disc);

  if (piece.king) {
    const crownMat = new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0x443300, roughness: 0.3, metalness: 0.8 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.14, 6), crownMat);
    crown.position.y = 0.14;
    group.add(crown);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), crownMat);
    top.position.y = 0.25;
    group.add(top);
  }

  return group;
}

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

  const boardRef = useRef(board);
  const turnRef = useRef(currentTurn);
  const selectedRef = useRef(selected);
  const legalMovesForSelectedRef = useRef(legalMovesForSelected);
  const allLegalMovesRef = useRef(allLegalMoves);
  const gameStatusRef = useRef(gameStatus);

  useEffect(() => { boardRef.current = board; }, [board]);
  useEffect(() => { turnRef.current = currentTurn; }, [currentTurn]);
  useEffect(() => { selectedRef.current = selected; }, [selected]);
  useEffect(() => { legalMovesForSelectedRef.current = legalMovesForSelected; }, [legalMovesForSelected]);
  useEffect(() => { allLegalMovesRef.current = allLegalMoves; }, [allLegalMoves]);
  useEffect(() => { gameStatusRef.current = gameStatus; }, [gameStatus]);

  useEffect(() => {
    if (gameStatus.status === 'gameover') {
      setMessage(`${gameStatus.winner === COLORS.RED ? 'Red' : 'Black'} wins!`);
    } else {
      setMessage(`${currentTurn === COLORS.RED ? 'Red' : 'Black'}'s turn`);
    }
  }, [gameStatus, currentTurn]);

  // Init scene
  useEffect(() => {
    const mount = mountRef.current;
    const w = mount.clientWidth;
    const h = mount.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera.position.set(0, 10, 10);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 5;
    controls.maxDistance = 25;
    controls.maxPolarAngle = Math.PI / 2.1;
    controlsRef.current = controls;

    const ambient = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(5, 12, 8);
    dirLight.castShadow = true;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0x8888ff, 0.3);
    fillLight.position.set(-5, 5, -5);
    scene.add(fillLight);

    const baseGeo = new THREE.BoxGeometry(9, 0.3, 9);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x5c3d1e, roughness: 0.8 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -0.2;
    base.receiveShadow = true;
    scene.add(base);

    const squares = [];
    for (let r = 0; r < 8; r++) {
      squares[r] = [];
      for (let c = 0; c < 8; c++) {
        const isLight = (r + c) % 2 === 0;
        const geo = new THREE.BoxGeometry(SQUARE_SIZE, 0.1, SQUARE_SIZE);
        const mat = new THREE.MeshStandardMaterial({
          color: isLight ? 0xf0d9b5 : 0x8b4513,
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
      mount.removeChild(renderer.domElement);
    };
  }, []);

  // Sync piece meshes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    Object.values(pieceMeshesRef.current).forEach(m => scene.remove(m));
    pieceMeshesRef.current = {};

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece) {
          const mesh = buildPieceMesh(piece);
          const pos = boardToWorld(r, c);
          mesh.position.set(pos.x, 0.12, pos.z);
          mesh.castShadow = true;
          mesh.userData = { type: 'piece', row: r, col: c };
          mesh.traverse(child => {
            child.userData = { type: 'piece', row: r, col: c };
          });
          scene.add(mesh);
          pieceMeshesRef.current[`${r},${c}`] = mesh;
        }
      }
    }
  }, [board]);

  // Update highlights
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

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

    // Highlight selectable pieces
    const selectablePieces = new Set(allLegalMoves.map(m => `${m.from[0]},${m.from[1]}`));
    if (!selected) {
      for (const key of selectablePieces) {
        const [r, c] = key.split(',').map(Number);
        addHighlight(r, c, 0x4488ff, 0.25);
      }
    }

    if (selected) {
      addHighlight(selected[0], selected[1], 0xffff00, 0.6);
      for (const move of legalMovesForSelected) {
        const [tr, tc] = move.path[move.path.length - 1];
        addHighlight(tr, tc, 0x00ff88, 0.5);
      }
    }
  }, [selected, legalMovesForSelected, allLegalMoves]);

  const handleClick = useCallback((e) => {
    const mount = mountRef.current;
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    const scene = sceneRef.current;
    if (!mount || !renderer || !camera || !scene) return;

    if (gameStatusRef.current.status === 'gameover') return;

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

    // Try to move to this square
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

    // Select a piece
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
  };

  // Count pieces
  let redCount = 0, blackCount = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p) {
        if (p.color === COLORS.RED) redCount++;
        else blackCount++;
      }
    }
  }

  return (
    <div className="flex flex-col h-screen bg-neutral-900">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-3 bg-neutral-800 border-b border-neutral-700">
        <Link href="/" className="text-neutral-400 hover:text-white transition-colors text-sm">← Back</Link>
        <h1 className="text-white font-bold text-xl">3D Checkers</h1>
        <div className="flex items-center gap-4">
          <span className={`text-sm font-medium px-3 py-1 rounded-full ${
            gameStatus.status === 'gameover'
              ? 'bg-yellow-500 text-black'
              : currentTurn === COLORS.RED
              ? 'bg-red-600 text-white'
              : 'bg-neutral-700 text-white'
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

      {/* Score bar */}
      <div className="flex gap-8 justify-center py-2 bg-neutral-800 border-b border-neutral-700 text-sm text-neutral-300">
        <span>
          <span className="inline-block w-3 h-3 rounded-full bg-red-600 mr-1 align-middle" />
          Red: {redCount} pieces
        </span>
        <span>
          <span className="inline-block w-3 h-3 rounded-full bg-neutral-900 border border-neutral-500 mr-1 align-middle" />
          Black: {blackCount} pieces
        </span>
        <span className="text-neutral-500">Blue = selectable | Green = valid move</span>
      </div>

      {/* 3D Viewport */}
      <div ref={mountRef} className="flex-1 cursor-pointer" />
    </div>
  );
}
