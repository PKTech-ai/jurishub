# Backlog do Escritório (Épicos → Histórias → Tarefas)

## ÉPICO 1 — Segurança e Governança (P0)
**Persona líder:** Desenvolvedor + Gerente

### História 1.1 — Autenticação e autorização global
**Advogado:** precisa de acesso controlado por função  
**Dev:** aplicar middleware global

**Tarefas**
- Aplicar guard global de auth nas rotas críticas
- Validar roles por endpoint (admin/advogado/assistente)
- Padronizar mensagens de erro

### História 1.2 — Auditoria de mudanças
**Gerente:** precisa rastrear alterações  
**Dev:** registrar ações

**Tarefas**
- Criar tabela de logs (audit_log)
- Registrar CRUD em clientes/processos/prazos/documentos
- Endpoint de consulta para auditoria

## ÉPICO 2 — Operação Jurídica Essencial (P0)
**Persona líder:** Advogado

### História 2.1 — Tarefas internas por processo
**Tarefas**
- Criar módulo “tarefas” (CRUD)
- Vincular tarefa a processo/cliente
- Status: aberto, em andamento, concluído
- Filtro por responsável e prazo

### História 2.2 — Checklist por tipo de ação
**Tarefas**
- Templates de checklist por tipo (previdenciário, trabalhista etc.)
- Aplicar checklist ao criar processo
- Indicador visual de progresso

## ÉPICO 3 — Documentos e Assinaturas (P0/P1)
**Persona líder:** Advogado + Designer

### História 3.1 — Organização de documentos do cliente
**Tarefas**
- Categoria de documentos (pessoal, prova, contrato)
- Tags e busca rápida
- Upload múltiplo

### História 3.2 — Assinatura com status visível
**Tarefas**
- Tela com status (enviado, assinado, recusado)
- Log de tentativas
- Botão “reenviar solicitação”

## ÉPICO 4 — Prazos e Andamentos (P0/P1)
**Persona líder:** Advogado

### História 4.1 — Alertas e histórico de prazo
**Tarefas**
- Histórico de alterações no prazo
- Justificativa obrigatória em alteração
- Notificações internas

### História 4.2 — Integração de andamento processual
**Tarefas**
- Integração tribunal por UF (além Datajud)
- Atualização automática de status
- Log de movimentações importadas

## ÉPICO 5 — Financeiro e Honorários (P1)
**Persona líder:** Gerente

### História 5.1 — Contrato de honorários
**Tarefas**
- Modelo de contrato (fixo/parcelado)
- Controle de parcelas
- Relatório de inadimplência

## ÉPICO 6 — UX e Produtividade (P1)
**Persona líder:** Designer

### História 6.1 — Fluxos guiados
**Tarefas**
- Wizard para criar cliente + processo + prazo
- Feedbacks visuais (loading/erro/sucesso)

### História 6.2 — Timeline visual do processo
**Tarefas**
- Linha do tempo com movimentações e prazos
- Destacar próximos 7 dias

## ÉPICO 7 — Diferenciais Estratégicos (P2)
**Persona líder:** Gerente

### História 7.1 — Portal do cliente
**Tarefas**
- Login cliente
- Visão de processos, prazos, documentos
- Chat direto com o escritório

## Metadados sugeridos (Notion)
- Status: Backlog | Em andamento | Em revisão | Concluído
- Prioridade: P0 | P1 | P2
- Persona: Advogado | Desenvolvedor | Designer | Gerente
