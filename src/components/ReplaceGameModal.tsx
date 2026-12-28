import React from 'react';
import { useLocale } from '../i18n';
import { ModalDialog } from './ModalDialog';

interface ReplaceGameModalProps {
  open: boolean;
  /** False when every save slot is taken, since saving would drop the oldest one. */
  canSave: boolean;
  onSaveAndStart: () => void;
  onStartWithoutSaving: () => void;
  onClose: () => void;
}

export const ReplaceGameModal: React.FC<ReplaceGameModalProps> = ({
  open,
  canSave,
  onSaveAndStart,
  onStartWithoutSaving,
  onClose,
}) => {
  const pt = useLocale() === 'pt-BR';
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Substituir a partida atual?' : 'Replace your current match?'}
      subtitle={
        pt
          ? 'Você tem uma partida em andamento neste aparelho.'
          : 'You have a match in progress on this device.'
      }
      maxWidthClass="max-w-md"
    >
      <div className="flex flex-col gap-2 text-sm">
        {!canSave && (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {pt
              ? 'Todos os espaços de salvamento estão ocupados. Apague um em Jogos Salvos para guardar esta partida.'
              : 'All save slots are in use. Delete one under Saves to keep this match.'}
          </p>
        )}
        <button
          type="button"
          disabled={!canSave}
          onClick={onSaveAndStart}
          className="px-4 py-2.5 rounded-xl font-bold cursor-pointer disabled:opacity-40"
          style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
        >
          {pt ? 'Salvar e continuar' : 'Save it and continue'}
        </button>
        <button
          type="button"
          onClick={onStartWithoutSaving}
          className="px-4 py-2.5 rounded-xl font-semibold border border-rose-400/50 text-rose-400 cursor-pointer"
        >
          {pt ? 'Substituir sem salvar' : 'Replace without saving'}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2.5 rounded-xl font-semibold border cursor-pointer"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          {pt ? 'Cancelar' : 'Cancel'}
        </button>
      </div>
    </ModalDialog>
  );
};
