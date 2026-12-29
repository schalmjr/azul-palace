import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { DraftMove, DraftSource, GameState, Tile } from '../types/game';
import { getBoard, getPrintedColor } from '../engine/boards';
import { ALL_TILES } from '../engine/constants';
import { buildReplaySteps, type ReplayReview, type ReplayStep } from '../engine/replay';
import { previewDraftMove } from '../engine/rules';
import type { SavedReplay } from '../engine/storage';
import { thinkOfReview } from '../engine/thinking';
import { TILE_LABELS, useLocale } from '../i18n';
import { AzulejoTile } from './AzulejoTile';
import { ModalDialog } from './ModalDialog';

interface ReplayModalProps {
  replay: SavedReplay | null;
  onClose: () => void;
}

const PLAY_INTERVAL_MS = 1300;

const isFrom = (move: DraftMove | null, source: DraftSource) =>
  move !== null &&
  move.source.kind === source.kind &&
  (source.kind === 'center' || (move.source.kind === 'factory' && move.source.index === source.index));

const isTileTaken = (move: DraftMove | null, color: Tile) =>
  move !== null && (color === move.color || (Boolean(move.withJokers) && color === 'joker'));

/** The table before a draft, small enough to sit above a whole board on a phone. */
const ReplayTable: React.FC<{ state: GameState; move: DraftMove | null }> = ({ state, move }) => {
  const pt = useLocale() === 'pt-BR';
  const centerMove = isFrom(move, { kind: 'center' });
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5">
      {state.factories.map((tiles, index) => {
        const active = isFrom(move, { kind: 'factory', index });
        const hasSpecial = Boolean(state.factorySpecials?.[index]);
        return (
          <div
            key={index}
            aria-label={`${pt ? 'Fábrica' : 'Factory'} ${index + 1}`}
            className={`surface-coaster rounded-xl ${tiles.length > 4 ? 'w-18 min-h-14 grid-cols-3' : 'w-14 h-14 grid-cols-2'} grid gap-1 p-1 place-content-center justify-items-center ${
              hasSpecial ? 'surface-coaster-special' : ''
            } ${active ? 'ring-2 ring-amber-400' : ''} ${tiles.length === 0 ? 'opacity-35' : ''}`}
          >
            {tiles.map((color, i) => (
              <AzulejoTile key={i} color={color} size="xs" dimmed={active && !isTileTaken(move, color)} />
            ))}
          </div>
        );
      })}
      <div
        aria-label={pt ? 'Centro da Mesa' : 'Center of Table'}
        className={`surface-coaster rounded-xl min-h-9 w-full px-2 py-1.5 flex flex-wrap items-center justify-center gap-1 ${
          centerMove ? 'ring-2 ring-amber-400' : ''
        }`}
      >
        {state.centerHasFirstMarker && <AzulejoTile color="first" size="xs" />}
        {ALL_TILES.flatMap((color) =>
          state.center
            .filter((t) => t === color)
            .map((_, i) => (
              <AzulejoTile
                key={`${color}-${i}`}
                color={color}
                size="xs"
                dimmed={centerMove && !isTileTaken(move, color)}
              />
            ))
        )}
      </div>
    </div>
  );
};

const CELL = 'rounded-[6px] p-px flex items-center justify-center';
const CELL_STYLE = { background: 'var(--bg-slot)', border: '1px solid var(--border-subtle)' };
const Empty = () => <span className="block w-5 h-5" />;

