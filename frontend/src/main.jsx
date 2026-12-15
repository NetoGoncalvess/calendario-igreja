import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import FormularioPais from './pages/FormularioPais.jsx';
import './styles.css';

// Link do formulário dos pais: /ficha/<token> abre só a ficha, sem o sistema
const m = location.pathname.match(/^\/ficha\/([\w-]{10,})\/?$/);
createRoot(document.getElementById('root')).render(m ? <FormularioPais token={m[1]} /> : <App />);
