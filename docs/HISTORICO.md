# Histórico do projeto ROM Carneiros

Registro das mudanças, da mais recente para a mais antiga. Datas no horário de Brasília. Novas entradas devem ser adicionadas no topo.

## 31/12/2026 — Reserva online exige data canônica

- **O que mudou:** `POST /api/reservations` e `GET /api/availability` passam a aceitar só data no formato `AAAA-MM-DD`, depois de tirar espaços. Variantes como espaço no fim ou horário ISO deixam de furar o esgotamento de 31/12, de listar horário nesse dia e de gravar ficha fora da agenda.
- **Por quê:** O bloqueio de 31/12 comparava a string exata, e a checagem de dia aberto aceitava texto próximo. Uma chamada direta à API conseguia ver horário e seguir com data não canônica.
- **Arquivos principais:** `src/app/api/reservations/route.ts`, `src/app/api/availability/route.ts`

## 31/12/2026 — Site público esgota 31/12

- **O que mudou:** O site deixa de oferecer horário de 31/12/2026. A listagem pública devolve o dia esgotado e a criação de reserva ou PIX pelo site recusa essa data. Quem já gerou PIX continua pagando e confirmando. Encaixe, balcão, `/pro`, `/dono` e os crons seguem iguais. 02/01 continua aberto no site. Para reabrir 31/12, tire a data de `publicSoldOutDates` em `src/lib/constants.ts` e publique de novo.
- **Por quê:** Pedido urgente do Vini no pico: clientes não podem mais reservar online nenhum horário de hoje.
- **Arquivos principais:** `src/lib/constants.ts`, `src/app/api/availability/route.ts`, `src/app/api/reservations/route.ts`, `src/components/site/ReserveForm.tsx`

## 31/12/2026 — Visão consolidada da temporada no painel dos sócios

- **O que mudou:** O `/dono` ganha a seção **Temporada toda**, visível para Henrique, Romeu e Waltter. Mostra clientes confirmados ou concluídos, já recebido, falta receber, previsto, valor retido de canceladas à parte, tabela por dia com total e resumo por profissional. Os números do dia seguem as mesmas regras do painel diário. Holds sem pagamento e o serviço de teste ficam de fora. A leitura continua a mesma do `/dono`, sem consulta extra ao banco. O valor por profissional usa a mesma alocação da agenda e os preços do painel quando a ficha não guarda o snapshot. O aviso de falta só fala em valor recebido quando houve pagamento.
- **Por quê:** O Waltter pediu a visão consolidada da operação inteira, além do movimento de cada dia.
- **Arquivos principais:** `src/lib/dono-overview.ts`, `src/components/dono/DonoSeasonSection.tsx`, `src/app/dono/(protected)/page.tsx`

## 30/12/2026 — Limite folgado e PIN único antes de publicar

- **O que mudou:** O limite de reserva e login ficou mais folgado para o Wi-Fi do salão. Sem origem identificada, o pedido segue. Os PINs continuam únicos mesmo se dois códigos coincidirem na primeira conta.
- **Por quê:** Revisão final antes de publicar: login e reserva legítima não podem travar no pico.
- **Arquivos principais:** `src/lib/rate-limit.ts`, `src/lib/pro-pin.ts`

## 30/12/2026 — Balcão volta a ver horário já começado; troca falha não solta hold anterior

- **O que mudou:** A consulta de horários continua escondendo dia e hora passados no site. Com a sessão do painel, a entrada no balcão volta a receber os horários do dia que já começou. Se a troca de pré-reserva falhar porque um hold posterior já foi pago, os holds anteriores cancelados no meio do caminho voltam a valer, salvo se o PIX desse hold já tiver caído.
- **Por quê:** A janela pública passou a valer também para o formulário do balcão. A liberação dos holds antigos cancelava um a um e, se o seguinte já estivesse pago, a ficha nova caía e o hold anterior já cancelado não voltava.
- **Arquivos principais:** `src/app/api/availability/route.ts`, `src/components/admin/WalkInReservationForm.tsx`, `src/lib/replace-own-holds.ts`

## 30/12/2026 — Correções do pico: acesso, horário, trava, caixa e rotas públicas

- **O que mudou:** O PIN do profissional sai do código público e passa a ser visto só no `/admin` autenticado. A sessão de `/pro` fica assinada. O site não oferece dia nem horário que já passou em Brasília. A equipe autenticada continua vendo horário do dia que já começou. A trava da data é renovada enquanto a reserva ou o encaixe PIX ainda estão em andamento. A troca de pré-reserva só cancela o hold antigo depois que a nova cobrança existe, e não cancela o primeiro hold se outro da mesma troca já foi pago. Lançamento pago não volta para cancelado; estorno continua pelo status próprio. Há limite folgado de tentativas de reserva e login. Telefone estrangeiro é aceito. A consulta de horários valida a data antes de expirar sinal. As rotas públicas do PayPal respondem indisponível.
- **Por quê:** Revisão de 30/12/2026, com o pico em 31/12.
- **Arquivos principais:** `src/lib/pro-pin.ts`, `src/lib/pro-auth.ts`, `src/lib/booking-lock.ts`, `src/app/api/reservations/route.ts`, `src/lib/store.ts`, `src/lib/rate-limit.ts`, `src/app/api/availability/route.ts`

## 30/12/2026 — Substituição de pré-reserva só com confirmação

- **O que mudou:** A pré-reserva de outra pessoa no mesmo celular não é mais cancelada em silêncio. Só entra na troca o hold do mesmo navegador e do mesmo WhatsApp, e a cliente precisa confirmar. A consulta ao Itaú da pré-reserva antiga ficou fora da trava do dia. A criação do PIX continua dentro da trava, como antes. A checagem depois de gravar usa os mesmos holds liberados.
- **Por quê:** Revisão independente do PR #102. Casal e grupo costumam usar o mesmo telefone e o mesmo aparelho.
- **Arquivos principais:** `src/app/api/reservations/route.ts`, `src/app/api/availability/route.ts`, `src/lib/own-pending-hold.ts`, `src/lib/replace-own-holds.ts`, `src/components/site/ReserveForm.tsx`

## 30/12/2026 — Correções da revisão da pré-reserva

