import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App.jsx';
import { makeStore } from './app/store.js';
import './styles/main.scss';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App store={makeStore()} />
  </StrictMode>,
);
