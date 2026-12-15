import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './canvas-studio.css';

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
