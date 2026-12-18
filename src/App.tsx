/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Play, Pause, Lightbulb, Undo2, Eraser, Pencil, 
  Trophy, AlertTriangle, Sparkles, RefreshCw, 
  Clock, ShieldAlert, Award
} from 'lucide-react';

type Difficulty = 'easy' | 'medium' | 'hard';
type CellPos = [number, number];

interface HistoryItem {
  row: number;
  col: number;
  prevValue: number;
  newValue: number;
  prevNotes: number[];
  newNotes: number[];
}

interface GameStats {
  gamesPlayed: number;
  bestTimes: Record<Difficulty, number | null>;
  wins: Record<Difficulty, number>;
}

// Sudoku generator and solver utilities
const isValid = (board: number[][], row: number, col: number, num: number): boolean => {
  for (let i = 0; i < 9; i++) {
    if (board[row][i] === num && i !== col) return false;
    if (board[i][col] === num && i !== row) return false;
  }
  const startRow = Math.floor(row / 3) * 3;
  const startCol = Math.floor(col / 3) * 3;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const currR = startRow + r;
      const currC = startCol + c;
      if (board[currR][currC] === num && (currR !== row || currC !== col)) return false;
    }
  }
  return true;
};

const solveSudoku = (board: number[][]): boolean => {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c] === 0) {
        const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
        for (const num of nums) {
          if (isValid(board, r, c, num)) {
            board[r][c] = num;
            if (solveSudoku(board)) return true;
            board[r][c] = 0;
          }
        }
        return false;
      }
    }
  }
  return true;
};

const shuffle = (array: number[]): number[] => {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

const generatePuzzle = (difficulty: Difficulty): { puzzle: number[][]; solution: number[][] } => {
  const board: number[][] = Array(9).fill(0).map(() => Array(9).fill(0));
  solveSudoku(board);
  const solution = board.map(row => [...row]);
  
  const puzzle = solution.map(row => [...row]);
  let cluesToRemove = difficulty === 'easy' ? 36 : difficulty === 'medium' ? 46 : 54;
  
  let attempts = 40;
  while (cluesToRemove > 0 && attempts > 0) {
    const r = Math.floor(Math.random() * 9);
    const c = Math.floor(Math.random() * 9);
    if (puzzle[r][c] !== 0) {
      const temp = puzzle[r][c];
      puzzle[r][c] = 0;
      
      const copy = puzzle.map(row => [...row]);
      if (!solveSudoku(copy)) {
        puzzle[r][c] = temp;
      } else {
        cluesToRemove--;
      }
    }
    attempts--;
  }

  return { puzzle, solution };
};

// Confetti component
const Confetti: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const particles: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      color: string;
      rotation: number;
      vRot: number;
    }> = [];

    const colors = ['#f43f5e', '#8b5cf6', '#3b82f6', '#10b981', '#f59e0b', '#ec4899'];

    for (let i = 0; i < 150; i++) {
      particles.push({
        x: canvas.width / 2,
        y: canvas.height / 2,
        vx: (Math.random() - 0.5) * 16,
        vy: (Math.random() - 0.7) * 16,
        size: Math.random() * 8 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * 360,
        vRot: (Math.random() - 0.5) * 10
      });
    }

    let animationId: number;
    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.4; // gravity
        p.rotation += p.vRot;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      });
      animationId = requestAnimationFrame(render);
    };

    render();

    return () => cancelAnimationFrame(animationId);
  }, []);

  return <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none z-50" />;
};

