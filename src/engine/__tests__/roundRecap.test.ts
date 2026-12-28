import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RoundRecapModal } from '../../components/RoundRecapModal';
import type { GameState } from '../../types/game';
import { applyDraftMove, continueFromRoundRecap, createNewGame } from '../gameReducer';
import { buildRoundFrames } from '../roundPlayback';

/** The state before and after the last draft of a round in which player 2 takes the First Player marker. */
function endRound(setUp: (s: GameState) => void = () => {}): { prev: GameState; recap: GameState } {
  const prev = createNewGame({ mode: 'pass_and_play', variant: 'standard', playerCount: 2, seed: 3 });
  prev.factories = prev.factories.map(() => []);
  prev.center = ['red'];
  prev.centerHasFirstMarker = true;
  prev.activePlayerIndex = 1;
  setUp(prev);
  const recap = applyDraftMove(prev, { source: { kind: 'center' }, color: 'red', target: { kind: 'line', row: 4 } });
  return { prev, recap };
}

const render = (state: GameState) =>
  renderToStaticMarkup(createElement(RoundRecapModal, { state, canContinue: true, onContinue: () => {} }));

const showsMarker = ({ prev, recap }: ReturnType<typeof endRound>) =>
  buildRoundFrames(recap, prev).some((f) => f.state.players.some((p) => p.hasFirstMarker));

describe('round recap', () => {
  it('says who goes first while the match goes on', () => {
    const round = endRound();
    expect(render(round.recap)).toContain('1st next round');
    expect(render(round.recap)).toContain('goes first in Round 2');
    expect(showsMarker(round)).toBe(true);
  });

  it('does not mention a next round once a row is complete', () => {
    const round = endRound((s) => {
      s.players[0].wall[0] = ['blue', 'yellow', 'red', 'black', 'teal'];
    });
    expect(round.recap.lastRoundRecap!.summaries[1].tookFirstMarker).toBe(true);
    expect(render(round.recap)).toContain('Reveal Final Scores');
    expect(render(round.recap)).not.toMatch(/next round|goes first|Start Round/);
    expect(showsMarker(round)).toBe(false);
  });

  it('does not mention a next round when no tiles are left to deal', () => {
    const round = endRound((s) => {
      s.bag = [];
      s.lid = [];
    });
    expect(continueFromRoundRecap(round.recap).phase).toBe('game_over');
    expect(render(round.recap)).toContain('no tiles left to deal');
    expect(render(round.recap)).not.toMatch(/next round|goes first|Start Round/);
    expect(showsMarker(round)).toBe(false);
  });
});
