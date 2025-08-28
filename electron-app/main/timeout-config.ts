/**
 * Optimized timeout configuration for different operation types
 * Based on analysis showing 30-second timeouts are excessive for most operations
 */

export const TimeoutConfig = {
  // Navigation timeouts (need more time for page loads)
  navigation: {
    pageLoad: 15000,        // 15s for initial page loads
    softNavigation: 8000,   // 8s for SPA navigation
    redirect: 5000          // 5s for redirects
  },

  // Element interaction timeouts (should be quick)
  elements: {
    click: 3000,            // 3s for clicking elements
    fill: 2000,             // 2s for filling forms
    select: 2000,           // 2s for dropdowns
    check: 1000,            // 1s for checkboxes
    hover: 1000             // 1s for hover actions
  },

  // Selector verification (quick checks)
  selectors: {
    initial: 3000,          // 3s for primary selector
    alternative: 1000,      // 1s for each alternative selector
    preflight: 500,         // 500ms for preflight checks
    validation: 2000        // 2s for element validation
  },

  // Wait conditions
  waits: {
    networkIdle: 5000,      // 5s for network to settle
    domContentLoaded: 5000, // 5s for DOM ready
    visibility: 3000,       // 3s for element visibility
    stability: 1000         // 1s for element stability
  },

  // AI and recovery operations (need more time)
  recovery: {
    aiAnalysis: 30000,      // 30s for AI analysis (justified)
    screenshot: 5000,       // 5s for screenshot capture
    comparison: 10000,      // 10s for image comparison
    retry: 2000             // 2s between retries
  },

  // API and external calls
  external: {
    apiCall: 10000,         // 10s for API responses
    fileOperation: 5000,    // 5s for file I/O
    processSpawn: 10000     // 10s for subprocess startup
  }
};

/**
 * Get appropriate timeout for operation type
 */
export function getTimeout(operation: string, context?: any): number {
  // Parse operation type
  const [category, action] = operation.split('.');
  
  // Special cases
  if (context?.isFirstLoad) {
    return TimeoutConfig.navigation.pageLoad;
  }
  
  if (context?.isAIFallback) {
    return TimeoutConfig.recovery.aiAnalysis;
  }
  
  // Lookup timeout from config
  const categoryConfig = (TimeoutConfig as any)[category];
  if (categoryConfig && categoryConfig[action]) {
    return categoryConfig[action];
  }
  
  // Default fallback (not 30 seconds!)
  return 5000;
}

/**
 * Calculate total timeout for multiple selectors
 */
export function calculateSelectorTimeout(selectors: string[]): number {
  if (!selectors || selectors.length === 0) return TimeoutConfig.selectors.initial;
  
  // First selector gets more time
  let total = TimeoutConfig.selectors.initial;
  
  // Alternative selectors get less time each
  for (let i = 1; i < selectors.length; i++) {
    total += TimeoutConfig.selectors.alternative;
  }
  
  return total;
}

/**
 * Adaptive timeout based on past performance
 */
export class AdaptiveTimeout {
  private history: Map<string, number[]> = new Map();
  
  record(operation: string, actualTime: number) {
    const times = this.history.get(operation) || [];
    times.push(actualTime);
    
    // Keep last 10 measurements
    if (times.length > 10) times.shift();
    
    this.history.set(operation, times);
  }
  
  getTimeout(operation: string, baseTimeout: number): number {
    const times = this.history.get(operation);
    if (!times || times.length < 3) return baseTimeout;
    
    // Calculate 95th percentile of historical times
    const sorted = [...times].sort((a, b) => a - b);
    const p95Index = Math.ceil(sorted.length * 0.95) - 1;
    const p95Time = sorted[p95Index];
    
    // Add 20% buffer to 95th percentile
    const adaptive = Math.ceil(p95Time * 1.2);
    
    // Don't exceed base timeout, but ensure minimum
    return Math.min(Math.max(adaptive, 1000), baseTimeout);
  }
  
  getStats(operation: string): { avg: number; p95: number; count: number } | null {
    const times = this.history.get(operation);
    if (!times || times.length === 0) return null;
    
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    const sorted = [...times].sort((a, b) => a - b);
    const p95Index = Math.ceil(sorted.length * 0.95) - 1;
    
    return {
      avg: Math.round(avg),
      p95: sorted[p95Index],
      count: times.length
    };
  }
}