export default function App() {
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [initialBoard, setInitialBoard] = useState<number[][]>([]);
  const [board, setBoard] = useState<number[][]>([]);
  const [solution, setSolution] = useState<number[][]>([]);
  const [notes, setNotes] = useState<number[][][]>(
    Array(9).fill(0).map(() => Array(9).fill(0).map(() => []))
  );
  const [selectedCell, setSelectedCell] = useState<CellPos | null>([0, 0]);
  const [isNotesMode, setIsNotesMode] = useState<boolean>(false);
  const [mistakes, setMistakes] = useState<number>(0);
  const [timer, setTimer] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isGameOver, setIsGameOver] = useState<boolean>(false);
  const [isWon, setIsWon] = useState<boolean>(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [shakeCell, setShakeCell] = useState<CellPos | null>(null);
  const [stats, setStats] = useState<GameStats>(() => {
    const saved = localStorage.getItem('sudoku_stats_v1');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* fallback */ }
    }
    return {
      gamesPlayed: 0,
      bestTimes: { easy: null, medium: null, hard: null },
      wins: { easy: 0, medium: 0, hard: 0 }
    };
  });

  // Save stats
  useEffect(() => {
    localStorage.setItem('sudoku_stats_v1', JSON.stringify(stats));
  }, [stats]);

  // Start new game
  const startNewGame = useCallback((diff: Difficulty) => {
    setDifficulty(diff);
    const { puzzle, solution: sol } = generatePuzzle(diff);
    setInitialBoard(puzzle.map(row => [...row]));
    setBoard(puzzle.map(row => [...row]));
    setSolution(sol);
    setNotes(Array(9).fill(0).map(() => Array(9).fill(0).map(() => [])));
    setSelectedCell([0, 0]);
    setMistakes(0);
    setTimer(0);
    setIsPaused(false);
    setIsGameOver(false);
    setIsWon(false);
    setHistory([]);
  }, []);

  // Initial load on mount
  useEffect(() => {
    startNewGame('medium');
  }, [startNewGame]);

  // Timer effect
  useEffect(() => {
    if (isPaused || isGameOver || isWon || board.length === 0) return;
    const interval = setInterval(() => {
      setTimer(t => t + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isPaused, isGameOver, isWon, board]);

  // Check win condition
  useEffect(() => {
    if (board.length === 0 || isWon || isGameOver) return;
    let isComplete = true;
    let isCorrect = true;
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (board[r][c] === 0) isComplete = false;
        if (board[r][c] !== solution[r][c] && board[r][c] !== 0) isCorrect = false;
      }
    }

    if (isComplete && isCorrect) {
      setIsWon(true);
      setStats(prev => {
        const currentBest = prev.bestTimes[difficulty];
        const newBest = currentBest === null ? timer : Math.min(currentBest, timer);
        return {
          ...prev,
          gamesPlayed: prev.gamesPlayed + 1,
          wins: { ...prev.wins, [difficulty]: prev.wins[difficulty] + 1 },
          bestTimes: { ...prev.bestTimes, [difficulty]: newBest }
        };
      });
    }
  }, [board, solution, isWon, isGameOver, difficulty, timer]);

  // Handle number input
  const handleNumberInput = useCallback((num: number) => {
    if (!selectedCell || isPaused || isGameOver || isWon) return;
    const [r, c] = selectedCell;
    if (initialBoard[r][c] !== 0) return;

    const currentValue = board[r][c];
    const currentNotes = [...notes[r][c]];

    if (isNotesMode) {
      const newNotesMap = notes.map((row, ri) => 
        row.map((cellNotes, ci) => {
          if (ri === r && ci === c) {
            if (cellNotes.includes(num)) {
              return cellNotes.filter(n => n !== num);
            } else {
              return [...cellNotes, num].sort((a, b) => a - b);
            }
          }
          return [...cellNotes];
        })
      );
      setNotes(newNotesMap);
      setHistory(prev => [...prev, {
        row: r, col: c,
        prevValue: currentValue,
        newValue: currentValue,
        prevNotes: currentNotes,
        newNotes: newNotesMap[r][c]
      }]);
    } else {
      if (currentValue === num) return;

      const isCorrect = solution[r][c] === num;
      
      const newBoard = board.map((row, ri) => 
        row.map((val, ci) => (ri === r && ci === c ? num : val))
      );

      const newNotesMap = notes.map((row, ri) => 
        row.map((cellNotes, ci) => (ri === r && ci === c ? [] : [...cellNotes]))
      );

      if (!isCorrect) {
        const newMistakes = mistakes + 1;
        setMistakes(newMistakes);
        setShakeCell([r, c]);
        setTimeout(() => setShakeCell(null), 400);

        if (newMistakes >= 3) {
          setIsGameOver(true);
          setStats(prev => ({ ...prev, gamesPlayed: prev.gamesPlayed + 1 }));
        }
      }

      setBoard(newBoard);
      setNotes(newNotesMap);
      setHistory(prev => [...prev, {
        row: r, col: c,
        prevValue: currentValue,
        newValue: num,
        prevNotes: currentNotes,
        newNotes: []
      }]);
    }
  }, [selectedCell, isPaused, isGameOver, isWon, initialBoard, board, notes, isNotesMode, solution, mistakes]);

  // Keyboard navigation and input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!selectedCell || isPaused || isGameOver || isWon) return;
      const [r, c] = selectedCell;

      if (e.key >= '1' && e.key <= '9') {
        handleNumberInput(parseInt(e.key, 10));
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        handleErase();
      } else if (e.key === 'n' || e.key === 'N') {
        setIsNotesMode(m => !m);
      } else if (e.key === 'ArrowUp') {
        setSelectedCell([Math.max(0, r - 1), c]);
      } else if (e.key === 'ArrowDown') {
        setSelectedCell([Math.min(8, r + 1), c]);
      } else if (e.key === 'ArrowLeft') {
        setSelectedCell([r, Math.max(0, c - 1)]);
      } else if (e.key === 'ArrowRight') {
        setSelectedCell([r, Math.min(8, c + 1)]);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCell, isPaused, isGameOver, isWon, handleNumberInput]);

  // Undo action
  const handleUndo = () => {
    if (history.length === 0 || isPaused || isGameOver || isWon) return;
    const lastAction = history[history.length - 1];
    const { row, col, prevValue, prevNotes } = lastAction;

    setBoard(board.map((r, ri) => r.map((val, ci) => (ri === row && ci === col ? prevValue : val))));
    setNotes(notes.map((r, ri) => r.map((n, ci) => (ri === row && ci === col ? [...prevNotes] : [...n]))));
    setHistory(prev => prev.slice(0, prev.length - 1));
  };

  // Erase action
  const handleErase = () => {
    if (!selectedCell || isPaused || isGameOver || isWon) return;
    const [r, c] = selectedCell;
    if (initialBoard[r][c] !== 0) return;

    const currentValue = board[r][c];
    const currentNotes = [...notes[r][c]];
    if (currentValue === 0 && currentNotes.length === 0) return;

    setBoard(board.map((row, ri) => row.map((val, ci) => (ri === r && ci === c ? 0 : val))));
    setNotes(notes.map((row, ri) => row.map((cellNotes, ci) => (ri === r && ci === c ? [] : [...cellNotes]))));
    setHistory(prev => [...prev, {
      row: r, col: c,
      prevValue: currentValue,
      newValue: 0,
      prevNotes: currentNotes,
      newNotes: []
    }]);
  };

  // Hint action
  const handleHint = () => {
    if (isPaused || isGameOver || isWon) return;
    const emptyCells: CellPos[] = [];
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (board[r][c] === 0 || board[r][c] !== solution[r][c]) {
          emptyCells.push([r, c]);
        }
      }
    }
    if (emptyCells.length === 0) return;
    const [r, c] = emptyCells[Math.floor(Math.random() * emptyCells.length)];
    setSelectedCell([r, c]);

    const correctVal = solution[r][c];
    setBoard(board.map((row, ri) => row.map((val, ci) => (ri === r && ci === c ? correctVal : val))));
    setNotes(notes.map((row, ri) => row.map((cellNotes, ci) => (ri === r && ci === c ? [] : [...cellNotes]))));
  };

  const numberCounts = React.useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 };
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const val = board[r]?.[c];
        if (val && val >= 1 && val <= 9 && val === solution[r]?.[c]) {
          counts[val] = (counts[val] || 0) + 1;
        }
      }
    }
    return counts;
  }, [board, solution]);

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remainingSecs = secs % 60;
    return `${mins}:${remainingSecs < 10 ? '0' : ''}${remainingSecs}`;
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-between p-2 sm:p-4 md:p-6 max-w-5xl mx-auto overflow-x-hidden">
      {/* Top Header */}
      <header className="w-full flex items-center justify-between py-2.5 px-3 md:px-6 bg-white/90 backdrop-blur-md rounded-2xl shadow-sm border border-slate-100 mb-2 sm:mb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-500 to-rose-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-lg md:text-xl font-bold tracking-tight text-slate-800">Sudoku Master</h1>
            <p className="text-[11px] text-slate-500 font-medium capitalize">{difficulty} Puzzle</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Desktop Difficulty Selector */}
          <div className="hidden sm:flex items-center bg-slate-100 p-1 rounded-xl text-xs font-semibold">
            {(['easy', 'medium', 'hard'] as Difficulty[]).map(d => (
              <button
                key={d}
                onClick={() => startNewGame(d)}
                className={`px-3 py-1.5 rounded-lg capitalize transition-all ${
                  difficulty === d
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          <button
            onClick={() => setIsPaused(!isPaused)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
            title={isPaused ? "Resume Game" : "Pause Game"}
          >
            {isPaused ? <Play className="w-4 h-4 text-emerald-600" /> : <Pause className="w-4 h-4 text-amber-600" />}
            <span className="hidden md:inline">{isPaused ? 'Resume' : 'Pause'}</span>
          </button>
        </div>
      </header>

      {/* Mobile difficulty pills */}
      <div className="flex sm:hidden w-full items-center justify-center bg-white/90 p-1.5 rounded-xl shadow-sm border border-slate-100 mb-2 gap-1.5">
        {(['easy', 'medium', 'hard'] as Difficulty[]).map(d => (
          <button
            key={d}
            onClick={() => startNewGame(d)}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
              difficulty === d
                ? 'bg-indigo-600 text-white shadow-md'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {d}
          </button>
        ))}
      </div>

      {/* Game Status Bar */}
      <div className="w-full flex items-center justify-between px-3.5 py-2 bg-white/70 backdrop-blur-sm rounded-xl mb-3 text-xs sm:text-sm font-semibold text-slate-700 shadow-sm border border-slate-100">
        <div className="flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-indigo-500" />
          <span className="font-mono">{formatTime(timer)}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <ShieldAlert className="w-4 h-4 text-rose-500" />
          <span>Mistakes: <strong className={mistakes > 0 ? "text-rose-600" : ""}>{mistakes} / 3</strong></span>
        </div>

        <div className="flex items-center gap-1.5">
          <Award className="w-4 h-4 text-amber-500" />
          <span className="hidden sm:inline">Best ({difficulty}):</span>
          <span className="font-mono">
            {stats.bestTimes[difficulty] !== null ? formatTime(stats.bestTimes[difficulty]!) : '--:--'}
          </span>
        </div>
      </div>

      {/* Main Game Container */}
      <div className="relative flex flex-col lg:flex-row items-center justify-center gap-4 lg:gap-6 w-full max-w-4xl my-auto">
        {/* Sudoku Board with gap: 0 and continuous cell borders */}
        <div className="relative">
          {/* Pause Blur Overlay */}
          {isPaused && (
            <div className="absolute inset-0 bg-white/90 backdrop-blur-md rounded-2xl md:rounded-3xl z-20 flex flex-col items-center justify-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 shadow-inner">
                <Pause className="w-8 h-8" />
              </div>
              <p className="text-lg font-bold text-slate-800">Game Paused</p>
              <button
                onClick={() => setIsPaused(false)}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-md transition-all"
              >
                Resume Playing
              </button>
            </div>
          )}

          <div 
            className="grid grid-cols-9 rounded-2xl md:rounded-3xl overflow-hidden shadow-2xl bg-white"
            style={{ 
              display: 'grid', 
              gridTemplateColumns: 'repeat(9, 1fr)', 
              gap: '0px', 
              border: '3px solid #0f172a',
              boxSizing: 'border-box'
            }}
          >
            {board.map((row, rIdx) =>
              row.map((val, cIdx) => {
                const isSelected = selectedCell && selectedCell[0] === rIdx && selectedCell[1] === cIdx;
                const isInitial = initialBoard[rIdx]?.[cIdx] !== 0;
                const selectedVal = selectedCell ? board[selectedCell[0]][selectedCell[1]] : null;
                const isSameNumber = selectedVal !== null && selectedVal !== 0 && val === selectedVal;
                
                const [selR, selC] = selectedCell || [-1, -1];
                const isSameRowCol = selR === rIdx || selC === cIdx;
                const isSameSubgrid = Math.floor(selR / 3) === Math.floor(rIdx / 3) && Math.floor(selC / 3) === Math.floor(cIdx / 3);
                
                const isShaking = shakeCell && shakeCell[0] === rIdx && shakeCell[1] === cIdx;
                const isError = val !== 0 && val !== solution[rIdx][cIdx];

                const isThickRight = cIdx === 2 || cIdx === 5;
                const isThickBottom = rIdx === 2 || rIdx === 5;
                const isLastCol = cIdx === 8;
                const isLastRow = rIdx === 8;

                let borderRight = '1px solid #cbd5e1';
                if (isThickRight) {
                  borderRight = '3px solid #0f172a';
                } else if (isLastCol) {
                  borderRight = 'none';
                }

                let borderBottom = '1px solid #cbd5e1';
                if (isThickBottom) {
                  borderBottom = '3px solid #0f172a';
                } else if (isLastRow) {
                  borderBottom = 'none';
                }

                return (
                  <div
                    key={`${rIdx}-${cIdx}`}
                    onClick={() => setSelectedCell([rIdx, cIdx])}
                    style={{
                      backgroundColor: '#ffffff',
                      boxSizing: 'border-box',
                      borderRight,
                      borderBottom
                    }}
                    className={`
                      w-8 h-8 sm:w-11 sm:h-11 md:w-14 md:h-14 flex items-center justify-center text-base sm:text-xl font-bold cursor-pointer transition-colors relative
                      ${isSelected ? '!bg-amber-200 ring-2 ring-amber-400 z-10' : ''}
                      {!isSelected && isSameNumber ? '!bg-indigo-100' : ''}
                      {!isSelected && !isSameNumber && (isSameRowCol || isSameSubgrid) ? '!bg-slate-50' : ''}
                      {isShaking ? 'animate-shake !bg-rose-100 text-rose-600' : ''}
                    `}
                  >
                    {val !== 0 ? (
                      <span className={`
                        ${isInitial ? 'text-slate-900 font-extrabold' : isError ? 'text-rose-600 font-bold' : 'text-indigo-600 font-bold'}
                      `}>
                        {val}
                      </span>
                    ) : (
                      <div className="grid grid-cols-3 grid-rows-3 w-full h-full p-0.5 text-[8px] sm:text-[10px] text-slate-400 font-medium leading-none">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => (
                          <div key={n} className="flex items-center justify-center">
                            {notes[rIdx]?.[cIdx]?.includes(n) ? n : ''}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Controls & Numpad */}
        <div className="flex flex-col gap-3 w-full max-w-sm">
          {/* Action Toolbar */}
          <div className="grid grid-cols-4 gap-2 bg-white p-2.5 rounded-2xl shadow-sm border border-slate-100">
            <button
              onClick={() => setIsNotesMode(!isNotesMode)}
              className={`flex flex-col items-center justify-center p-2 rounded-xl text-xs font-semibold transition-all ${
                isNotesMode ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
              title="Toggle Notes (N)"
            >
              <Pencil className="w-4 h-4 mb-0.5" />
              Notes {isNotesMode ? 'On' : 'Off'}
            </button>

            <button
              onClick={handleUndo}
              disabled={history.length === 0}
              className="flex flex-col items-center justify-center p-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-all"
              title="Undo Move"
            >
              <Undo2 className="w-4 h-4 mb-0.5" />
              Undo
            </button>

            <button
              onClick={handleErase}
              className="flex flex-col items-center justify-center p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-all"
              title="Erase Cell"
            >
              <Eraser className="w-4 h-4 mb-0.5" />
              Erase
            </button>

            <button
              onClick={handleHint}
              className="flex flex-col items-center justify-center p-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-semibold transition-all shadow-sm"
              title="Get Hint"
            >
              <Lightbulb className="w-4 h-4 mb-0.5 text-amber-500" />
              Hint
            </button>
          </div>

          {/* Number Pad 1-9 */}
          <div className="grid grid-cols-3 gap-2 bg-white p-2.5 rounded-2xl shadow-sm border border-slate-100">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => {
              const isComplete = numberCounts[num] >= 9;
              return (
                <button
                  key={num}
                  onClick={() => handleNumberInput(num)}
                  disabled={isComplete}
                  className={`
                    h-10 sm:h-12 md:h-14 rounded-xl text-xl font-bold flex items-center justify-center transition-all relative shadow-sm
                    ${isComplete 
                      ? 'bg-slate-100 text-slate-300 cursor-not-allowed shadow-none' 
                      : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 hover:scale-[1.02] active:scale-95'}
                  `}
                >
                  {num}
                  {!isComplete && numberCounts[num] > 0 && (
                    <span className="absolute top-1 right-2 text-[10px] font-semibold text-indigo-400">
                      {9 - numberCounts[num]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* New Game Button */}
          <button
            onClick={() => startNewGame(difficulty)}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-rose-500 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 hover:opacity-95 transition-all"
          >
            <RefreshCw className="w-4 h-4" />
            New Game ({difficulty})
          </button>
        </div>
      </div>

      {/* Footer */}
      <footer className="w-full text-center py-2 text-xs text-slate-400 font-medium mt-3">
        Playful Sudoku Master · Built with React & Tailwind CSS
      </footer>

      {/* Game Over Modal */}
      {isGameOver && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 text-center shadow-2xl border border-slate-100 animate-in fade-in zoom-in duration-200">
            <div className="w-16 h-16 rounded-2xl bg-rose-100 flex items-center justify-center text-rose-600 mx-auto mb-4 shadow-inner">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-bold text-slate-800 mb-1">Game Over</h2>
            <p className="text-sm text-slate-500 mb-6">You made 3 mistakes. Don't worry, practice makes perfect!</p>
            
            <div className="flex gap-3">
              <button
                onClick={() => startNewGame(difficulty)}
                className="flex-1 py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md transition-all"
              >
                Try Again
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory Modal */}
      {isWon && (
        <>
          <Confetti />
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 text-center shadow-2xl border border-slate-100 animate-in fade-in zoom-in duration-200">
              <div className="w-16 h-16 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-600 mx-auto mb-4 shadow-inner">
                <Trophy className="w-8 h-8 animate-bounce" />
              </div>
              <h2 className="text-2xl font-bold text-slate-800 mb-1">Fantastic Victory!</h2>
              <p className="text-sm text-slate-500 mb-6">You successfully solved the {difficulty} puzzle.</p>
              
              <div className="bg-slate-50 rounded-2xl p-4 mb-6 flex justify-around border border-slate-100">
                <div>
                  <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Time</p>
                  <p className="text-xl font-extrabold font-mono text-indigo-600">{formatTime(timer)}</p>
                </div>
                <div className="w-px bg-slate-200"></div>
                <div>
                  <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Mistakes</p>
                  <p className="text-xl font-extrabold text-slate-700">{mistakes}</p>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => startNewGame(difficulty)}
                  className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 text-white font-bold text-sm shadow-md hover:opacity-95 transition-all"
                >
                  Play Again
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
