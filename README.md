# Calendário ACeAm 2027

Igual ao odonto: **um serviço só no Railway**. O Express (Node) entrega a API e também as telas do React (Vite). Banco: **PostgreSQL no Railway**.

- Qualquer pessoa com o link **vê** o calendário.
- Com a senha de admin: **criar, editar e excluir** eventos e mudar o tema do mês.
- Já vem com os 238 eventos (ACeAm + Clube de Aventureiros jan–mar).

```
calendario-igreja/
├── package.json  build (instala tudo + build do Vite) e start (node backend/server.js)
├── backend/      server.js, db.js, seed.js, seed-data.json
└── frontend/     React + Vite (src/App.jsx, src/components/…)
```

## 1. GitHub

Crie o repositório (ex.: `NetoGoncalvess/calendario-igreja`) e envie a pasta inteira.

## 2. Railway (projeto separado)

1. **New Project → Deploy from GitHub repo** → `calendario-igreja`.
2. **Settings** do serviço: Root Directory **vazio** (raiz do repositório).
   O Railway roda sozinho `npm run build` e `npm start`. Se pedir: Build Command `npm run build`, Start Command `npm start`.
3. **+ New → Database → PostgreSQL** no mesmo projeto.
4. **Variables** do serviço:
   | Variável | Valor |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
   | `ADMIN_PASSWORD` | a senha para editar |
   | `JWT_SECRET` | uma frase longa qualquer |
5. **Settings → Networking → Generate Domain**. Esse é o endereço do calendário.
   Teste: `https://SEU-DOMINIO.up.railway.app/api/health` → `{"ok":true}`.
6. **Carregar os eventos** (uma vez). No PC, na raiz do projeto:
   ```
   npm install --prefix backend
   set DATABASE_URL=<DATABASE_PUBLIC_URL do Postgres no Railway>
   npm run seed
   ```
   (PowerShell: `$env:DATABASE_URL="..."`.) Só insere se a tabela estiver vazia; `node backend/seed.js --forcar` apaga e recarrega.

As tabelas são criadas sozinhas quando o servidor sobe.


## Financeiro (Clube de Aventureiros)

Login individual, cada usuário liberado só nos setores dele:

| Setor | O que pode |
|---|---|
| Administrador | Tudo, inclusive criar usuários |
| Calendário | Criar, editar e excluir eventos |
| Secretaria | Cadastro de crianças e responsáveis |
| Tesouraria | Valores, mensalidades, AVENTURI, baixas |
| Caixa | Entradas e saídas do caixa |

- **Primeiro acesso:** usuário `admin` com a senha da variável `ADMIN_PASSWORD`. Depois crie os outros em **Usuários** e troque a sua senha no menu do seu nome.
- **Configuração:** valor da mensalidade (fev–nov), % de desconto do 2º filho em diante, valor do AVENTURI. "Salvar e gerar cobranças" cria as cobranças de todas as crianças. Mudou o valor? Gere de novo: só muda o que ainda não tem pagamento.
- **Baixa:** só com comprovante (foto ou PDF). AVENTURI aceita parcelas: cada baixa abate do total.
- **Caixa:** saída nasce "em aberto" com o nome de quem pegou; só finaliza com o comprovante da compra e o valor gasto (mostra troco ou reembolso). Mensalidades pagas entram no caixa sozinhas.
- Nada é apagado: pagamento ou lançamento errado é **cancelado com motivo** e fica no histórico.
- Comprovantes ficam no próprio PostgreSQL (fotos comprimidas no celular antes de enviar).

## Rodar no PC

```
cd backend && copy .env.example .env    # preencha DATABASE_URL, ADMIN_PASSWORD, JWT_SECRET
npm install && npm run seed && npm start          # API na 3001

cd frontend && npm install && npm run dev         # http://localhost:5173 (/api vai para a 3001)
```
Ou como no Railway, na raiz: `npm run build` e `npm start` → tudo em http://localhost:3001
(nesse caso as variáveis precisam estar no ambiente, o `.env` do backend só é lido rodando de dentro de `backend/`).

## API

| Método | Rota | Login |
|---|---|---|
| GET | `/api/eventos?ano=2027` | — |
| GET | `/api/temas?ano=2027` | — |
| POST | `/api/login` `{ senha }` → `{ token }` | — |
| POST | `/api/eventos` | ✔ |
| PUT | `/api/eventos/:id` | ✔ |
| DELETE | `/api/eventos/:id` | ✔ |
| PUT | `/api/temas/:ano/:mes` `{ tema }` (vazio remove) | ✔ |

Evento: `{ data_inicio: "2027-03-06", data_fim: null, titulo, categoria: "L"|"A"|"B"|"C", local }`
— L = Igreja local, A = ACeAm, B = Igreja local + ACeAm, C = Clube de Aventureiros.
