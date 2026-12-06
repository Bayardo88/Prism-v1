import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { BackendProvider } from './data/backend.js';

const el = document.getElementById('root');
if (el) createRoot(el).render(<BackendProvider><App /></BackendProvider>);
