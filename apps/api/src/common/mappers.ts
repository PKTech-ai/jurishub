import {
  Case,
  CaseUpdate,
  ChatMessage,
  ChatThread,
  Client,
  Deadline,
  Document,
  FinanceEntry,
  Lead,
  LeadActivity,
  Ticket,
} from "@prisma/client";

export function mapClient(row: Client) {
  return {
    id: row.id,
    name: row.name,
    external_id: row.externalId ?? null,
    doc: row.doc ?? null,
    phone: row.phone ?? null,
    email: row.email ?? null,
    address: row.address ?? null,
    notes: row.notes ?? null,
    profession: row.profession ?? null,
    nature: row.nature ?? null,
    birth_date: row.birthDate ?? null,
    created_at: row.createdAt,
  };
}

export function mapLead(row: Lead) {
  return {
    id: row.id,
    name: row.name,
    email: row.email ?? null,
    phone: row.phone ?? null,
    source: row.source ?? null,
    status: row.status,
    stage: row.stage ?? null,
    assigned_user_id: row.assignedUserId ?? null,
    client_id: row.clientId ?? null,
    notes: row.notes ?? null,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function mapLeadActivity(row: LeadActivity) {
  return {
    id: row.id,
    lead_id: row.leadId ?? null,
    client_id: row.clientId ?? null,
    type: row.type,
    summary: row.summary,
    occurred_at: row.occurredAt,
    created_by: row.createdBy ?? null,
    created_at: row.createdAt,
  };
}

export function mapCase(row: Case) {
  let tags: string[] | null = null;
  if (row.tags) {
    try {
      const parsed = JSON.parse(row.tags) as string[];
      tags = Array.isArray(parsed) ? parsed : [String(parsed)];
    } catch {
      tags = row.tags.split(",").map((t) => t.trim()).filter(Boolean);
    }
  }
  return {
    id: row.id,
    client_id: row.clientId ?? null,
    cnj: row.cnj ?? null,
    title: row.title,
    court: row.court ?? null,
    action_type: row.actionType ?? null,
    status: row.status,
    responsible_user_id: row.responsibleUserId ?? null,
    tags,
    created_at: row.createdAt,
  };
}

export function mapCaseUpdate(row: CaseUpdate) {
  return {
    id: row.id,
    case_id: row.caseId,
    date: row.date,
    description: row.description,
    created_by: row.createdBy ?? null,
    created_at: row.createdAt,
  };
}

export function mapDeadline(row: Deadline) {
  return {
    id: row.id,
    case_id: row.caseId ?? null,
    client_id: row.clientId ?? null,
    due_at: row.dueAt,
    type: row.type,
    priority: row.priority,
    status: row.status,
    remind_at: row.remindAt ?? null,
    created_by: row.createdBy ?? null,
    created_at: row.createdAt,
  };
}

export function mapTicket(row: Ticket) {
  return {
    id: row.id,
    client_id: row.clientId ?? null,
    subject: row.subject,
    status: row.status,
    priority: row.priority,
    channel: row.channel,
    assigned_user_id: row.assignedUserId ?? null,
    created_by: row.createdBy ?? null,
    thread_id: row.threadId ?? null,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function mapFinanceEntry(row: FinanceEntry) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    category: row.category ?? null,
    amount: row.amount,
    status: row.status,
    due_at: row.dueAt,
    paid_at: row.paidAt ?? null,
    client_id: row.clientId ?? null,
    case_id: row.caseId ?? null,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function mapDocument(row: Document) {
  return {
    id: row.id,
    title: row.title,
    doc_type: row.docType ?? null,
    html: row.html,
    status: row.status,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function mapChatThread(row: ChatThread) {
  return {
    id: row.id,
    title: row.title ?? null,
    scope: row.scope,
    scope_id: row.scopeId ?? null,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function mapChatMessage(row: ChatMessage) {
  return {
    id: row.id,
    thread_id: row.threadId,
    role: row.role,
    content: row.content,
    message: row.message ?? row.content,
    sender_user_id: row.senderUserId ?? null,
    read_at: row.readAt ?? null,
    created_at: row.createdAt,
  };
}
