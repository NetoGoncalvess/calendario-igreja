import { useEffect, useMemo, useState } from 'react';
import * as api from './api.js';
import { MESES, DIAS, ETIQUETA, paraData, dd, semAcento } from './datas.js';
import EventoModal from './components/EventoModal.jsx';
import TextoModal from './components/TextoModal.jsx';

const ANO = 2027;
const FILTROS = [
  ['', 'Todos'],
  ['L', 'Igreja local'],
  ['A', 'ACeAm'],
  ['C', 'Aventureiros'],
];

function passaFiltro(e, filtro) {
  if (!filtro) return true;
  if (e.categoria === filtro) return true;
  return e.categoria === 'B' && (filtro === 'L' || filtro === 'A');
}

export default function App() {
  const [eventos, setEventos] = useState([]);
  const [temas, setTemas] = useState({});
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState('');
  const [admin, setAdmin] = useState(!!api.getToken());
  const [modal, setModal] = useState(null); // {tipo:'evento'|'tema'|'login', ...}
  const [aviso, setAviso] = useState('');

  async function carregar() {
    try {
      const [ev, te] = await Promise.all([api.listarEventos(ANO), api.listarTemas(ANO)]);
      setEventos(ev);
      setTemas(te);
      setErro('');
    } catch (e) {
      setErro('Não foi possível carregar o calendário. ' + e.message);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  function avisar(t) {
    setAviso(t);
    setTimeout(() => setAviso(''), 2500);
  }

  // Se o token expirou, volta para modo visualização
  function tratarErro(e) {
    if (!api.getToken()) setAdmin(false);
    throw e;
  }

  const porMes = useMemo(() => {
    const q = semAcento(busca.trim());
    const lista = eventos.filter(
      (e) => passaFiltro(e, filtro) && (!q || semAcento(e.titulo + ' ' + (e.local || '')).includes(q))
    );
    const meses = Array.from({ length: 12 }, () => []);
    for (const e of lista) meses[paraData(e.data_inicio).getMonth()].push(e);
    return meses;
  }, [eventos, busca, filtro]);

  const filtrando = !!(busca.trim() || filtro);

  function abrirEvento(e) {
    if (!admin) return;
    setModal({ tipo: 'evento', evento: e });
  }

  async function salvarEvento(dados) {
    const atual = modal.evento;
    try {
      if (atual?.id) {
        const s = await api.salvarEvento(atual.id, dados);
        setEventos((l) => ordenar(l.map((x) => (x.id === s.id ? s : x))));
      } else {
        const s = await api.criarEvento(dados);
        setEventos((l) => ordenar([...l, s]));
      }
      setModal(null);
      avisar('Salvo.');
    } catch (e) {
      tratarErro(e);
    }
  }

  async function excluirEvento() {
    const id = modal.evento.id;
    try {
      await api.excluirEvento(id);
      setEventos((l) => l.filter((x) => x.id !== id));
      setModal(null);
      avisar('Evento excluído.');
    } catch (e) {
      tratarErro(e);
    }
  }

  async function salvarTema(mes, tema) {
    try {
      await api.salvarTema(ANO, mes, tema);
      setTemas((t) => {
        const n = { ...t };
        if (tema) n[mes] = tema;
        else delete n[mes];
        return n;
      });
      setModal(null);
    } catch (e) {
      tratarErro(e);
    }
  }

  async function entrar(senha) {
    await api.login(senha);
    setAdmin(true);
    setModal(null);
    avisar('Modo de edição ativado.');
  }

  function sairAdmin() {
    api.sair();
    setAdmin(false);
  }

  return (
    <>
      <header className="topo">
        <div className="w">
          <div className="linha">
            <h1>Calendário AVT {ANO}</h1>
            {admin ? (
              <button className="btn-claro" onClick={sairAdmin}>Sair</button>
            ) : (
              <button className="btn-claro" onClick={() => setModal({ tipo: 'login' })}>Entrar para editar</button>
            )}
          </div>
          <p className="sub">
            {eventos.length} eventos · igreja local, ACeAm e Clube de Aventureiros
          </p>
          <div className="barra">
            <input
              type="search"
              placeholder="Buscar evento…"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              aria-label="Buscar"
            />
            <div className="seg">
              {FILTROS.map(([k, n]) => (
                <button key={k} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{n}</button>
              ))}
            </div>
            {admin && (
              <button className="btn-novo" onClick={() => setModal({ tipo: 'evento', evento: null })}>
                + Novo evento
              </button>
            )}
          </div>
        </div>
      </header>

      <nav className="meses">
        {MESES.map((m, i) => (
          <a key={m} href={`#m${i + 1}`}>{m.slice(0, 3)}</a>
        ))}
      </nav>

      <main className="w lista">
        {carregando && <p className="vazio">Carregando…</p>}
        {erro && <p className="erro">{erro} <button className="btn-g" onClick={carregar}>Tentar de novo</button></p>}
        {!carregando && !erro && porMes.every((m) => !m.length) && filtrando && <p className="vazio">Nada encontrado.</p>}
        {!carregando &&
          !erro &&
          porMes.map((itens, i) => {
            const mes = i + 1;
            if (filtrando && !itens.length) return null;
            const tema = temas[mes];
            return (
              <section key={mes}>
                <div className="mh" id={`m${mes}`}>
                  <h2>{MESES[i]}</h2>
                  {admin ? (
                    <button className="tema" onClick={() => setModal({ tipo: 'tema', mes })}>
                      {tema || '+ tema do mês'}
                    </button>
                  ) : (
                    tema && <span className="tema">{tema}</span>
                  )}
                </div>
                {!itens.length && <p className="vazio">Nenhum evento.</p>}
                {itens.map((e) => (
                  <Linha key={e.id} e={e} admin={admin} onClick={() => abrirEvento(e)} />
                ))}
              </section>
            );
          })}
      </main>

      {aviso && <div className="toast">{aviso}</div>}

      {modal?.tipo === 'evento' && (
        <EventoModal
          evento={modal.evento}
          ano={ANO}
          categoriaPadrao={filtro || 'L'}
          onSalvar={salvarEvento}
          onExcluir={excluirEvento}
          onFechar={() => setModal(null)}
        />
      )}
      {modal?.tipo === 'tema' && (
        <TextoModal
          titulo={`Tema de ${MESES[modal.mes - 1]}`}
          rotulo="Tema do mês (deixe vazio para tirar)"
          valor={temas[modal.mes] || ''}
          onSalvar={(t) => salvarTema(modal.mes, t)}
          onFechar={() => setModal(null)}
        />
      )}
      {modal?.tipo === 'login' && (
        <TextoModal
          titulo="Entrar para editar"
          rotulo="Senha"
          tipo="password"
          obrigatorio
          botao="Entrar"
          onSalvar={entrar}
          onFechar={() => setModal(null)}
        />
      )}
    </>
  );
}

function ordenar(l) {
  return [...l].sort(
    (a, b) =>
      a.data_inicio.localeCompare(b.data_inicio) ||
      (b.data_fim || b.data_inicio).localeCompare(a.data_fim || a.data_inicio) ||
      a.id - b.id
  );
}

function Linha({ e, admin, onClick }) {
  const ini = paraData(e.data_inicio);
  const fim = e.data_fim ? paraData(e.data_fim) : null;
  const detalhes = [
    fim && `até ${dd(fim.getDate())}/${dd(fim.getMonth() + 1)} (${DIAS[fim.getDay()]})`,
    e.local,
  ].filter(Boolean).join(' · ');
  const Tag = admin ? 'button' : 'div';
  return (
    <Tag className={`ev${admin ? ' editavel' : ''}`} onClick={admin ? onClick : undefined}>
      <span className={`d${ini.getDay() === 6 ? ' sab' : ''}`}>
        {dd(ini.getDate())}
        <small>{DIAS[ini.getDay()]}</small>
      </span>
      <span className="n">
        {e.titulo}
        {detalhes && <small>{detalhes}</small>}
      </span>
      {e.categoria === 'B' ? (
        <span className="tags">
          <span className="t tL">Igreja local</span>
          <span className="t tA">ACeAm</span>
        </span>
      ) : (
        <span className={`t t${e.categoria}`}>{ETIQUETA[e.categoria]}</span>
      )}
    </Tag>
  );
}
