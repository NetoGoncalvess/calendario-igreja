import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as api from '../api.js';
import { MESES, DIAS, paraData, dd, semAcento } from '../datas.js';
import EventoModal from '../components/EventoModal.jsx';
import TextoModal from '../components/TextoModal.jsx';
import PdfModal from '../components/PdfModal.jsx';
import Modal from '../components/Modal.jsx';
import { pdfCalendario, nomeArquivo } from '../pdf.js';

const FILTROS = [['', 'Todos'], ['L', 'Igreja local'], ['A', 'ACeAm'], ['C', 'Aventureiros']];
const FILTRO_NOME = { '': 'Todos', L: 'Igreja local', A: 'ACeAm', C: 'Aventureiros' };
const NOME = { L: 'Igreja local', A: 'ACeAm', B: 'Igreja local + ACeAm', C: 'Aventureiros' };
const KEY_MARCADOS = 'cal-periodos-marcados';
// Cada período marcado ganha uma cor própria, para não confundir quando há mais de um
const CORES_PER = ['#5b4fa8', '#2a7d4b', '#b96526', '#3b62c4', '#8a3d6e', '#4f7a2a'];

const passaFiltro = (e, f) => !f || e.categoria === f || (e.categoria === 'B' && (f === 'L' || f === 'A'));
const dmy = (d) => `${dd(d.getDate())}/${dd(d.getMonth() + 1)}`;

// Bolinha(s) de cor da origem do evento
function Cor({ c }) {
  return c === 'B'
    ? <span className="cores"><i className="cor cL" /><i className="cor cA" /></span>
    : <span className="cores"><i className={`cor c${c}`} /></span>;
}

