# ROM Carneiros — contexto do projeto

Atualizado em 31/12/2026. O histórico de mudanças está em `docs/HISTORICO.md`.

## 1. O que é e para quem

ROM Carneiros é o site de divulgação e o sistema de reservas e operação do salão temporário do ROM Concept na Villa Mouton, na Praia dos Carneiros (Tamandaré, PE), durante o Réveillon 2026/2027, em parceria com a Wella Professionals.

Públicos:

- **Clientes**: veem a página inicial e reservam serviços de cabelo, barbearia, maquiagem e unhas em `/reservar`, pagando um sinal via PIX.
- **Operação (Amanda)**: administra agenda, reservas, clientes, serviços, equipe e caixa em `/admin`.
- **Profissionais**: consultam a própria agenda em `/pro`, só para leitura.
- **Sócios (Henrique, Romeu e Waltter)**: acompanham um resumo visual em `/dono`, só para leitura.

Regras da temporada, definidas em `src/lib/constants.ts`:

- Atendimento de 26/12/2026 a 02/01/2027, das 10h às 22h. Fechado em 01/01.
- 31/12/2026 está esgotado só no site público (`publicSoldOutDates`). O salão segue aberto para o painel.
- Sinal de 30% na reserva. O restante é pago no local.
- Pré-reserva do site: PIX de 15 minutos. O horário fica seguro por mais 15 minutos para a confirmação no banco. Fichas antigas e encaixe com PIX no WhatsApp seguem 1 hora de PIX e hold de 2 horas.
- Acréscimo de 20% em 31/12.
- Tolerância de 10 minutos de atraso. Sinal não reembolsável.
- Fuso horário: America/Sao_Paulo.

## 2. Stack

| Parte | Tecnologia | Versão instalada |
| --- | --- | --- |
| Framework | Next.js (App Router) | 16.4.5 |
| Interface | React e React DOM | 19.3.1 |
| Linguagem | TypeScript em modo estrito | 5.9.3 |
| Estilos | Tailwind CSS + PostCSS | 3.4.19 |
| Banco | Postgres na Neon, cliente `@neondatabase/serverless` | 1.2.2 |
| E-mail | Resend | 6.44.0 |
| QR Code do PIX | `qrcode` | 1.5.4 |
| Lint | ESLint e `eslint-config-next` | 9.39.5 |
| PayPal (inativo) | `@paypal/react-paypal-js` | 8.8.3 |
| Hospedagem | Vercel | — |

O gerenciador de pacotes é o npm. As fontes são Fraunces e Outfit, carregadas por `next/font/google`.

## 3. Estrutura

### Rotas

| Rota | Papel |
| --- | --- |
| `/` | Página inicial estática: hero, destino, serviços, equipe, assinatura ROM, dúvidas e mapa. Não lê o banco nem o painel. |
| `/reservar` | Formulário de reserva e pagamento do sinal por PIX. |
| `/admin` | Visão geral do dia (`?dia=AAAA-MM-DD`) e indicadores da temporada. |
| `/admin/agenda` | Agenda por profissional em colunas, só com atendimento pago ou encaixe de maquininha. Encaixe em horário livre (`?dia=AAAA-MM-DD`). |
| `/admin/reservas` | Reservas em colunas por etapa: não pagou, pode atender, terminou, canceladas. |
| `/admin/clientes` | Entrada no balcão, busca de restante e fichas de clientes. |
| `/admin/servicos` | Edição de preço e duração. |
| `/admin/profissionais` | Equipe, agendas e acesso ao painel do profissional. |
| `/admin/caixa` | Livro-caixa, baixa do restante, conciliação e planilha. |
| `/admin/insights` | Indicadores de reservas, pagamentos e carga da equipe. |
| `/admin/imprimir` | Folha do dia para impressão, preenchida ou em branco, e planilha. |
| `/pro/login`, `/pro/[proId]` | Painel individual do profissional. |
| `/dono` | Resumo para os sócios: movimento do dia e a seção **Temporada toda**. |

### APIs (`src/app/api`)