- **O que mudou:** A entrada no balcão volta a gravar a ficha depois do aviso de duplicata. Encaixe com PIX de 1 hora mantém o hold de 2 horas. A troca da pré-reserva confere todos os PIX antes de cancelar e grava a marca de substituição no mesmo cancelamento. A prévia de profissional em `/reservar` usa a mesma semente da alocação gravada.
- **Por quê:** A revisão do PR #102 encontrou esses furos.
- **Arquivos principais:** `src/components/admin/WalkInReservationForm.tsx`, `src/lib/booking-hold.ts`, `src/lib/replace-own-holds.ts`, `src/lib/store.ts`, `src/app/api/reservations/route.ts`, `src/app/api/availability/route.ts`

## 30/12/2026 — Pré-reserva curta, hold próprio e confirmação só depois do PIX

- **O que mudou:** A reserva do site vira pré-reserva de 15 minutos, com contagem regressiva. A cobrança PIX nova vale 15 minutos e o horário fica seguro por mais 15 minutos, enquanto o banco é consultado. Fichas antigas, sem prazo gravado, seguem a validade de 1 hora e o hold de 2 horas. Se a mesma cliente refaz a reserva no mesmo navegador, o PIX pendente dela não impede a profissional escolhida. Outra pessoa não libera esse hold só com nome e telefone. A preferência fica gravada e aparece no painel. O site avisa antes de criar uma provável duplicata, sem bloquear. Encaixe e balcão mostram a data com destaque, sobretudo quando não é hoje. A confirmação, a agenda do profissional e o e-mail só saem depois do PIX pago, e mostram quem atende cada serviço. WhatsApp deixa de ser tratado como confirmação.
- **Por quê:** A operação viu reserva duplicada e profissional diferente do escolhido quando a cliente refez o PIX. O dono pediu para só confirmar depois do pagamento no banco.
- **Arquivos principais:** `src/app/api/reservations/route.ts`, `src/app/api/availability/route.ts`, `src/components/site/ReserveForm.tsx`, `src/lib/booking-hold.ts`, `src/lib/own-pending-hold.ts`, `src/lib/payments/expire-deposit.ts`, `src/lib/payments/itau/client.ts`

## 29/12/2026 — Correções da revisão do reagendamento e da agenda

- **O que mudou:** O reagendamento só mexe em preço e restante quando o multiplicador do dia muda, partindo do valor gravado na ficha. Horários do ajuste passam a ser calculados só ao abrir o formulário. Dias que já passaram saem da lista. A confirmação inicial sai só na transição para confirmada. A nova tentativa do e-mail de reagendamento guarda o horário anterior. A migração de durações não roda em prévia. O horário preso por PIX na agenda ganhou o botão Reabrir PIX. Sinal já pago aparece na agenda e na visão geral mesmo se a confirmação ainda não fechou. Encaixe de maquininha volta a contar na visão do dia. Falha do e-mail de reagendamento não apaga uma confirmação que ainda precisa ser reenviada.
- **Por quê:** Revisão da PR #99 antes de levar ao Vini. A prévia já tinha registrado a migração `20261229_duracoes_amanda` no banco real; a única linha desses serviços já estava com duração nula.
- **Arquivos principais:** `src/lib/reschedule-reservation.ts`, `src/app/api/admin/reschedule/route.ts`, `src/lib/payments/reconcile.ts`, `src/lib/db.ts`, `src/lib/ops-board.ts`, `src/components/admin/RescheduleReservationForm.tsx`

## 29/12/2026 — Ajustes da operação: duração, agenda, reagendamento, e-mail e falta

- **O que mudou:** Confirma as durações pedidas pela Amanda e zera a duração salva no painel desses serviços, sem alterar fichas já feitas. A agenda passa a mostrar como atendimento só quem pagou; PIX pendente segura o horário sem aparecer como cliente agendada. O ajuste de agendamento muda dia e horário, recalcula o restante no 31/12 e avisa a cliente por e-mail. Entra o botão Marcar falta.
- **Por quê:** Respostas da Amanda na operação do salão.
- **Arquivos principais:** `src/lib/catalog.ts`, `src/lib/db.ts`, `src/lib/ops-board.ts`, `src/lib/reschedule-reservation.ts`, `src/lib/mark-no-show.ts`, `src/lib/email/reservation-reschedule.ts`

## 29/12/2026 — Painel e site mais rápidos para o pico

- **O que mudou:** O painel abre sem esperar a consulta ao Itaú. A conferência de pagamento segue depois, e a tela só atualiza se alguma ficha mudou. A leitura do banco voltou a ser uma por pedido, para a trava de reserva ver o estado atual. A confirmação de PIX cancelado continua uma ficha por vez. O token do Itaú é reaproveitado e descartado se o banco recusar. A página inicial ficou estática, o carrossel carrega menos fotos de uma vez e as imagens grandes foram comprimidas. Telas lentas mostram aviso de carregamento. O botão de confirmar encaixe ficou acima do menu no celular.
- **Por quê:** A Amanda relatou demora no celular com o balcão cheio, e o dia 31 concentra a demanda. Cada abertura do painel consultava no Itaú as fichas canceladas com PIX, uma após a outra.
- **Arquivos principais:** `src/app/admin/(protected)/layout.tsx`, `src/app/api/admin/sync-payments/route.ts`, `src/lib/store.ts`, `src/lib/payments/itau/client.ts`, `src/lib/payments/expire-deposit.ts`, `src/app/page.tsx`, `src/components/site/Hero.tsx`

## 28/12/2026 — Contexto do projeto para coordenação externa

- **O que mudou:** Cria o retrato completo do projeto, este histórico e a regra que mantém os dois atualizados.
- **Por quê:** Permitir que um assistente externo coordene o projeto lendo o repositório.
- **Arquivos principais:** `AGENTS.md`, `docs/HISTORICO.md`, `.cursor/rules/contexto.mdc`

## 28/12/2026 — Novos serviços e ajuste de horário (PR #98)

- **O que mudou:** Adiciona Manutenção de Mega e quatro serviços de unha. Cria o botão Ajustar horário, que move a mesma reserva dentro do dia.
- **Por quê:** Pedido da operação para ampliar a tabela e mudar horários sem excluir e recadastrar a reserva.
- **Arquivos principais:** `src/lib/catalog.ts`, `src/lib/professionals.ts`, `src/lib/reschedule-reservation.ts`, `src/components/admin/RescheduleReservationForm.tsx`

