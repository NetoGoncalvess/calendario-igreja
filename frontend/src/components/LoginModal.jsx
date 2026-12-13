import { useState } from 'react';
import Modal from './Modal.jsx';
import * as api from '../api.js';

export default function LoginModal({ onEntrou, onFechar }) {
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [aguarde, setAguarde] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setAguarde(true);
    setErro('');
    try {
      onEntrou(await api.login(login.trim(), senha));
    } catch (err) {
      setErro(err.message);
      setAguarde(false);
    }
  }

  return (
    <Modal titulo="Entrar" onFechar={onFechar}>
      <form onSubmit={enviar} className="form">
        <img className="logo-login" src="/logo-192.png" alt="Clube de Aventureiros Edificadores" width="96" height="96" />
        <label>
          Usuário
          <input value={login} onChange={(e) => setLogin(e.target.value)} autoCapitalize="none" autoComplete="username" required autoFocus />
        </label>
        <label>
          Senha
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" required />
        </label>
        {erro && <p className="erro">{erro}</p>}
        <div className="acoes">
          <button type="button" className="btn-g" onClick={onFechar}>Cancelar</button>
          <button className="btn-p" disabled={aguarde}>{aguarde ? 'Entrando…' : 'Entrar'}</button>
        </div>
      </form>
    </Modal>
  );
}
