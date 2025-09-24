import React from 'react';

const SkeletonBox = ({ width, height, borderRadius = '8px', className = '' }) => (
  <div
    className={`skeleton-box ${className}`}
    style={{
      width,
      height,
      borderRadius,
      background: 'linear-gradient(90deg, rgba(255,255,255,0.05) 25%, rgba(255,255,255,0.1) 50%, rgba(255,255,255,0.05) 75%)',
      backgroundSize: '200% 100%',
      animation: 'skeleton-loading 1.5s infinite',
    }}
  />
);

export const ChartSkeleton = () => (
  <div style={{ padding: '1rem', background: 'var(--ui-soft)', borderRadius: '8px' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
      <SkeletonBox width="200px" height="24px" />
      <div style={{ display: 'flex', gap: '8px' }}>
        <SkeletonBox width="80px" height="32px" />
        <SkeletonBox width="80px" height="32px" />
      </div>
    </div>
    <SkeletonBox width="100%" height="400px" borderRadius="6px" />
    <div style={{ marginTop: '1rem', display: 'flex', gap: '8px' }}>
      <SkeletonBox width="60px" height="20px" />
      <SkeletonBox width="80px" height="20px" />
      <SkeletonBox width="100px" height="20px" />
    </div>
  </div>
);

export const TradePanelSkeleton = () => (
  <div style={{ padding: '1rem', background: 'var(--ui-soft)', borderRadius: '8px' }}>
    <SkeletonBox width="120px" height="20px" className="skeleton-title" />
    <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <SkeletonBox width="100%" height="40px" />
      <SkeletonBox width="100%" height="40px" />
      <div style={{ display: 'flex', gap: '8px' }}>
        <SkeletonBox width="50%" height="36px" />
        <SkeletonBox width="50%" height="36px" />
      </div>
    </div>
  </div>
);

export const HistorySkeleton = () => (
  <div style={{ padding: '1rem', background: 'var(--ui-soft)', borderRadius: '8px' }}>
    <SkeletonBox width="150px" height="20px" className="skeleton-title" />
    <div style={{ marginTop: '1rem' }}>
      {[...Array(5)].map((_, i) => (
        <div key={i} style={{ display: 'flex', gap: '12px', marginBottom: '8px' }}>
          <SkeletonBox width="60px" height="20px" />
          <SkeletonBox width="80px" height="20px" />
          <SkeletonBox width="100px" height="20px" />
          <SkeletonBox width="60px" height="20px" />
          <SkeletonBox width="120px" height="20px" />
        </div>
      ))}
    </div>
  </div>
);

export const PortfolioSkeleton = () => (
  <div style={{ padding: '1rem', background: 'var(--ui-soft)', borderRadius: '8px' }}>
    <SkeletonBox width="120px" height="20px" className="skeleton-title" />
    <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <SkeletonBox width="80px" height="16px" />
        <SkeletonBox width="60px" height="16px" />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <SkeletonBox width="100px" height="16px" />
        <SkeletonBox width="80px" height="16px" />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <SkeletonBox width="90px" height="16px" />
        <SkeletonBox width="70px" height="16px" />
      </div>
    </div>
  </div>
);

const LoadingSkeleton = ({ type = 'chart', ...props }) => {
  switch (type) {
    case 'chart':
      return <ChartSkeleton {...props} />;
    case 'tradePanel':
      return <TradePanelSkeleton {...props} />;
    case 'history':
      return <HistorySkeleton {...props} />;
    case 'portfolio':
      return <PortfolioSkeleton {...props} />;
    default:
      return <SkeletonBox {...props} />;
  }
};

export default LoadingSkeleton;

// Add CSS animation
const style = document.createElement('style');
style.textContent = `
  @keyframes skeleton-loading {
    0% {
      background-position: -200% 0;
    }
    100% {
      background-position: 200% 0;
    }
  }
  
  .skeleton-box {
    opacity: 0.7;
  }
  
  .skeleton-title {
    margin-bottom: 0.5rem;
  }
`;
document.head.appendChild(style);