## 28/12/2026 — Retirada do aviso do PayPal (PR #97)

- **O que mudou:** Remove o aviso, a pergunta nas dúvidas e a opção PayPal do formulário. A reserva segue só com PIX.
- **Por quê:** O cliente decidiu que não haverá PayPal.
- **Arquivos principais:** `src/app/page.tsx`, `src/app/reservar/page.tsx`, `src/components/site/ReserveForm.tsx`, `src/components/site/FaqLocation.tsx`

## 28/12/2026 — Sincronização das seções e fim do restante duplicado (PR #96)

- **O que mudou:** Mantém o dia ao abrir a agenda, garante um restante por reserva, impede baixa repetida, bloqueia serviço repetido da mesma cliente, melhora o envio de e-mails e grava só campos alterados.
- **Por quê:** A agenda abria em outro dia e confirmações simultâneas duplicavam lançamentos no caixa.
- **Arquivos principais:** `src/lib/store.ts`, `src/lib/db.ts`, `src/lib/customer-schedule.ts`, `src/lib/email/resend.ts`, `src/lib/admin-view.ts`, `src/lib/payments/settle.ts`

## 26/12/2026 — Bloqueio de novas sobreposições (PR #95)

- **O que mudou:** Reserva, encaixe e troca de profissional recusam horário já ocupado. Só a sobreposição já existente de 31/12 às 18:00 foi mantida.
- **Por quê:** O cliente pediu que nenhuma nova reserva ocorra no mesmo horário.
- **Arquivos principais:** `src/app/admin/actions.ts`, `src/components/admin/ChangeProfessionalForm.tsx`, `src/lib/change-professional.ts`

## 26/12/2026 — Troca de profissional na reserva (PR #94)

- **O que mudou:** A operação pode trocar o profissional de uma reserva já feita.
- **Por quê:** Remanejar a equipe sem recriar a ficha.
- **Arquivos principais:** `src/lib/change-professional.ts`, `src/lib/professional-choices.ts`, `src/components/admin/ChangeProfessionalForm.tsx`, `src/app/admin/actions.ts`

## 26/12/2026 — Duas clientes visíveis no mesmo horário (PR #93)

- **O que mudou:** A agenda passa a mostrar todas as fichas de um mesmo horário.
- **Por quê:** Uma ficha ficava escondida quando havia sobreposição gravada.
- **Arquivos principais:** `src/components/admin/OpsKanbanBoard.tsx`, `src/lib/ops-board.ts`

## 26/12/2026 — Agenda do profissional mais rápida (PR #92)

- **O que mudou:** O painel do profissional só lê o banco. A expiração fecha o lançamento do sinal não pago.
- **Por quê:** A consulta ao Itaú travava a entrada do profissional.
- **Arquivos principais:** `src/app/pro/[proId]/page.tsx`, `src/components/pro/ProLoginSubmit.tsx`, `src/lib/payments/expire-deposit.ts`, `src/app/admin/(protected)/layout.tsx`

## 25/12/2026 — Tempo limite, alertas e trava de horário (PR #91)

- **O que mudou:** Limita a espera pelo Itaú, envia alertas de divergência e serializa reservas por data.
- **Por quê:** Evitar confirmação indevida e duas reservas no mesmo horário.
- **Arquivos principais:** `src/lib/booking-lock.ts`, `src/lib/db.ts`, `src/lib/email/payment-alerts.ts`, `src/app/api/reservations/route.ts`, `src/lib/payments/itau/mtls.ts`

## 25/12/2026 — Avisos de confirmação e não confirmação (PR #90)

- **O que mudou:** Envia confirmação só com PIX comprovado e aviso de falha só após o prazo mais 15 minutos.
- **Por quê:** Manter a cliente informada sem enviar alertas falsos.
- **Arquivos principais:** `src/lib/email/payment-not-completed.ts`, `src/lib/payments/expire-deposit.ts`, `src/lib/payments/reconcile.ts`

## 25/12/2026 — PIX confirmado só com prova do Itaú (PR #89)

- **O que mudou:** Todos os caminhos de confirmação consultam a cobrança no Itaú e conferem o valor.
- **Por quê:** Impedir reservas confirmadas sem pagamento real.
- **Arquivos principais:** `src/app/admin/actions.ts`, `src/app/api/reservations/[id]/deposit-status/route.ts`, `src/lib/payments/expire-deposit.ts`, `src/lib/payments/itau/client.ts`, `src/lib/payments/itau/webhook.ts`

## 25/12/2026 — Formato de WhatsApp para fichas não pagas (PR #88)

- **O que mudou:** Mostra e permite copiar as fichas pendentes no formato usado pela equipe.
- **Por quê:** Agilizar a cobrança manual pelo WhatsApp.
- **Arquivos principais:** `src/app/admin/(protected)/reservas/page.tsx`, `src/components/admin/OpsKanbanBoard.tsx`, `src/components/admin/ReservasKanban.tsx`, `src/components/admin/UnpaidReservationMessages.tsx`, `src/lib/ops-board.ts`, `src/lib/unpaid-reservation-message.ts`

## 25/12/2026 — Proteção do PIX pago e do horário (PR #86)

- **O que mudou:** Grava a ficha antes da cobrança, preserva pagamentos em caso de falha e cria o agente `revisao-reserva`.
- **Por quê:** Um sinal pago podia perder o horário ou ficar sem confirmação.
- **Arquivos principais:** `src/app/api/reservations/route.ts`, `src/lib/payments/expire-deposit.ts`, `src/lib/payments/reconcile.ts`, `src/lib/scheduling.ts`, `revisao-reserva/bot/tools/check_reservation_invariants.ts`

## 25/12/2026 — Confirmação do PIX sem webhook (PR #85)

- **O que mudou:** Concilia cobranças pelo cron, pelo painel e pela tela de pagamento.
- **Por quê:** O webhook do Itaú não chega à Vercel.
- **Arquivos principais:** `src/lib/payments/itau/client.ts`, `src/lib/payments/itau/webhook.ts`, `src/lib/payments/expire-deposit.ts`, `src/app/api/cron/expire-deposits/route.ts`, `vercel.json`

