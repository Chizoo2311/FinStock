import React from 'react';
import {
  AlertTriangle, ArrowRight, CheckCircle2, House, Lightbulb, LoaderCircle, LockKeyhole, PackageOpen
} from 'lucide-react';
import './SystemState.css';
import './InsightLoader.css';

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
  },
  restricted: {
    icon: LockKeyhole,
    fallbackTitle: 'Access restricted'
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
  icon: IconOverride,
  actionIcon: ActionIcon,
  secondaryActionIcon: SecondaryActionIcon,
  supportingTitle,
  supportingMessage,
  supportingActionLabel,
  onSupportingAction,
  supportingIcon: SupportingIcon = Lightbulb,
  compact = false,
  className = ''
}) => {
  const config = STATE_CONFIG[state] || STATE_CONFIG.empty;
  const Icon = IconOverride || config.icon;
  const isError = state === 'error' || state === 'restricted';
  const hasSupportingContent = Boolean(supportingTitle || supportingMessage || (supportingActionLabel && onSupportingAction));

  return (
    <section
      className={`system-state system-state--${state}${compact ? ' system-state--compact' : ''}${className ? ` ${className}` : ''}`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      aria-busy={state === 'processing'}
    >
      <span className="system-state__icon" aria-hidden="true">
        {/* Only the round loader spins; a page's own icon (a bell, a box) pulses instead of turning over. */}
        <Icon className={state !== 'processing' ? '' : Icon === LoaderCircle ? 'system-state__spinner' : 'system-state__pulse'} size={compact ? 21 : 28} />
      </span>
      <div className="system-state__content">
        <h2>{title || config.fallbackTitle}</h2>
        {message && <p>{message}</p>}
        {(actionLabel || secondaryActionLabel) && (
          <div className="system-state__actions">
            {actionLabel && onAction && (
              <button type="button" className="system-state__action" onClick={onAction}>
                {ActionIcon && <ActionIcon size={16} aria-hidden="true" />}
                {actionLabel}
              </button>
            )}
            {secondaryActionLabel && onSecondaryAction && (
              <button type="button" className="system-state__action system-state__action--secondary" onClick={onSecondaryAction}>
                {SecondaryActionIcon && <SecondaryActionIcon size={16} aria-hidden="true" />}
                {secondaryActionLabel}
              </button>
            )}
          </div>
        )}
      </div>
      {hasSupportingContent && (
        <div className="system-state__supporting">
          <span className="system-state__supporting-icon" aria-hidden="true">
            {React.createElement(SupportingIcon, { size: 20 })}
          </span>
          <div className="system-state__supporting-copy">
            {supportingTitle && <strong>{supportingTitle}</strong>}
            {supportingMessage && <span>{supportingMessage}</span>}
          </div>
          {supportingActionLabel && onSupportingAction && (
            <button type="button" className="system-state__supporting-action" onClick={onSupportingAction}>
              {supportingActionLabel}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </section>
  );
};

export const LoadingSkeleton = ({ compact = false, label = 'Preparing your workspace' }) => (
  <div
    className={`module-loader${compact ? ' module-loader--compact' : ''}`}
    role="status"
    aria-live="polite"
    aria-busy="true"
  >
    <div className="module-loader__emblem" aria-hidden="true">
      <span className="module-loader__track" />
      <span className="module-loader__mark"><House /></span>
    </div>
    <strong className="module-loader__wordmark">FinStock</strong>
    <span className="module-loader__tagline">Powering your business, every day.</span>
    <span className="module-loader__label">{label.replace(/^Loading\s+/i, 'Preparing ')}</span>
  </div>
);

export const InlineLoader = ({ label = 'Loading' }) => (
  <span className="inline-loader" role="status" aria-live="polite">
    <LoaderCircle className="inline-loader__spinner" size={16} aria-hidden="true" />
    <span>{label}</span>
  </span>
);

export const InsightLoader = ({ subject = 'inventory' }) => (
  <div className="insight-loader">
    <SystemState
      state="processing"
      icon={Lightbulb}
      className="insight-loader__state"
      title={`Generating your ${subject} insights`}
      message="Turning your data into useful recommendations. This may take a little while."
    />
    <div className="insight-loader__track" aria-hidden="true"><span /></div>
    <p className="insight-loader__hint">Hang tight — your insights will appear here when ready.</p>
  </div>
);

export const InlineEmptyState = ({
  icon: Icon = PackageOpen,
  title = 'Nothing here yet',
  message,
  className = ''
}) => (
  <div className={`inline-empty-state${className ? ` ${className}` : ''}`} role="status" aria-live="polite">
    <span className="inline-empty-state__icon" aria-hidden="true">{React.createElement(Icon, { size: 18 })}</span>
    <span className="inline-empty-state__copy">
      <strong>{title}</strong>
      {message && <small>{message}</small>}
    </span>
  </div>
);

export const ProcessingButton = ({
  processing = false,
  processingLabel = 'Processing…',
  children,
  disabled,
  type = 'button',
  className = '',
  ...buttonProps
}) => (
  <button
    {...buttonProps}
    type={type}
    className={className}
    disabled={disabled || processing}
    aria-busy={processing}
  >
    {processing ? <InlineLoader label={processingLabel} /> : children}
  </button>
);

export const TableStateRow = ({ colSpan, ...stateProps }) => (
  <tr className="table-state-row">
    <td colSpan={colSpan}>
      <SystemState compact {...stateProps} />
    </td>
  </tr>
);

export const PermissionDeniedState = ({ onBack, onHome }) => (
  <SystemState
    state="restricted"
    title="You don’t have access to this area"
    message="Your account is signed in, but its current permissions do not allow this screen. Ask the owner to update your access if you need it."
    actionLabel={onHome ? 'Go to an available page' : undefined}
    onAction={onHome}
    secondaryActionLabel={onBack ? 'Go back' : undefined}
    onSecondaryAction={onBack}
  />
);

export default SystemState;
