import React from 'react';
import { ModalDialog } from '../../../components/ModalDialog';
import { useLocale } from '../../../i18n';
import {
  DuelCeilingFigure,
  DuelFactoryFigure,
  DuelLinesFigure,
  DuelPlatesFigure,
  DuelTabletsFigure,
} from './DuelRulesFigures';

interface DuelRulesModalProps {
  open: boolean;
  onClose: () => void;
}

/** Pictures for each section below, in order. */
const SECTION_FIGURES: readonly React.ReactNode[] = [
  <DuelCeilingFigure />,
  <DuelFactoryFigure />,
  <DuelLinesFigure />,
  <DuelPlatesFigure />,
  <DuelTabletsFigure />,
];

export const DuelRulesModal: React.FC<DuelRulesModalProps> = ({ open, onClose }) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';

  const sections = pt
    ? [
        {
          title: '1. Duelo em 5 Rodadas (Começando com 5 pts)',
          body: 'Em Azul Duelo, dois mestres constroem seu próprio teto 6×6 usando 9 Placas de Cúpula 2×2 ao longo de 5 rodadas exatas. No início, o Jogador 2 instala a 1ª Placa de Cúpula e depois o Jogador 1.',
        },
        {
          title: '2. Ações no Seu Turno',
          body: 'Escolha uma ação: (1) Instalar Placa de Cúpula (2 por rodada nas Rodadas 1–4, grátis entre as abertas, ou pague 1 pt por placa para comprar quantas quiser do baralho fechado, olhe só quando parar, fique com uma e devolva as outras ao fundo; podendo girar 90°); (2) Pegar uma cor do ☀️ Sol de qualquer Fábrica — as sobras nas 4 Fábricas Pequenas são empilhadas na 🌙 Lua na ordem que você escolher! (3) Coletar uma cor do TOPO das pilhas da 🌙 Lua (mais todas dessa cor na Lua Grande); (4) Pegar uma Ficha Bônus revelada quando uma Fábrica Pequena esvazia (até 2 por rodada). Você só passa quando nenhuma dessas ações é possível.',
        },
        {
          title: '3. Linhas 1–6, Fichas Bônus & Peça Inicial',
          body: 'Coloque todas as peças coletadas em uma única Linha de Padrão (1 a 6). Sobras vão para Peças Quebradas (-1, -2, -3, -4, máx -10). O primeiro a pegar peças da Lua da Fábrica Grande leva a Peça Inicial (-2 pts separados das quebradas, mas ganha desempates!). No fim da rodada, 2 Fichas Bônus da cor da linha ou 3 quaisquer completam automaticamente espaços faltantes em linhas já iniciadas!',
        },
        {
          title: '4. Cúpulas Curinga & Especiais (✦)',
          body: 'Cada linha completa envia 1 peça para um espaço da mesma cor ou 🌈 Curinga naquela linha (cores repetidas na mesma linha/coluna são permitidas!), pontuando conexões horizontais e verticais. Se as 3 cúpulas da linha já estão instaladas e nenhuma tem espaço para a cor, todas as peças dessa linha, completa ou não, vão para Peças Quebradas. Quando os 3 espaços coloridos de uma Cúpula Especial forem preenchidos, uma Peça Especial dourada (✦) entra automaticamente e vale os pontos da linha em que está: 1 na linha 1 até 6 na linha 6. Ela não pontua conexões, mas conta como conectada para as peças colocadas depois.',
        },
        {
          title: '5. Tábuas de Pontuação Final',
          body: 'Após a 5ª rodada, some os pontos das 3 Tábuas de Pontuação da partida (Colunas, Linhas, Diagonais, Cúpulas de Canto, Borda Real, etc.). Quem tiver mais pontos vence; em empate, vence quem estiver com a Peça Inicial!',
        },
      ]
    : [
        {
          title: '1. Five-Round Head-to-Head Duel (Start at 5 pts)',
          body: 'Two master artists design their own 6×6 palace ceiling out of nine 2×2 Dome-Plates across exactly 5 rounds. At setup, Player 2 installs their first Dome-Plate, then Player 1.',
        },
        {
          title: '2. Actions on Your Turn',
          body: 'Pick one action: (1) Claim a Dome-Plate (2 per round in Rounds 1–4; free from the face-up plates, or pay 1 pt per plate to draw as many as you like from the face-down deck, look only once you stop, keep one and return the rest to the bottom; freely rotatable); (2) Draft one color from any Factory’s ☀️ Sun — leftover tiles on the 4 Small Factories stack onto its 🌙 Moon in the order you choose! (3) Collect one color from the TOP of all Small Moon stacks plus all matching tiles on the unstacked Large Moon; (4) Claim a revealed Bonus Chip once a Small Factory empties (up to 2 per round). You pass only when none of these actions is possible.',
        },
        {
          title: '3. Lines 1–6, Bonus Chips & Starting Player',
          body: 'Place all drafted tiles into one Pattern Line (lengths 1–6). Overflow goes to Broken Tiles (-1, -2, -3, -4; max -10). The first player to take tiles from the Large Factory’s Moon takes the Starting Player token (-2 pts separate from Broken Tiles, and wins final tie-breakers!). During Dome-Tiling, 2 matching Bonus Chips or any 3 chips automatically fill missing tiles on started lines!',
        },
        {
          title: '4. Joker & Special (✦) Dome-Plates',
          body: 'Each completed line places 1 tile onto a matching color or 🌈 Joker space in that row (duplicate colors in a row or column ARE allowed!), scoring connected horizontal & vertical chains. If all 3 domes in that row are placed and none has room for the color, every tile on that line, complete or not, goes to Broken Tiles. When all 3 colored spaces on a Special Dome-Plate are filled, a gold Special Tile (✦) auto-places into the star space and scores the points of its row: 1 in row 1 up to 6 in row 6. It does not score for connections, but later tiles count it as connected.',
        },
        {
          title: '5. Endgame Scoring Tablets',
          body: 'After Round 5, add the 3 active Scoring Tablets (Columns, Rows, Diagonals, Corner Domes, Royal Border, etc.). Highest score wins — ties go to the holder of the Starting Player token!',
        },
      ];

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Regras — Azul Duelo (2025)' : 'Rules — Azul Duel (2025)'}
      subtitle={pt ? 'Guia oficial da edição exclusiva para 2 jogadores' : 'Official quick guide to the 2-player standalone edition'}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-3 text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        {sections.map((sec, i) => (
          <div
            key={sec.title}
            className="rounded-xl p-3 border"
            style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}
          >
            <h3 className="font-bold text-sm mb-1" style={{ color: 'var(--text-primary)' }}>
              {sec.title}
            </h3>
            {SECTION_FIGURES[i]}
            <p>{sec.body}</p>
          </div>
        ))}
      </div>
    </ModalDialog>
  );
};
