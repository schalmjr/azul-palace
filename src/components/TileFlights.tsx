import React from 'react';
import type { FloorItem, GameState } from '../types/game';
import type { PlaybackFrame } from '../engine/roundPlayback';
import type { MotionTiming } from '../motion';
import { ALL_TILES } from '../engine/constants';
import { AzulejoTile } from './AzulejoTile';

/**
 * Names of the places on the table a tile can leave from or land on. Components mark the matching
 * element with `data-spot`.
 */
export const spots = {
  bag: 'bag',
  factoryTile: (factory: number, tile: number) => `factory-${factory}-${tile}`,
  center: (color: FloorItem) => `center-${color}`,
  /** `fromRight` 0 is the slot next to the wall, which fills first. */
  line: (player: number, row: number, fromRight: number) => `line-${player}-${row}-${fromRight}`,
  wall: (player: number, row: number, col: number) => `wall-${player}-${row}-${col}`,
  floor: (player: number, slot: number) => `floor-${player}-${slot}`,
  floorShield: (player: number) => `floor-shield-${player}`,
  player: (player: number) => `player-${player}`,
};

interface TileFlightsProps {
  /** What the table is showing, including frames of the end-of-round scoring */
  state: GameState;
  frame: PlaybackFrame | null;
  timing: MotionTiming | null;
}

interface Departure {
  color: FloorItem;
  from: DOMRect;
}

/** Where tiles were just before the table changed. */
interface Snapshot {
  drafted: Departure[];
  marker: Departure | null;
  spilled: Departure[];
  tiled: (DOMRect | null)[];
}

const EASE = 'cubic-bezier(0.3, 0.7, 0.2, 1)';

function findSpot(name: string): HTMLElement | null {
  // A player can have both a card and a board, of which one may be hidden
  const matches = [...document.querySelectorAll<HTMLElement>(`[data-spot="${name}"]`)];
  return matches.find((el) => el.getClientRects().length > 0) ?? null;
}

function rectOf(name: string): DOMRect | null {
  const rect = findSpot(name)?.getBoundingClientRect();
  return rect && rect.width > 0 ? rect : null;
}

/**
 * Slides tiles between their old and new places after each move. It only decorates: the table is
 * already in its final position underneath, so nothing waits for it and taps pass through.
 *
 * A class component because React reads `getSnapshotBeforeUpdate` before it changes the page,
 * which is the only moment the tiles' old positions can still be measured.
 */
export class TileFlights extends React.Component<TileFlightsProps> {
  private layer = React.createRef<HTMLDivElement>();
  private templates = React.createRef<HTMLDivElement>();

  componentDidMount(): void {
    if (this.props.state.actionCounter === 1) this.dealNextFrame();
  }

  getSnapshotBeforeUpdate(prev: TileFlightsProps): Snapshot | null {
    const { state, frame, timing } = this.props;
    if (!timing) return null;
    const empty: Snapshot = { drafted: [], marker: null, spilled: [], tiled: [] };

    if (frame && frame !== prev.frame && frame.kind === 'tiles') {
      if (frame.placements.length === 0) return null;
      return { ...empty, tiled: frame.placements.map((pl) => rectOf(spots.line(pl.playerIndex, pl.row, 0))) };
    }

    const action = state.lastAction;
    const isNextMove =
      action !== null &&
      state.gameId === prev.state.gameId &&
      state.round === prev.state.round &&
      action.id === prev.state.actionCounter + 1;
    if (!isNextMove) return null;

    if (action.source.kind === 'center') {
      const from = rectOf(spots.center(action.color));
      const jokerFrom = action.withJokers ? rectOf(spots.center('joker')) : null;
      const marker = action.tookFirstMarker ? rectOf(spots.center('first')) : null;
      const jokersTaken = action.withJokers
        ? prev.state.center.filter((t) => t === 'joker').length
        : 0;
      const regTaken = action.count - jokersTaken;
      const drafted: Departure[] = [
        ...(jokerFrom ? Array.from({ length: jokersTaken }, () => ({ color: 'joker' as FloorItem, from: jokerFrom })) : []),
        ...(from ? Array.from({ length: regTaken }, () => ({ color: action.color, from })) : []),
      ];
      return {
        ...empty,
        drafted,
        marker: marker && { color: 'first', from: marker },
      };
    }

    const factory = action.source.index;
    const leaving = (prev.state.factories[factory] ?? []).flatMap((color, i) => {
      const from = rectOf(spots.factoryTile(factory, i));
      return from ? [{ color, from }] : [];
    });
    const isTaken = (color: FloorItem) =>
      color === action.color || (Boolean(action.withJokers) && color === 'joker');
    const drafted = leaving.filter((t) => isTaken(t.color));
    if (action.withJokers) {
      drafted.sort((a, b) => (a.color === 'joker' ? 0 : 1) - (b.color === 'joker' ? 0 : 1));
    }
    return {
      ...empty,
      drafted,
      spilled: action.spilledToCenter.length > 0 ? leaving.filter((t) => !isTaken(t.color)) : [],
    };
  }

