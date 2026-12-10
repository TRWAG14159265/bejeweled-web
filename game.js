/* Bejeweled Web Edition — Dazzling Jewels, Dynamic BGM & iPhone Touch */

(() => {
  const GRID = 8;
  const GEM_COUNT = 7;
  const BLITZ_DURATION = 60; // seconds
  const URGENT_THRESHOLD = 10; // switch to tense BGM at <= 10s
  const SWAP_DURATION = 155; // ms
  const CLEAR_DURATION = 240; // ms
  const IDLE_HINT_MS = 6500;

  const STORAGE_BEST_CLASSIC = 'bejeweled_best_classic_v1';
  const STORAGE_BEST_BLITZ = 'bejeweled_best_blitz_v1';

  // 7 distinct luxury gems (vivid colors + distinct faceted cuts)
  const GEM_STYLES = [
    { name: 'ruby',     main: '#ff2e55', light: '#ffb3c1', dark: '#880e28', glow: 'rgba(255,46,85,0.6)',    shape: 'octagon',  sides: 8, rot: Math.PI / 8 },
    { name: 'sapphire', main: '#2589ff', light: '#a6d4ff', dark: '#0d3182', glow: 'rgba(37,137,255,0.6)',   shape: 'square',   sides: 4, rot: Math.PI / 4 },
    { name: 'emerald',  main: '#00d47e', light: '#a7f3d0', dark: '#045d3c', glow: 'rgba(0,212,126,0.6)',    shape: 'diamond',  sides: 4, rot: 0 },
    { name: 'topaz',    main: '#ffd000', light: '#fff4a3', dark: '#9a5b00', glow: 'rgba(255,208,0,0.6)',    shape: 'triangle', sides: 3, rot: -Math.PI / 2 },
    { name: 'amethyst', main: '#b84dff', light: '#ecc4ff', dark: '#54128a', glow: 'rgba(184,77,255,0.6)',   shape: 'hexagon',  sides: 6, rot: -Math.PI / 2 },
    { name: 'citrine',  main: '#ff7b1c', light: '#ffd4a8', dark: '#8f2d00', glow: 'rgba(255,123,28,0.6)',   shape: 'pentagon', sides: 5, rot: -Math.PI / 2 },
    { name: 'diamond',  main: '#dff6ff', light: '#ffffff', dark: '#5a7ea3', glow: 'rgba(186,230,253,0.7)',  shape: 'circle',   sides: 8, rot: 0 }
  ];

  // DOM Elements
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const boardFrame = document.getElementById('boardFrame');
  const calloutLayer = document.getElementById('calloutLayer');

  const scoreVal = document.getElementById('scoreVal');
  const midLabel = document.getElementById('midLabel');
  const midVal = document.getElementById('midVal');
  const bestVal = document.getElementById('bestVal');
  const progressFill = document.getElementById('progressFill');
  const progressText = document.getElementById('progressText');
  const statusTip = document.getElementById('statusTip');

  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayDesc = document.getElementById('overlayDesc');
  const resultBox = document.getElementById('resultBox');
  const resScore = document.getElementById('resScore');
  const resCombo = document.getElementById('resCombo');
  const resThirdLabel = document.getElementById('resThirdLabel');
  const resThirdVal = document.getElementById('resThirdVal');

  const btnPlay = document.getElementById('btnPlay');
  const btnMusic = document.getElementById('btnMusic');
  const btnSound = document.getElementById('btnSound');
  const btnRestart = document.getElementById('btnRestart');
  const btnHint = document.getElementById('btnHint');
  const btnShuffle = document.getElementById('btnShuffle');
  const modeClassic = document.getElementById('modeClassic');
  const modeBlitz = document.getElementById('modeBlitz');

  const audio = new window.JewelAudio();

  // Dynamic Canvas Sizing for crisp Retina rendering
  let boardPixelSize = 400;
  let cellSize = 50;

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const cssSize = Math.max(240, Math.floor(Math.min(rect.width, rect.height)));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(cssSize * dpr);
    canvas.height = Math.round(cssSize * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    boardPixelSize = cssSize;
    cellSize = cssSize / GRID;
  }

  // Game State
  let mode = 'classic'; // 'classic' | 'blitz'
  let state = 'idle';   // 'idle' | 'ready' | 'swapping' | 'clearing' | 'falling' | 'gameover'
  let board = [];
  let nextGemId = 1;

  let score = 0;
  let level = 1;
  let levelBaseScore = 0;
  let levelTarget = 1500;
  let blitzTimeLeft = BLITZ_DURATION;
  let urgentBannerShown = false;
  let combo = 0;
  let maxCombo = 1;
  let idleTimer = 0;

  let bestClassic = Number(localStorage.getItem(STORAGE_BEST_CLASSIC) || 0);
  let bestBlitz = Number(localStorage.getItem(STORAGE_BEST_BLITZ) || 0);

  let selected = null;
  let hintPair = null;
  let lastSwappedCells = [];

  // Active swap animation
  let swapAnim = null;

  // Clearing state
  let clearingMap = new Map();
  let pendingSpecials = [];
  let clearTimer = 0;

  // Dazzling Visual Effects
  let particles = [];
  let beams = [];
  let floatingScores = [];
  let glints = []; // periodic shimmering star glints on random gems
  let glintTimer = 0;
  let ambientStars = Array.from({ length: 24 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.8 + Math.random() * 1.6,
    speed: 0.4 + Math.random() * 1.4,
    phase: Math.random() * Math.PI * 2
  }));
  let animClock = 0;
  let comboGlowTimer = 0;

  // Pointer / Touch Drag Tracking
  let dragInfo = null;

  function cellKey(r, c) {
    return `${r},${c}`;
  }

  function inBounds(r, c) {
    return r >= 0 && r < GRID && c >= 0 && c < GRID;
  }

  function syncAudioButtons() {
    btnMusic.classList.toggle('active', audio.musicEnabled);
    btnMusic.classList.toggle('muted', !audio.musicEnabled);
    btnSound.textContent = audio.sfxEnabled ? '🔊' : '🔇';
    btnSound.classList.toggle('active', audio.sfxEnabled);
    btnSound.classList.toggle('muted', !audio.sfxEnabled);
  }

  function syncMusicAndUrgency() {
    if (state === 'idle' || state === 'gameover') {
      audio.setMusicMood('none');
      boardFrame.classList.remove('urgent-glow');
      return;
    }

    const isUrgent = mode === 'blitz' && blitzTimeLeft <= URGENT_THRESHOLD && blitzTimeLeft > 0;
    if (isUrgent) {
      audio.setMusicMood('urgent');
      boardFrame.classList.add('urgent-glow');
      if (!urgentBannerShown) {
        urgentBannerShown = true;
        showCallout('最後 10 秒！加速衝刺！', '#fb7185');
        statusTip.textContent = '🔥 最後倒數！快搶高分！';
      }
    } else {
      audio.setMusicMood('chill');
      boardFrame.classList.remove('urgent-glow');
    }
  }

  function createGem(type, r, c, special = null) {
    return {
      id: nextGemId++,
      type: special === 'hypercube' ? -1 : type,
      special,
      x: c,
      y: r,
      vy: 0,
      scale: 1,
      alpha: 1,
      phase: Math.random() * Math.PI * 2
    };
  }

  function levelPointsNeeded(lvl) {
    return 1500 + (lvl - 1) * 900 + Math.floor((lvl - 1) * (lvl - 1) * 180);
  }

  function buildInitialBoard() {
    for (let attempt = 0; attempt < 30; attempt++) {
      const grid = Array.from({ length: GRID }, () => Array(GRID).fill(null));
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          const forbidden = new Set();
          if (c >= 2 && grid[r][c - 1].type === grid[r][c - 2].type) {
            forbidden.add(grid[r][c - 1].type);
          }
          if (r >= 2 && grid[r - 1][c].type === grid[r - 2][c].type) {
            forbidden.add(grid[r - 1][c].type);
          }
          const choices = [];
          for (let t = 0; t < GEM_COUNT; t++) {
            if (!forbidden.has(t)) choices.push(t);
          }
          const picked = choices[Math.floor(Math.random() * choices.length)];
          grid[r][c] = createGem(picked, r, c);
        }
      }
      board = grid;
      if (findValidMove()) return;
    }
  }

  function findMatchClusters() {
    const hRuns = [];
    const vRuns = [];

    for (let r = 0; r < GRID; r++) {
      let c = 0;
      while (c < GRID) {
        const g = board[r][c];
        if (!g || g.type < 0) { c++; continue; }
        let end = c + 1;
        while (end < GRID && board[r][end] && board[r][end].type === g.type) end++;
        const len = end - c;
        if (len >= 3) {
          const cells = [];
          for (let k = c; k < end; k++) cells.push({ r, c: k });
          hRuns.push({ type: g.type, dir: 'h', len, cells });
        }
        c = end;
      }
    }

    for (let c = 0; c < GRID; c++) {
      let r = 0;
      while (r < GRID) {
        const g = board[r][c];
        if (!g || g.type < 0) { r++; continue; }
        let end = r + 1;
        while (end < GRID && board[end][c] && board[end][c].type === g.type) end++;
        const len = end - r;
        if (len >= 3) {
          const cells = [];
          for (let k = r; k < end; k++) cells.push({ r: k, c });
          vRuns.push({ type: g.type, dir: 'v', len, cells });
        }
        r = end;
      }
    }

    const allRuns = [...hRuns, ...vRuns];
    if (allRuns.length === 0) return [];

    const visited = new Array(allRuns.length).fill(false);
    const clusters = [];

    for (let i = 0; i < allRuns.length; i++) {
      if (visited[i]) continue;
      visited[i] = true;
      const queue = [allRuns[i]];
      const groupRuns = [allRuns[i]];
      const cellMap = new Map();
      const intersectCells = [];

      const addRunCells = (run) => {
        for (const cell of run.cells) {
          const key = cellKey(cell.r, cell.c);
          if (cellMap.has(key)) intersectCells.push(cell);
          else cellMap.set(key, cell);
        }
      };

      addRunCells(allRuns[i]);

      while (queue.length > 0) {
        const cur = queue.shift();
        for (let j = 0; j < allRuns.length; j++) {
          if (visited[j] || allRuns[j].type !== cur.type) continue;
          if (allRuns[j].cells.some((cell) => cellMap.has(cellKey(cell.r, cell.c)))) {
            visited[j] = true;
            queue.push(allRuns[j]);
            groupRuns.push(allRuns[j]);
            addRunCells(allRuns[j]);
          }
        }
      }

      const maxLen = Math.max(...groupRuns.map((run) => run.len));
      const hasH = groupRuns.some((run) => run.dir === 'h');
      const hasV = groupRuns.some((run) => run.dir === 'v');

      let special = null;
      if (maxLen >= 5) special = 'hypercube';
      else if (hasH && hasV) special = 'star';
      else if (maxLen === 4) special = 'flame';

      clusters.push({
        type: allRuns[i].type,
        cells: Array.from(cellMap.values()),
        intersectCells,
        special
      });
    }

    return clusters;
  }

  function hasAnyMatchQuick() {
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        const g = board[r][c];
        if (!g || g.type < 0) continue;
        if (c <= GRID - 3 && board[r][c + 1]?.type === g.type && board[r][c + 2]?.type === g.type) return true;
        if (r <= GRID - 3 && board[r + 1][c]?.type === g.type && board[r + 2][c]?.type === g.type) return true;
      }
    }
    return false;
  }

  function findValidMove() {
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        const g = board[r][c];
        if (!g) continue;

        const neighbors = [[r, c + 1], [r + 1, c]];
        for (const [nr, nc] of neighbors) {
          if (!inBounds(nr, nc) || !board[nr][nc]) continue;
          const other = board[nr][nc];
          if (g.special === 'hypercube' || other.special === 'hypercube') {
            return [{ r, c }, { r: nr, c: nc }];
          }
          if (g.type === other.type) continue;

          board[r][c] = other;
          board[nr][nc] = g;
          const ok = hasAnyMatchQuick();
          board[r][c] = g;
          board[nr][nc] = other;

          if (ok) return [{ r, c }, { r: nr, c: nc }];
        }
      }
    }
    return null;
  }

  function initiateSwap(r1, c1, r2, c2) {
    if (state !== 'ready') return;
    if (!inBounds(r1, c1) || !inBounds(r2, c2)) return;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;
    if (!board[r1][c1] || !board[r2][c2]) return;

    selected = null;
    hintPair = null;
    idleTimer = 0;
    combo = 0;

    state = 'swapping';
    audio.swap();
    swapAnim = {
      r1, c1, r2, c2,
      g1: board[r1][c1],
      g2: board[r2][c2],
      elapsed: 0,
      reverting: false
    };
  }

  function completeSwap() {
    const { r1, c1, r2, c2, g1, g2, reverting } = swapAnim;

    if (reverting) {
      g1.x = c1; g1.y = r1;
      g2.x = c2; g2.y = r2;
      swapAnim = null;
      state = 'ready';
      return;
    }

    board[r1][c1] = g2;
    board[r2][c2] = g1;
    g2.x = c1; g2.y = r1;
    g1.x = c2; g1.y = r2;
    lastSwappedCells = [{ r: r1, c: c1 }, { r: r2, c: c2 }];

    const isH1 = g1.special === 'hypercube';
    const isH2 = g2.special === 'hypercube';
    if (isH1 || isH2) {
      swapAnim = null;
      triggerHypercubeSwap(r1, c1, r2, c2);
      return;
    }

    const clusters = findMatchClusters();
    if (clusters.length === 0) {
      board[r1][c1] = g1;
      board[r2][c2] = g2;
      swapAnim.reverting = true;
      swapAnim.elapsed = 0;
      audio.invalid();
      return;
    }

    swapAnim = null;
    beginClearingFromClusters(clusters);
  }

  function triggerHypercubeSwap(r1, c1, r2, c2) {
    combo = 1;
    const g1 = board[r1][c1];
    const g2 = board[r2][c2];
    const destroyQueue = [];
    const destroySet = new Map();

    const addCell = (r, c) => {
      if (!inBounds(r, c) || !board[r][c]) return;
      const k = cellKey(r, c);
      if (!destroySet.has(k)) {
        const entry = { r, c, gem: board[r][c] };
        destroySet.set(k, entry);
        destroyQueue.push(entry);
      }
    };

    const bothHyper = g1.special === 'hypercube' && g2.special === 'hypercube';
    const origin = g1.special === 'hypercube' ? { r: r1, c: c1 } : { r: r2, c: c2 };
    const target = g1.special === 'hypercube' ? g2 : g1;

    addCell(r1, c1);
    addCell(r2, c2);

    if (bothHyper) {
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) addCell(r, c);
      }
      showCallout('SUPERNOVA!!', '#f472b6');
      beams.push({ type: 'ring', x: origin.c + 0.5, y: origin.r + 0.5, maxR: 9.5, color: '#f472b6', life: 1 });
      beams.push({ type: 'ring', x: origin.c + 0.5, y: origin.r + 0.5, maxR: 6.5, color: '#fde047', life: 1 });
    } else {
      const targetType = target.type;
      const color = GEM_STYLES[targetType]?.main || '#38bdf8';
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          if (board[r][c] && board[r][c].type === targetType) {
            addCell(r, c);
            beams.push({
              type: 'lightning',
              x1: origin.c + 0.5,
              y1: origin.r + 0.5,
              x2: c + 0.5,
              y2: r + 0.5,
              color,
              life: 1
            });
          }
        }
      }
      beams.push({ type: 'ring', x: origin.c + 0.5, y: origin.r + 0.5, maxR: 3.5, color: '#67e8f9', life: 1 });
      showCallout('HYPERCUBE!', '#67e8f9');
    }

    audio.hypercube();
    triggerBoardShake();
    triggerComboGlow();
    const initialTriggered = bothHyper
      ? new Set([cellKey(r1, c1), cellKey(r2, c2)])
      : new Set([cellKey(origin.r, origin.c)]);
    expandSpecialDetonations(destroySet, destroyQueue, initialTriggered);
    finalizeClearSetup(destroySet, [], origin.c + 0.5, origin.r + 0.5);
  }

  function beginClearingFromClusters(clusters) {
    combo++;
    if (combo > maxCombo) maxCombo = combo;

    const destroySet = new Map();
    const destroyQueue = [];
    const specialsToSpawn = [];
    const spawnKeys = new Set();

    const addCell = (r, c) => {
      if (!inBounds(r, c) || !board[r][c]) return;
      const k = cellKey(r, c);
      if (!destroySet.has(k)) {
        const entry = { r, c, gem: board[r][c] };
        destroySet.set(k, entry);
        destroyQueue.push(entry);
      }
    };

    let sumX = 0;
    let sumY = 0;
    let totalCells = 0;

    for (const cluster of clusters) {
      for (const cell of cluster.cells) {
        addCell(cell.r, cell.c);
        sumX += cell.c + 0.5;
        sumY += cell.r + 0.5;
        totalCells++;
      }

      if (cluster.special) {
        let spawnCell = cluster.cells.find((cell) =>
          lastSwappedCells.some((s) => s.r === cell.r && s.c === cell.c)
        );
        if (!spawnCell && cluster.intersectCells.length > 0) {
          spawnCell = cluster.intersectCells[0];
        }
        if (!spawnCell) {
          spawnCell = cluster.cells[Math.floor(cluster.cells.length / 2)];
        }
        const sk = cellKey(spawnCell.r, spawnCell.c);
        if (!spawnKeys.has(sk)) {
          spawnKeys.add(sk);
          specialsToSpawn.push({
            r: spawnCell.r,
            c: spawnCell.c,
            type: cluster.special === 'hypercube' ? -1 : cluster.type,
            special: cluster.special
          });
          // Celebratory sparkle ring where special gem forms
          beams.push({
            type: 'ring',
            x: spawnCell.c + 0.5,
            y: spawnCell.r + 0.5,
            maxR: 1.5,
            color: cluster.special === 'hypercube' ? '#67e8f9' : '#fde047',
            life: 1
          });
        }
      }
    }

    lastSwappedCells = [];

    const triggeredSpecials = expandSpecialDetonations(destroySet, destroyQueue, new Set());

    if (specialsToSpawn.length > 0) audio.specialCreate();
    if (!triggeredSpecials) audio.match(combo);

    const count = destroySet.size;
    if (combo >= 4) {
      showCallout(`INCREDIBLE! x${combo}`, '#f472b6');
      triggerComboGlow();
    } else if (combo === 3) {
      showCallout(`EXCELLENT! x${combo}`, '#fbbf24');
      triggerComboGlow();
    } else if (combo === 2) {
      showCallout(`GREAT! x${combo}`, '#67e8f9');
      triggerComboGlow();
    } else if (count >= 6) {
      showCallout('AWESOME!', '#c084fc');
      triggerComboGlow();
    }

    const cx = totalCells > 0 ? sumX / totalCells : 4;
    const cy = totalCells > 0 ? sumY / totalCells : 4;
    finalizeClearSetup(destroySet, specialsToSpawn, cx, cy);
  }

  function expandSpecialDetonations(destroySet, destroyQueue, alreadyTriggered) {
    let anySpecialTriggered = false;

    const addCell = (r, c) => {
      if (!inBounds(r, c) || !board[r][c]) return;
      const k = cellKey(r, c);
      if (!destroySet.has(k)) {
        const entry = { r, c, gem: board[r][c] };
        destroySet.set(k, entry);
        destroyQueue.push(entry);
      }
    };

    let idx = 0;
    while (idx < destroyQueue.length) {
      const { r, c, gem } = destroyQueue[idx++];
      const k = cellKey(r, c);
      if (!gem.special || alreadyTriggered.has(k)) continue;
      alreadyTriggered.add(k);
      anySpecialTriggered = true;

      if (gem.special === 'flame') {
        audio.flameBlast();
        triggerBoardShake();
        triggerComboGlow();
        beams.push({ type: 'ring', x: c + 0.5, y: r + 0.5, maxR: 2.5, color: '#fb923c', life: 1 });
        beams.push({ type: 'ring', x: c + 0.5, y: r + 0.5, maxR: 1.8, color: '#fef08a', life: 1 });
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) addCell(r + dr, c + dc);
        }
      } else if (gem.special === 'star') {
        audio.starLaser();
        triggerBoardShake();
        triggerComboGlow();
        beams.push({ type: 'laser', r, c, color: '#fde047', life: 1 });
        for (let k2 = 0; k2 < GRID; k2++) {
          addCell(r, k2);
          addCell(k2, c);
        }
      } else if (gem.special === 'hypercube') {
        audio.hypercube();
        triggerBoardShake();
        triggerComboGlow();
        const presentTypes = [];
        for (let rr = 0; rr < GRID; rr++) {
          for (let cc = 0; cc < GRID; cc++) {
            if (board[rr][cc] && board[rr][cc].type >= 0) presentTypes.push(board[rr][cc].type);
          }
        }
        if (presentTypes.length > 0) {
          const picked = presentTypes[Math.floor(Math.random() * presentTypes.length)];
          const color = GEM_STYLES[picked]?.main || '#38bdf8';
          for (let rr = 0; rr < GRID; rr++) {
            for (let cc = 0; cc < GRID; cc++) {
              if (board[rr][cc] && board[rr][cc].type === picked) {
                addCell(rr, cc);
                beams.push({
                  type: 'lightning',
                  x1: c + 0.5,
                  y1: r + 0.5,
                  x2: cc + 0.5,
                  y2: rr + 0.5,
                  color,
                  life: 1
                });
              }
            }
          }
        }
      }
    }

    return anySpecialTriggered;
  }

  function finalizeClearSetup(destroySet, specialsToSpawn, centerX = 4, centerY = 4) {
    clearingMap = destroySet;
    pendingSpecials = specialsToSpawn;
    clearTimer = 0;
    state = 'clearing';

    const gemCount = destroySet.size;
    const base = gemCount * 50 + Math.max(0, gemCount - 3) * 35;
    const gained = Math.round(base * combo * (mode === 'classic' ? 1 + (level - 1) * 0.15 : 1));
    score += gained;
    updateHUD();

    // Floating score right on the board
    floatingScores.push({
      x: Math.max(1.1, Math.min(GRID - 1.1, centerX)),
      y: Math.max(1.0, Math.min(GRID - 0.8, centerY)),
      text: `+${gained}`,
      color: combo >= 3 ? '#fde047' : combo === 2 ? '#67e8f9' : '#ffffff',
      scale: combo >= 2 ? 1.15 : 1,
      life: 1
    });

    // Dazzling star & shard particles at every cleared gem
    for (const { r, c, gem } of destroySet.values()) {
      const col = gem.type >= 0 ? GEM_STYLES[gem.type].main : '#67e8f9';
      const light = gem.type >= 0 ? GEM_STYLES[gem.type].light : '#ffffff';
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI * 2 * i) / 8 + Math.random() * 0.5;
        const speed = 1.6 + Math.random() * 3.8;
        particles.push({
          x: c + 0.5,
          y: r + 0.5,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed - 0.9,
          size: 3 + Math.random() * 4.5,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 9,
          kind: i % 2 === 0 ? 'star' : 'shard',
          color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? light : col,
          life: 1
        });
      }
    }
  }

  function finishClearingAndDrop() {
    for (const { r, c } of clearingMap.values()) {
      board[r][c] = null;
    }

    for (const sp of pendingSpecials) {
      board[sp.r][sp.c] = createGem(sp.type, sp.r, sp.c, sp.special);
      board[sp.r][sp.c].scale = 0.2;
    }

    clearingMap.clear();
    pendingSpecials = [];

    for (let c = 0; c < GRID; c++) {
      let writeRow = GRID - 1;
      for (let r = GRID - 1; r >= 0; r--) {
        if (board[r][c] !== null) {
          if (writeRow !== r) {
            board[writeRow][c] = board[r][c];
            board[r][c] = null;
          }
          writeRow--;
        }
      }
      let spawnOffset = 1;
      for (let r = writeRow; r >= 0; r--) {
        const type = Math.floor(Math.random() * GEM_COUNT);
        const gem = createGem(type, r, c);
        gem.y = -spawnOffset * 1.05;
        gem.vy = 0;
        board[r][c] = gem;
        spawnOffset++;
      }
    }

    state = 'falling';
  }

  function shuffleBoard(isAuto = false) {
    if (state !== 'ready') return;
    selected = null;
    hintPair = null;
    idleTimer = 0;

    const pool = [];
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        if (board[r][c]) pool.push({ type: board[r][c].type, special: board[r][c].special });
      }
    }

    let success = false;
    for (let tries = 0; tries < 40; tries++) {
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      let idx = 0;
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          const item = pool[idx++];
          const g = createGem(item.type, r, c, item.special);
          g.scale = 0.25;
          board[r][c] = g;
        }
      }
      if (!hasAnyMatchQuick() && findValidMove()) {
        success = true;
        break;
      }
    }

    if (!success) buildInitialBoard();

    audio.shuffle();
    showCallout(isAuto ? '自動洗牌！' : '重新洗牌！', '#67e8f9');
  }

  function triggerBoardShake() {
    boardFrame.classList.remove('shake');
    void boardFrame.offsetWidth;
    boardFrame.classList.add('shake');
    setTimeout(() => boardFrame.classList.remove('shake'), 110);
  }

  function triggerComboGlow() {
    comboGlowTimer = 650;
    boardFrame.classList.add('combo-glow');
  }

  function showCallout(text, color = '#67e8f9') {
    const el = document.createElement('div');
    el.className = 'callout';
    el.textContent = text;
    el.style.color = color;
    calloutLayer.appendChild(el);
    setTimeout(() => el.remove(), 960);
  }

  function updateHUD() {
    scoreVal.textContent = score.toLocaleString();

    if (mode === 'classic') {
      if (score > bestClassic) {
        bestClassic = score;
        try { localStorage.setItem(STORAGE_BEST_CLASSIC, String(bestClassic)); } catch (_) {}
      }
      midLabel.textContent = 'LEVEL';
      midVal.textContent = level;
      midVal.classList.remove('danger');
      bestVal.textContent = bestClassic.toLocaleString();

      const progress = Math.max(0, Math.min(1, (score - levelBaseScore) / (levelTarget - levelBaseScore)));
      progressFill.style.width = `${(progress * 100).toFixed(1)}%`;
      progressFill.classList.remove('blitz-low');
      progressText.textContent = `${score.toLocaleString()} / ${levelTarget.toLocaleString()}`;
    } else {
      if (score > bestBlitz) {
        bestBlitz = score;
        try { localStorage.setItem(STORAGE_BEST_BLITZ, String(bestBlitz)); } catch (_) {}
      }
      midLabel.textContent = 'TIME';
      const secs = Math.max(0, Math.ceil(blitzTimeLeft));
      midVal.textContent = `${secs}s`;
      midVal.classList.toggle('danger', secs <= URGENT_THRESHOLD && state !== 'idle' && state !== 'gameover');
      bestVal.textContent = bestBlitz.toLocaleString();

      const pct = Math.max(0, Math.min(1, blitzTimeLeft / BLITZ_DURATION));
      progressFill.style.width = `${(pct * 100).toFixed(1)}%`;
      progressFill.classList.toggle('blitz-low', blitzTimeLeft <= URGENT_THRESHOLD);
      progressText.textContent = `${Math.max(0, blitzTimeLeft).toFixed(1)} 秒`;
    }
  }

  function startGame() {
    audio.unlock();
    score = 0;
    level = 1;
    levelBaseScore = 0;
    levelTarget = levelPointsNeeded(1);
    blitzTimeLeft = BLITZ_DURATION;
    urgentBannerShown = false;
    combo = 0;
    maxCombo = 1;
    idleTimer = 0;
    selected = null;
    hintPair = null;
    swapAnim = null;
    clearingMap.clear();
    pendingSpecials = [];
    particles = [];
    beams = [];
    floatingScores = [];

    buildInitialBoard();
    state = 'ready';
    overlay.classList.remove('visible');
    statusTip.textContent = mode === 'classic' ? '滑動寶石交換位置' : '60 秒極速高分挑戰！';
    updateHUD();
    syncMusicAndUrgency();
  }

  function endGame(reasonTitle, reasonDesc) {
    state = 'gameover';
    selected = null;
    hintPair = null;
    syncMusicAndUrgency();
    audio.gameOver();
    updateHUD();

    overlayTitle.textContent = reasonTitle;
    overlayDesc.textContent = reasonDesc;
    resScore.textContent = score.toLocaleString();
    resCombo.textContent = `x${maxCombo}`;
    if (mode === 'classic') {
      resThirdLabel.textContent = '達成關卡';
      resThirdVal.textContent = `LV.${level}`;
    } else {
      resThirdLabel.textContent = '歷史最高';
      resThirdVal.textContent = bestBlitz.toLocaleString();
    }
    resultBox.classList.remove('hidden');
    btnPlay.textContent = '再玩一局';
    overlay.classList.add('visible');
  }

  function setMode(newMode) {
    if (mode === newMode && state !== 'idle') return;
    mode = newMode;
    modeClassic.classList.toggle('active', mode === 'classic');
    modeBlitz.classList.toggle('active', mode === 'blitz');
    startGame();
  }

  // Update Loop
  function update(dt) {
    animClock += dt / 1000;

    if (comboGlowTimer > 0) {
      comboGlowTimer -= dt;
      if (comboGlowTimer <= 0) boardFrame.classList.remove('combo-glow');
    }

    // Periodic random diamond glint across board
    glintTimer += dt;
    if (glintTimer >= 550) {
      glintTimer = 0;
      const rr = Math.floor(Math.random() * GRID);
      const cc = Math.floor(Math.random() * GRID);
      if (board[rr]?.[cc]) {
        glints.push({ r: rr, c: cc, life: 1 });
      }
    }
    for (let i = glints.length - 1; i >= 0; i--) {
      glints[i].life -= dt / 680;
      if (glints[i].life <= 0) glints.splice(i, 1);
    }

    // Pop-in scale recovery
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        const g = board[r]?.[c];
        if (g && g.scale < 1 && state !== 'clearing') {
          g.scale = Math.min(1, g.scale + dt / 165);
        }
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * (dt / 1000);
      p.y += p.vy * (dt / 1000);
      p.vy += 8.2 * (dt / 1000);
      p.rot += p.vrot * (dt / 1000);
      p.life -= dt / 540;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update beams
    for (let i = beams.length - 1; i >= 0; i--) {
      beams[i].life -= dt / 360;
      if (beams[i].life <= 0) beams.splice(i, 1);
    }

    // Update floating score popups
    for (let i = floatingScores.length - 1; i >= 0; i--) {
      const f = floatingScores[i];
      f.y -= 1.15 * (dt / 1000);
      f.life -= dt / 820;
      if (f.life <= 0) floatingScores.splice(i, 1);
    }

    // Blitz countdown & automatic 10-second urgent BGM trigger
    if (mode === 'blitz' && state !== 'idle' && state !== 'gameover') {
      blitzTimeLeft -= dt / 1000;
      if (blitzTimeLeft <= 0) {
        blitzTimeLeft = 0;
        updateHUD();
        if (state === 'ready') {
          endGame('TIME UP!', '60 秒時間到！來看看你的極速戰績。');
          return;
        }
      } else {
        updateHUD();
        syncMusicAndUrgency();
      }
    }

    if (state === 'ready') {
      if (mode === 'blitz' && blitzTimeLeft <= 0) {
        endGame('TIME UP!', '60 秒時間到！來看看你的極速戰績。');
        return;
      }

      idleTimer += dt;
      if (idleTimer >= IDLE_HINT_MS && !hintPair) {
        hintPair = findValidMove();
      }
    } else if (state === 'swapping' && swapAnim) {
      swapAnim.elapsed += dt;
      const t = Math.min(1, swapAnim.elapsed / SWAP_DURATION);
      const ease = 1 - Math.pow(1 - t, 3);
      const { r1, c1, r2, c2, g1, g2, reverting } = swapAnim;

      if (!reverting) {
        g1.x = c1 + (c2 - c1) * ease;
        g1.y = r1 + (r2 - r1) * ease;
        g2.x = c2 + (c1 - c2) * ease;
        g2.y = r2 + (r1 - r2) * ease;
      } else {
        g1.x = c2 + (c1 - c2) * ease;
        g1.y = r2 + (r1 - r2) * ease;
        g2.x = c1 + (c2 - c1) * ease;
        g2.y = r1 + (r2 - r1) * ease;
      }

      if (t >= 1) completeSwap();
    } else if (state === 'clearing') {
      clearTimer += dt;
      const p = Math.min(1, clearTimer / CLEAR_DURATION);
      for (const { gem } of clearingMap.values()) {
        gem.scale = Math.max(0, 1 + Math.sin(p * Math.PI) * 0.22 - p * 1.15);
        gem.alpha = Math.max(0, 1 - p);
      }
      if (p >= 1) finishClearingAndDrop();
    } else if (state === 'falling') {
      let allSettled = true;
      const dtSec = dt / 1000;
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          const g = board[r][c];
          if (!g) continue;
          if (g.y < r) {
            g.vy += 38 * dtSec;
            g.y += g.vy * dtSec;
            if (g.y >= r) {
              g.y = r;
              g.vy = 0;
            } else {
              allSettled = false;
            }
          }
          g.x = c;
        }
      }

      if (allSettled) {
        const clusters = findMatchClusters();
        if (clusters.length > 0) {
          beginClearingFromClusters(clusters);
        } else {
          if (mode === 'classic' && score >= levelTarget) {
            level++;
            levelBaseScore = levelTarget;
            levelTarget = levelBaseScore + levelPointsNeeded(level);
            audio.levelUp();
            triggerComboGlow();
            showCallout(`LEVEL ${level}!`, '#fbbf24');
            beams.push({ type: 'ring', x: 4, y: 4, maxR: 6.5, color: '#fbbf24', life: 1 });
            updateHUD();
          }

          if (mode === 'blitz' && blitzTimeLeft <= 0) {
            endGame('TIME UP!', '60 秒時間到！來看看你的極速戰績。');
            return;
          }

          state = 'ready';
          idleTimer = 0;
          if (!findValidMove()) {
            if (mode === 'blitz') {
              shuffleBoard(true);
            } else {
              endGame('無可移動步數', '盤面已無法再消除，恭喜完成這場寶石挑戰！');
            }
          }
        }
      }
    }
  }

  /* ==================== Dazzling Faceted Jewel Renderer ==================== */

  function getPolygonVertices(style, cx, cy, r) {
    if (style.shape === 'diamond') {
      return [
        [cx, cy - r * 1.09],
        [cx + r * 0.96, cy],
        [cx, cy + r * 1.09],
        [cx - r * 0.96, cy]
      ];
    }
    const sides = style.sides;
    const scale = style.shape === 'triangle'
      ? 1.14
      : style.shape === 'square'
        ? 1.08
        : style.shape === 'circle'
          ? 0.93
          : 1.02;
    const yOff = style.shape === 'triangle' ? r * 0.14 : style.shape === 'pentagon' ? r * 0.06 : 0;
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const a = style.rot + (i * Math.PI * 2) / sides;
      pts.push([cx + Math.cos(a) * r * scale, cy + yOff + Math.sin(a) * r * scale]);
    }
    return pts;
  }

  function traceVertices(pts) {
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
  }

  function drawFourPointStar(cx, cy, outerR, innerR, color, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 4;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawHypercube(cx, cy, r) {
    const pulse = 1 + Math.sin(animClock * 6.5) * 0.08;
    const rad = r * pulse;
    const hue = (animClock * 170) % 360;

    // Vibrant iridescent aura
    const grad = ctx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad * 1.32);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.32, `hsl(${hue}, 100%, 68%)`);
    grad.addColorStop(0.68, `hsl(${(hue + 115) % 360}, 95%, 56%)`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 1.32, 0, Math.PI * 2);
    ctx.fill();

    // Orbiting energy ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-animClock * 2.2);
    ctx.strokeStyle = `hsla(${(hue + 180) % 360}, 100%, 78%, 0.9)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, rad * 0.95, rad * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Rotating crystalline cube core
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(animClock * 1.6);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.fillStyle = `hsla(${hue}, 95%, 64%, 0.85)`;
    const s = rad * 0.65;
    ctx.fillRect(-s, -s, s * 2, s * 2);
    ctx.strokeRect(-s, -s, s * 2, s * 2);

    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    const s2 = rad * 0.36;
    ctx.fillRect(-s2, -s2, s2 * 2, s2 * 2);
    ctx.restore();
  }

  function drawGem(gem, isSelected) {
    const cx = (gem.x + 0.5) * cellSize;
    const cy = (gem.y + 0.5) * cellSize;
    const baseRadius = cellSize * 0.4;
    const bounce = isSelected ? 1 + Math.sin(animClock * 10) * 0.07 : 1;
    const r = baseRadius * gem.scale * bounce;
    if (r <= 1) return;

    ctx.save();
    ctx.globalAlpha = gem.alpha;

    if (gem.special === 'hypercube') {
      drawHypercube(cx, cy, r);
      ctx.restore();
      return;
    }

    const style = GEM_STYLES[gem.type];

    // Luminous colored backdrop glow under every gem
    const underGlow = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.18);
    underGlow.addColorStop(0, style.glow);
    underGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = underGlow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Special Aura
    if (gem.special === 'flame') {
      const aura = 1.24 + Math.sin(animClock * 10 + gem.phase) * 0.16;
      const fg = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * aura * 1.2);
      fg.addColorStop(0, 'rgba(255, 250, 205, 0.98)');
      fg.addColorStop(0.5, 'rgba(255, 120, 20, 0.82)');
      fg.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(cx, cy, r * aura * 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (gem.special === 'star') {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(animClock * 2.4);
      drawFourPointStar(0, 0, r * 1.48, r * 0.24, 'rgba(254, 249, 195, 0.92)');
      ctx.rotate(Math.PI / 4);
      drawFourPointStar(0, 0, r * 1.05, r * 0.18, 'rgba(103, 232, 249, 0.72)');
      ctx.restore();
    }

    // Outer & inner polygon facets
    const outerPts = getPolygonVertices(style, cx, cy, r);
    const innerPts = getPolygonVertices(style, cx, cy - r * 0.03, r * 0.56);

    // Base rich gradient fill
    const bodyGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    bodyGrad.addColorStop(0, style.light);
    bodyGrad.addColorStop(0.42, style.main);
    bodyGrad.addColorStop(1, style.dark);

    if (style.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.96, 0, Math.PI * 2);
      ctx.fillStyle = bodyGrad;
      ctx.fill();
    } else {
      traceVertices(outerPts);
      ctx.fillStyle = bodyGrad;
      ctx.fill();
    }

    // Crown radial facets (alternating light/shadow bevel triangles around rim)
    const n = outerPts.length;
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      ctx.beginPath();
      ctx.moveTo(outerPts[i][0], outerPts[i][1]);
      ctx.lineTo(outerPts[next][0], outerPts[next][1]);
      ctx.lineTo(innerPts[next][0], innerPts[next][1]);
      ctx.lineTo(innerPts[i][0], innerPts[i][1]);
      ctx.closePath();

      // Top-left facets catch bright light; bottom-right cast deep shadow
      const mx = (outerPts[i][0] + outerPts[next][0]) * 0.5 - cx;
      const my = (outerPts[i][1] + outerPts[next][1]) * 0.5 - cy;
      const lightDot = (-mx - my * 1.2) / (r * 1.5);
      if (lightDot > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.08 + lightDot * 0.36).toFixed(2)})`;
      } else {
        ctx.fillStyle = `rgba(0, 0, 20, ${(0.06 + Math.abs(lightDot) * 0.34).toFixed(2)})`;
      }
      ctx.fill();
    }

    // Inner gleaming table facet
    traceVertices(innerPts);
    const tableGrad = ctx.createLinearGradient(cx - r * 0.4, cy - r * 0.5, cx + r * 0.4, cy + r * 0.5);
    tableGrad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    tableGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.14)');
    tableGrad.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
    ctx.fillStyle = tableGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Outer crisp crystalline edge
    if (style.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.96, 0, Math.PI * 2);
    } else {
      traceVertices(outerPts);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Specular diamond glint
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.25, cy - r * 0.3, r * 0.18, r * 0.09, -0.55, 0, Math.PI * 2);
    ctx.fill();

    // Extra visual ring / core on Flame & Star gems
    if (gem.special === 'flame') {
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.95)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
    } else if (gem.special === 'star') {
      drawFourPointStar(cx, cy, r * 0.42, r * 0.12, '#ffffff', 0.95);
    }

    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, boardPixelSize, boardPixelSize);

    // Rich deep-space jeweled checkerboard
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(26, 29, 68, 0.92)' : 'rgba(13, 16, 40, 0.95)';
        ctx.fillRect(c * cellSize, r * cellSize, cellSize, cellSize);
      }
    }

    // Subtle twinkling background stardust
    for (const s of ambientStars) {
      const tw = 0.12 + Math.abs(Math.sin(animClock * s.speed + s.phase)) * 0.32;
      ctx.fillStyle = `rgba(186, 230, 253, ${tw.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x * boardPixelSize, s.y * boardPixelSize, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hint glow ring
    if (hintPair && state === 'ready') {
      const pulse = 0.45 + Math.sin(animClock * 7.5) * 0.4;
      ctx.save();
      ctx.strokeStyle = `rgba(251, 191, 36, ${pulse})`;
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 3.2;
      for (const cell of hintPair) {
        ctx.strokeRect(cell.c * cellSize + 3, cell.r * cellSize + 3, cellSize - 6, cellSize - 6);
      }
      ctx.restore();
    }

    // Selected glowing cell
    if (selected && state === 'ready') {
      const x = selected.c * cellSize;
      const y = selected.r * cellSize;
      ctx.save();
      ctx.fillStyle = 'rgba(103, 232, 249, 0.22)';
      ctx.fillRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
      ctx.strokeStyle = '#67e8f9';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2.8;
      ctx.strokeRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
      ctx.restore();
    }

    // Draw all gems
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        const g = board[r]?.[c];
        if (!g) continue;
        const isSel = selected && selected.r === r && selected.c === c;
        drawGem(g, isSel);
      }
    }

    // Random shimmering diamond glints over gems
    for (const gl of glints) {
      const g = board[gl.r]?.[gl.c];
      if (!g) continue;
      const intensity = Math.sin(gl.life * Math.PI);
      const gx = (g.x + 0.34) * cellSize;
      const gy = (g.y + 0.32) * cellSize;
      drawFourPointStar(gx, gy, cellSize * 0.26 * intensity, cellSize * 0.04 * intensity, '#ffffff', intensity * 0.95);
    }

    // Draw Beams (Laser / Lightning / Shockwave Rings)
    for (const b of beams) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.life);
      if (b.type === 'ring') {
        const rad = (1 - b.life * 0.72) * b.maxR * cellSize;
        ctx.strokeStyle = b.color;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 5.5 * b.life;
        ctx.beginPath();
        ctx.arc(b.x * cellSize, b.y * cellSize, rad, 0, Math.PI * 2);
        ctx.stroke();
      } else if (b.type === 'laser') {
        const y = (b.r + 0.5) * cellSize;
        const x = (b.c + 0.5) * cellSize;
        const thickness = cellSize * 0.5 * b.life;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 18;
        ctx.fillStyle = b.color;
        ctx.fillRect(0, y - thickness / 2, boardPixelSize, thickness);
        ctx.fillRect(x - thickness / 2, 0, thickness, boardPixelSize);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, y - thickness * 0.22, boardPixelSize, thickness * 0.44);
        ctx.fillRect(x - thickness * 0.22, 0, thickness * 0.44, boardPixelSize);
      } else if (b.type === 'lightning') {
        ctx.strokeStyle = b.color;
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 4.2 * b.life;
        ctx.beginPath();
        const x1 = b.x1 * cellSize;
        const y1 = b.y1 * cellSize;
        const x2 = b.x2 * cellSize;
        const y2 = b.y2 * cellSize;
        const mx = (x1 + x2) / 2 + (Math.random() - 0.5) * 20;
        const my = (y1 + y2) / 2 + (Math.random() - 0.5) * 20;
        ctx.moveTo(x1, y1);
        ctx.lineTo(mx, my);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw Twinkling Star & Diamond Shard Particles
    for (const p of particles) {
      const px = p.x * cellSize;
      const py = p.y * cellSize;
      const sz = p.size * p.life;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(p.rot);
      if (p.kind === 'star') {
        drawFourPointStar(0, 0, sz * 1.4, sz * 0.35, p.color, Math.max(0, p.life));
      } else {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.65, 0);
        ctx.lineTo(0, sz);
        ctx.lineTo(-sz * 0.65, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating +SCORE popups
    for (const f of floatingScores) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.font = `900 ${Math.round(cellSize * 0.42 * f.scale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x * cellSize, f.y * cellSize);
      ctx.restore();
    }

    // Fiery urgent edge vignette in Blitz last 10 seconds
    if (mode === 'blitz' && blitzTimeLeft <= URGENT_THRESHOLD && state !== 'idle' && state !== 'gameover') {
      const pulse = 0.18 + Math.abs(Math.sin(animClock * 7.5)) * 0.2;
      const vig = ctx.createRadialGradient(
        boardPixelSize / 2, boardPixelSize / 2, boardPixelSize * 0.34,
        boardPixelSize / 2, boardPixelSize / 2, boardPixelSize * 0.68
      );
      vig.addColorStop(0, 'rgba(239, 68, 68, 0)');
      vig.addColorStop(1, `rgba(239, 68, 68, ${pulse.toFixed(2)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, boardPixelSize, boardPixelSize);
    }
  }

  // Pointer & Touch Gestures
  function pointerToCell(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const c = Math.floor((x / rect.width) * GRID);
    const r = Math.floor((y / rect.height) * GRID);
    if (!inBounds(r, c)) return null;
    return { r, c };
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'ready') return;
    e.preventDefault();
    audio.unlock();
    const cell = pointerToCell(e.clientX, e.clientY);
    if (!cell) return;

    canvas.setPointerCapture?.(e.pointerId);

    if (selected) {
      const dist = Math.abs(selected.r - cell.r) + Math.abs(selected.c - cell.c);
      if (dist === 1) {
        initiateSwap(selected.r, selected.c, cell.r, cell.c);
        dragInfo = null;
        return;
      }
      if (dist === 0) {
        dragInfo = {
          pointerId: e.pointerId,
          r: cell.r,
          c: cell.c,
          startX: e.clientX,
          startY: e.clientY,
          swiped: false,
          wasAlreadySelected: true
        };
        return;
      }
    }

    selected = cell;
    audio.select();
    dragInfo = {
      pointerId: e.pointerId,
      r: cell.r,
      c: cell.c,
      startX: e.clientX,
      startY: e.clientY,
      swiped: false,
      wasAlreadySelected: false
    };
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragInfo || dragInfo.pointerId !== e.pointerId || dragInfo.swiped || state !== 'ready') return;
    e.preventDefault();

    const dx = e.clientX - dragInfo.startX;
    const dy = e.clientY - dragInfo.startY;
    const threshold = Math.max(16, cellSize * 0.32);

    if (Math.hypot(dx, dy) >= threshold) {
      let tr = dragInfo.r;
      let tc = dragInfo.c;
      if (Math.abs(dx) > Math.abs(dy)) tc += dx > 0 ? 1 : -1;
      else tr += dy > 0 ? 1 : -1;
      dragInfo.swiped = true;
      if (inBounds(tr, tc)) {
        initiateSwap(dragInfo.r, dragInfo.c, tr, tc);
      }
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!dragInfo || dragInfo.pointerId !== e.pointerId) return;
    if (!dragInfo.swiped && dragInfo.wasAlreadySelected) selected = null;
    dragInfo = null;
  });

  canvas.addEventListener('pointercancel', () => {
    dragInfo = null;
  });

  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // UI Buttons
  btnPlay.addEventListener('click', startGame);
  btnRestart.addEventListener('click', startGame);

  btnMusic.addEventListener('click', () => {
    audio.toggleMusic();
    syncAudioButtons();
  });

  btnSound.addEventListener('click', () => {
    audio.toggleSfx();
    syncAudioButtons();
  });

  btnHint.addEventListener('click', () => {
    if (state !== 'ready') return;
    const move = findValidMove();
    if (move) {
      hintPair = move;
      audio.hint();
    } else {
      shuffleBoard(true);
    }
  });

  btnShuffle.addEventListener('click', () => shuffleBoard(false));

  modeClassic.addEventListener('click', () => setMode('classic'));
  modeBlitz.addEventListener('click', () => setMode('blitz'));

  // Init & Main Loop
  buildInitialBoard();
  resizeCanvas();
  syncAudioButtons();
  updateHUD();

  window.addEventListener('resize', resizeCanvas);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(resizeCanvas).observe(boardFrame);
  }

  let lastFrame = performance.now();
  function loop(now) {
    const dt = Math.min(50, now - lastFrame);
    lastFrame = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
