import {
  getFlowerCoords,
  getHexNeighbors,
  hexKey,
  QG_COLORS,
  QG_FACEDOWN_EXPANSION_COST,
  QG_PATTERN_VALUE,
  QG_PATTERNS,
  QG_ROUND_WHEEL,
  QG_STORAGE_EXPANSION_LIMIT,
  QG_STORAGE_TILE_LIMIT,
  QG_UNLOCKABLE_DOCKS,
} from './hex';
import type {
  QgAction,
  QgColor,
  QgExpansionDef,
  QgFinalBreakdown,
  QgGameState,
  QgHexTile,
  QgPattern,
  QgPlayer,
  QgTakeChoice,
} from './types';

export interface QgAcquirePreview {
  tiles: Array<{ from: 'stack' | number; tileIndex: number; tile: QgHexTile }>;
  expansions: Array<{ clusterIndex: number; expansion: QgExpansionDef }>;
  fitsStorage: boolean;
}

export type QgAcquireCriteria = { kind: 'color'; color: QgColor } | { kind: 'pattern'; pattern: QgPattern };

export type QgAcquireSource = {
  hexKey: string;
  /** Display cluster id, or 'stack' for the round stack. */
  sourceId: string;
} & (
  | { kind: 'tile'; from: 'stack' | number; tileIndex: number; tile: QgHexTile }
  | { kind: 'expansion'; clusterIndex: number; expansion: QgExpansionDef }
);

/** Every matching hexagon in the display area, with each place it can be taken from (display first). */
export function findAcquireSources(
  state: QgGameState,
  criteria: QgAcquireCriteria
): Map<string, QgAcquireSource[]> {
  const found = new Map<string, QgAcquireSource[]>();
  const matches = (h: { color: QgColor; pattern: QgPattern }) =>
    criteria.kind === 'color' ? h.color === criteria.color : h.pattern === criteria.pattern;
  const add = (source: QgAcquireSource) => {
    const list = found.get(source.hexKey) ?? [];
    // Two identical tiles in the same place make no difference
    if (!list.some((s) => s.sourceId === source.sourceId)) list.push(source);
    found.set(source.hexKey, list);
  };
  const addTiles = (tiles: readonly QgHexTile[], from: 'stack' | number, sourceId: string) =>
    tiles.forEach((tile, tileIndex) => {
      if (matches(tile)) add({ kind: 'tile', hexKey: `${tile.color}:${tile.pattern}`, sourceId, from, tileIndex, tile });
    });

  state.displayClusters.forEach((cluster, clusterIndex) => {
    if (!cluster.flipped) return addTiles(cluster.tiles, clusterIndex, cluster.id);
    const expansion = cluster.expansion;
    if (matches(expansion)) {
      add({ kind: 'expansion', hexKey: `${expansion.color}:${expansion.pattern}`, sourceId: cluster.id, clusterIndex, expansion });
    }
  });
  addTiles(state.stackTopTiles, 'stack', 'stack');
  return found;
}

/**
 * Preview exactly which tiles & face-up expansions a player would acquire by declaring `color` or `pattern`.
 * Official Queen's Garden rule:
 * - Declare a `color`: take all tiles & flipped expansions of that `color` with DISTINCT patterns (max 1 per identical `(color, pattern)`).
 * - Declare a `pattern`: take all tiles & flipped expansions of that `pattern` with DISTINCT colors (max 1 per identical `(color, pattern)`).
 * - Of identical hexagons in several places, `take` says which one; otherwise the display comes before the stack.
 * - Must fit in Storage (`storageTiles.length + jokers + takenTiles <= 12` AND `storageExpansions.length + takenExpansions <= 2`).
 */