## 25/12/2026 — Encaixe com cobrança do sinal (PR #81)

- **O que mudou:** Encaixe gera PIX para WhatsApp ou aguarda pagamento na maquininha. Horários vazios passam a se chamar Livre.
- **Por quê:** Cobrar o sinal também nos encaixes feitos pela operação.
- **Arquivos principais:** `src/lib/encaixe-payment.ts`, `src/app/api/admin/encaixe/route.ts`, `src/components/admin/EncaixeForm.tsx`, `src/components/admin/EncaixeChargePanel.tsx`

## 25/12/2026 — Preço do penteado para R$ 750 (PR #82)

- **O que mudou:** Atualiza o catálogo, limpa o preço antigo salvo e guarda o preço por serviço em cada reserva.
- **Por quê:** Reajuste da tabela sem alterar fichas antigas.
- **Arquivos principais:** `src/lib/catalog.ts`, `src/lib/db.ts`, `src/lib/pricing.ts`, `src/lib/reservation-detail.ts`

## 25/12/2026 — Pagamento confirmado antes de cancelar (PR #84)

- **O que mudou:** Consulta a cobrança no Itaú antes de cancelar um sinal vencido.
- **Por quê:** PIX pagos eram cancelados e recebiam e-mail de pagamento não realizado.
- **Arquivos principais:** `src/app/api/cron/expire-deposits/route.ts`, `src/lib/payments/expire-deposit.ts`, `src/lib/payments/reconcile.ts`

## 23/12/2026 — Planilhas do dia e do caixa (PR #83)

- **O que mudou:** Permite copiar ou baixar CSV da folha do dia e do caixa.
- **Por quê:** Evitar que a operação redigite os dados.
- **Arquivos principais:** `src/lib/spreadsheet.ts`, `src/lib/day-sheet-spreadsheet.ts`, `src/lib/caixa-spreadsheet.ts`, `src/components/admin/SpreadsheetExport.tsx`

## 21/12/2026 — Agenda e reservas em colunas (PR #80)

- **O que mudou:** Agenda por profissional, reservas por etapa e encaixe tocando no horário livre.
- **Por quê:** Facilitar a leitura da operação no dia a dia.
- **Arquivos principais:** `src/lib/ops-board.ts`, `src/components/admin/OpsKanbanBoard.tsx`, `src/components/admin/ReservasKanban.tsx`, `src/components/admin/EncaixeForm.tsx`

## 21/12/2026 — Checkout PayPal em dólar (PR #79)

- **O que mudou:** Implementa checkout internacional e anuncia no site que estaria disponível em 5 dias.
- **Por quê:** Atender clientes estrangeiros.
- **Arquivos principais:** `src/lib/paypal/client.ts`, `src/lib/paypal/booking.ts`, `src/lib/paypal/settle.ts`, `src/components/checkout/PayPalUsdCheckout.tsx`, `src/components/site/ReserveForm.tsx`

## 21/12/2026 — Reserva só aparece confirmada após o PIX (PR #78)

- **O que mudou:** Telas passam a tratar sinal pendente como não confirmado.
- **Por quê:** A cliente e a equipe entendiam que a reserva já estava feita antes do pagamento.
- **Arquivos principais:** `src/components/site/ReserveForm.tsx`, `src/app/admin/(protected)/layout.tsx`, `src/lib/professional-agenda.ts`, `src/lib/dono-overview.ts`

## 20/12/2026 — Acesso do Waltter ao painel dos sócios (PR #77)

- **O que mudou:** Inclui login próprio para Waltter e restaura o acesso anterior do Romeu.
- **Por quê:** Dar acesso de leitura a mais um sócio.
- **Arquivos principais:** `src/lib/dono-auth.ts`

## 20/12/2026 — Ajuste do acesso do Romeu (PR #76)

- **O que mudou:** Altera a senha padrão e aceita letras no campo.
- **Por quê:** Pedido de mudança no acesso do Romeu.
- **Arquivos principais:** `src/app/dono/login/page.tsx`, `src/lib/dono-auth.ts`

## 20/12/2026 — Login próprio do Romeu (PR #75)

- **O que mudou:** Romeu entra em `/dono` com credencial separada e saudação pelo nome.
- **Por quê:** Permitir acesso individual ao resumo dos sócios.
- **Arquivos principais:** `src/app/dono/(protected)/page.tsx`, `src/app/dono/actions.ts`, `src/app/dono/layout.tsx`, `src/app/dono/login/page.tsx`, `src/lib/dono-auth.ts`

## 20/12/2026 — Painel `/dono` (PR #74)

- **O que mudou:** Cria um resumo somente leitura do dia, da equipe e da temporada.
- **Por quê:** Henrique acompanha a operação sem usar o painel administrativo.
- **Arquivos principais:** `src/app/dono/(protected)/page.tsx`, `src/lib/dono-auth.ts`, `src/lib/dono-overview.ts`

## 18/12/2026 — Acesso ao painel `/pro` simplificado (PR #73)

- **O que mudou:** Exibe os PINs no admin e ignora caracteres extras no login.
- **Por quê:** Profissionais tinham dificuldade para entrar.
- **Arquivos principais:** `src/app/admin/(protected)/profissionais/page.tsx`, `src/app/admin/actions.ts`, `src/app/pro/login/page.tsx`, `src/components/admin/ProfessionalAgendaCard.tsx`, `src/lib/pro-auth.ts`

## 18/12/2026 — WhatsApp real de atendimento (PR #72)

- **O que mudou:** Substitui o número provisório pelo WhatsApp da operação.
- **Por quê:** Encaminhar clientes ao atendimento correto.
- **Arquivos principais:** `src/app/api/health/route.ts`, `src/components/admin/OpsChecklist.tsx`, `src/components/admin/WalkInReservationForm.tsx`, `src/lib/constants.ts`

## 17/12/2026 — Reservas agrupadas por dia (PR #71)

- **O que mudou:** Ordena reservas por data e horário e separa as canceladas.
- **Por quê:** Organizar a lista para a operação.
- **Arquivos principais:** `src/app/admin/(protected)/reservas/page.tsx`

