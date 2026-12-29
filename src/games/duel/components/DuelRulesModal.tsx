import React from 'react';
import { ModalDialog } from '../../../components/ModalDialog';
import { useLocale } from '../../../i18n';

interface DuelRulesModalProps {
  open: boolean;
  onClose: () => void;
}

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
          body: 'Escolha uma ação: (1) Instalar Placa de Cúpula (2 por rodada nas Rodadas 1–4, grátis do mercado ou -1 pt do baralho, podendo girar 90°); (2) Pegar uma cor do ☀️ Sol de qualquer Fábrica — as sobras nas 4 Fábricas Pequenas são empilhadas na 🌙 Lua na ordem que você escolher! (3) Coletar uma cor do TOPO das pilhas da 🌙 Lua (mais todas dessa cor na Lua Grande); (4) Pegar uma Ficha Bônus revelada quando uma Fábrica Pequena esvazia (até 2 por rodada); ou (5) Passar após usar suas fichas de Cúpula.',
        },
        {
          title: '3. Linhas 1–6, Fichas Bônus & Peça Inicial',
          body: 'Coloque todas as peças coletadas em uma única Linha de Padrão (1 a 6). Sobras vão para Peças Quebradas (-1, -2, -3, -4, máx -10). Ser o primeiro a pegar do Sol da Fábrica Grande entrega a Peça Inicial (-2 pts separados das quebradas, mas ganha desempates!). No fim da rodada, 2 Fichas Bônus da cor da linha ou 3 quaisquer completam automaticamente espaços faltantes em linhas já iniciadas!',
        },
        {
          title: '4. Cúpulas Curinga & Especiais (✦)',
          body: 'Cada linha completa envia 1 peça para um espaço da mesma cor ou 🌈 Curinga naquela linha (cores repetidas na mesma linha/coluna são permitidas!), pontuando conexões horizontais e verticais. Quando os 3 espaços coloridos de uma Cúpula Especial forem preenchidos, uma Peça Especial dourada (✦) entra automaticamente e pontua suas conexões imediatamente!',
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
          body: 'Pick one action: (1) Claim a Dome-Plate (2 per round in Rounds 1–4; free from the 3 face-up plates or -1 pt from the deck, freely rotatable); (2) Draft one color from any Factory’s ☀️ Sun — leftover tiles on the 4 Small Factories stack onto its 🌙 Moon in the order you choose! (3) Collect one color from the TOP of all Small Moon stacks plus all matching tiles on the unstacked Large Moon; (4) Claim a revealed Bonus Chip once a Small Factory empties (up to 2 per round); or (5) Pass once your Dome tokens are spent.',
        },
        {
          title: '3. Lines 1–6, Bonus Chips & Starting Player',
          body: 'Place all drafted tiles into one Pattern Line (lengths 1–6). Overflow goes to Broken Tiles (-1, -2, -3, -4; max -10). First to draft the Large Factory’s Sun takes the Starting Player token (-2 pts separate from Broken Tiles, and wins final tie-breakers!). During Dome-Tiling, 2 matching Bonus Chips or any 3 chips automatically fill missing tiles on started lines!',
        },
        {
          title: '4. Joker & Special (✦) Dome-Plates',
          body: 'Each completed line places 1 tile onto a matching color or 🌈 Joker space in that row (duplicate colors in a row or column ARE allowed!), scoring connected horizontal & vertical chains. When all 3 colored spaces on a Special Dome-Plate are filled, a gold Special Tile (✦) auto-places into the star space and scores immediately!',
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
        {sections.map((sec) => (
          <div
            key={sec.title}
            className="rounded-xl p-3 border"
            style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}
          >
            <h3 className="font-bold text-sm mb-1" style={{ color: 'var(--text-primary)' }}>
              {sec.title}
            </h3>
            <p>{sec.body}</p>
          </div>
        ))}
      </div>
    </ModalDialog>
  );
};