export default function Calendario({ ano, usuario }) {
  const podeEditar = api.temSetor(usuario, 'calendario');
  const [eventos, setEventos] = useState([]);
  const [temas, setTemas] = useState({});
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState('');
  const hoje = new Date();
  const [mes, setMes] = useState(hoje.getFullYear() === ano ? hoje.getMonth() : 0);
  const [dia, setDia] = useState(null); // número do dia selecionado
  const [marcados, setMarcados] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(KEY_MARCADOS)) || []); } catch { return new Set(); }
  });
  const [modal, setModal] = useState(null);
  const [aviso, setAviso] = useState('');
  // Lista da direita pode ser recolhida (fica lembrado neste aparelho)
  const [semLista, setSemLista] = useState(() => {
    try { return localStorage.getItem('cal-sem-lista') === '1'; } catch { return false; }
  });
  function alternarLista() {
    setSemLista(!semLista);
    try { localStorage.setItem('cal-sem-lista', semLista ? '0' : '1'); } catch { /* sem armazenamento */ }
  }
  const grade = useRef(null);

  async function carregar() {
    try {
      const [ev, te] = await Promise.all([api.listarEventos(ano), api.listarTemas(ano)]);
      setEventos(ev);
      setTemas(te);
      setErro('');
    } catch (e) {
      setErro('Não foi possível carregar o calendário. ' + e.message);
    } finally {
      setCarregando(false);
    }
  }
  useEffect(() => { carregar(); }, [ano]);

  function avisar(t) {
    setAviso(t);
    setTimeout(() => setAviso(''), 2500);
  }

  // Eventos com datas prontas; "período" = mais de 3 dias (vai para "Durante o mês")
  const lista = useMemo(() => {
    const q = semAcento(busca.trim());
    return eventos
      .filter((e) => passaFiltro(e, filtro) && (!q || semAcento(`${e.titulo} ${e.local || ''}`).includes(q)))
      .map((e) => {
        const ini = paraData(e.data_inicio);
        const fim = e.data_fim ? paraData(e.data_fim) : ini;
        return { ...e, ini, fim, dias: Math.round((fim - ini) / 864e5) + 1 };
      });
  }, [eventos, busca, filtro]);

  const iniMes = new Date(ano, mes, 1);
  const fimMes = new Date(ano, mes + 1, 0);
  const doMes = lista.filter((e) => e.ini <= fimMes && e.fim >= iniMes);
  const periodos = doMes.filter((e) => e.dias > 3);
  const pontuais = doMes.filter((e) => e.dias <= 3);
  const ativos = periodos.filter((e) => marcados.has(e.id));
  const corPer = (e) => CORES_PER[ativos.indexOf(e) % CORES_PER.length];
  const naData = (e, d) => e.ini <= d && e.fim >= d;

  function marcar(id) {
    const n = new Set(marcados);
    n.has(id) ? n.delete(id) : n.add(id);
    setMarcados(n);
    try { localStorage.setItem(KEY_MARCADOS, JSON.stringify([...n])); } catch { /* sem armazenamento */ }
  }

  function irMes(m) {
    setMes((m + 12) % 12);
    setDia(null);
  }

  // Cada dia mostra os eventos que cabem; o resto vira "+N mais"
  useLayoutEffect(() => {
    const el = grade.current;
    if (!el) return;
    function caber() {
      for (const c of el.querySelectorAll('.dia[data-d]')) {
        const evs = [...c.querySelectorAll('.ev')];
        const mais = c.querySelector('.mais');
        evs.forEach((e) => { e.hidden = false; });
        mais.hidden = true;
        let n = 0;
        while (c.scrollHeight > c.clientHeight + 1 && n < evs.length) {
          evs[evs.length - 1 - n].hidden = true;
          n++;
          mais.hidden = false;
          mais.textContent = `+${n} mais`;
        }
        // Não coube nenhum: mostra a quantidade (toque no dia para ver)
        if (n && n === evs.length) mais.textContent = `${n} evento${n === 1 ? '' : 's'}`;
      }
    }
    caber();
    document.fonts?.ready.then(caber); // a fonte carrega depois e muda a altura das linhas
    const ro = new ResizeObserver(caber);
    ro.observe(el);
    return () => ro.disconnect();
  });

  async function salvarEvento(dados) {
    const atual = modal.evento;
    if (atual?.id) await api.salvarEvento(atual.id, dados);
    else await api.criarEvento(dados);
    setModal(modal.voltar ? { tipo: 'dia', n: modal.voltar } : null);
    avisar('Salvo.');
    carregar();
  }
  async function excluirEvento() {
    await api.excluirEvento(modal.evento.id);
    setModal(modal.voltar ? { tipo: 'dia', n: modal.voltar } : null);
    avisar('Evento excluído.');
    carregar();
  }
  async function salvarTema(t) {
    await api.salvarTema(ano, mes + 1, t);
    setModal(null);
    carregar();
  }

  // Monta as células da grade (domingo a sábado)
  const celulas = [];
  for (let k = 0; k < iniMes.getDay(); k++) celulas.push(null);
  for (let n = 1; n <= fimMes.getDate(); n++) celulas.push(n);
  while (celulas.length % 7) celulas.push(null);

  const buscando = busca.trim().length > 0;
  // Busca vale para o ano todo: resultados agrupados por mês
  const resultados = buscando ? [...lista].sort((a, b) => a.ini - b.ini) : [];
  function irResultado(e) {
    setMes(e.ini.getMonth());
    setDia(e.ini.getDate());
  }
  const diaSel = dia ? new Date(ano, mes, dia) : null;
  const agenda = diaSel ? doMes.filter((e) => naData(e, diaSel)) : pontuais;
  const tema = temas[mes + 1];

  return (
    <div className="calpag">
      <section className="faixa-azul">
        <div className="barra">
          <p className="sub">{lista.length} eventos · igreja local, ACeAm e Clube de Aventureiros</p>
          <input type="search" placeholder="Buscar evento…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar evento" />
          <div className="seg">
            {FILTROS.map(([k, n]) => (
              <button key={k} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{n}</button>
            ))}
          </div>
          {podeEditar && (
            <button className="btn-novo" onClick={() => setModal({ tipo: 'evento', evento: diaSel ? { data_inicio: `${ano}-${dd(mes + 1)}-${dd(dia)}` } : null })}>
              + Novo evento
            </button>
          )}
        </div>
      </section>

      {erro && <p className="erro w-pad">{erro} <button className="btn-g" onClick={carregar}>Tentar de novo</button></p>}

      <div className={`calcorpo${semLista && !buscando ? ' sem-lista' : ''}${buscando ? ' buscando' : ''}`}>
        <section className="cal">
          <div className="mescab">
            <div className="setas">
              <button onClick={() => irMes(mes - 1)} aria-label="Mês anterior">‹</button>
              <button onClick={() => irMes(mes + 1)} aria-label="Próximo mês">›</button>
            </div>
            <h2>{MESES[mes]}</h2>
            {podeEditar ? (
              <button className="tema" onClick={() => setModal({ tipo: 'tema' })}>{tema || '+ tema do mês'}</button>
            ) : (
              tema && <span className="tema">{tema}</span>
            )}
            <button className="btn-lista" onClick={alternarLista} aria-pressed={!semLista} title={semLista ? 'Mostrar a lista ao lado' : 'Recolher a lista'}>
              {semLista ? 'Mostrar lista' : 'Recolher lista'}
            </button>
            <button className="btn-lista btn-pdf" onClick={() => setModal({ tipo: 'pdf' })}>PDF</button>
            <div className="mesesbar">
              {MESES.map((m, i) => (
                <button key={m} aria-pressed={i === mes} className={buscando && !lista.some((e) => e.ini.getMonth() === i) ? 'zero' : undefined} onClick={() => irMes(i)}>
                  {m.slice(0, 3)}
                  <span>{lista.filter((e) => e.ini.getMonth() === i).length}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grade" ref={grade}>
            {DIAS.map((d, i) => <div key={d} className={`dsem${i === 6 ? ' sab' : ''}`}>{d}</div>)}
            {celulas.map((n, i) => {
              if (!n) return <div key={`f${i}`} className="dia fora" />;
              const data = new Date(ano, mes, n);
              const evs = pontuais.filter((e) => naData(e, data));
              // Faixas da semana: cada período fica sempre na mesma altura dentro da semana
              const domingo = new Date(ano, mes, n - data.getDay());
              const sabado = new Date(ano, mes, n - data.getDay() + 6);
              const barras = ativos.filter((e) => e.ini <= sabado && e.fim >= domingo);
              const sab = data.getDay() === 6;
              return (
                <button
                  key={n}
                  data-d={n}
                  className={`dia${sab ? ' sab' : ''}${dia === n ? ' sel' : ''}${barras.length ? ' com-periodo' : ''}`}
                  onClick={() => { setDia(n); setModal({ tipo: 'dia', n }); }}
                  aria-label={`${n} de ${MESES[mes]}, ${evs.length + barras.length} eventos`}
                >
                  <span className="num">{n}</span>
                  {barras.map((e) => {
                    if (!naData(e, data)) return <span key={e.id} className="barra-per vazio-per" />;
                    // Nome do período no 1º dia, no domingo e no dia 1 do mês
                    const inicio = data.getTime() === e.ini.getTime() || data.getDay() === 0 || n === 1;
                    const fim = data.getTime() === e.fim.getTime() || data.getDay() === 6 || n === fimMes.getDate();
                    return (
                      <span key={e.id} className={`barra-per${inicio ? ' ini' : ''}${fim ? ' fim' : ''}`} style={{ background: corPer(e) }}>
                        {inicio ? e.titulo : ' '}
                      </span>
                    );
                  })}
                  {evs.map((e) => (
                    <span key={e.id} className="ev"><Cor c={e.categoria} /><span className="evt">{e.titulo}</span></span>
                  ))}
                  <span className="mais" hidden />
                </button>
              );
            })}
          </div>
          <div className="legenda">
            <span><Cor c="L" />Igreja local</span>
            <span><Cor c="A" />ACeAm</span>
            <span><Cor c="B" />Igreja local + ACeAm</span>
            <span><Cor c="C" />Aventureiros</span>
          </div>
        </section>

        <aside className="agenda" hidden={semLista && !buscando}>
          <div className="numeros">
            <div><b>{doMes.length}</b><small>no mês</small></div>
            <div><b>{pontuais.filter((e) => e.ini.getDay() === 6 && e.ini.getMonth() === mes).length}</b><small>aos sábados</small></div>
            <div><b>{doMes.filter((e) => e.categoria === 'C').length}</b><small>do clube</small></div>
          </div>

          {periodos.length > 0 && (
            <>
              <h4>Durante o mês</h4>
              <p className="dica">Marque para mostrar a duração na grade.</p>
              <div className="periodos">
                {periodos.map((e) => (
                  <label key={e.id} className={`periodo${marcados.has(e.id) ? ' on' : ''}`}>
                    <input type="checkbox" checked={marcados.has(e.id)} onChange={() => marcar(e.id)} />
                    {marcados.has(e.id) && <i className="amostra-cor" style={{ background: corPer(e) }} />}
                    <span className="n">
                      {e.titulo}
                      <small><Cor c={e.categoria} />{dmy(e.ini)} a {dmy(e.fim)} · {e.dias} dias</small>
                    </span>
                    {podeEditar && (
                      <button type="button" className="link" onClick={(x) => { x.preventDefault(); setModal({ tipo: 'evento', evento: e }); }}>Editar</button>
                    )}
                  </label>
                ))}
              </div>
            </>
          )}

          {buscando && (
            <div className="resultados">
              <div className="agcab">
                <h3>Busca no ano</h3>
                <button className="link" onClick={() => setBusca('')}>Limpar</button>
              </div>
              <p className="dica">{resultados.length ? `${resultados.length} resultado${resultados.length === 1 ? '' : 's'} para “${busca.trim()}” em ${ano}. Toque para ir ao dia.` : `Nada encontrado para “${busca.trim()}” em ${ano}.`}</p>
              {resultados.map((e, i) => (
                <div key={e.id}>
                  {(i === 0 || resultados[i - 1].ini.getMonth() !== e.ini.getMonth()) && <h4 className="res-mes">{MESES[e.ini.getMonth()]}</h4>}
                  <button className={`item-ag editavel${e.ini.getMonth() === mes && e.ini.getDate() === dia ? ' atual' : ''}`} onClick={() => irResultado(e)}>
                    <span className={`d${e.ini.getDay() === 6 ? ' sab' : ''}`}>{dd(e.ini.getDate())}<small>{DIAS[e.ini.getDay()]}</small></span>
                    <span className="n">
                      {e.titulo}
                      {(e.dias > 1 || e.local) && <small>{[e.dias > 1 && `até ${dmy(e.fim)}`, e.local].filter(Boolean).join(' · ')}</small>}
                      <small className="origem"><Cor c={e.categoria} />{NOME[e.categoria]}</small>
                    </span>
                  </button>
                </div>
              ))}
            </div>
          )}

          {!buscando && <>
          <div className="agcab">
            <h3>{diaSel ? `${dia} de ${MESES[mes]}` : `${MESES[mes]} em lista`}</h3>
            {diaSel && <button className="link" onClick={() => setDia(null)}>Ver o mês todo</button>}
          </div>
          <p className="dica">
            {diaSel ? `${DIAS[diaSel.getDay()]} · ${agenda.length} evento${agenda.length === 1 ? '' : 's'}` : 'Toque num dia para ver, editar ou criar eventos.'}
          </p>
          {carregando && <p className="vazio">Carregando…</p>}
          {!carregando && !agenda.length && <p className="vazio">Nenhum evento.</p>}
          {agenda.map((e) => {
            const Tag = podeEditar ? 'button' : 'div';
            return (
              <Tag key={e.id} className={`item-ag${podeEditar ? ' editavel' : ''}`} onClick={podeEditar ? () => setModal({ tipo: 'evento', evento: e }) : undefined}>
                <span className={`d${e.ini.getDay() === 6 ? ' sab' : ''}`}>{dd(e.ini.getDate())}<small>{DIAS[e.ini.getDay()]}</small></span>
                <span className="n">
                  {e.titulo}
                  {(e.dias > 1 || e.local) && (
                    <small>{[e.dias > 1 && `até ${dmy(e.fim)} (${DIAS[e.fim.getDay()]})`, e.local].filter(Boolean).join(' · ')}</small>
                  )}
                  <small className="origem"><Cor c={e.categoria} />{NOME[e.categoria]}</small>
                </span>
              </Tag>
            );
          })}
          </>}
        </aside>
      </div>

      {aviso && <div className="toast">{aviso}</div>}
      {modal?.tipo === 'evento' && (
        <EventoModal
          evento={modal.evento}
          ano={ano}
          categoriaPadrao={filtro || 'L'}
          onSalvar={salvarEvento}
          onExcluir={excluirEvento}
          onFechar={() => setModal(modal.voltar ? { tipo: 'dia', n: modal.voltar } : null)}
        />
      )}
      {modal?.tipo === 'dia' && (
        <DiaModal
          data={new Date(ano, mes, modal.n)}
          eventos={lista.filter((e) => naData(e, new Date(ano, mes, modal.n))).sort((a, b) => a.dias - b.dias || a.titulo.localeCompare(b.titulo))}
          podeEditar={podeEditar}
          onEditar={(e) => setModal({ tipo: 'evento', evento: e, voltar: modal.n })}
          onNovo={() => setModal({ tipo: 'evento', evento: { data_inicio: `${ano}-${dd(mes + 1)}-${dd(modal.n)}` }, voltar: modal.n })}
          onFechar={() => setModal(null)}
        />
      )}
      {modal?.tipo === 'pdf' && <PdfCalendario ano={ano} mes={mes} lista={lista} temas={temas} filtro={filtro} busca={busca.trim()} onFechar={() => setModal(null)} />}
      {modal?.tipo === 'tema' && (
        <TextoModal
          titulo={`Tema de ${MESES[mes]}`}
          rotulo="Tema do mês (deixe vazio para tirar)"
          valor={tema || ''}
          onSalvar={salvarTema}
          onFechar={() => setModal(null)}
        />
      )}
    </div>
  );
}

function PdfCalendario({ ano, mes, lista, temas, filtro, busca, onFechar }) {
  const [periodo, setPeriodo] = useState('ano');
  const [formato, setFormato] = useState('grade');
  const descricao = [filtro ? FILTRO_NOME[filtro] : 'Igreja local, ACeAm e Aventureiros', busca && `busca: ${busca}`].filter(Boolean).join(' · ');
  const meses = periodo === 'ano' ? [...Array(12).keys()] : [mes];
  const nome = nomeArquivo(`Calendario AVT ${ano}${periodo === 'ano' ? '' : ` ${MESES[mes]}`}${filtro ? ` ${FILTRO_NOME[filtro]}` : ''}`);
  return (
    <PdfModal
      titulo="PDF do calendário"
      nome={nome}
      gerar={() => pdfCalendario({ ano, eventos: lista, temas, meses, formato, descricao })}
      onFechar={onFechar}
    >
      <label>Período</label>
      <div className="seg seg-claro seg-cheio">
        <button type="button" aria-pressed={periodo === 'ano'} onClick={() => setPeriodo('ano')}>Ano todo</button>
        <button type="button" aria-pressed={periodo === 'mes'} onClick={() => setPeriodo('mes')}>Só {MESES[mes]}</button>
      </div>
      <label>Formato</label>
      <div className="seg seg-claro seg-cheio">
        <button type="button" aria-pressed={formato === 'grade'} onClick={() => setFormato('grade')}>Grade (como na tela)</button>
        <button type="button" aria-pressed={formato === 'lista'} onClick={() => setFormato('lista')}>Lista</button>
      </div>
      <p className="dica">
        {formato === 'grade' ? 'Uma página deitada por mês. ' : 'Todos os eventos em tabela, com local. '}
        Inclui: <b>{descricao}</b>. Para mudar, use os filtros e a busca da tela antes de gerar.
      </p>
    </PdfModal>
  );
}

const DIAS_EXT = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

// Toque no dia: eventos daquele dia, para ver, editar ou criar (como no Agende+)
function DiaModal({ data, eventos, podeEditar, onEditar, onNovo, onFechar }) {
  return (
    <Modal titulo={`${DIAS_EXT[data.getDay()]}, ${data.getDate()} de ${MESES[data.getMonth()]}`} onFechar={onFechar}>
      <p className="dica">{eventos.length ? `${eventos.length} evento${eventos.length === 1 ? '' : 's'}${podeEditar ? ' · toque para editar' : ''}` : 'Nenhum evento neste dia.'}</p>
      <div className="dia-lista">
        {eventos.map((e) => {
          const Tag = podeEditar ? 'button' : 'div';
          return (
            <Tag key={e.id} className={`dia-ev${podeEditar ? ' editavel' : ''}`} onClick={podeEditar ? () => onEditar(e) : undefined}>
              <Cor c={e.categoria} />
              <span className="n">
                {e.titulo}
                <small>{[e.dias > 1 && `${dmy(e.ini)} a ${dmy(e.fim)} · ${e.dias} dias`, e.local, NOME[e.categoria]].filter(Boolean).join(' · ')}</small>
              </span>
              {podeEditar && <span className="seta" aria-hidden="true">›</span>}
            </Tag>
          );
        })}
      </div>
      <div className="acoes">
        <button className="btn-g" onClick={onFechar}>Fechar</button>
        {podeEditar && <button className="btn-novo btn-dia-novo" onClick={onNovo}>+ Novo evento neste dia</button>}
      </div>
    </Modal>
  );
}