- `availability`: horários livres para uma data e um conjunto de serviços. Valida a data antes de expirar sinais vencidos só daquela data e ainda envia o e-mail de pagamento não realizado. No site, não devolve dia nem horário que já passou. Com sessão do painel, o balcão ainda recebe esses horários.
- `admin/sync-payments`: depois que a tela do painel abre, concilia PIX no Itaú e expira sinais vencidos.
- `reservations`: cria a reserva e a cobrança do sinal.
- `reservations/[id]/deposit-status`: consulta o pagamento enquanto a cliente espera na tela.
- `admin/encaixe` e `admin/encaixe/machine-paid`: encaixe na agenda e confirmação da maquininha.
- `cron/expire-deposits`: a cada 2 minutos, registra o webhook no Itaú, concilia PIX pagos, cancela sinais vencidos e reenvia e-mails que falharam.
- `cron/remind-tomorrow`: diariamente às 9h de Brasília, envia lembrete por e-mail das reservas do dia seguinte.
- `webhooks/itau`, `webhooks/itau/pix`, `webhooks/rede`, `webhooks/paypal`: notificações de pagamento.
- `payments/paypal/*` e `webhooks/paypal`: desligadas; respondem indisponível.
- `health`: estado das integrações e contagens do banco.

### Componentes e regras de negócio

- `src/components/site`: seções da página inicial e formulário de reserva.
- `src/components/admin`: telas e formulários do painel.
- `src/components/pro`: login do profissional.
- `src/components/checkout`: checkout PayPal desligado.
- `src/app/admin/actions.ts`: Server Actions do painel e login do profissional.

| Arquivo em `src/lib` | Papel |
| --- | --- |
| `types.ts` | Tipos de serviço, reserva, alocação e lançamento. |
| `store.ts` | Leitura e gravação de reservas, lançamentos e preços. |
| `db.ts` | Conexão Neon e criação automática do schema. |
| `catalog.ts`, `pricing.ts` | Catálogo-base, preços e durações editados no painel. |
| `professionals.ts` | Equipe e serviços que cada pessoa realiza. |
| `scheduling.ts`, `service-windows.ts` | Duração, sequência de serviços, alocação de profissionais e horários livres. |
| `booking-hold.ts`, `booking-token.ts`, `own-pending-hold.ts` | Prazo da pré-reserva, token do navegador e liberação do próprio PIX pendente. |
| `pro-pin.ts`, `public-booking-window.ts`, `rate-limit.ts`, `customer-phone.ts` | PIN do profissional só no servidor, janela pública de horário, limite de tentativas e telefone. |
| `duplicate-warning.ts`, `preference-label.ts` | Aviso de provável duplicata e texto da preferência de profissional. |
| `booking-lock.ts` | Uma gravação de reserva por vez em cada data. |
| `customer-identity.ts`, `customer-schedule.ts` | Identificação da mesma cliente e bloqueio de serviço repetido no mesmo horário. |
| `walk-in.ts` | Reserva no balcão, com sinal ou pagamento integral. |
| `encaixe-payment.ts` | Encaixe com PIX por WhatsApp, maquininha ou pagamento posterior. |
| `change-professional.ts`, `reschedule-reservation.ts` | Troca de profissional e ajuste de dia e horário. |
| `cancel-reservation.ts`, `mark-no-show.ts` | Cancelamento e marcação de falta pelo painel. |
| `ops-board.ts`, `day-overview.ts`, `reservation-detail.ts`, `professional-agenda.ts`, `dono-overview.ts`, `insights.ts` | Montagem dos dados de cada tela. O `/dono` consolida a temporada com as mesmas regras do dia. |
| `payments/` | Cobrança PIX, prova de pagamento, conciliação, expiração, extrato e baixa. |
| `email/` | Confirmação, reagendamento, pagamento não realizado, lembrete, alertas e novas tentativas. |
| `admin-auth.ts`, `pro-auth.ts`, `dono-auth.ts`, `webhook-auth.ts` | Controle de acesso. |
| `spreadsheet.ts`, `day-sheet-spreadsheet.ts`, `caixa-spreadsheet.ts`, `emergency-print.ts` | Planilhas e folha impressa. |
| `site-copy.ts`, `images.ts`, `brand.ts` | Textos, imagens e dados da marca. |

### Banco de dados

O schema é criado por `ensureSchema()` em `src/lib/db.ts`.