export function previewAcquire(
  state: QgGameState,
  player: QgPlayer,
  criteria: QgAcquireCriteria,
  take: QgTakeChoice = {}
): QgAcquirePreview {
  const options = [...findAcquireSources(state, criteria).values()];
  const usedTileSlots = player.storageTiles.length + player.jokers;

  // Hexagons that can be taken either as a tile or as an expansion, which use different storage
  const flexible = options.filter((o) => o.some((s) => s.kind === 'tile') && o.some((s) => s.kind === 'expansion'));

  /** `asExpansions`: how many flexible hexagons to take as expansions; undefined follows `take`. */
  const pick = (asExpansions?: number): QgAcquirePreview => {
    const tiles: QgAcquirePreview['tiles'] = [];
    const expansions: QgAcquirePreview['expansions'] = [];
    for (const sources of options) {
      const chosen = sources.find((s) => s.sourceId === take[s.hexKey]);
      const swapAt = asExpansions === undefined ? -1 : flexible.indexOf(sources);
      const wanted = swapAt < (asExpansions ?? 0) ? 'expansion' : 'tile';
      const source = (swapAt >= 0 ? sources.find((s) => s.kind === wanted) : chosen) ?? sources[0];
      if (source.kind === 'tile') tiles.push({ from: source.from, tileIndex: source.tileIndex, tile: source.tile });
      else expansions.push({ clusterIndex: source.clusterIndex, expansion: source.expansion });
    }
    const fitsStorage =
      (tiles.length > 0 || expansions.length > 0) &&
      usedTileSlots + tiles.length <= QG_STORAGE_TILE_LIMIT &&
      player.storageExpansions.length + expansions.length <= QG_STORAGE_EXPANSION_LIMIT;
    return { tiles, expansions, fitsStorage };
  };

  // How many are taken as expansions rather than tiles can be what makes the selection fit
  const first = pick();
  for (let n = 0; !first.fitsStorage && n <= flexible.length; n++) {
    const swapped = pick(n);
    if (swapped.fitsStorage) return swapped;
  }
  return first;
}

/** Every hexagon connected to `startKeys` through hexagons that all match `matches`. */
function collectGroup(
  player: QgPlayer,
  startKeys: readonly string[],
  matches: (tile: QgHexTile) => boolean
): QgHexTile[] {
  const visited = new Set<string>();
  const queue = [...startKeys];
  const group: QgHexTile[] = [];
  while (queue.length > 0) {
    const key = queue.pop()!;
    if (visited.has(key)) continue;
    visited.add(key);
    const cell = player.cells[key];
    if (!cell?.tile || !matches(cell.tile)) continue;
    group.push(cell.tile);
    for (const nb of getHexNeighbors(cell.q, cell.r)) queue.push(nb.key);
  }
  return group;
}

/**
 * Official Queen's Garden placement rule for a hexagon at `(q, r)`:
 * - It has no adjacent hexagon, or it shares its color or its pattern with AT LEAST ONE of them.
 * - The color group and the pattern group it creates, extends or joins may not contain two identical hexagons.
 */
function fitsGarden(player: QgPlayer, q: number, r: number, color: QgColor, pattern: QgPattern): boolean {
  const neighborKeys = getHexNeighbors(q, r)
    .map((nb) => nb.key)
    .filter((key) => Boolean(player.cells[key]?.tile));
  if (neighborKeys.length === 0) return true;

  const colorGroup = collectGroup(player, neighborKeys, (t) => t.color === color);
  const patternGroup = collectGroup(player, neighborKeys, (t) => t.pattern === pattern);
  if (colorGroup.length === 0 && patternGroup.length === 0) return false;

  // Within a color group identical means same pattern, and the other way around
  const patterns = [pattern, ...colorGroup.map((t) => t.pattern)];
  const colors = [color, ...patternGroup.map((t) => t.color)];
  return new Set(patterns).size === patterns.length && new Set(colors).size === colors.length;
}

/** Whether a tile `(color, pattern)` may be placed on the garden space `targetKey`. */
export function canPlaceHexAt(
  player: QgPlayer,
  targetKey: string,
  color: QgColor,
  pattern: QgPattern
): boolean {
  const cell = player.cells[targetKey];
  if (!cell || cell.feature || cell.tile !== null) return false;
  return fitsGarden(player, cell.q, cell.r, color, pattern);
}

export interface QgPaymentPlan {
  /** Indices into `player.storageTiles` to discard (excluding the placed tile itself). */
  tileIndices: number[];
  /** Indices into `player.storageExpansions` to discard (excluding the placed expansion itself). */
  expansionIndices: number[];
  /** Number of Jokers spent. */
  jokersUsed: number;
}

