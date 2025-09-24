/**
 * Performance monitoring utility for the trading app
 * Tracks key metrics like render times, API calls, and user interactions
 */

class PerformanceMonitor {
  constructor() {
    this.metrics = {
      renderTimes: [],
      apiCalls: [],
      userInteractions: [],
      errors: [],
      memoryUsage: []
    };
    
    this.isEnabled = import.meta?.env?.MODE !== 'production';
    this.maxMetrics = 100; // Keep only last 100 entries per metric type
    
    this.init();
  }

  init() {
    if (!this.isEnabled) return;
    
    // Monitor memory usage
    this.startMemoryMonitoring();
    
    // Monitor long tasks
    this.observeLongTasks();
    
    // Monitor API performance
    this.interceptFetch();
    
    // Monitor React render performance
    this.setupReactProfiling();
  }

  startMemoryMonitoring() {
    if (!performance.memory) return;
    
    setInterval(() => {
      this.recordMetric('memoryUsage', {
        used: performance.memory.usedJSHeapSize,
        total: performance.memory.totalJSHeapSize,
        limit: performance.memory.jsHeapSizeLimit,
        timestamp: Date.now()
      });
    }, 30000); // Every 30 seconds
  }

  observeLongTasks() {
    if (!('PerformanceObserver' in window)) return;
    
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration > 50) { // Tasks longer than 50ms
            this.recordMetric('longTasks', {
              duration: entry.duration,
              startTime: entry.startTime,
              timestamp: Date.now()
            });
          }
        }
      });
      
      observer.observe({ entryTypes: ['longtask'] });
    } catch (e) {
      console.warn('Long task observer not supported:', e);
    }
  }

  interceptFetch() {
    const originalFetch = window.fetch;
    
    window.fetch = async (...args) => {
      const startTime = performance.now();
      const url = args[0];
      
      try {
        const response = await originalFetch(...args);
        const endTime = performance.now();
        
        this.recordMetric('apiCalls', {
          url: typeof url === 'string' ? url : url.toString(),
          duration: endTime - startTime,
          status: response.status,
          success: response.ok,
          timestamp: Date.now()
        });
        
        return response;
      } catch (error) {
        const endTime = performance.now();
        
        this.recordMetric('apiCalls', {
          url: typeof url === 'string' ? url : url.toString(),
          duration: endTime - startTime,
          status: 0,
          success: false,
          error: error.message,
          timestamp: Date.now()
        });
        
        throw error;
      }
    };
  }

  setupReactProfiling() {
    // This would be set up in the main App component
    // We'll provide methods for components to use
  }

  recordMetric(type, data) {
    if (!this.isEnabled) return;
    
    if (!this.metrics[type]) {
      this.metrics[type] = [];
    }
    
    this.metrics[type].push(data);
    
    // Keep only the last N entries
    if (this.metrics[type].length > this.maxMetrics) {
      this.metrics[type] = this.metrics[type].slice(-this.maxMetrics);
    }
  }

  recordRenderTime(componentName, renderTime) {
    this.recordMetric('renderTimes', {
      component: componentName,
      duration: renderTime,
      timestamp: Date.now()
    });
  }

  recordUserInteraction(action, duration = 0) {
    this.recordMetric('userInteractions', {
      action,
      duration,
      timestamp: Date.now()
    });
  }

  recordError(error, context = {}) {
    this.recordMetric('errors', {
      message: error.message,
      stack: error.stack,
      context,
      timestamp: Date.now()
    });
  }

  getMetrics() {
    return {
      ...this.metrics,
      summary: this.generateSummary()
    };
  }

  generateSummary() {
    const summary = {};
    
    // API call summary
    if (this.metrics.apiCalls.length > 0) {
      const apiCalls = this.metrics.apiCalls;
      const avgDuration = apiCalls.reduce((sum, call) => sum + call.duration, 0) / apiCalls.length;
      const successRate = apiCalls.filter(call => call.success).length / apiCalls.length;
      
      summary.apiCalls = {
        total: apiCalls.length,
        averageDuration: Math.round(avgDuration * 100) / 100,
        successRate: Math.round(successRate * 100) / 100
      };
    }
    
    // Render time summary
    if (this.metrics.renderTimes.length > 0) {
      const renderTimes = this.metrics.renderTimes;
      const avgRenderTime = renderTimes.reduce((sum, render) => sum + render.duration, 0) / renderTimes.length;
      
      summary.renderTimes = {
        total: renderTimes.length,
        averageDuration: Math.round(avgRenderTime * 100) / 100
      };
    }
    
    // Memory usage summary
    if (this.metrics.memoryUsage.length > 0) {
      const memoryUsage = this.metrics.memoryUsage;
      const latest = memoryUsage[memoryUsage.length - 1];
      
      summary.memoryUsage = {
        used: Math.round(latest.used / 1024 / 1024), // MB
        total: Math.round(latest.total / 1024 / 1024), // MB
        limit: Math.round(latest.limit / 1024 / 1024), // MB
        usagePercentage: Math.round((latest.used / latest.limit) * 100)
      };
    }
    
    // Error summary
    summary.errors = {
      total: this.metrics.errors.length,
      recent: this.metrics.errors.slice(-5) // Last 5 errors
    };
    
    return summary;
  }

  clearMetrics() {
    Object.keys(this.metrics).forEach(key => {
      this.metrics[key] = [];
    });
  }

  exportMetrics() {
    const data = this.getMetrics();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `performance-metrics-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // React component wrapper for easy integration
  withPerformanceMonitoring(WrappedComponent, componentName) {
    return class extends React.Component {
      componentDidMount() {
        this.startTime = performance.now();
      }
      
      componentDidUpdate() {
        const renderTime = performance.now() - this.startTime;
        performanceMonitor.recordRenderTime(componentName, renderTime);
        this.startTime = performance.now();
      }
      
      render() {
        return React.createElement(WrappedComponent, this.props);
      }
    };
  }
}

// Create singleton instance
const performanceMonitor = new PerformanceMonitor();

// Make it available globally for debugging
if (import.meta?.env?.MODE !== 'production') {
  window.performanceMonitor = performanceMonitor;
}

export default performanceMonitor;
