import { useEffect, type ReactNode } from 'react';

interface SheetProps {
  title: string;
  subtitle?: string;
  onClose?: () => void;
  wide?: boolean;
  children: ReactNode;
  actions?: ReactNode;
}

/** Dialog modal sederhana. */
export function Sheet({ title, subtitle, onClose, wide = false, children, actions }: SheetProps) {
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className={`sheet${wide ? ' sheet--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="sheet__title">{title}</h2>
        {subtitle && <p className="muted">{subtitle}</p>}
        <div className="sheet__body">{children}</div>
        {actions && <div className="sheet__actions">{actions}</div>}
      </div>
    </div>
  );
}