## 17/12/2026 — Retirada de Lash Lifting e Brow Lamination (PR #70)

- **O que mudou:** Desativa os dois serviços e mantém os IDs para histórico.
- **Por quê:** Esses serviços ficaram fora da temporada.
- **Arquivos principais:** `src/lib/catalog.ts`, `src/lib/professionals.ts`

## 17/12/2026 — Escolha de profissional no balcão (PR #69)

- **O que mudou:** A entrada no balcão aceita preferência de profissional por serviço.
- **Por quê:** Atender pedidos de clientes feitos fora do site.
- **Arquivos principais:** `src/app/admin/actions.ts`, `src/components/admin/WalkInReservationForm.tsx`, `src/lib/walk-in.ts`

## 17/12/2026 — Escolha de profissional no site (PR #68)

- **O que mudou:** A cliente pode escolher quem a atende em cada serviço.
- **Por quê:** Permitir preferência, mantendo o rodízio quando não houver escolha.
- **Arquivos principais:** `src/app/api/availability/route.ts`, `src/app/api/reservations/route.ts`, `src/components/site/ReserveForm.tsx`, `src/lib/scheduling.ts`

## 17/12/2026 — Reforço de segurança antes da operação (PR #67)

- **O que mudou:** Calcula o total no servidor, exige PIX real, protege webhooks, mapeia serviços sem profissional e usa preços do admin.
- **Por quê:** Fechar brechas antes de receber clientes.
- **Arquivos principais:** `src/app/api/reservations/route.ts`, `src/lib/webhook-auth.ts`, `src/app/reservar/page.tsx`, `src/lib/professionals.ts`

## 16/12/2026 — Folha de emergência imprimível (PR #66)

- **O que mudou:** Página `/admin/imprimir` com folha preenchida e grade em branco.
- **Por quê:** Ter uma alternativa em papel para a operação.
- **Arquivos principais:** `src/app/admin/(protected)/imprimir/page.tsx`, `src/components/admin/EmergencyDaySheet.tsx`, `src/lib/emergency-print.ts`

## 16/12/2026 — Textos da reserva voltados à cliente (PR #65)

- **O que mudou:** Troca termos internos por linguagem simples.
- **Por quê:** Tornar o formulário mais compreensível.
- **Arquivos principais:** `src/components/site/ReserveForm.tsx`

## 16/12/2026 — Preços ocultos na página inicial (PR #64)

- **O que mudou:** A seção Serviços passa a listar só os nomes.
- **Por quê:** A tabela pública ainda não tinha sido divulgada.
- **Arquivos principais:** `src/components/site/Services.tsx`

## 16/12/2026 — Página de reserva só com formulário (PR #63)

- **O que mudou:** Remove título e textos de apoio de `/reservar`.
- **Por quê:** Deixar o fluxo mais direto.
- **Arquivos principais:** `src/app/reservar/page.tsx`

## 16/12/2026 — Serviços sem marcadores (PR #62)

- **O que mudou:** Remove os pontos decorativos da lista de serviços.
- **Por quê:** Limpar o visual da seção.
- **Arquivos principais:** `src/app/globals.css`, `src/components/site/Services.tsx`

## 16/12/2026 — Melhorias do site: QR PIX, dúvidas e lembrete (PR #61)

- **O que mudou:** Inclui QR Code, dúvidas com mapa, durações, lembrete por e-mail e botão fixo no celular.
- **Por quê:** Completar a experiência da cliente.
- **Arquivos principais:** `src/components/site/PixQrCode.tsx`, `src/components/site/FaqLocation.tsx`, `src/lib/payments/remind-tomorrow.ts`, `src/components/site/MobileReserveBar.tsx`, `vercel.json`

## 16/12/2026 — Ajustes iniciais da reserva (PR #60)

- **O que mudou:** Oculta o serviço de teste, melhora a tela após o PIX e bloqueia 01/01 e serviços inativos.
- **Por quê:** Preparar o site para o público.
- **Arquivos principais:** `src/lib/catalog.ts`, `src/components/site/ReserveForm.tsx`, `src/components/site/Services.tsx`

## 16/12/2026 — Cancelar ficha concluída e e-mail no balcão (PR #57)

- **O que mudou:** Permite cancelar reservas concluídas e envia confirmação às reservas do balcão.
- **Por quê:** Dar controle à operação e informar também clientes do balcão.
- **Arquivos principais:** `src/lib/cancel-reservation.ts`, `src/lib/walk-in.ts`, `src/lib/email/reservation-confirmation.ts`

## 16/12/2026 — Apagar lançamentos não finalizados (PR #56)

- **O que mudou:** Permite apagar lançamentos falhos ou cancelados no Caixa.
- **Por quê:** Limpar o livro-caixa com segurança.
- **Arquivos principais:** `src/app/admin/(protected)/caixa/page.tsx`, `src/app/admin/actions.ts`, `src/components/admin/LedgerEntryEditor.tsx`, `src/lib/ledger-delete.ts`, `src/lib/store.ts`

## 16/12/2026 — Equipe apenas em mosaico (PR #59)

- **O que mudou:** Remove a lista duplicada abaixo do mosaico.
- **Por quê:** Evitar repetição.
- **Arquivos principais:** `src/components/site/TeamRom.tsx`

## 16/12/2026 — Mosaico da equipe (PR #58)

- **O que mudou:** Mostra fotos e Instagram dos nove profissionais.
- **Por quê:** Apresentar a equipe da temporada.
- **Arquivos principais:** `src/components/site/TeamRom.tsx`, `src/lib/professionals.ts`, `public/images/team/`

## 15/12/2026 — Balcão removido do Caixa (PR #55)

- **O que mudou:** Mantém a entrada no balcão só em Clientes.
- **Por quê:** Evitar formulário duplicado.
- **Arquivos principais:** `src/app/admin/(protected)/caixa/page.tsx`

## 15/12/2026 — Cancelamento de reservas (PR #54)

- **O que mudou:** Botão de cancelar libera o horário e cancela lançamentos pendentes.
- **Por quê:** A operação precisava desfazer reservas.
- **Arquivos principais:** `src/lib/cancel-reservation.ts`, `src/components/admin/CancelReservationButton.tsx`

