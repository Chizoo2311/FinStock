import React from 'react';
import SystemState from './SystemState';

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('An unexpected screen error occurred', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="system-state-page">
          <SystemState
            state="error"
            title="This screen could not be displayed"
            message="An unexpected interface error interrupted this screen. Your saved records were not removed. Reload the screen to try again."
            actionLabel="Reload screen"
            onAction={() => window.location.reload()}
            secondaryActionLabel="Go back"
            onSecondaryAction={() => window.history.back()}
          />
        </main>
      );
    }

    return this.props.children;
  }
}

export default AppErrorBoundary;
