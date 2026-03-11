const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

function daysFromNow(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

async function ensureClients() {
  const count = await prisma.client.count();
  if (count > 0) {
    return prisma.client.findMany({ take: 4, orderBy: { createdAt: "asc" } });
  }

  const clients = [
    {
      name: "Mariana Costa",
      doc: "123.456.789-00",
      phone: "11988887777",
      email: "mariana.costa@email.com",
      address: "Rua das Palmeiras, 120 - Sao Paulo",
      notes: "Cliente previdenciario.",
    },
    {
      name: "Eduardo Lopes",
      doc: "987.654.321-00",
      phone: "21999996666",
      email: "eduardo.lopes@email.com",
      address: "Av. Atlantica, 302 - Rio de Janeiro",
      notes: "Cliente tributario.",
    },
    {
      name: "Sofia Almeida",
      doc: "111.222.333-44",
      phone: "31998887766",
      email: "sofia.almeida@email.com",
      address: "Rua das Acacias, 55 - Belo Horizonte",
      notes: "Cliente civil.",
    },
    {
      name: "Lucas Ramos",
      doc: "555.666.777-88",
      phone: "71999995555",
      email: "lucas.ramos@email.com",
      address: "Rua Salvador, 88 - Salvador",
      notes: "Cliente trabalhista.",
    },
  ];

  const created = [];
  for (const data of clients) {
    created.push(await prisma.client.create({ data }));
  }
  return created;
}

async function ensureCases(clients) {
  const count = await prisma.case.count();
  if (count > 0) {
    return prisma.case.findMany({ take: 4, orderBy: { createdAt: "asc" } });
  }

  const caseData = [
    {
      title: "Aposentadoria por tempo de contribuicao",
      cnj: "1047782-47.2025.4.01.1320",
      court: "TRF1",
      status: "ativo",
      clientId: clients[0]?.id || null,
      tags: JSON.stringify(["previdenciario", "urgente"]),
    },
    {
      title: "Execucao fiscal ICMS",
      cnj: "0023123-77.2025.8.13.0001",
      court: "TJMG",
      status: "ativo",
      clientId: clients[1]?.id || null,
      tags: JSON.stringify(["tributario"]),
    },
    {
      title: "Reclamacao trabalhista - verbas rescisorias",
      cnj: "0098765-44.2023.8.21.0001",
      court: "TRT4",
      status: "suspenso",
      clientId: clients[3]?.id || null,
      tags: JSON.stringify(["trabalhista"]),
    },
  ];

  const created = [];
  for (const data of caseData) {
    created.push(await prisma.case.create({ data }));
  }

  for (const row of created) {
    await prisma.caseUpdate.create({
      data: {
        caseId: row.id,
        description: "Processo distribuido e aguardando despacho inicial.",
        date: daysFromNow(-10),
      },
    });
    await prisma.caseUpdate.create({
      data: {
        caseId: row.id,
        description: "Movimentacao registrada para acompanhamento.",
        date: daysFromNow(-2),
      },
    });
  }

  return created;
}

async function ensureDeadlines(cases, clients) {
  const count = await prisma.deadline.count();
  if (count > 0) return;

  const entries = [
    {
      type: "Manifestacao inicial",
      dueAt: daysFromNow(3),
      priority: "alta",
      status: "pendente",
      caseId: cases[0]?.id || null,
      clientId: clients[0]?.id || null,
    },
    {
      type: "Prazo de contestacao",
      dueAt: daysFromNow(7),
      priority: "normal",
      status: "pendente",
      caseId: cases[1]?.id || null,
      clientId: clients[1]?.id || null,
    },
    {
      type: "Audiencia designada",
      dueAt: daysFromNow(12),
      priority: "normal",
      status: "pendente",
      caseId: cases[2]?.id || null,
      clientId: clients[3]?.id || null,
    },
  ];

  await prisma.deadline.createMany({ data: entries });
}

async function ensureLeads(clients) {
  const count = await prisma.lead.count();
  if (count > 0) return;

  const lead1 = await prisma.lead.create({
    data: {
      name: "Camila Souza",
      email: "camila.souza@email.com",
      phone: "11977778888",
      source: "Indicacao",
      status: "novo",
      stage: "triagem",
      notes: "Lead interessada em previdenciario.",
    },
  });

  const lead2 = await prisma.lead.create({
    data: {
      name: "Renato Lima",
      email: "renato.lima@email.com",
      phone: "21977776666",
      source: "Site",
      status: "contato",
      stage: "followup",
      clientId: clients[1]?.id || null,
      notes: "Solicitou consultoria tributaria.",
    },
  });

  await prisma.leadActivity.create({
    data: {
      leadId: lead1.id,
      type: "contato",
      summary: "Primeiro contato via WhatsApp.",
      occurredAt: daysFromNow(-1),
    },
  });
  await prisma.leadActivity.create({
    data: {
      leadId: lead2.id,
      clientId: clients[1]?.id || null,
      type: "reuniao",
      summary: "Reuniao agendada para alinhamento de propostas.",
      occurredAt: daysFromNow(2),
    },
  });
}

async function ensureTickets(clients) {
  const count = await prisma.ticket.count();
  if (count > 0) return;

  const entries = [
    {
      subject: "Solicitacao de documentos adicionais",
      status: "aberto",
      priority: "normal",
      channel: "email",
      clientId: clients[0]?.id || null,
    },
    {
      subject: "Duvida sobre andamento do processo",
      status: "pendente",
      priority: "alta",
      channel: "whatsapp",
      clientId: clients[2]?.id || null,
    },
    {
      subject: "Atualizacao de dados cadastrais",
      status: "aberto",
      priority: "normal",
      channel: "web",
      clientId: clients[3]?.id || null,
    },
  ];

  await prisma.ticket.createMany({ data: entries });
}

async function ensureDocuments() {
  const count = await prisma.document.count();
  if (count > 0) return;

  await prisma.document.createMany({
    data: [
      {
        title: "Contrato de honorarios - Mariana Costa",
        docType: "Contrato",
        html: "<h1>Contrato de Honorarios</h1><p>Documento exemplo para demonstracao.</p>",
        status: "draft",
      },
      {
        title: "Peticao inicial - Caso Eduardo Lopes",
        docType: "Peticao inicial",
        html: "<h1>Peticao Inicial</h1><p>Conteudo demonstrativo.</p>",
        status: "draft",
      },
    ],
  });
}

async function ensureChat() {
  const count = await prisma.chatThread.count();
  if (count > 0) return;

  const thread = await prisma.chatThread.create({ data: { title: "Conversa JULIA" } });
  await prisma.chatMessage.createMany({
    data: [
      {
        threadId: thread.id,
        role: "assistant",
        content: "Ola! Posso ajudar com alguma duvida juridica?",
      },
      {
        threadId: thread.id,
        role: "user",
        content: "Quais sao os passos para abrir um processo previdenciario?",
      },
      {
        threadId: thread.id,
        role: "assistant",
        content: "Podemos comecar reunindo documentos, analisando requisitos e protocolando a acao.",
      },
    ],
  });
}

async function main() {
  const clients = await ensureClients();
  const cases = await ensureCases(clients);
  await ensureDeadlines(cases, clients);
  await ensureLeads(clients);
  await ensureTickets(clients);
  await ensureDocuments();
  await ensureChat();

  const existingFinance = await prisma.financeEntry.count();
  if (existingFinance > 0) {
    console.log("FinanceEntry already seeded.");
    return;
  }

  const entries = [
    {
      type: "receivable",
      title: "Honorarios - Mariana Costa",
      category: "Honorarios",
      amount: 4800,
      status: "open",
      dueAt: daysFromNow(5),
    },
    {
      type: "payable",
      title: "Custas judiciais - Proc. 0023123-77.2025.8.13.0001",
      category: "Custas",
      amount: 1200,
      status: "scheduled",
      dueAt: daysFromNow(2),
    },
    {
      type: "receivable",
      title: "Mensalidade - Lucas Ramos",
      category: "Honorarios",
      amount: 6900,
      status: "overdue",
      dueAt: daysFromNow(-6),
    },
    {
      type: "payable",
      title: "Pericia tecnica - Proc. 0043211-55.2022.4.03.6100",
      category: "Pericias",
      amount: 2700,
      status: "paid",
      dueAt: daysFromNow(-3),
      paidAt: daysFromNow(-1),
    },
    {
      type: "receivable",
      title: "Acordo - Eduardo Lopes",
      category: "Honorarios",
      amount: 8500,
      status: "paid",
      dueAt: daysFromNow(-10),
      paidAt: daysFromNow(-8),
    },
    {
      type: "payable",
      title: "Assinatura software juridico",
      category: "Operacional",
      amount: 980,
      status: "open",
      dueAt: daysFromNow(12),
    },
    {
      type: "receivable",
      title: "Consultoria - Sofia Almeida",
      category: "Honorarios",
      amount: 3200,
      status: "open",
      dueAt: daysFromNow(9),
    },
    {
      type: "payable",
      title: "Taxas cartorio",
      category: "Custas",
      amount: 650,
      status: "scheduled",
      dueAt: daysFromNow(6),
    },
  ];

  await prisma.financeEntry.createMany({ data: entries });
  console.log(`Seeded ${entries.length} finance entries.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
