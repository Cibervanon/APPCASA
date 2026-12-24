import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles.css';

try {
  if (localStorage.getItem('appcasa_a11y_large') === '1') document.documentElement.classList.add('a11y-large');
  if (localStorage.getItem('appcasa_a11y_contrast') === '1') document.documentElement.classList.add('a11y-contrast');
} catch { /* ignorar */ }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
