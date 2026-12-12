import React from 'react';

interface LogoProps {
  size?: number;
  showText?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ size = 28, showText = true }) => {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="EDANinja Logo"
      >
        <rect x="2" y="2" width="32" height="32" rx="8" fill="#11151F" stroke="#232A3B" strokeWidth="1.5" />
        {/* Minimal geometric ninja mask + rising data bars */}
        <path
          d="M8 14L18 9L28 14L25 24H11L8 14Z"
          fill="#161B26"
          stroke="#3B82F6"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect x="13" y="18" width="2.5" height="6" rx="1" fill="#3B82F6" />
        <rect x="17" y="15" width="2.5" height="9" rx="1" fill="#60A5FA" />
        <rect x="21" y="12" width="2.5" height="12" rx="1" fill="#8B5CF6" />
        {/* Ninja headband slash */}
        <path d="M9 13.5L27 11.5" stroke="#8B5CF6" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      {showText && (
        <span className="font-semibold tracking-tight text-slate-100 text-lg">
          EDA<span className="text-blue-400">Ninja</span>
        </span>
      )}
    </div>
  );
};