## 15/12/2026 — Time passa a Equipe (PR #53)

- **O que mudou:** Renomeia menu e seção.
- **Por quê:** Ajuste de nomenclatura.
- **Arquivos principais:** `src/components/site/Footer.tsx`, `src/components/site/Header.tsx`, `src/components/site/TeamRom.tsx`, `src/lib/site-copy.ts`

## 15/12/2026 — Foto da categoria Masculino (PR #52)

- **O que mudou:** Usa imagem de barbearia.
- **Por quê:** A categoria exibia uma imagem inadequada.
- **Arquivos principais:** `public/images/svc-masculino.jpg`, `src/lib/catalog.ts`

## 15/12/2026 — Nova reserva abre o balcão (PR #51)

- **O que mudou:** O atalho do painel leva à entrada no balcão.
- **Por quê:** A operação cadastra pelo painel, não pelo site.
- **Arquivos principais:** `src/components/admin/AdminTopbar.tsx`, `src/components/admin/WalkInReservationForm.tsx`

## 15/12/2026 — Dinâmica do dia na Visão geral (PR #50)

- **O que mudou:** Mostra fichas, serviços, valores e linha do tempo do dia.
- **Por quê:** Dar à operação uma visão rápida do dia.
- **Arquivos principais:** `src/app/admin/(protected)/page.tsx`, `src/components/admin/DayOverviewPanel.tsx`, `src/lib/day-overview.ts`

## 15/12/2026 — Foto de Henrique na Assinatura ROM (PR #47)

- **O que mudou:** Exibe Henrique ao lado de Romeu.
- **Por quê:** Apresentar os dois cofundadores.
- **Arquivos principais:** `public/images/henrique.jpg`, `src/components/site/AboutRom.tsx`, `src/lib/images.ts`

## 15/12/2026 — Chamada para reservar só com título (PR #49)

- **O que mudou:** Remove os parágrafos da seção final.
- **Por quê:** Deixar a chamada mais limpa.
- **Arquivos principais:** `src/components/site/ReserveCta.tsx`

## 15/12/2026 — Pagamento integral no balcão (PR #48)

- **O que mudou:** Cria ficha confirmada sem sinal, com cobrança total após o serviço.
- **Por quê:** Atender clientes que pagam tudo no local.
- **Arquivos principais:** `src/lib/walk-in.ts`, `src/components/admin/WalkInReservationForm.tsx`

## 15/12/2026 — Rótulo Assinatura ROM (PR #46)

- **O que mudou:** Simplifica o rótulo da seção.
- **Por quê:** Ajuste de texto.
- **Arquivos principais:** `src/components/site/AboutRom.tsx`

## 15/12/2026 — Categorias Feminino e Masculino (PR #45)

- **O que mudou:** Renomeia Cabelo e Barbearia.
- **Por quê:** Nova nomenclatura definida pelo cliente.
- **Arquivos principais:** `src/lib/catalog.ts`, `src/lib/professionals.ts`

## 15/12/2026 — Entrada no balcão e busca de restante (PR #42)

- **O que mudou:** Cadastra clientes fora do site e facilita a baixa do restante.
- **Por quê:** Registrar e cobrar atendimentos feitos presencialmente.
- **Arquivos principais:** `src/lib/walk-in.ts`, `src/components/admin/WalkInReservationForm.tsx`, `src/components/admin/ClientsRestanteSearch.tsx`

## 15/12/2026 — Remoção do logo grande no hero (PR #43)

- **O que mudou:** Mantém só o logo do topo.
- **Por quê:** O logo aparecia duplicado.
- **Arquivos principais:** `src/components/site/Hero.tsx`

## 15/12/2026 — Seção da equipe (PR #44)

- **O que mudou:** Cria seção própria com os profissionais.
- **Por quê:** Destacar a equipe e limpar os cards de serviço.
- **Arquivos principais:** `src/components/site/TeamRom.tsx`, `src/components/site/Services.tsx`

## 14/12/2026 — Textos justificados e mais contraste (PR #41)

- **O que mudou:** Justifica parágrafos e reforça a leitura do hero.
- **Por quê:** Melhorar legibilidade.
- **Arquivos principais:** `src/app/globals.css`, `src/components/site/Hero.tsx`

## 14/12/2026 — Caixa detalhado, Insights e painel do profissional (PR #40)

- **O que mudou:** Livro-caixa editável, indicadores, agenda por profissional, acesso `/pro` e grade de horários no site.
- **Por quê:** Ampliar o controle da operação.
- **Arquivos principais:** `src/app/admin/(protected)/insights/page.tsx`, `src/app/pro/[proId]/page.tsx`, `src/components/admin/LedgerEntryEditor.tsx`, `src/lib/pro-auth.ts`

## 14/12/2026 — Profissional visível em cada serviço (PR #39)

- **O que mudou:** Reconstrói a alocação de reservas antigas.
- **Por quê:** O serviço aparecia sem profissional.
- **Arquivos principais:** `src/components/admin/ReservationExpandable.tsx`, `src/lib/reservation-detail.ts`, `src/lib/scheduling.ts`

## 14/12/2026 — Baixa do restante em um toque (PR #37)

- **O que mudou:** Atalhos para PIX da maquininha ou cartão.
- **Por quê:** Agilizar a baixa após a cobrança.
- **Arquivos principais:** `src/app/admin/(protected)/agenda/page.tsx`, `src/app/admin/(protected)/caixa/page.tsx`, `src/app/admin/(protected)/reservas/page.tsx`, `src/app/admin/actions.ts`, `src/components/admin/AgendaBoard.tsx`, `src/components/admin/RestanteSettleCard.tsx`

## 14/12/2026 — Equipe e orquestração da agenda (PR #38)

- **O que mudou:** Cadastra a equipe, encadeia serviços e distribui profissionais por carga.
- **Por quê:** Evitar sobreposição e distribuir atendimentos.
- **Arquivos principais:** `src/lib/professionals.ts`, `src/lib/scheduling.ts`, `src/lib/service-windows.ts`, `src/lib/reservation-detail.ts`

## 14/12/2026 — Botões acessíveis no celular (PR #36)