  componentDidUpdate(prev: TileFlightsProps, _state: unknown, snapshot: Snapshot | null): void {
    const { state, frame } = this.props;
    const isNewDeal =
      state.phase === 'drafting' &&
      state.lastAction === null &&
      (state.gameId !== prev.state.gameId ? state.actionCounter === 1 : state.round === prev.state.round + 1);
    if (isNewDeal) this.dealNextFrame();
    if (!snapshot) return;
    if (snapshot.tiled.length > 0 && frame) this.playWallTiles(frame, snapshot.tiled);
    else this.playDraft(prev.state, snapshot);
  }

  private playDraft(before: GameState, { drafted, marker, spilled }: Snapshot): void {
    const { state, timing } = this.props;
    const action = state.lastAction;
    if (!action || !timing) return;
    const actor = action.actorIndex;
    const playerBefore = before.players[actor];

    // Fill the line right to left, then the Floor (absorbing the first Floor item into an active Shield).
    const landing: string[] = [];
    let floorSlot = playerBefore.floor.length;
    let shieldReady =
      playerBefore.floorShield === 'ready' ||
      (action.source.kind === 'factory' && before.factorySpecials?.[action.source.index]?.kind === 'floor_shield');
    const nextFloorSpot = (): string => {
      if (shieldReady) {
        shieldReady = false;
        return spots.floorShield(actor);
      }
      return spots.floor(actor, floorSlot++);
    };

    const markerSpot = marker ? nextFloorSpot() : null;
    if (action.target.kind === 'line') {
      const line = playerBefore.patternLines[action.target.row];
      for (let i = line.count; i < line.capacity && landing.length < drafted.length; i++) {
        landing.push(spots.line(actor, action.target.row, i));
      }
    }
    while (landing.length < drafted.length) landing.push(nextFloorSpot());

    // When the actor's board isn't on screen, their tiles go to their card at the top
    const boardShown = findSpot(spots.floor(actor, 0)) !== null;
    drafted.forEach((tile, i) => {
      this.fly(tile, boardShown ? landing[i] : spots.player(actor), i * timing.stagger, boardShown);
    });
    if (marker && markerSpot) {
      this.fly(marker, boardShown ? markerSpot : spots.player(actor), drafted.length * timing.stagger, boardShown);
    }
    if (!boardShown) this.bump(spots.player(actor), timing.flight);

    spilled.forEach((tile, i) => {
      const isNewColor = tile.color !== 'first' && !before.center.includes(tile.color);
      this.fly(tile, spots.center(tile.color), i * timing.stagger, isNewColor);
    });
  }

  private playWallTiles(frame: PlaybackFrame, from: (DOMRect | null)[]): void {
    const { timing } = this.props;
    if (!timing) return;
    frame.placements.forEach((pl, i) => {
      const start = from[i];
      if (!start) {
        this.bump(spots.player(pl.playerIndex), 0);
        return;
      }
      const target = spots.wall(pl.playerIndex, pl.row, pl.col);
      const flight = timing.step * 0.5;
      this.fly({ color: pl.color, from: start }, target, 0, true, flight);
      this.showPoints(target, pl.points, flight);
    });
  }

  /** Wait for the factories to be measured and sized, which still happens before the next paint. */
  private dealNextFrame(): void {
    requestAnimationFrame(() => this.deal());
  }

