// uihub: siso:widgets
import * as React from 'react';
import { useKitT } from '../../i18n/charts.ts';

export interface WidgetBoundaryProps {
  children?: React.ReactNode;
  resetKey?: unknown;
  onRetry?: () => void;
  /** Receives only the opaque ID shown on this tile. */
  onErrorReference?: (errorReference: string) => void;
  /** Runs inside the boundary only in a development build. May throw to exercise recovery. */
  crashProbe?: () => void;
}

type State = { resetKey: unknown; failed: boolean; errorReference?: string };

function Probe({ run }: { run: () => void }) {
  run();
  return null;
}

function Failure({ retry, errorReference }: { retry: () => void; errorReference?: string }) {
  const t = useKitT();
  return <div role="alert" className="lib-widget-message" data-error-reference={errorReference}>
    {t('widget.failed')} {errorReference && <code>{errorReference}</code>}{' '}
    <button type="button" onClick={retry}>{t('widget.retry')}</button>
  </div>;
}

/** Wrap each tile separately. Fresh data can recover a failed tile without remounting healthy siblings. */
export class WidgetBoundary extends React.Component<WidgetBoundaryProps, State> {
  state: State = { resetKey: this.props.resetKey, failed: false };

  static getDerivedStateFromProps(props: WidgetBoundaryProps, state: State) {
    return Object.is(props.resetKey, state.resetKey) ? null : { resetKey: props.resetKey, failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true, errorReference: undefined };
  }

  componentDidCatch() {
    // Generate one ID per committed failure. Never derive it from the exception or tile data.
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    const errorReference = 'W-' + Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    this.setState({ errorReference });
    this.props.onErrorReference?.(errorReference);
  }

  private retry = () => {
    this.setState({ failed: false });
    this.props.onRetry?.();
  };

  render() {
    const { children } = this.props;
    if (this.state.failed) return <Failure retry={this.retry} errorReference={this.state.errorReference} />;
    if ((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV === true && this.props.crashProbe) {
      return <><Probe run={this.props.crashProbe} />{children}</>;
    }
    return children;
  }
}
