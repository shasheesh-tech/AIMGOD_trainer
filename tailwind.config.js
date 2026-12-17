/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        console: {
          base: 'rgb(var(--rgb-console-base) / <alpha-value>)',
          panel: 'rgb(var(--rgb-console-panel) / <alpha-value>)',
          raised: 'rgb(var(--rgb-console-raised) / <alpha-value>)',
          muted: 'rgb(var(--rgb-console-muted) / <alpha-value>)',
          text: 'rgb(var(--rgb-console-text) / <alpha-value>)',
          bright: 'rgb(var(--rgb-console-bright) / <alpha-value>)',
          cyan: 'rgb(var(--rgb-console-cyan) / <alpha-value>)',
        },
        lab: {
          void: 'rgb(var(--rgb-lab-void) / <alpha-value>)',
          recess: 'rgb(var(--rgb-lab-recess) / <alpha-value>)',
          chassis: 'rgb(var(--rgb-lab-chassis) / <alpha-value>)',
          rule: 'rgb(var(--rgb-lab-rule) / <alpha-value>)',
          bevel: 'rgb(var(--rgb-lab-bevel) / <alpha-value>)',
          muted: 'rgb(var(--rgb-lab-muted) / <alpha-value>)',
          label: 'rgb(var(--rgb-lab-label) / <alpha-value>)',
          ink: 'rgb(var(--rgb-lab-ink) / <alpha-value>)',
          peak: 'rgb(var(--rgb-lab-peak) / <alpha-value>)',
        },
        signal: {
          active: 'rgb(var(--rgb-console-cyan) / <alpha-value>)',
          ok: 'rgb(var(--rgb-signal-ok) / <alpha-value>)',
          'ok-dim': 'var(--signal-ok-dim)',
          warn: 'rgb(var(--rgb-signal-warn) / <alpha-value>)',
          'warn-dim': 'var(--signal-warn-dim)',
          danger: 'rgb(var(--rgb-signal-danger) / <alpha-value>)',
          'danger-dim': 'var(--signal-danger-dim)',
        },
        dark: {
          950: '#0B0B0B',
          900: '#111111',
          850: '#151515',
          800: '#1A1A1A',
          750: '#222222',
          700: '#2A2A2A',
          600: '#333333',
          500: '#6B6B6B',
        },
        brand: {
          cyan: '#00F0FF',
          'cyan-dim': 'rgba(0, 240, 255, 0.14)',
          'cyan-glow': 'rgba(0, 240, 255, 0.28)',
          amber: '#F5B041',
          'amber-dim': 'rgba(245, 176, 65, 0.14)',
          emerald: '#2EE59D',
          'emerald-dim': 'rgba(46, 229, 157, 0.14)',
          rose: '#FF5C7A',
          'rose-dim': 'rgba(255, 92, 122, 0.14)',
          purple: '#9d4edd',
        }
      },
      fontFamily: {
        display: ['Orbitron', 'Rajdhani', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        'glow-cyan': '0 0 25px rgba(0, 240, 255, 0.35)',
        'glow-cyan-sm': '0 0 12px rgba(0, 240, 255, 0.25)',
        'glow-amber': '0 0 25px rgba(255, 170, 0, 0.35)',
        'glow-rose': '0 0 25px rgba(255, 46, 99, 0.35)',
        'glow-emerald': '0 0 25px rgba(0, 245, 155, 0.35)',
      },
      backgroundImage: {
        'tactical-grid': "radial-gradient(circle, rgba(0, 240, 255, 0.08) 1px, transparent 1px)",
        'radial-vignette': 'radial-gradient(circle at center, transparent 30%, rgba(6, 7, 10, 0.85) 100%)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        }
      }
    },
  },
  plugins: [],
}
