import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

try {
  if (localStorage.getItem('ct_sw_theme') === 'dark') {
    document.body.classList.add('ct-theme-dark');
  }
} catch {
  // Ignore storage access errors
}

createRoot(document.getElementById('root')!).render(<App />);