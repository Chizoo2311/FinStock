import React from 'react';
import {
  AlertTriangle, CheckCircle2, LoaderCircle, PackageOpen
} from 'lucide-react';
import './SystemState.css';

const STATE_CONFIG = {
  success: {
    icon: CheckCircle2,
    fallbackTitle: 'Completed successfully'
  },
  error: {
    icon: AlertTriangle,
    fallbackTitle: 'Something went wrong'
  },
  empty: {
    icon: PackageOpen,
    fallbackTitle: 'Nothing here yet'
  },
  processing: {
    icon: LoaderCircle,
    fallbackTitle: 'Please wait'
  }
};

const SystemState = ({
  state = 'empty',
  title,
  message,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  compact = false,
  className = ''
}) => {
  const config = STATE_CONFIG[state] || STATE_CONFIG.empty;
  const Icon = config.icon;
  const isError = state === 'error';

  return (
    <section
      className={`system-state system-state--${state}${compact ? ' system-state--compact' : ''}${className ? ` ${className}` : ''}`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      aria-busy={state === 'processing'}
    >
      <span className="system-state__icon" aria-hidden="true">
        <Icon className={state === 'processing' ? 'system-state__spinner' : ''} size={compact ? 21 : 28} />
      </span>
      <div className="system-state__content">
        <h2>{title || config.fallbackTitle}</h2>
        {message && <p>{message}</p>}
        {(actionLabel || secondaryActionLabel) && (
          <div className="system-state__actions">
            {actionLabel && onAction && (
              <button type="button" className="system-state__action" onClick={onAction}>
                {actionLabel}
              </button>
            )}
            {secondaryActionLabel && onSecondaryAction && (
              <button type="button" className="system-state__action system-state__action--secondary" onClick={onSecondaryAction}>
                {secondaryActionLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

export default SystemState;
