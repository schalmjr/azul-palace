import React from 'react';
import { getLocale } from '../i18n';

/** Keeps an unexpected render error from leaving a blank page. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const pt = getLocale() === 'pt-BR';
    return (
      <main role="alert" className="min-h-[100dvh] flex flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-2xl font-display font-bold">{pt ? 'Algo deu errado' : 'Something went wrong'}</h1>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          {pt
            ? 'Recarregue a página para voltar ao início. Suas partidas salvas continuam neste aparelho.'
            : 'Reload the page to get back to Home. Your saved matches are still on this device.'}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-5 py-2.5 rounded-xl font-bold text-sm shadow-lg cursor-pointer"
          style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
        >
          {pt ? 'Recarregar' : 'Reload'}
        </button>
      </main>
    );
  }
}