- **O que mudou:** Ajusta navegação e botões fixos.
- **Por quê:** Alguns botões não respondiam no celular.
- **Arquivos principais:** `src/components/admin/AdminStickySubmit.tsx`, `src/components/site/Header.tsx`, `src/components/site/ReserveForm.tsx`

## 14/12/2026 — Textos oficiais da assessoria (PR #35)

- **O que mudou:** Aplica a copy aprovada nas seções do site.
- **Por quê:** Alinhar o site à comunicação da campanha.
- **Arquivos principais:** `src/lib/site-copy.ts`, `src/components/site/Hero.tsx`, `src/components/site/AboutRom.tsx`

## 14/12/2026 — Salvamento de duração (PR #34)

- **O que mudou:** Corrige o salvamento e aceita mais formatos de duração.
- **Por quê:** A duração não era salva corretamente.
- **Arquivos principais:** `src/app/admin/(protected)/servicos/page.tsx`, `src/app/admin/actions.ts`, `src/components/admin/ServiceCatalogForm.tsx`, `src/lib/db.ts`, `src/lib/pricing.ts`

## 13/12/2026 — Trava de horário e e-mails (PR #33)

- **O que mudou:** Bloqueia horários ocupados e envia e-mails de confirmação e de expiração. Incorpora os PRs #31 e #32, fechados sem merge.
- **Por quê:** Completar o fluxo de reserva.
- **Arquivos principais:** `src/lib/scheduling.ts`, `src/lib/email/resend.ts`, `src/lib/payments/expire-deposit.ts`, `src/app/api/availability/route.ts`, `vercel.json`

## 12/12/2026 — Correção da leitura vazia no painel (PR #30)

- **O que mudou:** Serializa a carga do banco e chama a carga em cada página.
- **Por quê:** Layout e página rodavam em paralelo e liam memória vazia.
- **Arquivos principais:** `src/lib/store.ts`, `src/app/admin/(protected)/layout.tsx`

## 12/12/2026 — Persistência garantida na Vercel (PR #29)

- **O que mudou:** Aguarda as gravações e repete a carga em caso de falha.
- **Por quê:** Reservas se perdiam e o painel aparecia zerado.
- **Arquivos principais:** `src/lib/store.ts`, `src/app/api/reservations/route.ts`, `src/app/api/health/route.ts`

## 11/12/2026 — Sincronização com a Rede (PR #28)

- **O que mudou:** Busca vendas da maquininha, recebe webhook e concilia extrato.
- **Por quê:** Automatizar a baixa de pagamentos presenciais.
- **Arquivos principais:** `src/lib/payments/rede/client.ts`, `src/lib/payments/rede/sync.ts`, `src/lib/payments/extract.ts`, `src/app/api/webhooks/rede/route.ts`

## 11/12/2026 — Correção do menu móvel (PR #27)

- **O que mudou:** Move o menu para um portal e adiciona abas inferiores.
- **Por quê:** O menu lateral era cortado.
- **Arquivos principais:** `src/app/admin/layout.tsx`, `src/components/admin/AdminMobileBottomNav.tsx`, `src/components/admin/AdminMobileNav.tsx`, `src/components/admin/AdminTopbar.tsx`

## 11/12/2026 — Mensagem de confirmação no WhatsApp (PR #26)

- **O que mudou:** Gera mensagem com os dados da reserva.
- **Por quê:** Facilitar contato com a operação.
- **Arquivos principais:** `src/components/site/ReserveForm.tsx`

## 11/12/2026 — Menu móvel do admin (PR #25)

- **O que mudou:** Adiciona menu lateral no celular.
- **Por quê:** As abas não estavam acessíveis no celular.
- **Arquivos principais:** `src/components/admin/AdminMobileNav.tsx`, `src/components/admin/AdminNavLinks.tsx`, `src/components/admin/AdminTopbar.tsx`, `src/components/admin/Sidebar.tsx`

## 11/12/2026 — Serviço de teste (PR #24)

- **O que mudou:** Cria um serviço de baixo valor.
- **Por quê:** Validar o fluxo de PIX.
- **Arquivos principais:** `src/lib/catalog.ts`

## 11/12/2026 — Confirmação do sinal na tela (PR #23)

- **O que mudou:** Relê o banco, consulta a cobrança no Itaú e mostra o pagamento concluído.
- **Por quê:** A confirmação não aparecia de forma confiável.
- **Arquivos principais:** `src/app/admin/(protected)/page.tsx`, `src/app/api/reservations/[id]/deposit-status/route.ts`, `src/app/api/reservations/route.ts`, `src/components/site/ReserveForm.tsx`, `src/lib/payments/itau/client.ts`, `src/lib/store.ts`

## 11/12/2026 — Limpeza visual da página inicial (PR #22)

- **O que mudou:** Remove destaque e texto interno.
- **Por quê:** Limpar a apresentação.
- **Arquivos principais:** `src/components/site/DiscoverCarneiros.tsx`, `src/components/site/Services.tsx`

## 10/12/2026 — Catálogo da temporada (PR #21)

- **O que mudou:** Define serviços e preços, fecha 01/01 e aplica 20% em 31/12.
- **Por quê:** Aplicar a tabela da operação.
- **Arquivos principais:** `src/lib/catalog.ts`, `src/lib/constants.ts`, `src/lib/pricing.ts`

## 10/12/2026 — Documentação dos identificadores Itaú (PR #20)

- **O que mudou:** Registra identificadores de produto e diferencia a credencial OAuth.
- **Por quê:** Evitar confusão na configuração do PIX.
- **Arquivos principais:** `.env.example`, `src/app/api/health/route.ts`

## 10/12/2026 — mTLS com o Itaú (PR #19)

- **O que mudou:** Adiciona certificado dinâmico ao cliente PIX.
- **Por quê:** Requisito de acesso à API do Itaú.
- **Arquivos principais:** `src/app/api/health/route.ts`, `src/lib/payments/itau/client.ts`, `src/lib/payments/itau/mtls.ts`

## 09/12/2026 — Painel operacional e banco Postgres (PR #18)

