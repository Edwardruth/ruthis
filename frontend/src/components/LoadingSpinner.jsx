import React from 'react';

export default function LoadingSpinner({ size = 'medium', text = 'Loading...' }) {
  const sizeClasses = {
    small: 'loading-small',
    medium: 'loading-medium', 
    large: 'loading-large'
  };

  return (
    <div style={{ 
      display: 'flex', 
      flexDirection: 'column', 
      alignItems: 'center', 
      justifyContent: 'center',
      padding: '20px',
      gap: '12px'
    }}>
      <div 
        className={`loading-spinner ${sizeClasses[size]}`}
        style={{
          width: size === 'small' ? '20px' : size === 'large' ? '40px' : '30px',
          height: size === 'small' ? '20px' : size === 'large' ? '40px' : '30px',
          border: '2px solid var(--border)',
          borderTop: '2px solid var(--accent)',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite'
        }}
      />
      {text && (
        <div className="small-muted" style={{ textAlign: 'center' }}>
          {text}
        </div>
      )}
    </div>
  );
}