- `reservations` e `ledger_entries`: `id` e `payload` em texto JSON.
- `service_prices`: preço e duração alterados no painel. Valor nulo usa o padrão de `catalog.ts`.
- `booking_locks`: trava por data.
- `rate_limits`: contagem de tentativas de reserva e login. A prévia não cria esta tabela.
- `schema_migrations`: migrações executadas uma vez.
- `ledger_duplicates_archive`: cópia dos restantes duplicados removidos.
- `international_payments`: pagamentos PayPal, sem uso.
- Índice único `ledger_one_restante_per_reservation`: um restante por reserva.

Status da reserva: `pending_deposit`, `confirmed`, `completed`, `cancelled`, `no_show`.
Lançamentos têm tipo `sinal` ou `restante` e canal `pix_conta`, `pix_rede`, `card_machine`, `manual` ou `paypal`.

### Outros arquivos

- `public/images` e `public/brand`: fotos e logos.
- `vercel.json`: agendamento dos dois crons.
- `.env.example`: modelo das variáveis de ambiente.
- `revisao-reserva/`: agente auxiliar de revisão que confere regras do fluxo de reserva no código. Fica fora do build do site.

## 4. Rodar, compilar e publicar

```bash
npm install
npm run dev        # http://localhost:3000
npx tsc --noEmit   # checagem de tipos
npm run build
npm start          # serve o build
```

- Sem `DATABASE_URL`, os dados ficam só na memória do processo.
- Sem `ADMIN_PASSWORD`, `/admin` não permite entrar.
- Sem as credenciais do Itaú, a reserva pelo site falha ao gerar o PIX. Para criar dados de teste, use a entrada no balcão ou o encaixe.
- No modo de desenvolvimento, abra por `localhost`. Por `127.0.0.1` o Next pode bloquear o carregamento interativo.
- Não há testes automatizados no app. `npm run lint` apenas imprime um aviso.

**Deploy:** Vercel, projeto `rom-carneiros`, domínio `www.romcarneiros.com.br`. Cada push na `main` publica em produção automaticamente. Pull requests recebem uma prévia. Depois de publicar, confira `/api/health` e `/reservar`.

## 5. Integrações e serviços externos

| Serviço | Uso | Estado em 28/12/2026 |
| --- | --- | --- |
| Vercel | Hospedagem, prévias e crons | Ativo |
| Neon Postgres | Persistência | Ativo |
| Itaú PIX Recebimentos | Cobrança do sinal e consulta da cobrança, com OAuth e mTLS | Ativo. O webhook não chega à Vercel, então a confirmação vem da consulta da cobrança |
| Resend | E-mails transacionais pelo domínio romconcept.com.br | Ativo |
| Rede | Sincronização de vendas e PIX e.Rede | Código pronto, configuração incompleta em produção. A maquininha é baixada manualmente |
| Extrato Itaú em CSV | Conciliação manual no Caixa | Disponível no painel |
| WhatsApp | Links `wa.me` com mensagem pronta | Manual. Não há envio automático |
| Google Maps | Mapa da localização | Ativo |
| PayPal | Checkout internacional em dólar | Descontinuado. Aviso e opção removidos; código interno permanece |

## 6. Variáveis de ambiente

