import { useEffect, useState } from 'react';
import * as api from '../api.js';
import { reais, paraCentavos, paraCampo } from '../util.js';
import { MESES } from '../datas.js';

export default function Config({ ano }) {
  const [f, setF] = useState(null);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  const [aguarde, setAguarde] = useState(false);

  useEffect(() => {
    api.lerConfig(ano)
      .then((c) => setF({
        ...c,
        inscricao: paraCampo(c.inscricao),
        inscricao_vencimento: c.inscricao_vencimento || `${ano}-02-10`,
        mensalidade: paraCampo(c.mensalidade),
        aventuri: paraCampo(c.aventuri),
        aventuri_vencimento: c.aventuri_vencimento || '',
      }))
      .catch((e) => setErro(e.message));
  }, [ano]);

  if (!f) return <main className="w pagina">{erro ? <p className="erro">{erro}</p> : <p className="vazio">Carregando…</p>}</main>;

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const marcarMes = (m) => setF({ ...f, meses: f.meses.includes(m) ? f.meses.filter((x) => x !== m) : [...f.meses, m].sort((a, b) => a - b) });

  const mens = paraCentavos(f.mensalidade) || 0;
  const desc = Math.round((mens * (Number(f.desconto_irmao_pct) || 0)) / 100);

  async function salvar(e) {
    e.preventDefault();
    setErro('');
    setMsg('');
    const inscricao = paraCentavos(f.inscricao) ?? 0;
    const mensalidade = paraCentavos(f.mensalidade) ?? 0;
    const aventuri = paraCentavos(f.aventuri) ?? 0;
    setAguarde(true);
    try {
      await api.salvarConfig(ano, { ...f, inscricao, mensalidade, aventuri, desconto_irmao_pct: Number(f.desconto_irmao_pct) || 0, aventuri_vencimento: f.aventuri_vencimento || null });
      const r = await api.gerarCobrancas(ano);
      setMsg(`Salvo. ${r.criadas} cobranças criadas, ${r.atualizadas} atualizadas e ${r.canceladas} retiradas. Cobranças que já têm pagamento não mudam.`);
    } catch (err) {
      setErro(err.message);
    } finally {
      setAguarde(false);
    }
  }

  return (
    <main className="w pagina">
      <div className="cab"><div><h2>Configuração {ano}</h2><p className="sub2">Valores das mensalidades e do AVENTURI</p></div></div>
      <form onSubmit={salvar} className="form form-config">
        <section className="bloco">
          <h3>Inscrição (fevereiro)</h3>
          <div className="dois">
            <label>Valor (R$)<input inputMode="decimal" value={f.inscricao} onChange={set('inscricao')} placeholder="0,00" /></label>
            <label>Vencimento<input type="date" value={f.inscricao_vencimento} onChange={set('inscricao_vencimento')} /></label>
          </div>
          <label className="chk"><input type="checkbox" checked={f.inscricao_desconto_irmao} onChange={set('inscricao_desconto_irmao')} /> Aplicar desconto de irmão na inscrição</label>
        </section>

        <section className="bloco">
          <h3>Mensalidade</h3>
          <div className="dois">
            <label>Valor (R$)<input inputMode="decimal" value={f.mensalidade} onChange={set('mensalidade')} placeholder="0,00" /></label>
            <label>Dia do vencimento<input type="number" min="1" max="28" value={f.dia_vencimento} onChange={set('dia_vencimento')} /></label>
          </div>
          <div className="meses-chk">
            {MESES.map((m, i) => (
              <label key={m} className="chk"><input type="checkbox" checked={f.meses.includes(i + 1)} onChange={() => marcarMes(i + 1)} /> {m.slice(0, 3)}{i === 1 && '*'}</label>
            ))}
          </div>
          <p className="dica">* Fevereiro é o mês da inscrição, que tem valor próprio (acima). Deixe Fev desmarcado para não cobrar mensalidade junto.</p>
        </section>

        <section className="bloco">
          <h3>Desconto para irmãos</h3>
          <label>Desconto do 2º filho em diante (%)<input type="number" min="0" max="100" value={f.desconto_irmao_pct} onChange={set('desconto_irmao_pct')} /></label>
          {mens > 0 && <p className="dica">1º filho paga {reais(mens)}; os irmãos pagam {reais(mens - desc)} por mês.</p>}
        </section>

        <section className="bloco">
          <h3>AVENTURI</h3>
          <div className="dois">
            <label>Valor total (R$)<input inputMode="decimal" value={f.aventuri} onChange={set('aventuri')} placeholder="0,00" /></label>
            <label>Pagar até<input type="date" value={f.aventuri_vencimento} onChange={set('aventuri_vencimento')} /></label>
          </div>
          <label className="chk"><input type="checkbox" checked={f.aventuri_desconto_irmao} onChange={set('aventuri_desconto_irmao')} /> Aplicar desconto de irmão no AVENTURI</label>
          <p className="dica">O pai pode pagar tudo de uma vez ou em parcelas: cada baixa abate do total.</p>
        </section>

        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="dica ok">{msg}</p>}
        <div className="acoes">
          <button className="btn-p" disabled={aguarde}>{aguarde ? 'Salvando…' : 'Salvar e gerar cobranças'}</button>
        </div>
      </form>
    </main>
  );
}
