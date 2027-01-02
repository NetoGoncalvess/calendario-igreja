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
import MenuLateral from './components/MenuLateral.jsx';

const ANO = 2027;

// Abas e quem pode ver cada uma (admin vê todas)
const ABAS = [
  { id: 'calendario', nome: 'Calendário', setores: null },
  { id: 'criancas', nome: 'Cadastro', setores: ['secretaria', 'tesouraria', 'caixa'] },
  { id: 'mensalidades', nome: 'Mensalidades', setores: ['secretaria', 'tesouraria', 'caixa'] },
  { id: 'caixa', nome: 'Caixa', setores: ['caixa', 'tesouraria'], gestao: true },
  { id: 'config', nome: 'Configuração', setores: ['tesouraria'], gestao: true },
  { id: 'usuarios', nome: 'Usuários', setores: ['admin'], gestao: true },
];

const lerHash = () => window.location.hash.replace('#', '') || 'calendario';

export default function App() {
  const [usuario, setUsuario] = useState(api.getUsuario());
  const [aba, setAba] = useState(lerHash());
  const [modal, setModal] = useState(null); // 'login' | 'menu' | 'senha'
  const [menu, setMenu] = useState(false); // menu lateral (celular/iPad em pé)
  const [contagem, setContagem] = useState({}); // números no menu (fichas para conferir)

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

  // Número ao lado de "Cadastro": fichas enviadas esperando conferência
  async function contar() {
    if (!api.temSetor(usuario, 'secretaria')) return setContagem({});
    try {
      const lista = await api.listarCriancas(ANO);
      setContagem({ criancas: lista.filter((k) => k.ativo && k.ficha_estado === 'ENVIADO').length });
    } catch { /* sem conexão: mantém */ }
  }
  useEffect(() => { contar(); }, [usuario, atual]);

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
        {abas.length > 1 && (
          <button className="btn-menu" onClick={() => { contar(); setMenu(true); }} aria-label="Abrir menu">
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            {contagem.criancas > 0 && <span className="btn-menu-ponto" aria-hidden="true" />}
          </button>
        )}
        <img className="logo-clube" src="/logo-192.png" alt="Clube de Aventureiros Edificadores" width="48" height="48" />
        <h1>{atual === 'calendario' && <span className="h1-cal">Calendário </span>}Edificadores {ANO}</h1>
        {abas.length > 1 && (
          <nav className="abas">
            {abas.map((a) => (
              <button key={a.id} aria-current={atual === a.id ? 'page' : undefined} onClick={() => irPara(a.id)}>{a.nome}{contagem[a.id] > 0 && <span className="aba-badge">{contagem[a.id]}</span>}</button>
            ))}
          </nav>
        )}
        <div className="topo-dir">
          <BotaoTema />
          {usuario ? (
            <button className="btn-claro btn-usuario" onClick={() => setModal('menu')} aria-label={`Usuário: ${usuario.nome}`}>
              <svg className="ic-usuario" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="8" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.9" /><path d="M4.5 20.5c.8-4 3.8-6.3 7.5-6.3s6.7 2.3 7.5 6.3" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /></svg>
              <span className="nome-usuario">{usuario.nome.split(' ')[0]} ▾</span>
            </button>
          ) : (
            <button className="btn-claro" onClick={() => setModal('login')}>Entrar</button>
          )}
        </div>
      </header>

      {menu && (
        <MenuLateral abas={abas} atual={atual} contagem={contagem} usuario={usuario} onIr={irPara} onFechar={() => setMenu(false)} onUsuario={() => setModal('menu')} />
      )}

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

// Tema claro / escuro: começa seguindo o aparelho; a escolha fica salva neste aparelho
function BotaoTema() {
  const sistema = () => (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const [tema, setTema] = useState(() => {
    try { return localStorage.getItem('tema') || sistema(); } catch { return sistema(); }
  });
  function trocar() {
    const novo = tema === 'dark' ? 'light' : 'dark';
    setTema(novo);
    document.documentElement.style.colorScheme = novo;
    try { localStorage.setItem('tema', novo); } catch { /* sem armazenamento */ }
  }
  const escuro = tema === 'dark';
  return (
    <button className="btn-claro btn-tema" onClick={trocar} aria-label={escuro ? 'Usar tema claro' : 'Usar tema escuro'} title={escuro ? 'Tema claro' : 'Tema escuro'}>
      {escuro ? (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor" /><g stroke="currentColor" strokeWidth="2" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <line key={a} x1="12" y1="2.5" x2="12" y2="4.5" transform={`rotate(${a} 12 12)`} />)}</g></svg>
      ) : (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="currentColor" /></svg>
      )}
    </button>
  );
}