| Nome | Para que serve |
| --- | --- |
| `DATABASE_URL` | Conexão com o Postgres. |
| `ADMIN_PASSWORD` | Senha do painel `/admin` e base da sessão. |
| `CRON_SECRET` | Autoriza as rotas de cron. Obrigatória na Vercel. |
| `NEXT_PUBLIC_SITE_URL` | Endereço do site usado em links de e-mail. |
| `NEXT_PUBLIC_WHATSAPP` | Número de WhatsApp da operação. |
| `RESEND_API_KEY` | Autenticação no Resend. |
| `RESEND_FROM_EMAIL` | Remetente dos e-mails. |
| `SALON_NOTIFY_EMAIL` | Opcional. Destino dos alertas de pagamento para a equipe; sem ela usa o remetente. |
| `ITAU_CLIENT_ID` | Credencial OAuth do Itaú. |
| `ITAU_CLIENT_SECRET` | Segredo OAuth do Itaú. |
| `ITAU_CERT_PEM` | Certificado do mTLS com o Itaú. |
| `ITAU_KEY_PEM` | Chave privada do mTLS com o Itaú. |
| `ITAU_PIX_KEY` | Chave PIX que recebe o sinal. |
| `ITAU_BKL_CLIENT_ID` | Identificação do produto BKL, exibida só como presença no health. |
| `ITAU_API_BASE_URL` | Opcional. Endereço da API Itaú. |
| `ITAU_TOKEN_URL` | Opcional. Endereço de emissão do token Itaú. |
| `ITAU_PIX_COB_PATH` | Opcional. Caminho da cobrança PIX. |
| `ITAU_PIX_EXPIRACAO_SEGUNDOS` | Opcional. Prazo da cobrança PIX nova do site. Sem ela, 900 segundos. Fichas antigas não usam este valor. |
| `ITAU_WEBHOOK_TOKEN` | Protege o webhook Itaú em formato interno. |
| `ITAU_WEBHOOK_URL` | Opcional. Endereço cadastrado no Itaú. |
| `REDE_CLIENT_ID` | Credencial OAuth da Rede. |
| `REDE_CLIENT_SECRET` | Segredo OAuth da Rede. |
| `REDE_PV` | Ponto de venda usado para consultar vendas. |
| `REDE_COMPANY_NUMBER` | Alternativa a `REDE_PV`. |
| `REDE_MERCHANT_ID` | Opcional. Filiação e.Rede. |
| `REDE_API_BASE_URL` | Opcional. Endereço da API Rede. |
| `REDE_OAUTH_URL` | Opcional. Endereço de emissão do token Rede. |
| `REDE_WEBHOOK_TOKEN` | Protege o webhook da Rede. |
| `DONO_LOGIN`, `DONO_PASSWORD` | Acesso do Henrique ao `/dono`. |
| `ROMEU_LOGIN`, `ROMEU_PASSWORD` | Acesso do Romeu ao `/dono`. |
| `WALTTER_LOGIN`, `WALTTER_PASSWORD` | Acesso do Waltter ao `/dono`. |
| `PAYPAL_ENV`, `PAYPAL_CLIENT_ID`, `NEXT_PUBLIC_PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`, `PAYPAL_BRL_PER_USD` | PayPal. Não são necessárias na operação atual. |

`VERCEL` e `NODE_ENV` são definidas pela plataforma e pelo Next.

## 7. Convenções de código

- Interface, mensagens e comentários em português. Identificadores misturam inglês e termos do negócio, como `sinal`, `restante`, `encaixe` e `balcao`.
- Commits costumam ser em português.
- Alias `@/` aponta para `src/`. Imports ficam no topo do arquivo.
- Valores monetários em centavos inteiros (`*Cents`). Datas em `AAAA-MM-DD` e horários em `HH:MM`.
- IDs seguem `svc_`, `pro_`, `res_` e `led_`.
- Resultados esperados usam `{ ok: true, ... } | { ok: false, error }`.
- `switch` sobre uniões termina com uma checagem `never`.
- Toda página ou rota que lê dados chama `await ensureStoreReady()` no início. Cada pedido espera a própria leitura do banco, inclusive depois da trava de reserva. Gravações e envios de e-mail sempre levam `await`.
- O layout de `/admin` não espera o Itaú. A conferência de pagamento roda depois, em `/api/admin/sync-payments`, e a tela só recarrega se alguma ficha mudou.
- Toda Server Action administrativa confere `hasAdminSession()`.
- Páginas do painel usam `dynamic = "force-dynamic"`. `params` e `searchParams` são Promises.
- Formulários do painel usam Server Actions e voltam com mensagem na URL, preservando `?dia=`.
- Componentes de cliente só importam módulos que não acessam o banco, como `service-windows.ts`.
- Novos serviços entram em `catalog.ts` e precisam ser ligados a um profissional em `professionals.ts`. Serviços retirados ficam com `active: false` para manter o nome em fichas antigas.
- Ao mudar preço ou duração depois de editados no painel, confira `service_prices`, porque o valor salvo prevalece.
- Mudanças de dados no banco usam uma entrada em `schema_migrations`.
- Estilos usam as cores da marca definidas em `tailwind.config.ts` e `src/app/globals.css`. O painel é usado no celular, então os controles precisam funcionar com toque.

## 8. Situação

