import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { WebGLErrorBoundary } from './components/ui/WebGLErrorBoundary';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <WebGLErrorBoundary
      fallback={
        <div className="min-h-screen bg-[#060709] text-slate-100 flex flex-col items-center justify-center p-6 text-center space-y-4">
          <div className="font-display font-bold text-lg uppercase tracking-wider text-cyan-400">
            AimGODLabX Display Recovery
          </div>
          <p className="text-xs font-mono text-slate-400 max-w-md">
            A rendering error interrupted this view. Reload to reinitialize the training console.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded border border-cyan-400/50 bg-slate-900 text-xs font-mono uppercase text-cyan-300 cursor-pointer"
          >
            Reload Console
          </button>
        </div>
      }
    >
      <App />
    </WebGLErrorBoundary>
  </React.StrictMode>,
);
