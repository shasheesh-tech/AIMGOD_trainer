import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  icon,
  iconPosition = 'left',
  fullWidth = false,
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles =
    'group sheen-sweep tactile-press inline-flex items-center justify-center font-display tracking-wider uppercase font-semibold select-none relative overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-console-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-console-base disabled:opacity-50 disabled:pointer-events-none cursor-pointer';

  const sizeStyles = {
    sm: 'text-xs px-3.5 py-1.5 rounded gap-1.5',
    md: 'text-xs px-5 py-2.5 rounded gap-2',
    lg: 'text-sm px-7 py-3 rounded gap-2.5 font-bold',
  };

  const variantStyles = {
    primary:
      'console-cta-primary',
    secondary:
      'bg-console-panel text-console-bright hover:bg-console-raised/80 border border-console-raised hover:border-console-muted',
    outline:
      'bg-transparent text-console-text border border-console-raised hover:bg-console-raised/45 hover:text-console-bright hover:border-console-muted',
    danger:
      'bg-brand-rose/90 text-white hover:bg-brand-rose border border-brand-rose/60',
    ghost:
      'bg-transparent text-console-text hover:text-console-bright hover:bg-console-raised/45',
  };

  return (
    <button
      className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      disabled={disabled}
      {...props}
    >
      {icon && iconPosition === 'left' && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
      {icon && iconPosition === 'right' && <span className="shrink-0">{icon}</span>}
    </button>
  );
};
