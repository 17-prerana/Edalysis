import React from 'react';

interface LogoProps {
  showText?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ showText = true }) => (
  <span className="font-semibold tracking-tight text-stone-900 text-lg">
    {showText ? 'Edalysis' : null}
  </span>
);
