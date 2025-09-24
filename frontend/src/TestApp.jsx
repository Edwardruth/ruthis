import React from 'react';

export default function TestApp() {
  console.log('TestApp rendering...');
  
  return (
    <div style={{ 
      padding: '20px', 
      background: 'linear-gradient(135deg, #0e2a47 0%, #183b63 40%, #2a5a99 70%, #4b2b8b 100%)',
      minHeight: '100vh',
      color: '#e6edf3',
      fontFamily: 'Inter, system-ui, sans-serif'
    }}>
      <h1 style={{ color: '#00d4ff', marginBottom: '20px' }}>
        🚀 Selina Trading App - Test Mode
      </h1>
      
      <div style={{ 
        background: 'rgba(255,255,255,0.1)', 
        padding: '20px', 
        borderRadius: '12px',
        border: '1px solid rgba(0,212,255,0.3)'
      }}>
        <h2 style={{ color: '#00ff88', marginBottom: '15px' }}>
          ✅ React is working!
        </h2>
        
        <p style={{ marginBottom: '10px' }}>
          If you can see this message, React is successfully rendering.
        </p>
        
        <p style={{ marginBottom: '10px' }}>
          Current time: {new Date().toLocaleString()}
        </p>
        
        <p style={{ marginBottom: '15px' }}>
          Environment: {import.meta?.env?.MODE || 'development'}
        </p>
        
        <div style={{ 
          background: 'rgba(0,255,136,0.1)', 
          padding: '10px', 
          borderRadius: '8px',
          border: '1px solid rgba(0,255,136,0.3)'
        }}>
          <strong>Next steps:</strong>
          <ul style={{ margin: '10px 0', paddingLeft: '20px' }}>
            <li>Check browser console for any errors</li>
            <li>Verify backend is running on port 8000</li>
            <li>Check network tab for failed requests</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
