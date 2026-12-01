import React from 'react';

interface NopeLogoProps {
  className?: string;
}

export const NopeLogo: React.FC<NopeLogoProps> = ({ className = 'w-8 h-8' }) => {
  const uid = React.useId().replace(/:/g, '');
  const bgId = `nope-bg-${uid}`;
  const sparkId = `nope-spark-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="6" y1="8" x2="58" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="55%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#312E81" />
        </linearGradient>
        <linearGradient id={sparkId} x1="18" y1="16" x2="46" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93C5FD" />
          <stop offset="50%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#C4B5FD" />
        </linearGradient>
      </defs>
      <rect x="3" y="7" width="58" height="50" rx="14" fill={`url(#${bgId})`} />
      <path
        d="M32 14C33 25.2 38.8 31 50 32C38.8 33 33 38.8 32 50C31 38.8 25.2 33 14 32C25.2 31 31 25.2 32 14Z"
        fill={`url(#${sparkId})`}
      />
    </svg>
  );
};
