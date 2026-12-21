import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/designSystem.css';
import App from './App';
import { ThemeProvider } from './context/ThemeContext';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { ToastProvider } from './context/ToastContext';
import MotionProvider from './motion/MotionProvider';

function AppProviders() {
  const { workspace, activeManagedOrg } = useWorkspace();
  const resetKey = [
    workspace?.user?.id || 'signed-out',
    workspace?.organization?.id || 'no-org',
    activeManagedOrg?.id || 'no-support-session',
  ].join(':');
  return (
    <MotionProvider>
      <ToastProvider resetKey={resetKey}>
        <App />
      </ToastProvider>
    </MotionProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <WorkspaceProvider>
        <AppProviders />
      </WorkspaceProvider>
    </ThemeProvider>
  </React.StrictMode>
);