### Pronto

- Página inicial com identidade visual, fotos, equipe, dúvidas e mapa.
- Reserva online com escolha de profissional, horários em tempo real e sinal PIX.
- Confirmação do pagamento consultando o Itaú, expiração de sinais não pagos e e-mails.
- Agenda por profissional, encaixe, entrada no balcão, troca de profissional, ajuste de dia e horário, cancelamento e marcação de falta.
- Caixa, baixa do restante, conciliação de extrato, insights, impressão e planilhas.
- Painel do profissional e painel dos sócios.
- Catálogo atual com os serviços adicionados em 28/12/2026: Manutenção de Mega e quatro serviços de unha.

### Em andamento

Correções do pico em revisão: acesso `/pro`, horário passado no site, trava de reserva, troca de pré-reserva, caixa e rotas públicas.

### Backlog

- Remover o código interno do PayPal, que ficou sem uso.
- Reforçar o acesso de `/dono` (senhas padrão quando a variável não existe).
- Concluir a configuração da Rede, se a sincronização automática for desejada.
- Ativar lint e testes automatizados do fluxo de reserva e pagamento.
- Limpar componentes sem uso: `AgendaBoard`, `PresentationBanner`, `StatusBadge`, `Location` e `demo-data.ts`.

## 9. Problemas conhecidos

- **Webhook do Itaú não chega à Vercel.** A confirmação depende da tela de pagamento aberta, da abertura do painel e do cron de 2 minutos.
- **Credenciais embutidas no código.** `src/lib/dono-auth.ts` tem senhas padrão quando as variáveis não existem. O repositório é público.
- **Sessões simples.** `/admin` usa uma senha compartilhada. Há limite folgado de tentativas por origem.
- **Leitura completa do banco.** `ensureStoreReady()` ainda lê todas as reservas e lançamentos a cada pedido. A fila impede que uma leitura antiga substitua outra.
- **Funções longe do banco.** A Vercel executa em `iad1` (EUA) e o Neon está em São Paulo. Cada consulta atravessa essa distância. Mudar a região das funções para `gru1` depende de configuração e não foi aplicado.
- **Neon no plano gratuito, 0,25 CU fixo.** No pico, o banco pode enfileirar leituras. Aumentar o compute depende de plano e custo, e não foi aplicado.
- **PayPal órfão.** Rotas e dependência continuam no projeto. Várias checagens de código ainda citam o canal `paypal`.
- **Lint desativado.** `eslint.config.mjs` não é executado.
- **README desatualizado.** Descreve uma versão antiga do site.
- **Sobreposições antigas.** Registros anteriores às travas podem mostrar a mesma cliente em atendimentos sobrepostos. A agenda avisa nesses casos.
- **Favicon** responde 404.

## 10. Decisões importantes

