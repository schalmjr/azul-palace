import React from 'react';
import { useLocale } from '../i18n';
import { AzulejoTile } from './AzulejoTile';
import { ModalDialog } from './ModalDialog';
import {
  AdjacencyExample,
  BonusExample,
  CrystalFigure,
  DoubleMarkerFigure,
  DraftFigure,
  FloorFigure,
  GrayWallFigure,
  JokerFigure,
  TilingFigure,
} from './RulesFigures';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ open, onClose }) => {
  const pt = useLocale() === 'pt-BR';

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Como Jogar Azul' : 'How to Play Azul'}
      subtitle={
        pt
          ? 'Referência rápida das regras oficiais do Palácio Real de Évora'
          : 'Quick reference for the official rules of the Royal Palace of Évora'
      }
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        <section>
          <h2 className="text-base font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
            {pt ? '1. Fase de Oferta (Escolher Azulejos)' : '1. Factory Offer (Drafting Tiles)'}
          </h2>
          <DraftFigure />
          <ul className="list-disc pl-5 space-y-1">
            <li>
              {pt
                ? 'No seu turno, pegue TODOS os azulejos de UMA cor de uma Fábrica (os restantes vão para o Centro) OU pegue TODOS de uma cor do Centro.'
                : 'On your turn, take ALL tiles of ONE color from a single Factory Display (moving leftovers to the Center), OR take ALL tiles of ONE color from the Center.'}
            </li>
            <li>
              {pt
                ? 'O primeiro jogador a pegar do Centro em cada rodada também leva o Marcador ① para o Chão (-1 ponto, mas garante jogar primeiro na próxima rodada).'
                : 'The first player to draft from the Center each round also takes the ① First Player Marker onto their Floor (-1 point, and you start next round).'}
            </li>
            <li>
              {pt
                ? 'Coloque os azulejos em UMA Linha de Padrão (capacidade 1 a 5). Uma linha só aceita uma cor por vez e não pode repetir uma cor já colocada naquela mesma linha da Parede.'
                : 'Place drafted tiles onto ONE Pattern Line (holding 1 to 5 tiles). Each line holds one color at a time and cannot take a color already tiled in that row of your Wall.'}
            </li>
            <li>
              {pt
                ? 'Qualquer azulejo que sobrar (ou se você escolher o Chão) vai para a Linha do Chão e gera penalidade (-1, -1, -2, -2, -2, -3, -3).'
                : 'Overflow tiles (or tiles placed directly on the Floor) fill the Floor Line slots for penalties (-1, -1, -2, -2, -2, -3, -3).'}
            </li>
          </ul>
          <FloorFigure
            items={['first', 'red']}
            caption={
              pt
                ? 'A Linha do Chão: cada espaço ocupado tira os pontos marcados embaixo dele.'
                : 'The Floor Line: each occupied space costs the points shown under it.'
            }
          />
        </section>

        <section>
          <h2 className="text-base font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
            {pt ? '2. Azulejamento da Parede & Adjacência' : '2. Wall-Tiling & Adjacency Scoring'}
          </h2>
          <p className="mb-2">
            {pt
              ? 'Quando todas as Fábricas e o Centro ficarem vazios, cada Linha de Padrão completa move 1 azulejo para a Parede (de cima para baixo). A pontuação depende dos vizinhos conectados:'
              : 'Once every Factory and the Center are empty, each full Pattern Line slides 1 tile onto your Wall (top to bottom). Scoring rewards connected neighbors:'}
          </p>
          <TilingFigure />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div className="p-2.5 rounded-xl border flex sm:flex-col items-center gap-3" style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <AdjacencyExample kind="isolated" />
              <div>
              <strong style={{ color: 'var(--text-primary)' }}>{pt ? 'Isolado = +1 pt' : 'Isolated = +1 pt'}</strong>
              <p className="mt-1">{pt ? 'Sem vizinhos tocando horizontalmente ou verticalmente.' : 'No touching horizontal or vertical neighbors.'}</p>
              </div>
            </div>
            <div className="p-2.5 rounded-xl border flex sm:flex-col items-center gap-3" style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <AdjacencyExample kind="run" />
              <div>
              <strong style={{ color: 'var(--text-primary)' }}>{pt ? '1 Direção = Tamanho' : '1 Direction = Run Length'}</strong>
              <p className="mt-1">{pt ? 'Conte todos os azulejos contínuos nessa linha ou coluna.' : 'Count all contiguous tiles in that row or column.'}</p>
              </div>
            </div>
            <div className="p-2.5 rounded-xl border flex sm:flex-col items-center gap-3" style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <AdjacencyExample kind="both" />
              <div>
              <strong className="text-emerald-400">{pt ? 'Ambas = Soma!' : 'Both = Sum Both!'}</strong>
              <p className="mt-1">{pt ? 'Se conectar linha E coluna, o novo azulejo conta nas DUAS!' : 'Connects horizontally AND vertically? The new tile scores in BOTH runs!'}</p>
              </div>
            </div>
          </div>
        </section>

        <section>
          <h2 className="text-base font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
            {pt ? '3. Fim de Jogo & Bônus Reais' : '3. Game End & End-Game Bonuses'}
          </h2>
          <p className="mb-2">
            {pt
              ? 'O jogo termina ao final da rodada em que qualquer jogador completar pelo menos 1 linha horizontal de 5 azulejos na Parede:'
              : 'The game ends after any round in which at least one player completes a full horizontal row of 5 tiles on their Wall:'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center text-xs">
            <div className="p-2.5 rounded-xl border" style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <BonusExample kind="row" />
              <div className="text-lg font-display font-bold" style={{ color: 'var(--accent-primary)' }}>+2</div>
              <div>{pt ? 'por Linha completa' : 'per Complete Row'}</div>
            </div>
            <div className="p-2.5 rounded-xl border" style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <BonusExample kind="column" />
              <div className="text-lg font-display font-bold" style={{ color: 'var(--accent-primary)' }}>+7</div>
              <div>{pt ? 'por Coluna completa' : 'per Complete Column'}</div>
            </div>
            <div className="p-2.5 rounded-xl border" style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <BonusExample kind="color" />
              <div className="text-lg font-display font-bold" style={{ color: 'var(--accent-primary)' }}>+10</div>
              <div>{pt ? 'por Cor completa (5)' : 'per Full Color (5)'}</div>
            </div>
          </div>
        </section>

        <section>
          <h2 className="text-base font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
            {pt ? '4. Os 5 Azulejos & Parede Cinza (Variante)' : '4. The 5 Azulejos & Gray Wall Variant'}
          </h2>
          <div className="flex items-center gap-2 my-2 flex-wrap">
            {(['blue', 'yellow', 'red', 'black', 'teal', 'first'] as const).map((c) => (
              <AzulejoTile key={c} color={c} size="sm" />
            ))}
          </div>
          <p className="text-xs">
            {pt
              ? 'Na Parede Cinza (lado B do tabuleiro), você escolhe em qual coluna colocar cada azulejo completado — desde que nenhuma linha ou coluna repita a mesma cor! Se ninguém mais conseguir completar uma linha, a partida também termina ao final da rodada.'
              : 'On the Gray Artisan Wall (B-side of the board), you freely choose which column to place each completed tile — as long as no row or column repeats a color! If nobody can complete a row anymore, the match also ends after that round.'}
          </p>
          <GrayWallFigure />
        </section>

        <section>
          <h2 className="text-base font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
            {pt ? '5. Expansão Mosaico de Cristal' : '5. Crystal Mosaic Expansion'}
          </h2>
          <CrystalFigure />
          <ul className="list-disc pl-5 space-y-1">
            <li>
              {pt
                ? 'Você escolhe a coluna de cada azulejo, como na Parede Cinza, mas os espaços coloridos só aceitam a própria cor.'
                : 'You choose the column for each tile, as on the Gray Wall, but colored spaces only take their own color.'}
            </li>
            <li>
              {pt
                ? 'Espaços em Dobro: um azulejo colocado em um espaço ×2 vale o dobro dos pontos.'
                : 'Double Spaces: a tile placed on a ×2 space scores double its points.'}
            </li>
            <li>
              {pt
                ? 'Superbônus: +3 por linha, +10 por coluna e +12 por cor completa.'
                : 'Big Bonuses: +3 per row, +10 per column, and +12 per full color.'}
            </li>
            <li>
              {pt
                ? 'O Chão é mais leve nos dois tabuleiros (-1, 0, -1, -2, -1, -2, -3).'
                : 'The Floor Line is gentler on both boards (-1, 0, -1, -2, -1, -2, -3).'}
            </li>
          </ul>
          <FloorFigure variant="crystal_double" />
        </section>

        <section>
          <h2 className="text-base font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
            {pt ? '6. Expansões Opcionais (Combináveis com Qualquer Tabuleiro)' : '6. Optional Expansions (Mix with Any Board)'}
          </h2>
          <div className="space-y-2.5 text-xs">
            <div className="p-2.5 rounded-xl border" style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-2 mb-1">
                <AzulejoTile color="joker" size="xs" />
                <strong className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  {pt ? 'Azulejos Coringa (Joker Tiles)' : 'Joker Tiles'}
                </strong>
              </div>
              <JokerFigure />
              <p>
                {pt
                  ? 'Substituem 5 azulejos (2 jogadores) ou 10 azulejos (3–4 jogadores) na sacola. Você pode pegar Coringas sozinhos ou combinados com outra cor da mesma fonte. Ao completar uma linha com Coringa, ele vai para a parede (espaço livre se for só Coringas, ou espaço da cor misturada na Parede Padrão). Na pontuação final, Coringas contam para linhas e colunas, mas não contam para o bônus de 5 cores.'
                  : 'Replaces 5 tiles (2 players) or 10 tiles (3–4 players) in the bag. Take Jokers alone or paired with all tiles of one other color from the same source. When a line with a Joker completes, the Joker moves to your wall (any open cell if Joker-only, or the mixed color’s space on the Standard Wall). Jokers count toward rows and columns, but never toward 5-of-a-color sets.'}
              </p>
            </div>

            <div className="p-2.5 rounded-xl border" style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <strong className="text-sm block mb-1" style={{ color: 'var(--text-primary)' }}>
                ✦ {pt ? 'Fábricas Especiais (Master Chocolatier)' : 'Special Factories (Master Chocolatier)'}
              </strong>
              <p className="mb-1">
                {pt
                  ? 'A cada rodada, 2/3/4 Fábricas (conforme o nº de jogadores) revelam poderes especiais:'
                  : 'Each round, 2/3/4 Factories (matching player count) flip face-up with special powers:'}
              </p>
              <ul className="space-y-1.5 mt-2">
                <li className="flex items-center gap-2.5">
                  <strong className="surface-coaster rounded-full w-12 h-12 shrink-0 flex items-center justify-center text-center leading-tight" style={{ color: 'var(--text-primary)' }}>+1</strong>
                  <span>{pt ? 'Recebe 1 azulejo extra da sacola (5 no total).' : 'Draws 1 extra tile from the bag (5 total).'}</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <strong className="surface-coaster rounded-full w-12 h-12 shrink-0 flex items-center justify-center text-center leading-tight" style={{ color: 'var(--text-primary)' }}>🧲</strong>
                  <span>{pt ? 'Atrai 1 azulejo da sua cor de cada fábrica vizinha.' : 'Pulls 1 tile of its color from each adjacent factory.'}</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <strong className="surface-coaster rounded-full w-12 h-12 shrink-0 flex items-center justify-center text-center leading-tight" style={{ color: 'var(--text-primary)' }}>📌 {pt ? 'Fica' : 'Keep'}</strong>
                  <span>{pt ? 'As sobras permanecem nesta fábrica em vez de ir ao Centro.' : 'Leftovers stay on this coaster instead of spilling to the Center.'}</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <strong className="surface-coaster rounded-full w-12 h-12 shrink-0 flex items-center justify-center text-center leading-tight" style={{ color: 'var(--text-primary)' }}>⇄ {pt ? 'Dividir' : 'Split'}</strong>
                  <span>{pt ? 'Você distribui as sobras para as fábricas vizinhas (sem separar cores iguais).' : 'Move leftovers to the left and/or right factories without splitting same colors.'}</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <strong className="surface-coaster rounded-full w-12 h-12 shrink-0 flex items-center justify-center text-center leading-tight" style={{ color: 'var(--text-primary)' }}>🛡0</strong>
                  <span>{pt ? 'Concede um Escudo de Chão que absorve o 1º item do Chão sem penalidade na rodada.' : 'Grants a 0-penalty Floor Shield that absorbs your first Floor item this round.'}</span>
                </li>
              </ul>
            </div>

            <div className="p-2.5 rounded-xl border" style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <strong className="text-sm block mb-1" style={{ color: 'var(--text-primary)' }}>
                ×2 {pt ? 'Marcadores de Pontuação em Dobro' : 'Double-Score Markers'}
              </strong>
              <DoubleMarkerFigure />
              <p>
                {pt
                  ? '5 marcadores ×2 compartilhados (um de cada cor). O azulejamento ocorre em ordem horária a partir do 1º Jogador. Uma vez por partida, ao colocar um azulejo na parede, você pode reivindicar o marcador daquela cor (se disponível) para dobrar os pontos da jogada — cumulativo com os espaços ×2 do Mosaico de Cristal!'
                  : '5 shared color ×2 markers sit beside the table, and wall-tiling resolves clockwise from the First Player. Once per match, when placing a tile on your wall, you may claim the matching color’s available marker to double that placement’s score — stacking with Crystal ×2 spaces!'}
              </p>
            </div>
          </div>
        </section>
      </div>
    </ModalDialog>
  );
};