/**
 * Find the cheapest legal payment plan for placing an item of `(color, pattern)` (cost = `pattern` value `1..6`).
 * The placed item itself counts as 1 toward the cost!
 * Remaining `cost - 1` must be paid by:
 * - Same-color items with ALL distinct patterns (+ Jokers), OR
 * - Same-pattern items with ALL distinct colors (+ Jokers).
 * Prefers spending fewest Jokers first, then lowest-value tiles, then expansions last!
 */
export function findBestPayment(
  player: QgPlayer,
  targetColor: QgColor,
  targetPattern: QgPattern,
  exclude: { kind: 'tile'; index: number } | { kind: 'expansion'; index: number }
): QgPaymentPlan | null {
  const needed = QG_PATTERN_VALUE[targetPattern] - 1;
  if (needed <= 0) {
    return { tileIndices: [], expansionIndices: [], jokersUsed: 0 };
  }

  type Candidate = {
    kind: 'tile' | 'expansion';
    index: number;
    color: QgColor;
    pattern: QgPattern;
    sortWeight: number;
  };

  const buildPlan = (mode: 'same_color' | 'same_pattern'): QgPaymentPlan | null => {
    const usedAttr = new Set<string>([mode === 'same_color' ? targetPattern : targetColor]);
    const candidates: Candidate[] = [];

    player.storageTiles.forEach((t, idx) => {
      if (exclude.kind === 'tile' && exclude.index === idx) return;
      const matches = mode === 'same_color' ? t.color === targetColor : t.pattern === targetPattern;
      if (!matches) return;
      candidates.push({
        kind: 'tile',
        index: idx,
        color: t.color,
        pattern: t.pattern,
        // Prefer spending lower-value tiles first
        sortWeight: QG_PATTERN_VALUE[t.pattern],
      });
    });

    player.storageExpansions.forEach((e, idx) => {
      if (exclude.kind === 'expansion' && exclude.index === idx) return;
      const matches = mode === 'same_color' ? e.color === targetColor : e.pattern === targetPattern;
      if (!matches) return;
      candidates.push({
        kind: 'expansion',
        index: idx,
        color: e.color,
        pattern: e.pattern,
        sortWeight: 20 + QG_PATTERN_VALUE[e.pattern],
      });
    });

    candidates.sort((a, b) => a.sortWeight - b.sortWeight);

    const tileIndices: number[] = [];
    const expansionIndices: number[] = [];

    for (const cand of candidates) {
      if (tileIndices.length + expansionIndices.length >= needed) break;
      const attr = mode === 'same_color' ? cand.pattern : cand.color;
      if (usedAttr.has(attr)) continue;
      usedAttr.add(attr);
      if (cand.kind === 'tile') tileIndices.push(cand.index);
      else expansionIndices.push(cand.index);
    }

    const paidByItems = tileIndices.length + expansionIndices.length;
    const jokersUsed = needed - paidByItems;
    if (jokersUsed > player.jokers) return null;
    return { tileIndices, expansionIndices, jokersUsed };
  };

  const byColor = buildPlan('same_color');
  const byPattern = buildPlan('same_pattern');
  if (!byColor) return byPattern;
  if (!byPattern) return byColor;

  // Prefer fewer Jokers spent, then fewer expansions sacrificed
  if (byColor.jokersUsed !== byPattern.jokersUsed) {
    return byColor.jokersUsed < byPattern.jokersUsed ? byColor : byPattern;
  }
  return byColor.expansionIndices.length <= byPattern.expansionIndices.length ? byColor : byPattern;
}

/** Petals (0..5) of the free dock `dockIndex` where the expansion's printed hexagon may point. */
export function getValidExpansionPetals(
  player: QgPlayer,
  dockIndex: number,
  color: QgColor,
  pattern: QgPattern
): number[] {
  if (player.unlockedDocks.includes(dockIndex)) return [];
  return getFlowerCoords(dockIndex)
    .filter((c) => !c.isCenter && fitsGarden(player, c.q, c.r, color, pattern))
    .map((c) => c.petalIndex);
}