| Decisão | Motivo |
| --- | --- |
| Itaú como único meio de recebimento online | Concentrar sinal e restante na mesma conta. O stub inicial de Asaas foi substituído. |
| Só confirmar PIX com cobrança paga consultada no Itaú e valor suficiente | Evitar confirmação sem prova de pagamento. |
| Nunca cancelar nem confirmar quando o Itaú não responde | Não perder um pagamento já feito. |
| Aguardar 15 minutos após o prazo do PIX antes do aviso de não pagamento | Cobrir atrasos do banco. |
| Pré-reserva do site com PIX de 15 minutos | Pedido do dono em 30/12/2026. O hold dura a validade mais 15 minutos de folga. Cobrança já emitida sem prazo gravado, e encaixe com PIX de 1 hora, mantêm hold de 2 horas. |
| Prévia de profissional usa a mesma semente da ficha | Sem preferência, o nome mostrado em `/reservar` precisa ser o mesmo gravado na reserva. |
| Hold pendente do próprio navegador não bloqueia a cliente | Evita perder a profissional escolhida ao refazer a reserva. Nome e telefone sozinhos não liberam hold de outra pessoa. A troca exige o mesmo WhatsApp e confirmação explícita. |
| Confirmar agenda e profissional só depois do PIX pago | Pedido do dono. WhatsApp não confirma pagamento. |
| Conciliar por consulta periódica | O webhook do Itaú não chega. |
| Cada profissional atende uma cliente por vez | Evitar sobreposição. A única exceção é uma sobreposição já gravada em 31/12 às 18:00 com Narcelho Alves. |
| Trava por data no Postgres | Impedir que duas reservas simultâneas ocupem o mesmo horário. A trava é renovada enquanto o pedido ainda cria o PIX. |
| PIN do profissional derivado da senha do painel | O código antigo ficou público. Os PINs novos aparecem só em Admin → Profissionais e mudam se a senha do painel mudar. |
| Site público não oferece horário que já passou | A equipe continua lançando atendimento do dia que já começou. A confirmação de PIX pago não usa essa trava. |
| Troca de pré-reserva só cancela o hold antigo depois da nova cobrança | Se a nova falhar, a cliente não perde o horário anterior. |
| Mesma cliente exige mesmo nome e mesmo telefone | Famílias e casais costumam usar um único telefone. |
| Gravar ficha e lançamento antes de criar a cobrança | Nenhuma cobrança fica sem registro. |
| Calcular preços no servidor | O navegador não define valores. |
| Guardar `servicePricesCents` e `assignments` na reserva | Mudanças posteriores no catálogo não alteram fichas existentes. |
| `updateReservation` grava só os campos alterados | Requisições paralelas não sobrescrevem umas às outras. |
| Um restante por reserva, garantido no banco | Confirmações simultâneas duplicavam o caixa. |
| Encaixe pela maquininha não expira sozinho | O pagamento pode ter sido aprovado antes da baixa. |
| Cancelamento do painel é definitivo e mantém pagamentos recebidos no caixa | Um PIX atrasado não reabre a ficha; estornos são manuais. |
| Painel do profissional não consulta o Itaú | A consulta atrasava a entrada. |
| Ajuste de agendamento muda dia e horário, mantendo profissionais, duração e o sinal já pago | Pedido da operação. Preço e restante só mudam quando o multiplicador do dia muda, a partir do valor gravado na ficha. Sem estorno automático se o pago superar o novo total. Horários do ajuste são calculados ao abrir o formulário. |
| Agenda do chão de loja mostra só atendimento pago; PIX pendente segura o horário sem aparecer como cliente agendada | A operação viu quem não pagou o sinal entrar na agenda. Encaixe de maquininha continua visível para a baixa. |
| Canceladas continuam visíveis em Reservas | A operação pediu para continuar vendo. |
| Falta (`no_show`) libera o horário e mantém o sinal no caixa | O sinal não é reembolsável. A operação usava cancelar para isso. |
| Manutenção de Mega só com Lucas Sales | Confirmado pela operação em 29/12/2026. |
| Durações confirmadas: Mega 60, remoção em gel 30, conserto 30, remover alongamento 40, remover esmalte em gel 30, esmaltação em gel 40 | A duração salva no painel desses serviços é zerada para valer o catálogo, só fora de prévia. Fichas antigas não mudam. |
| Painel da operação abre sem esperar o Itaú | Cada tela consultava dezenas de PIX cancelados, um a um, e travava o balcão. A prova de pagamento continua no cron, na tela da cliente e na sincronização depois da abertura. |
| Página inicial estática | Não depende de preço nem de duração editados no painel. Esses valores entram em `/reservar`, que continua dinâmica. |
| Preços ocultos na página inicial e visíveis na reserva | Decisão de apresentação do site. |
| PayPal descontinuado | Decisão do cliente em 28/12/2026. As rotas públicas respondem indisponível. |
| Textos da marca seguem a copy da assessoria | Definidos em `src/lib/site-copy.ts`. |
| 31/12 esgotado só no site público | Pedido do Vini em 31/12/2026. `closedDates` fecharia também o painel. `publicSoldOutDates` tira o dia da reserva online e da API pública, sem mexer em PIX já emitido, encaixe ou balcão. |

## 11. Manutenção deste contexto

A cada alteração, registre uma entrada em `docs/HISTORICO.md` e atualize este arquivo quando stack, estrutura, backlog ou decisões mudarem. Nunca registre senhas, tokens ou chaves.

## Nota gerada pelo Next.js

O bloco abaixo é mantido automaticamente pelo Next.js. Ele orienta a consultar a documentação instalada em `node_modules/next/dist/docs/` antes de alterar código.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
