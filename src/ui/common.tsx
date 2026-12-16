import type { ReactNode } from 'react';
import { useApp } from './AppContext';
import { starBalance } from '../state/schema';

export function TopBar({ title, back, right }: { title: string; back?: () => void; right?: ReactNode }) {
  const { profile } = useApp();
  return (
    <header className="topbar">
      {back ? <button className="icon-btn" onClick={back} aria-label="Volver">←</button> : <span className="brand-mini">✦</span>}
      <h1>{title}</h1>
      <div className="topbar-right">
        {right}
        <span className="stars-pill" aria-label={`${starBalance(profile)} estrellas`}>⭐ {starBalance(profile)}</span>
      </div>
    </header>
  );
}

export function Modal({ children, onClose, label }: { children: ReactNode; onClose: () => void; label: string }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={label} onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

export function StorageWarning() {
  const { persistent } = useApp();
  if (persistent) return null;
  return <div className="banner warn" role="status">Este navegador no deja guardar: el progreso se perderá al cerrar. Probá sin modo privado o exportá el progreso desde la zona adulta.</div>;
}