/** The valid petal whose hexagon joins the most matching neighbors, or null if none is valid. */
export function findBestExpansionPetal(
  player: QgPlayer,
  dockIndex: number,
  color: QgColor,
  pattern: QgPattern
): number | null {
  const valid = getValidExpansionPetals(player, dockIndex, color, pattern);
  let best: number | null = null;
  let bestMatches = -1;
  for (const c of getFlowerCoords(dockIndex)) {
    if (!valid.includes(c.petalIndex)) continue;
    const matches = getHexNeighbors(c.q, c.r).filter((nb) => {
      const tile = player.cells[nb.key]?.tile;
      return tile && (tile.color === color || tile.pattern === pattern);
    }).length;
    if (matches > bestMatches) {
      bestMatches = matches;
      best = c.petalIndex;
    }
  }
  return best;
}

/** Open expansion docks (from 1..6) not yet installed on `player`'s garden. */
export function getOpenDocks(player: QgPlayer): number[] {
  return QG_UNLOCKABLE_DOCKS.filter((d) => !player.unlockedDocks.includes(d));
}

/** Enumerate legal actions for the active player during `phase === 'play'`. */
export function getLegalQgActions(state: QgGameState): QgAction[] {
  if (state.phase !== 'play') return [];
  const player = state.players[state.currentPlayerIndex];
  if (player.passed) return [];

  const actions: QgAction[] = [];

  // A) Acquire by Color or Pattern
  for (const color of QG_COLORS) {
    if (previewAcquire(state, player, { kind: 'color', color }).fitsStorage) {
      actions.push({ kind: 'acquire_color', color });
    }
  }
  for (const pattern of QG_PATTERNS) {
    if (previewAcquire(state, player, { kind: 'pattern', pattern }).fitsStorage) {
      actions.push({ kind: 'acquire_pattern', pattern });
    }
  }

  // B) Place a Tile from Storage
  const emptyKeys = Object.values(player.cells)
    .filter((c) => !c.feature && c.tile === null)
    .map((c) => c.key);

  const seenTileKey = new Set<string>();
  player.storageTiles.forEach((tile, tileIndex) => {
    const dedupe = `${tile.color}:${tile.pattern}`;
    if (seenTileKey.has(dedupe)) return;
    if (!findBestPayment(player, tile.color, tile.pattern, { kind: 'tile', index: tileIndex })) return;
    seenTileKey.add(dedupe);
    for (const targetKey of emptyKeys) {
      if (canPlaceHexAt(player, targetKey, tile.color, tile.pattern)) {
        actions.push({ kind: 'place_tile', tileIndex, targetKey });
      }
    }
  });

  // C) Place a Garden Expansion (from Storage OR buy face-down for -6 pts)
  const openDocks = getOpenDocks(player);
  if (openDocks.length > 0) {
    player.storageExpansions.forEach((exp, expansionIndex) => {
      if (!findBestPayment(player, exp.color, exp.pattern, { kind: 'expansion', index: expansionIndex })) return;
      for (const dockIndex of openDocks) {
        const petalIndex = findBestExpansionPetal(player, dockIndex, exp.color, exp.pattern);
        if (petalIndex !== null) {
          actions.push({ kind: 'place_expansion', expansionIndex, dockIndex, petalIndex });
        }
      }
    });

    if (state.supplyExpansions.length > 0 && player.score >= QG_FACEDOWN_EXPANSION_COST) {
      for (const dockIndex of openDocks) {
        actions.push({ kind: 'buy_facedown_expansion', dockIndex });
      }
    }
  }

  // D) Pass is always legal
  actions.push({ kind: 'pass' });

  return actions;
}

/** Score Phase 2 (Rotary Wheel + +1 pt per Pavilion in garden) for a player in `round`. */
export function computeQgRoundScore(player: QgPlayer, round: number): {
  wheelPoints: number;
  pavilionPoints: number;
  total: number;
} {
  const targets = QG_ROUND_WHEEL[round] ?? [];
  let wheelPoints = 0;
  let pavilionPoints = 0;

  for (const cell of Object.values(player.cells)) {
    if (cell.feature === 'pavilion') {
      pavilionPoints += 1;
    }
    if (!cell.tile) continue;
    for (const t of targets) {
      if (t.kind === 'color' && cell.tile.color === t.color) {
        wheelPoints += t.pointsPerHex;
      } else if (t.kind === 'pattern' && cell.tile.pattern === t.pattern) {
        wheelPoints += t.pointsPerHex;
      }
    }
  }

  return { wheelPoints, pavilionPoints, total: wheelPoints + pavilionPoints };
}