- **O que mudou:** Login, agenda, clientes, preços editáveis e persistência no Postgres.
- **Por quê:** Preparar a operação da Amanda.
- **Arquivos principais:** `src/lib/db.ts`, `src/lib/store.ts`, `src/app/admin/login/page.tsx`, `src/app/admin/(protected)/layout.tsx`, `src/lib/pricing.ts`

## 08/12/2026 — Três fontes de pagamento (PR #17)

- **O que mudou:** Separa PIX Itaú, PIX Rede e cartão e cria webhook PIX.
- **Por quê:** Conciliar as formas de recebimento.
- **Arquivos principais:** `src/lib/payments/itau/client.ts`, `src/lib/payments/rede/client.ts`, `src/lib/payments/reconcile.ts`, `src/app/api/webhooks/itau/pix/route.ts`

## 25/11/2026 — Baixa do restante e extrato diário (PR #16)

- **O que mudou:** Baixa manual e importação de CSV para conciliação.
- **Por quê:** Fechar o caixa do dia.
- **Arquivos principais:** `src/lib/payments/settle.ts`, `src/lib/payments/extract.ts`, `src/app/admin/actions.ts`

## 25/11/2026 — Itaú como meio de pagamento (PR #15)

- **O que mudou:** Substitui o stub Asaas pela Conta Digital Itaú e cria o livro-caixa.
- **Por quê:** Centralizar os recebimentos.
- **Arquivos principais:** `src/lib/payments/itau/client.ts`, `src/lib/payments/reconcile.ts`, `src/lib/types.ts`, `src/app/api/webhooks/itau/route.ts`

## 24/11/2026 — Tolerância de atraso (PR #14)

- **O que mudou:** Informa a tolerância de 10 minutos.
- **Por quê:** Avisar a cliente da regra.
- **Arquivos principais:** `src/components/site/ReserveForm.tsx`, `src/lib/constants.ts`

## 13/11/2026 — Carrossel intercalado (PR #13)

- **O que mudou:** Alterna fotos de Carneiros, serviços e Romeu.
- **Por quê:** Equilibrar destino e serviços no hero.
- **Arquivos principais:** `src/lib/images.ts`

## 13/11/2026 — Foto de maquiagem (PR #12)

- **O que mudou:** Atualiza o card Rosto.
- **Por quê:** Usar a foto enviada pelo cliente.
- **Arquivos principais:** `public/images/svc-rosto.jpg`

## 13/11/2026 — Foto de cabelos cacheados (PR #11)

- **O que mudou:** Atualiza o card Cabelo.
- **Por quê:** Usar a foto pedida pelo cliente.
- **Arquivos principais:** `public/images/svc-cabelo.jpg`

## 13/11/2026 — Foto editorial de cabelo (PR #10)

- **O que mudou:** Troca a imagem anterior do card Cabelo.
- **Por quê:** Dar um visual mais fashion.
- **Arquivos principais:** `public/images/svc-cabelo.jpg`

## 13/11/2026 — Fotos reais dos serviços (PR #9)

- **O que mudou:** Substitui imagens provisórias.
- **Por quê:** Usar material da campanha.
- **Arquivos principais:** `public/images/svc-cabelo.jpg`, `public/images/svc-rosto.jpg`, `public/images/svc-unhas.jpg`, `src/lib/catalog.ts`, `src/lib/images.ts`

## 13/11/2026 — Ajuste inicial do catálogo (PR #8)

- **O que mudou:** Remove a categoria Corpo e inclui Penteado e Esmaltação em gel.
- **Por quê:** Ajustar o portfólio.
- **Arquivos principais:** `src/app/layout.tsx`, `src/lib/catalog.ts`, `src/lib/types.ts`

## 13/11/2026 — Foto da igrejinha reposicionada (PR #7)

- **O que mudou:** Fica entre Descubra Carneiros e Serviços.
- **Por quê:** Melhorar a sequência da página.
- **Arquivos principais:** `src/app/page.tsx`, `src/components/site/CarneirosBreak.tsx`, `src/components/site/Services.tsx`

## 13/11/2026 — Serviços com moldura oval (PR #6)

- **O que mudou:** Padroniza os cards e reorganiza a grade.
- **Por quê:** Unificar a identidade visual.
- **Arquivos principais:** `src/components/site/DiscoverCarneiros.tsx`, `src/components/site/Services.tsx`

## 04/11/2026 — Foto do Romeu (PR #4)

- **O que mudou:** Substitui a imagem provisória.
- **Por quê:** Usar o retrato oficial.
- **Arquivos principais:** `public/images/romeu-placeholder.jpg`, `public/images/romeu.jpg`, `src/components/site/AboutRom.tsx`, `src/lib/images.ts`

## 04/11/2026 — Descubra Carneiros mais legível (PR #5)

- **O que mudou:** Reorganiza texto e foto da seção.
- **Por quê:** O texto e o mapa tinham pouco contraste.
- **Arquivos principais:** `src/app/globals.css`, `src/components/site/CarneirosMap.tsx`, `src/components/site/DiscoverCarneiros.tsx`

## 04/11/2026 — Logo preto e legibilidade (PR #3)

- **O que mudou:** Ajusta logo, fotos e contraste do hero.
- **Por quê:** Preservar identidade e leitura.
- **Arquivos principais:** `src/app/globals.css`, `src/components/site/AboutRom.tsx`, `src/components/site/Header.tsx`, `src/components/site/Hero.tsx`

## 04/11/2026 — Logo com fundo transparente (PR #2)

- **O que mudou:** Remove as caixas do logo e melhora o contraste.
- **Por quê:** Problemas de apresentação sobre as fotos.
- **Arquivos principais:** `public/brand/logo-rom-carneiros.png`, `src/components/site/Hero.tsx`, `src/app/globals.css`

## 04/11/2026 — Criação do site (PR #1)

- **O que mudou:** Monta o app Next.js com página inicial, formulário de reserva, painel inicial e identidade visual.
- **Por quê:** Início do projeto.
- **Arquivos principais:** `package.json`, `src/app/page.tsx`, `src/components/site/Hero.tsx`, `src/components/site/ReserveForm.tsx`, `src/lib/store.ts`

## 03/10/2026 — Criação do repositório

- **O que mudou:** Commit inicial com um README.
- **Por quê:** Abertura do repositório no GitHub.
- **Arquivos principais:** `README.md`
