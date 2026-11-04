import { createRoot } from 'react-dom/client';
import { App } from './App';
import '@fontsource-variable/inter';
import './design/tokens.css';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Application root not found');
createRoot(root).render(<App />);
