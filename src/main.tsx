import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AppProvider } from './ui/AppContext';
import './styles.css';

// Sin StrictMode a propósito: el doble montaje de desarrollo abriría y cerraría el micrófono dos veces.
createRoot(document.getElementById('root')!).render(
  <AppProvider>
    <App />
  </AppProvider>,
);
