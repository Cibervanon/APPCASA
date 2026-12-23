import {
  useEffect, useRef, useState, type CSSProperties, type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './icons';
import { initials, withAlpha } from '../format';

// ---------------------------------------------------------------------------
// Avatar
// ---------------------------------------------------------------------------
export function Avatar({
  name, color, avatar, size = 44, solid = false, className = '',
}: {
  name: string;
  color: string;
  avatar?: string;
  size?: number;
  solid?: boolean;
  className?: string;
}) {
  const style: CSSProperties = {
    width: size,
    height: size,
    fontSize: Math.round(size * (avatar ? 0.52 : 0.4)),
    background: solid ? color : withAlpha(color, 0.17),
    color: solid ? '#fff' : color,
  };
  return (
    <span className={`avatar ${className}`} style={style} aria-hidden="true">
      {avatar || initials(name)}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Cargando
// ---------------------------------------------------------------------------
export function Spinner({ label }: { label?: string }) {
  return (
    <div className="spinner-wrap" role="status">
      <span className="spinner" aria-hidden="true" />
      {label && <span className="spinner-label">{label}</span>}
    </div>
  );
}

export function FullScreenLoader() {
  return (
    <div className="full-loader">
      <div className="loader-mark">
        <Icon name="home" size={30} />
      </div>
      <Spinner />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cabecera de página
// ---------------------------------------------------------------------------
export function PageHeader({
  eyebrow, title, subtitle, right, back,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  back?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div className="page-head-text">
        {back}
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="large-title">{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {right && <div className="page-head-right">{right}</div>}
    </header>
  );
}

// ---------------------------------------------------------------------------
// Hoja modal (estilo iOS: sube desde abajo en móvil, centrada en escritorio)
// ---------------------------------------------------------------------------
export function Sheet({
  open, onClose, title, subtitle, children, footer, wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  // El efecto depende solo de «open»: así no se vuelve a ejecutar (ni roba el foco
  // a los campos) cuando la página se redibuja al escribir. La función de cierre
  // se guarda en una referencia para usar siempre la última.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = window.setTimeout(() => {
      const panel = panelRef.current;
      if (panel && !panel.contains(document.activeElement)) panel.focus();
    }, 40);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      window.clearTimeout(t);
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div
      className="overlay"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={panelRef}
        className={`sheet ${wide ? 'sheet-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="sheet-grabber" aria-hidden="true" />
        <div className="sheet-head">
          <div>
            <h2 className="sheet-title">{title}</h2>
            {subtitle && <p className="sheet-sub">{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <Icon name="xmark" size={20} />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmSheet({
  open, title, message, confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', danger = false,
  busy = false, onConfirm, onClose, children,
}: {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <Sheet
      open={open}
      onClose={busy ? () => {} : onClose}
      title={title}
      footer={
        <div className="btn-row">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>{cancelLabel}</button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Un momento…' : confirmLabel}
          </button>
        </div>
      }
    >
      {message && <p className="sheet-text">{message}</p>}
      {children}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Controles
// ---------------------------------------------------------------------------
export function Toggle({
  checked, onChange, label, disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`toggle ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-knob" />
    </button>
  );
}

export function Segmented<T extends string>({
  options, value, onChange, label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
}) {
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="tab"
          aria-selected={value === opt.value}
          className={`segmented-item ${value === opt.value ? 'active' : ''}`}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({
  value, onChange, min = 0, max = 20, accent, name, disabled = false,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  accent?: string;
  name?: string;
  disabled?: boolean;
}) {
  const style = accent ? ({ '--accent': accent } as CSSProperties) : undefined;
  return (
    <div className="stepper" style={style}>
      <button
        type="button"
        className="step-btn"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={disabled || value <= min}
        aria-label={`Quitar uno${name ? ` de ${name}` : ''}`}
      >
        <Icon name="minus" size={17} />
      </button>
      <span className="step-value" aria-label={`${value} veces`}>{value}</span>
      <button
        type="button"
        className="step-btn plus"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={disabled || value >= max}
        aria-label={`Añadir uno${name ? ` de ${name}` : ''}`}
      >
        <Icon name="plus" size={17} />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Selectores de emoji y color
// ---------------------------------------------------------------------------
export function EmojiPicker({
  value, onChange, presets, allowCustom = true, label = 'Icono',
}: {
  value: string;
  onChange: (value: string) => void;
  presets: string[];
  allowCustom?: boolean;
  label?: string;
}) {
  const isPreset = presets.includes(value);
  return (
    <div className="emoji-picker" role="group" aria-label={label}>
      <div className="emoji-grid">
        {presets.map((emoji) => (
          <button
            key={emoji}
            type="button"
            className={`emoji-opt ${value === emoji ? 'active' : ''}`}
            onClick={() => onChange(emoji)}
            aria-label={`Elegir ${emoji}`}
            aria-pressed={value === emoji}
          >
            {emoji}
          </button>
        ))}
      </div>
      {allowCustom && (
        <input
          className="field-input emoji-custom"
          value={isPreset ? '' : value}
          placeholder="U otro emoji…"
          maxLength={8}
          onChange={(e) => onChange(e.target.value)}
          aria-label="Otro emoji"
        />
      )}
    </div>
  );
}

export const COLORS = ['#0A84FF', '#34C759', '#FF9F0A', '#FF375F', '#BF5AF2', '#5AC8FA', '#FF6482', '#64D2FF'];

export function ColorPicker({
  value, onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="color-picker" role="group" aria-label="Color">
      {COLORS.map((color) => (
        <button
          key={color}
          type="button"
          className={`color-opt ${value.toUpperCase() === color ? 'active' : ''}`}
          style={{ background: color }}
          onClick={() => onChange(color)}
          aria-label={`Color ${color}`}
          aria-pressed={value.toUpperCase() === color}
        />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Estado vacío
// ---------------------------------------------------------------------------
export function EmptyState({
  icon, title, text, children,
}: {
  icon: IconName;
  title: string;
  text?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon"><Icon name={icon} size={30} /></div>
      <h2 className="empty-title">{title}</h2>
      {text && <p className="empty-text">{text}</p>}
      {children && <div className="empty-actions">{children}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Teclado PIN (4 dígitos)
// ---------------------------------------------------------------------------
export function PinPad({
  onComplete, errorKey = 0, disabled = false,
}: {
  onComplete: (pin: string) => void;
  errorKey?: number;
  disabled?: boolean;
}) {
  const [pin, setPin] = useState('');

  useEffect(() => {
    if (errorKey > 0) {
      const t = window.setTimeout(() => setPin(''), 320);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [errorKey]);

  const press = (digit: string) => {
    if (disabled || pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    if (next.length === 4) {
      window.setTimeout(() => onComplete(next), 90);
    }
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
  return (
    <div className={`pinpad ${errorKey > 0 ? 'has-error' : ''}`}>
      <div className={`pin-dots ${errorKey > 0 ? 'shake' : ''}`} key={errorKey} aria-label={`${pin.length} de 4 números`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`pin-dot ${i < pin.length ? 'filled' : ''}`} />
        ))}
      </div>
      <div className="pin-keys">
        {keys.map((key, i) => {
          if (key === '') return <span key={`gap-${i}`} aria-hidden="true" />;
          if (key === 'del') {
            return (
              <button
                key="del"
                type="button"
                className="pin-key pin-key-soft"
                onClick={() => setPin((p) => p.slice(0, -1))}
                aria-label="Borrar un número"
                disabled={disabled}
              >
                <Icon name="xmark" size={20} />
              </button>
            );
          }
          return (
            <button
              key={key}
              type="button"
              className="pin-key"
              onClick={() => press(key)}
              aria-label={`Número ${key}`}
              disabled={disabled}
            >
              {key}
            </button>
          );
        })}
      </div>
    </div>
  );
}
