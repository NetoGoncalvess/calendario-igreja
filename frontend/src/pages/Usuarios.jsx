import { useEffect, useState } from 'react';
import * as api from '../api.js';
import Modal from '../components/Modal.jsx';

export const SETORES = [
  ['admin', 'Administrador', 'Tudo, inclusive usuários'],
  ['calendario', 'Calendário', 'Criar e editar eventos'],
  ['secretaria', 'Secretaria', 'Cadastro de crianças e responsáveis'],
  ['tesouraria', 'Tesouraria', 'Valores, mensalidades, AVENTURI e baixas'],
  ['caixa', 'Caixa', 'Entradas e saídas do caixa'],
];
const nomeSetor = Object.fromEntries(SETORES.map(([k, n]) => [k, n]));

export default function Usuarios() {
  const [lista, setLista] = useState([]);
  const [erro, setErro] = useState('');
  const [editar, setEditar] = useState(null);

  async function carregar() {
    try { setLista(await api.listarUsuarios()); } catch (e) { setErro(e.message); }
  }
  useEffect(() => { carregar(); }, []);

  return (
    <main className="w pagina">
      <div className="cab">
        <div>
          <h2>Usuários</h2>
          <p className="sub2">Cada pessoa com seu login, liberada só nos setores dela</p>
        </div>
        <button className="btn-novo" onClick={() => setEditar({})}>+ Novo usuário</button>
      </div>
      {erro && <p className="erro">{erro}</p>}
      <div className="itens">
        {lista.map((u) => (
          <button key={u.id} className={`item${u.ativo ? '' : ' inativo'}`} onClick={() => setEditar(u)}>
            <span className="n">
              {u.nome}
              <small>{u.login}{!u.ativo && ' · desativado'}</small>
            </span>
            <span className="tags tags-quebra">
              {u.setores.map((s) => <span key={s} className="pill aberta">{nomeSetor[s] || s}</span>)}
            </span>
          </button>
        ))}
      </div>
      {editar && <UsuarioModal usuario={editar} onFechar={() => setEditar(null)} onSalvo={() => { setEditar(null); carregar(); }} />}
    </main>
  );
}

function UsuarioModal({ usuario, onSalvo, onFechar }) {
  const novo = !usuario.id;
  const [f, setF] = useState({
    nome: usuario.nome || '',
    login: usuario.login || '',
    senha: '',
    setores: usuario.setores || [],
    ativo: usuario.ativo !== false,
  });
  const [erro, setErro] = useState('');
  const [aguarde, setAguarde] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const marcar = (s) => setF({ ...f, setores: f.setores.includes(s) ? f.setores.filter((x) => x !== s) : [...f.setores, s] });

  async function enviar(e) {
    e.preventDefault();
    setAguarde(true);
    setErro('');
    try {
      if (novo) await api.criarUsuario(f);
      else await api.salvarUsuario(usuario.id, { ...f, senha: f.senha || null });
      onSalvo();
    } catch (err) {
      setErro(err.message);
      setAguarde(false);
    }
  }

  return (
    <Modal titulo={novo ? 'Novo usuário' : 'Editar usuário'} onFechar={onFechar}>
      <form onSubmit={enviar} className="form">
        <label>Nome<input value={f.nome} onChange={set('nome')} required autoFocus /></label>
        <div className="dois">
          <label>Login<input value={f.login} onChange={set('login')} disabled={!novo} autoCapitalize="none" required /></label>
          <label>{novo ? 'Senha' : 'Nova senha (opcional)'}<input type="password" value={f.senha} onChange={set('senha')} required={novo} minLength={6} autoComplete="new-password" /></label>
        </div>
        <fieldset className="setores">
          <legend>Setores</legend>
          {SETORES.map(([k, n, d]) => (
            <label key={k} className="chk">
              <input type="checkbox" checked={f.setores.includes(k)} onChange={() => marcar(k)} />
              <span><b>{n}</b> <small>{d}</small></span>
            </label>
          ))}
        </fieldset>
        {!novo && (
          <label className="chk"><input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} /> Usuário ativo</label>
        )}
        {erro && <p className="erro">{erro}</p>}
        <div className="acoes">
          <button type="button" className="btn-g" onClick={onFechar}>Cancelar</button>
          <button className="btn-p" disabled={aguarde}>{aguarde ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Modal>
  );
}