/** One player's board. The tiles `move` would add are outlined where they land. */
const ReplayBoard: React.FC<{
  state: GameState;
  playerIndex: number;
  move: DraftMove | null;
  wallPick: { row: number; col: number } | null;
}> = ({ state, playerIndex, move, wallPick }) => {
  const player = state.players[playerIndex];
  const board = getBoard(state.variant);
  const preview = move ? previewDraftMove(state, playerIndex, move) : null;
  const landingRow = move?.target.kind === 'line' ? move.target.row : -1;
  const grantsShield = Boolean(
    move &&
      move.source.kind === 'factory' &&
      state.factorySpecials?.[move.source.index]?.kind === 'floor_shield'
  );
  const hasShieldSlot = player.floorShield !== undefined || grantsShield;
  const shieldReady = player.floorShield === 'ready' || grantsShield;
  const incomingFloor: (typeof player.floor)[number][] = (() => {
    if (!move || !preview) return [];
    const items: (typeof player.floor)[number][] = [];
    if (preview.takesFirstMarker) items.push('first');
    const regCount = preview.tileCount - preview.jokerCount;
    const placedJokers =
      landingRow >= 0
        ? Math.min(preview.jokerCount, player.patternLines[landingRow].capacity - player.patternLines[landingRow].count)
        : 0;
    const placedReg =
      landingRow >= 0
        ? Math.min(regCount, player.patternLines[landingRow].capacity - player.patternLines[landingRow].count - placedJokers)
        : 0;
    const overflowReg = regCount - placedReg;
    const overflowJokers = preview.jokerCount - placedJokers;
    if (move.color !== 'joker') {
      for (let i = 0; i < overflowReg; i++) items.push(move.color);
    }
    for (let i = 0; i < overflowJokers; i++) items.push('joker');
    return items;
  })();
  const shieldedAdd = shieldReady && incomingFloor.length > 0 ? incomingFloor[0] : null;
  const floorAdds = shieldedAdd ? incomingFloor.slice(1) : incomingFloor;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-center gap-2">
        <div className="space-y-1">
          {player.patternLines.map((line, row) => {
            const existingJokers = line.jokerCount ?? (line.color === 'joker' ? line.count : 0);
            const ghostJokers =
              row === landingRow && preview ? Math.min(preview.jokerCount, line.capacity - line.count) : 0;
            return (
              <div key={row} className="flex justify-end gap-1">
                {Array.from({ length: line.capacity }, (_, slot) => {
                  const fromRight = line.capacity - 1 - slot;
                  const landing =
                    row === landingRow &&
                    fromRight >= line.count &&
                    fromRight < line.count + (preview?.placedOnLine ?? 0);
                  const color: Tile | null =
                    fromRight < line.count
                      ? fromRight < existingJokers
                        ? 'joker'
                        : line.color
                      : landing
                        ? fromRight < line.count + ghostJokers
                          ? 'joker'
                          : move!.color
                        : null;
                  return (
                    <div key={slot} className={`${CELL} ${landing ? 'ring-2 ring-amber-400' : ''}`} style={CELL_STYLE}>
                      {color ? <AzulejoTile color={color} size="xs" /> : <Empty />}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        <div className="space-y-1">
          {player.wall.map((cells, row) => (
            <div key={row} className="flex gap-1">
              {cells.map((tile, col) => {
                const guide = getPrintedColor(state.variant, row, col);
                const doubles = guide !== null && board.printedMultiplier === 2;
                const picked = wallPick?.row === row && wallPick.col === col;
                const line = player.patternLines[row];
                const pickedTile: Tile | null = picked
                  ? (line.jokerCount ?? 0) > 0 || line.color === 'joker'
                    ? 'joker'
                    : line.color
                  : null;
                const color = tile ?? pickedTile;
                return (
                  <div key={col} className={`relative ${CELL} ${picked ? 'ring-2 ring-amber-400' : ''}`} style={CELL_STYLE}>
                    {color ? (
                      <AzulejoTile color={color} size="xs" />
                    ) : guide ? (
                      <AzulejoTile color={guide} size="xs" ghost />
                    ) : (
                      <Empty />
                    )}
                    {doubles && (
                      <span className="absolute -top-1 -right-1 text-[8px] font-bold leading-none px-0.5 py-px rounded-full bg-amber-400 text-slate-950">
                        ×2
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-end justify-center gap-1">
        {hasShieldSlot && (
          <div className="text-center">
            <span className="block text-[10px] leading-tight font-bold text-emerald-400">🛡0</span>
            <div
              className={`${CELL} ${shieldedAdd ? 'ring-2 ring-emerald-400' : ''}`}
              style={{ background: 'rgba(16,185,129,0.14)', border: '1px solid #10b981' }}
            >
              {player.floorShield && player.floorShield !== 'ready' ? (
                <AzulejoTile color={player.floorShield} size="xs" />
              ) : shieldedAdd ? (
                <AzulejoTile color={shieldedAdd} size="xs" />
              ) : (
                <Empty />
              )}
            </div>
          </div>
        )}
        {board.floorPenalties.map((penalty, i) => {
          const landing = i >= player.floor.length;
          const item = landing ? floorAdds[i - player.floor.length] : player.floor[i];
          return (
            <div key={i} className="text-center">
              <span className="block text-[10px] leading-tight font-bold text-rose-400">{penalty}</span>
              <div className={`${CELL} ${item && landing ? 'ring-2 ring-rose-400' : ''}`} style={CELL_STYLE}>
                {item ? <AzulejoTile color={item} size="xs" /> : <Empty />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** What a move does for its player by the end of the round, as far as the board already shows. */
function describeOutcome(state: GameState, playerIndex: number, move: DraftMove, pt: boolean): string {
  const p = previewDraftMove(state, playerIndex, move);
  const wall = p.completesLine
    ? pt
      ? `completa a linha (+${p.estimatedWallPoints} na parede)`
      : `completes the row (+${p.estimatedWallPoints} on the wall)`
    : pt
      ? 'não completa a linha'
      : 'does not complete a row';
  if (p.floorPenaltyDelta === 0) return wall;
  return `${wall}, ${pt ? `-${p.floorPenaltyDelta} no Chão` : `-${p.floorPenaltyDelta} on the Floor`}`;
}

function describeStep({ before, action, after }: ReplayStep, locale: 'en' | 'pt-BR'): string {
  const pt = locale === 'pt-BR';
  if (action.kind === 'draft' || action.kind === 'split') {
    const entry = after.log.find((e) => e.kind === 'draft');
    return (pt ? entry?.textPt : entry?.textEn) ?? '';
  }
  if (action.kind === 'double') {
    const pending = before.pendingDoubleChoice!;
    const { name } = before.players[pending.playerIndex];
    if (action.row === null) {
      return pt ? `${name} guardou seu marcador ×2 para depois.` : `${name} saved their ×2 marker for later.`;
    }
    const opt = pending.options.find((o) => o.row === action.row);
    return pt
      ? `${name} usou o marcador ×2 na Linha ${action.row + 1}${opt ? ` (+${opt.doubledPoints} pts)` : ''}.`
      : `${name} claimed a ×2 marker on Row ${action.row + 1}${opt ? ` (+${opt.doubledPoints} pts)` : ''}.`;
  }
  if (action.kind === 'wall') {
    const choice = before.pendingWallChoice!;
    const { name } = before.players[choice.playerIndex];
    const tile = TILE_LABELS[locale][choice.color];
    const x2 = action.useDouble ? ' [×2]' : '';
    return pt
      ? `${name} colocou ${tile} na Linha ${choice.row + 1}, Coluna ${action.col + 1}${x2}.`
      : `${name} placed ${tile} at Row ${choice.row + 1}, Column ${action.col + 1}${x2}.`;
  }
  if (after.phase === 'game_over') return pt ? 'Fim da partida, com os bônus finais.' : 'End of the match, with final bonuses.';
  const gains = before.lastRoundRecap!.summaries.map((s) => {
    const gain = s.endScore - s.startScore;
    return `${before.players[s.playerIndex].name} ${gain >= 0 ? '+' : ''}${gain}`;
  });
  return `${pt ? `Pontos da rodada ${before.round}` : `Round ${before.round} scores`}: ${gains.join(', ')}.`;
}

const ReplayViewer: React.FC<{ replay: SavedReplay; steps: ReplayStep[] }> = ({ replay, steps }) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const [reviewed, setReviewed] = useState(replay.myIndex);
  const [review, setReview] = useState<ReplayReview | null>(null);
  const missed = review?.missed ?? null;
  const [index, setIndex] = useState(0);
  // Finding the missed move takes a moment. Once found, open it unless the player is already looking around
  const browsing = useRef(false);
  const [showBetter, setShowBetter] = useState(true);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let current = true;
    setReview(null);
    void thinkOfReview(replay.log, reviewed).then((found) => {
      if (!current) return;
      setReview(found);
      if (found?.missed && !browsing.current) setIndex(found.missed.stepIndex);
    });
    return () => {
      current = false;
    };
  }, [replay.log, reviewed]);

  const atEnd = index >= steps.length - 1;
  useEffect(() => {
    if (!playing) return;
    if (atEnd) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setIndex((i) => i + 1), PLAY_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [playing, atEnd, index]);

  const goTo = (next: number) => {
    browsing.current = true;
    setPlaying(false);
    setIndex(Math.min(steps.length - 1, Math.max(0, next)));
  };

  const step = steps[index];
  const { action } = step;
  const isMissedStep = missed?.stepIndex === index;
  const move = action.kind !== 'draft' ? null : isMissedStep && showBetter && !playing ? missed.better : action.move;
  // The last board carries the final bonuses; every other step shows the board the player was looking at
  const board = step.after.phase === 'game_over' ? step.after : step.before;
  const choice = step.before.pendingWallChoice;
  const wallPick = action.kind === 'wall' && choice ? { row: choice.row, col: action.col } : null;
  const boardIndex = action.kind === 'continue' ? reviewed : step.before.activePlayerIndex;
  const humans = board.players.map((p, i) => ({ ...p, i })).filter((p) => !p.isAI);
  const buttonClass =
    'min-w-10 px-3 py-2 rounded-xl text-sm font-bold border cursor-pointer hover:bg-white/10 disabled:opacity-40 disabled:cursor-default';
  const buttonStyle = { borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' };

  return (
    <div className="space-y-3 text-sm">
      {humans.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span style={{ color: 'var(--text-muted)' }}>{pt ? 'Analisar:' : 'Review:'}</span>
          {humans.map((p) => (
            <button
              key={p.i}
              type="button"
              aria-pressed={reviewed === p.i}
              onClick={() => {
                setReviewed(p.i);
                setPlaying(false);
                browsing.current = false;
              }}
              className={`px-2.5 py-1 rounded-lg font-semibold border cursor-pointer ${reviewed === p.i ? 'ring-1 ring-amber-400' : ''}`}
              style={buttonStyle}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}

      <div
        className="rounded-xl px-3 py-2.5 border space-y-1.5"
        style={{ background: 'var(--bg-surface-alt)', borderColor: isMissedStep ? 'var(--accent-primary)' : 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <strong style={{ color: 'var(--accent-primary)' }}>
            {!review
              ? `💡 ${pt ? 'Procurando sua melhor jogada perdida…' : 'Looking for your best missed move…'}`
              : missed
              ? `💡 ${pt ? `Melhor jogada perdida · Rodada ${missed.round}` : `Best missed move · Round ${missed.round}`}`
              : `✨ ${pt ? 'Nenhuma grande chance perdida' : 'No big misses'}`}
          </strong>
          {missed && !isMissedStep && (
            <button
              type="button"
              onClick={() => goTo(missed.stepIndex)}
              className="shrink-0 px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer hover:bg-white/10"
              style={buttonStyle}
            >
              {pt ? 'Ver' : 'Show'}
            </button>
          )}
        </div>
        {missed && isMissedStep && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              {([false, true] as const).map((better) => (
                <button
                  key={String(better)}
                  type="button"
                  aria-pressed={showBetter === better}
                  onClick={() => setShowBetter(better)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    showBetter === better ? 'ring-2 ring-amber-400' : 'opacity-75'
                  }`}
                  style={buttonStyle}
                >
                  {better ? (pt ? 'Jogada melhor' : 'Better move') : pt ? 'Jogada feita' : 'Move played'}
                </button>
              ))}
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {showBetter
                ? pt
                  ? missed.reasonPt
                  : missed.reasonEn
                : `${describeStep(step, locale)} ${pt ? 'Resultado' : 'Result'}: ${describeOutcome(step.before, reviewed, missed.played, pt)}.`}
            </p>
          </>
        )}
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {review
            ? pt
              ? `${review.strong} de ${review.turns} jogadas sem opção claramente melhor.`
              : `${review.strong} of ${review.turns} turns had no clearly better move.`
            : pt
              ? 'Você já pode ver a partida.'
              : 'You can step through the match meanwhile.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs">
        <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>
          {pt ? 'Rodada' : 'Round'} {board.round}
        </span>
        {board.players.map((p, i) => (
          <span
            key={i}
            className={`px-2 py-0.5 rounded-full font-semibold ${i === boardIndex ? 'ring-1 ring-amber-400' : ''}`}
            style={{ background: 'var(--bg-slot)', color: 'var(--text-primary)' }}
          >
            {p.name} {p.score}
          </span>
        ))}
      </div>

      {(action.kind === 'draft' || action.kind === 'split') && <ReplayTable state={board} move={move} />}
      <ReplayBoard state={board} playerIndex={boardIndex} move={move} wallPick={wallPick} />

      <p aria-live="polite" className="text-xs text-center min-h-8" style={{ color: 'var(--text-secondary)' }}>
        {/* The card above already describes the missed turn */}
        {!isMissedStep && describeStep(step, locale)}
      </p>

      <div className="space-y-2">
        <input
          type="range"
          min={0}
          max={steps.length - 1}
          value={index}
          onChange={(e) => goTo(Number(e.target.value))}
          aria-label={pt ? 'Jogada da partida' : 'Move in the match'}
          className="w-full accent-amber-400"
        />
        <div className="flex items-center justify-center gap-2">
          <button type="button" disabled={index === 0} onClick={() => goTo(index - 1)} aria-label={pt ? 'Jogada anterior' : 'Previous move'} className={buttonClass} style={buttonStyle}>
            ←
          </button>
          <button
            type="button"
            onClick={() => {
              browsing.current = true;
              if (!playing && atEnd) setIndex(0);
              setPlaying(!playing);
            }}
            className={buttonClass}
            style={buttonStyle}
          >
            {playing ? (pt ? 'Pausar' : 'Pause') : pt ? 'Reproduzir' : 'Play'}
          </button>
          <button type="button" disabled={atEnd} onClick={() => goTo(index + 1)} aria-label={pt ? 'Próxima jogada' : 'Next move'} className={buttonClass} style={buttonStyle}>
            →
          </button>
          <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {index + 1}/{steps.length}
          </span>
        </div>
      </div>
    </div>
  );
};

export const ReplayModal: React.FC<ReplayModalProps> = ({ replay, onClose }) => {
  const pt = useLocale() === 'pt-BR';
  const steps = useMemo(() => (replay ? buildReplaySteps(replay.log) : null), [replay]);
  if (!replay) return null;
  const { start } = replay.log;
  const isPartial = start.actionCounter > 1;

  return (
    <ModalDialog
      open
      onClose={onClose}
      title={pt ? 'Replay da Partida' : 'Match Replay'}
      subtitle={
        isPartial
          ? pt
            ? `Começa na rodada ${start.round}, de onde a partida foi carregada.`
            : `Starts in round ${start.round}, where the match was loaded from.`
          : undefined
      }
      maxWidthClass="max-w-lg"
    >
      {steps ? (
        <ReplayViewer key={replay.gameId} replay={replay} steps={steps} />
      ) : (
        <p className="text-sm text-center py-6" style={{ color: 'var(--text-muted)' }}>
          {pt
            ? 'Este replay foi gravado em outra versão do jogo e não pode ser aberto.'
            : 'This replay was recorded by another version of the game and cannot be opened.'}
        </p>
      )}
    </ModalDialog>
  );
};
