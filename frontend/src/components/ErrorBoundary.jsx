import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { 
      hasError: false, 
      error: null, 
      errorInfo: null,
      retryCount: 0
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
    this.setState({ errorInfo });
    
    // Log error to external service in production
    if (import.meta?.env?.MODE === 'production') {
      // You can integrate with error reporting services like Sentry here
      console.error('Production error:', {
        error: error.message,
        stack: error.stack,
        componentStack: errorInfo.componentStack,
        timestamp: new Date().toISOString()
      });
    }
  }

  handleRetry = () => {
    this.setState(prevState => ({
      hasError: false,
      error: null,
      errorInfo: null,
      retryCount: prevState.retryCount + 1
    }));
  }

  handleReload = () => {
    window.location.reload();
  }

  render() {
    if (this.state.hasError) {
      const { error, retryCount } = this.state;
      const isRetryLimitReached = retryCount >= 3;
      
      return (
        <div style={{ 
          padding: '24px', 
          textAlign: 'center', 
          background: 'var(--ui-soft)', 
          borderRadius: '12px',
          margin: '20px',
          border: '1px solid var(--negative)',
          boxShadow: '0 8px 32px rgba(255,71,87,0.2)'
        }}>
          <div style={{ fontSize: '3rem', marginBottom: '16px' }}>⚠️</div>
          <h2 style={{ color: 'var(--negative)', marginBottom: '12px' }}>
            Something went wrong
          </h2>
          <p style={{ color: 'var(--muted)', marginBottom: '20px' }}>
            {error?.message || 'An unexpected error occurred'}
          </p>
          
          {!isRetryLimitReached && (
            <div style={{ marginBottom: '16px' }}>
              <button 
                className="btn"
                onClick={this.handleRetry}
                style={{ marginRight: '12px' }}
              >
                Try Again ({3 - retryCount} attempts left)
              </button>
            </div>
          )}
          
          <div>
            <button 
              className="btn ghost"
              onClick={this.handleReload}
              style={{ marginRight: '12px' }}
            >
              Reload Page
            </button>
            <button 
              className="btn small"
              onClick={() => {
                navigator.clipboard?.writeText(`
Error: ${error?.message}
Stack: ${error?.stack}
Component Stack: ${this.state.errorInfo?.componentStack}
Time: ${new Date().toISOString()}
                `);
                alert('Error details copied to clipboard');
              }}
            >
              Copy Error Details
            </button>
          </div>
          
          {isRetryLimitReached && (
            <p style={{ 
              color: 'var(--muted)', 
              fontSize: '0.9rem', 
              marginTop: '16px',
              fontStyle: 'italic'
            }}>
              Maximum retry attempts reached. Please reload the page.
            </p>
          )}
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
