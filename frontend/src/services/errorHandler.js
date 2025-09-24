/**
 * Centralized error handling service
 * Provides consistent error handling across the application
 */

class ErrorHandler {
  constructor() {
    this.isProduction = import.meta?.env?.MODE === 'production';
    this.errorQueue = [];
    this.maxQueueSize = 50;
    
    this.setupGlobalErrorHandlers();
  }

  setupGlobalErrorHandlers() {
    // Handle unhandled promise rejections
    window.addEventListener('unhandledrejection', (event) => {
      this.handleError(new Error(event.reason), {
        type: 'unhandledRejection',
        reason: event.reason
      });
    });

    // Handle global JavaScript errors
    window.addEventListener('error', (event) => {
      this.handleError(event.error || new Error(event.message), {
        type: 'globalError',
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno
      });
    });
  }

  handleError(error, context = {}) {
    const errorInfo = {
      message: error.message || 'Unknown error',
      stack: error.stack,
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      url: window.location.href,
      context,
      severity: this.determineSeverity(error, context)
    };

    // Add to queue
    this.addToQueue(errorInfo);

    // Log to console in development
    if (!this.isProduction) {
      console.error('Error handled:', errorInfo);
    }

    // Send to external service in production
    if (this.isProduction) {
      this.sendToExternalService(errorInfo);
    }

    // Show user-friendly error message if needed
    if (this.shouldShowUserMessage(error, context)) {
      this.showUserMessage(error, context);
    }

    return errorInfo;
  }

  determineSeverity(error, context) {
    // Critical errors that break functionality
    if (error.message.includes('Cannot read properties of null') ||
        error.message.includes('Cannot read property') ||
        error.message.includes('TypeError') ||
        context.type === 'unhandledRejection') {
      return 'critical';
    }

    // High severity errors that affect user experience
    if (error.message.includes('NetworkError') ||
        error.message.includes('Failed to fetch') ||
        error.message.includes('WebSocket')) {
      return 'high';
    }

    // Medium severity errors
    if (error.message.includes('Warning') ||
        context.type === 'apiError') {
      return 'medium';
    }

    return 'low';
  }

  shouldShowUserMessage(error, context) {
    // Show message for critical and high severity errors
    return ['critical', 'high'].includes(this.determineSeverity(error, context));
  }

  showUserMessage(error, context) {
    const severity = this.determineSeverity(error, context);
    
    let message = 'An unexpected error occurred. Please try again.';
    
    if (severity === 'critical') {
      message = 'A critical error occurred. Please refresh the page.';
    } else if (severity === 'high') {
      message = 'A network error occurred. Please check your connection.';
    }

    // You can integrate with your notification system here
    // For now, we'll use a simple alert
    if (!this.isProduction) {
      console.warn('User message:', message);
    }
  }

  addToQueue(errorInfo) {
    this.errorQueue.push(errorInfo);
    
    // Keep queue size manageable
    if (this.errorQueue.length > this.maxQueueSize) {
      this.errorQueue = this.errorQueue.slice(-this.maxQueueSize);
    }
  }

  sendToExternalService(errorInfo) {
    // In production, you would send this to your error tracking service
    // like Sentry, LogRocket, or Bugsnag
    
    // For now, we'll just log it
    console.error('Production error:', errorInfo);
    
    // Example of how you might send to an external service:
    /*
    fetch('/api/errors', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(errorInfo)
    }).catch(() => {
      // Silently fail if error reporting fails
    });
    */
  }

  // API error handler
  handleApiError(error, requestInfo = {}) {
    const context = {
      type: 'apiError',
      url: requestInfo.url,
      method: requestInfo.method,
      status: requestInfo.status,
      response: requestInfo.response
    };

    return this.handleError(error, context);
  }

  // React component error handler
  handleComponentError(error, errorInfo, componentName) {
    const context = {
      type: 'componentError',
      componentName,
      componentStack: errorInfo.componentStack
    };

    return this.handleError(error, context);
  }

  // Chart error handler
  handleChartError(error, chartType, asset) {
    const context = {
      type: 'chartError',
      chartType,
      asset
    };

    return this.handleError(error, context);
  }

  // Bot execution error handler
  handleBotError(error, botInfo) {
    const context = {
      type: 'botError',
      botId: botInfo.id,
      botName: botInfo.name,
      botType: botInfo.type
    };

    return this.handleError(error, context);
  }

  // Get error statistics
  getErrorStats() {
    const now = Date.now();
    const last24Hours = this.errorQueue.filter(
      error => now - new Date(error.timestamp).getTime() < 24 * 60 * 60 * 1000
    );

    const severityCounts = last24Hours.reduce((acc, error) => {
      acc[error.severity] = (acc[error.severity] || 0) + 1;
      return acc;
    }, {});

    return {
      total: last24Hours.length,
      bySeverity: severityCounts,
      recent: this.errorQueue.slice(-10)
    };
  }

  // Clear error queue
  clearErrors() {
    this.errorQueue = [];
  }

  // Export errors for debugging
  exportErrors() {
    const data = {
      errors: this.errorQueue,
      stats: this.getErrorStats(),
      timestamp: new Date().toISOString()
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `error-log-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}

// Create singleton instance
const errorHandler = new ErrorHandler();

// Make it available globally for debugging
if (import.meta?.env?.MODE !== 'production') {
  window.errorHandler = errorHandler;
}

export default errorHandler;
