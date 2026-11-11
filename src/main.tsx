import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/tokens.css';
import './ui/base.css';
import './ui/ui.css';
import App from './App';
import { APP_NAME } from './config/app';
import { initRouter } from './router/router';
import { startCapabilityDetection } from './xr/capabilities';

initRouter();
startCapabilityDetection();
document.title = APP_NAME;

// iOS Safari ignores user-scalable=no, so block page pinch-zoom here.
// (3D views handle pinch themselves through pointer events.)
document.addEventListener('gesturestart', (event) => event.preventDefault());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