  /** New factory tiles arrive from the bag, one display after another. */
  private deal(): void {
    const { state, timing } = this.props;
    const bag = rectOf(spots.bag);
    if (!timing || !bag) return;
    state.factories.forEach((tiles, f) => {
      tiles.forEach((_, i) => {
        const el = findSpot(spots.factoryTile(f, i));
        const rect = el?.getBoundingClientRect();
        if (!el || !rect || rect.width === 0) return;
        const dx = bag.left + bag.width / 2 - rect.left - rect.width / 2;
        const dy = bag.top + bag.height / 2 - rect.top - rect.height / 2;
        el.animate(
          [
            { transform: `translate(${dx}px, ${dy}px) scale(0.3)`, opacity: 0 },
            { opacity: 1, offset: 0.3 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: timing.flight, delay: f * timing.stagger + i * 12, easing: EASE, fill: 'backwards' }
        );
      });
    });
  }

  private fly(tile: Departure, target: string, delay: number, hideTarget: boolean, duration?: number): void {
    const { timing } = this.props;
    const layer = this.layer.current;
    const template = this.templates.current?.querySelector(`[data-template="${tile.color}"]`);
    const el = findSpot(target);
    const to = rectOf(target);
    if (!timing || !layer || !template || !el || !to) return;

    const time = duration ?? timing.flight;
    const size = Math.min(tile.from.width, tile.from.height);
    const endSize = Math.min(to.width, to.height, size * 1.6);
    const node = template.cloneNode(true) as HTMLElement;
    node.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;transform-origin:0 0`;
    layer.append(node);

    const startX = tile.from.left + (tile.from.width - size) / 2;
    const startY = tile.from.top + (tile.from.height - size) / 2;
    const endX = to.left + (to.width - endSize) / 2;
    const endY = to.top + (to.height - endSize) / 2;
    const lift = Math.min(28, Math.hypot(endX - startX, endY - startY) * 0.12);
    node
      .animate(
        [
          { transform: `translate(${startX}px, ${startY}px) scale(1)` },
          {
            transform: `translate(${(startX + endX) / 2}px, ${(startY + endY) / 2 - lift}px) scale(${((1 + endSize / size) / 2) * 1.12})`,
          },
          { transform: `translate(${endX}px, ${endY}px) scale(${endSize / size})` },
        ],
        { duration: time, delay, easing: EASE, fill: 'both' }
      )
      .finished.then(
        () => node.remove(),
        () => node.remove()
      );

    // The real tile is already in place: keep it out of sight until the travelling one arrives
    if (hideTarget) {
      el.firstElementChild?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: delay + time });
    }
  }

  private bump(target: string, delay: number): void {
    findSpot(target)?.animate(
      [{ transform: 'none' }, { transform: 'scale(1.06)' }, { transform: 'none' }],
      { duration: 260, delay, easing: 'ease-out' }
    );
  }

  private showPoints(target: string, points: number, delay: number): void {
    const { timing } = this.props;
    const layer = this.layer.current;
    const to = rectOf(target);
    if (!timing || !layer || !to) return;
    const label = document.createElement('span');
    label.className = 'tile-points';
    label.textContent = `+${points}`;
    label.style.left = `${to.left + to.width / 2}px`;
    label.style.top = `${to.top}px`;
    layer.append(label);
    label
      .animate(
        [
          { transform: 'translate(-50%, -20%) scale(0.6)', opacity: 0 },
          { transform: 'translate(-50%, -60%) scale(1.1)', opacity: 1, offset: 0.25 },
          { transform: 'translate(-50%, -70%) scale(1)', opacity: 1, offset: 0.7 },
          { transform: 'translate(-50%, -110%) scale(1)', opacity: 0 },
        ],
        { duration: timing.step, delay, easing: 'ease-out', fill: 'both' }
      )
      .finished.then(
        () => label.remove(),
        () => label.remove()
      );
  }

  render(): React.ReactNode {
    const colors: FloorItem[] = [...ALL_TILES, 'first'];
    return (
      <div aria-hidden="true" data-flights>
        <div ref={this.templates} hidden>
          {colors.map((color) => (
            <span key={color} data-template={color}>
              <AzulejoTile color={color} size="fill" />
            </span>
          ))}
        </div>
        <div ref={this.layer} className="fixed inset-0 z-40 overflow-hidden pointer-events-none" />
      </div>
    );
  }
}