/**
 * Connected-component Endgame Group Scoring on the Hex Grid!
 * - Each connected group of >= 3 hexes sharing a COLOR scores the sum of their pattern values (1..6),
 *   plus +6 bonus if the group has size >= 6 (all 6 distinct patterns)!
 * - Each connected group of >= 3 hexes sharing a PATTERN scores size × patternValue,
 *   plus +6 bonus if the group has size >= 6 (all 6 distinct colors)!
 * - Storage evaluation: +1 per Joker, -patternValue per leftover tile or expansion.
 */
export function computeQgFinalBreakdown(player: QgPlayer): QgFinalBreakdown {
  const jokerBonus = player.jokers;
  let storagePenalty = 0;
  for (const t of player.storageTiles) storagePenalty += QG_PATTERN_VALUE[t.pattern];
  for (const e of player.storageExpansions) storagePenalty += QG_PATTERN_VALUE[e.pattern];

  let colorGroupPoints = 0;
  let patternGroupPoints = 0;
  let sixGroupBonus = 0;

  const occupiedCells = Object.values(player.cells).filter((c) => c.tile !== null);

  // 1. Connected Color Groups
  for (const color of QG_COLORS) {
    const visited = new Set<string>();
    for (const cell of occupiedCells) {
      if (cell.tile!.color !== color || visited.has(cell.key)) continue;
      // BFS component of matching color
      const queue = [cell];
      visited.add(cell.key);
      const comp = [];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        comp.push(cur);
        for (const nb of getHexNeighbors(cur.q, cur.r)) {
          const nbCell = player.cells[nb.key];
          if (nbCell?.tile && nbCell.tile.color === color && !visited.has(nb.key)) {
            visited.add(nb.key);
            queue.push(nbCell);
          }
        }
      }
      if (comp.length >= 3) {
        for (const c of comp) colorGroupPoints += QG_PATTERN_VALUE[c.tile!.pattern];
        if (comp.length >= 6) sixGroupBonus += 6;
      }
    }
  }

  // 2. Connected Pattern Groups
  for (const pattern of QG_PATTERNS) {
    const visited = new Set<string>();
    for (const cell of occupiedCells) {
      if (cell.tile!.pattern !== pattern || visited.has(cell.key)) continue;
      const queue = [cell];
      visited.add(cell.key);
      const comp = [];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        comp.push(cur);
        for (const nb of getHexNeighbors(cur.q, cur.r)) {
          const nbCell = player.cells[nb.key];
          if (nbCell?.tile && nbCell.tile.pattern === pattern && !visited.has(nb.key)) {
            visited.add(nb.key);
            queue.push(nbCell);
          }
        }
      }
      if (comp.length >= 3) {
        patternGroupPoints += comp.length * QG_PATTERN_VALUE[pattern];
        if (comp.length >= 6) sixGroupBonus += 6;
      }
    }
  }

  const total = Math.max(
    0,
    player.score + jokerBonus - storagePenalty + colorGroupPoints + patternGroupPoints + sixGroupBonus
  );

  return {
    playerId: player.id,
    inGameScore: player.score,
    jokerBonus,
    storagePenalty,
    colorGroupPoints,
    patternGroupPoints,
    sixGroupBonus,
    total,
  };
}

/** Conservation invariant for all 108 colored tiles (note: printed expansion hexes have id prefix 'qg-printed-' and are NOT bag tiles!). */
export function countTotalQgBagTiles(state: QgGameState): number {
  let total = state.bag.length + state.tower.length + state.stackTopTiles.length;
  for (const c of state.displayClusters) total += c.tiles.length;
  for (const p of state.players) {
    total += p.storageTiles.length;
    for (const cell of Object.values(p.cells)) {
      if (cell.tile && !cell.tile.id.startsWith('qg-printed-')) {
        total++;
      }
    }
  }
  return total;
}

export function getFeatureSurroundingProgress(player: QgPlayer, centerKey: string): { filled: number; total: number } {
  const center = player.cells[centerKey];
  if (!center) return { filled: 0, total: 6 };
  let filled = 0;
  for (const nb of getHexNeighbors(center.q, center.r)) {
    const nbCell = player.cells[hexKey(nb.q, nb.r)];
    if (nbCell && nbCell.tile !== null) filled++;
  }
  return { filled, total: 6 };
}
