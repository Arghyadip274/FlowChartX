import { createRoot } from 'react-dom/client';
import '@fontsource-variable/big-shoulders-stencil/index.css';
import '@fontsource-variable/sometype-mono/index.css';
import { App } from './App.tsx';
import './styles.css';

createRoot(document.getElementById('root')!).render(<App />);
