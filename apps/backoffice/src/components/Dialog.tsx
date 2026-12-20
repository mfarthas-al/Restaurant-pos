import { useEffect, useRef, type ReactNode } from 'react';

/** Modal dialog with one primary action (doc 17 ConfirmDialog). Escape or Cancel closes it. */
export function Dialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      style={{
        border: '1px solid var(--border)',
        borderRadius: 14,
        padding: 22,
        width: 'min(440px, 92vw)',
        color: 'var(--ink)',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 id="dialog-title" style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
