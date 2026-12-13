import { useEffect, useState } from 'react';
import * as api from './api.js';
import Calendario from './pages/Calendario.jsx';
import Criancas from './pages/Criancas.jsx';
import Mensalidades from './pages/Mensalidades.jsx';
import Caixa from './pages/Caixa.jsx';
import Usuarios from './pages/Usuarios.jsx';
import Config from './pages/Config.jsx';
import LoginModal from './components/LoginModal.jsx';
import Modal from './components/Modal.jsx';

const ANO = 2027;

// Abas e quem pode ver cada uma (admin vê todas)
const ABAS = [
  { id: 'calendario', nome: 'Calendário', setores: null },
  { id: 'criancas', nome: 'Cadastro', setores: ['secretaria', 'tesouraria', 'caixa'] },
  { id: 'mensalidades', nome: 'Mensalidades', setores: ['secretaria', 'tesouraria', 'caixa'] },
  { id: 'caixa', nome: 'Caixa', setores: ['caixa', 'tesouraria'] },
  { id: 'config', nome: 'Configuração', setores: ['tesouraria'] },
  { id: 'usuarios', nome: 'Usuários', setores: ['admin'] },
];

const lerHash = () => window.location.hash.replace('#', '') || 'calendario';

export default function App() {
  const [usuario, setUsuario] = useState(api.getUsuario());
  const [aba, setAba] = useState(lerHash());
  const [modal, setModal] = useState(null); // 'login' | 'menu' | 'senha'

  const abas = ABAS.filter((a) => !a.setores || api.temSetor(usuario, ...a.setores));
  const atual = abas.find((a) => a.id === aba) ? aba : 'calendario';

  useEffect(() => {
    const h = () => setAba(lerHash());
    const expirou = () => setUsuario(null);
    window.addEventListener('hashchange', h);
    window.addEventListener('sessao-expirada', expirou);
    // Confere se o usuário ainda existe/está ativo e se os setores mudaram
    if (api.getToken()) api.atualizarUsuario().then(setUsuario).catch(() => {});
    return () => {
      window.removeEventListener('hashchange', h);
      window.removeEventListener('sessao-expirada', expirou);
    };
  }, []);

  // Mantém a aba ativa visível na barra (celular)
  useEffect(() => {
    document.querySelector('.abas [aria-current=page]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [atual, usuario]);

  function irPara(id) {
    window.location.hash = id === 'calendario' ? '' : id;
    setAba(id);
    window.scrollTo(0, 0);
  }

  function sair() {
    api.sair();
    setUsuario(null);
    setModal(null);
    irPara('calendario');
  }

  return (
    <div className={`app${atual === 'calendario' ? ' app-cal' : ''}`}>
      <header className="topo-app">
        <img className="logo-clube" src="/logo-192.png" alt="Clube de Aventureiros Edificadores" width="48" height="48" />
        <h1>{atual === 'calendario' ? `Calendário AVT ${ANO}` : `AVT ${ANO}`}</h1>
        {abas.length > 1 && (
          <nav className="abas">
            {abas.map((a) => (
              <button key={a.id} aria-current={atual === a.id ? 'page' : undefined} onClick={() => irPara(a.id)}>{a.nome}</button>
            ))}
          </nav>
        )}
        {usuario ? (
          <button className="btn-claro" onClick={() => setModal('menu')}>{usuario.nome.split(' ')[0]} ▾</button>
        ) : (
          <button className="btn-claro" onClick={() => setModal('login')}>Entrar</button>
        )}
      </header>

      {atual === 'calendario' && <Calendario ano={ANO} usuario={usuario} />}
      {atual === 'criancas' && <Criancas ano={ANO} usuario={usuario} />}
      {atual === 'mensalidades' && <Mensalidades ano={ANO} usuario={usuario} />}
      {atual === 'caixa' && <Caixa usuario={usuario} />}
      {atual === 'config' && <Config ano={ANO} usuario={usuario} />}
      {atual === 'usuarios' && <Usuarios />}

      {modal === 'login' && <LoginModal onFechar={() => setModal(null)} onEntrou={(u) => { setUsuario(u); setModal(null); }} />}
      {modal === 'menu' && (
        <Modal titulo={usuario.nome} onFechar={() => setModal(null)}>
          <p className="resumo-modal">Usuário: {usuario.login}</p>
          <div className="acoes">
            <button className="btn-g" onClick={() => setModal('senha')}>Trocar senha</button>
            <button className="btn-x" onClick={sair}>Sair</button>
            <button className="btn-p" onClick={() => setModal(null)}>Fechar</button>
          </div>
        </Modal>
      )}
      {modal === 'senha' && <TrocarSenha onFechar={() => setModal(null)} />}
    </div>
  );
}

function TrocarSenha({ onFechar }) {
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    try {
      await api.trocarSenha(atual, nova);
      setOk(true);
    } catch (err) {
      setErro(err.message);
    }
  }

  return (
    <Modal titulo="Trocar senha" onFechar={onFechar}>
      {ok ? (
        <>
          <p className="dica ok">Senha alterada.</p>
          <div className="acoes"><button className="btn-p" onClick={onFechar}>Fechar</button></div>
        </>
      ) : (
        <form onSubmit={enviar} className="form">
          <label>Senha atual<input type="password" value={atual} onChange={(e) => setAtual(e.target.value)} required autoFocus /></label>
          <label>Nova senha (mín. 6)<input type="password" value={nova} onChange={(e) => setNova(e.target.value)} minLength={6} required autoComplete="new-password" /></label>
          {erro && <p className="erro">{erro}</p>}
          <div className="acoes">
            <button type="button" className="btn-g" onClick={onFechar}>Cancelar</button>
            <button className="btn-p">Salvar</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
