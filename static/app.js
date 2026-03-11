// /static/app.js
(() => {
  "use strict";

  /* =========================
     CONFIG / HELPERS GERAIS
     ========================= */
  const API_BASE = window.API_BASE || ""; // deixe "" se front e backend estão na mesma origem

  async function fetchJSON(url, options = {}) {
    const res = await fetch(url, options);
    let data = null;
    try { data = await res.json(); } catch { /* noop */ }
    if (!res.ok || (data && data.ok === false)) {
      const msg = (data && (data.error || data.message)) || `${res.status} ${res.statusText}`;
      throw new Error(msg);
    }
    return data ?? {};
  }

  const $ = (sel) => document.querySelector(sel);

  // remove acentos (para comparar labels)
  const strip = (s) =>
    String(s || "")
      .normalize("NFKD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .trim();

  // extrai Nome Completo / Telefone 1 / Benefícios Solicitados do objeto de detalhes do backend
  function normalizeSheetRowFromDetails(details) {
    const client = details.client || {};
    const answers = Array.isArray(details.answers) ? details.answers : [];

    const findAnswer = (labels) => {
      const lbls = labels.map(strip);
      for (const a of answers) {
        const lab = strip(a.label || "");
        if (lbls.some((l) => lab.includes(l))) return a.value || "";
      }
      return "";
    };

    // Nome
    const nome = client.nome || findAnswer(["nome completo", "nome"]);

    // Telefone
    const telRaw = client.telefone || findAnswer(["telefone 1", "celular", "whatsapp", "telefone"]);
    const telefone = String(telRaw || "").replace(/\D+/g, "");

    // Benefícios Solicitados
    let benRaw = findAnswer(["beneficios solicitados", "benefícios solicitados"]);
    if (!benRaw && Array.isArray(client.beneficios_solicitados)) {
      benRaw = client.beneficios_solicitados.join("; ");
    }
    let beneficios = [];
    if (Array.isArray(benRaw)) beneficios = benRaw.map((x) => String(x).trim()).filter(Boolean);
    else {
      const s = String(benRaw || "");
      beneficios = s.split(/[;,|]/).map((x) => x.trim()).filter(Boolean);
      if (!beneficios.length && s.trim()) beneficios = [s.trim()];
    }

    return {
      "Nome Completo": String(nome || "").trim(),
      "Telefone 1": telefone,
      "Benefícios Solicitados": beneficios.join("; "),
      // também repassamos estruturas úteis ao RPA
      client,
      answers,
    };
  }

  function parseJobId(resp) {
    // tenta extrair job id de diferentes formatos
    return (
      resp?.data?.job?.id ||
      resp?.job?.id ||
      resp?.data?.job_id ||
      resp?.job_id ||
      null
    );
  }

  /* =========================
     API
     ========================= */
  const api = {
    stats: () => fetchJSON(`${API_BASE}/api/stats`),
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return fetchJSON(`${API_BASE}/api/clients?` + qs);
    },
    details: (id) => fetchJSON(`${API_BASE}/api/clients/${encodeURIComponent(id)}/details`),
    toggleReview: (id) => fetchJSON(`${API_BASE}/api/clients/${encodeURIComponent(id)}/review/toggle`, { method: "POST" }),
    refreshEligibility: (id) => fetchJSON(`${API_BASE}/api/clients/${encodeURIComponent(id)}/eligibility/refresh`, { method: "POST" }),

    // NOVO: dispara webhook imediato + agenda RPA em background
    promadIncludeRow: (row) =>
      fetchJSON(`${API_BASE}/api/promad/include`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ run_async: true, row }),
      }),

    // monitoramento (opcional) dos jobs do RPA
    jobStatus: (jobId) => fetchJSON(`${API_BASE}/api/promad/jobs/${encodeURIComponent(jobId)}`),
  };

  /* =========================
     ESTADO / REFS
     ========================= */
  let currentPage = 1;
  const PAGE_SIZE = 10;
  let totalItems = 0;
  let modalClientId = null;
  const selectedClientIds = new Set();

  const html = document.documentElement;
  const btnToggleDark = $("#toggleDark");

  const cardAtivos = $("#cardAtivos");
  const cardPendentes = $("#cardPendentes");

  const tbody = $("#tbodyClientes");
  const searchInput = $("#searchInput");
  const naturezaSelect = $("#naturezaSelect");
  const beneficioSelect = $("#beneficioSelect");
  const btnFilter = $("#btnFilter");
  const btnPrev = $("#btnPrev");
  const btnNext = $("#btnNext");
  const spanFrom = $("#rangeFrom");
  const spanTo = $("#rangeTo");
  const spanTotal = $("#rangeTotal");

  const bulkCount = $("#bulkCount");
  const btnIncludeSelected = $("#btnIncludeSelected");
  const masterSelect = $("#masterSelect");

  const modal = $("#reviewModal");
  const answersGrid = $("#answersGrid");
  const benefitsList = $("#benefitsList");
  const reviewHeader = $("#reviewHeader");
  const btnCloseModal = $("#btnCloseModal");
  const btnIaRefresh = $("#btnIaRefresh");
  const btnToggleReviewed = $("#btnToggleReviewed");

  /* =========================
     TEMA
     ========================= */
  (function initTheme() {
    const saved = localStorage.getItem("theme");
    if (saved === "dark") html.classList.add("dark");
    btnToggleDark?.addEventListener("click", () => {
      html.classList.toggle("dark");
      localStorage.setItem("theme", html.classList.contains("dark") ? "dark" : "light");
    });
  })();

  /* =========================
     UI HELPERS
     ========================= */
  function tagBenefit(b) {
    return `<span class="inline-block bg-primary-light text-brown-light text-xs font-semibold px-2.5 py-1 rounded-full">${b.name}</span>`;
  }
  function emptyCell(text = "—") {
    return `<span class="text-text-light-secondary dark:text-dark-secondary">${text}</span>`;
  }
  function openModal() { modal.classList.remove("hidden"); modal.classList.add("flex"); }
  function closeModal() { modal.classList.add("hidden"); modal.classList.remove("flex"); modalClientId = null; }

  function getAllClientCheckboxes() {
    return Array.from(document.querySelectorAll('input.client-select[data-id]'));
  }
  function setCheckboxChecked(cb, checked) {
    cb.checked = checked;
    const id = cb.getAttribute("data-id");
    if (!id) return;
    if (checked) selectedClientIds.add(id); else selectedClientIds.delete(id);
    const tr = cb.closest("tr");
    if (tr) tr.classList.toggle("bg-primary-light/40", checked);
  }
  function updateMasterCheckboxState() {
    if (!masterSelect) return;
    const boxes = getAllClientCheckboxes();
    const total = boxes.length;
    const checked = boxes.filter((cb) => cb.checked).length;

    masterSelect.indeterminate = false;
    masterSelect.checked = false;
    if (total === 0) return;
    if (checked === 0) return;
    if (checked === total) { masterSelect.checked = true; return; }
    masterSelect.indeterminate = true;
  }
  function refreshBulkUI() {
    if (bulkCount) bulkCount.textContent = selectedClientIds.size;
    if (btnIncludeSelected) btnIncludeSelected.disabled = selectedClientIds.size === 0;
    updateMasterCheckboxState();
  }
  function restoreSelectionOnPage() {
    const boxes = getAllClientCheckboxes();
    boxes.forEach((cb) => {
      const id = cb.getAttribute("data-id");
      const checked = selectedClientIds.has(id);
      cb.checked = checked;
      const tr = cb.closest("tr");
      if (tr) tr.classList.toggle("bg-primary-light/40", checked);
    });
    refreshBulkUI();
  }
  function updatePagerInfo(countOnPage) {
    const from = countOnPage ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
    const to = (currentPage - 1) * PAGE_SIZE + countOnPage;
    if (spanFrom) spanFrom.textContent = from;
    if (spanTo) spanTo.textContent = to;
    if (spanTotal) spanTotal.textContent = totalItems;

    if (btnPrev) {
      btnPrev.disabled = currentPage <= 1;
      btnPrev.classList.toggle("opacity-50", btnPrev.disabled);
      btnPrev.classList.toggle("cursor-not-allowed", btnPrev.disabled);
    }
    if (btnNext) {
      btnNext.disabled = currentPage * PAGE_SIZE >= totalItems;
      btnNext.classList.toggle("opacity-50", btnNext.disabled);
      btnNext.classList.toggle("cursor-not-allowed", btnNext.disabled);
    }
  }

  /* =========================
     LOADERS
     ========================= */
  async function loadStats() {
    try {
      const s = await api.stats();
      cardAtivos && (cardAtivos.textContent = s.ativos ?? 0);
      cardPendentes && (cardPendentes.textContent = s.pendentes_revisao ?? 0);
    } catch (e) { console.error("stats error", e); }
  }

  async function loadTable() {
    const params = {
      page: currentPage,
      page_size: PAGE_SIZE,
      search: (searchInput && searchInput.value) || "",
      natureza: naturezaSelect && naturezaSelect.value.includes("Natureza") ? "" : (naturezaSelect && naturezaSelect.value) || "",
      benefit: beneficioSelect && beneficioSelect.value.includes("Benefícios") ? "" : (beneficioSelect && beneficioSelect.value) || "",
    };

    if (tbody) {
      tbody.innerHTML = `
        <tr><td colspan="9" class="px-6 py-6 text-center text-sm text-text-light-secondary dark:text-dark-secondary">
          Carregando...
        </td></tr>`;
    }

    try {
      const res = await api.list(params);
      totalItems = res.total || 0;
      if (tbody) tbody.innerHTML = "";

      if (!res.items || res.items.length === 0) {
        tbody && (tbody.innerHTML = `<tr><td colspan="9" class="px-6 py-6 text-center text-sm text-text-light-secondary dark:text-dark-secondary">Sem resultados.</td></tr>`);
        updatePagerInfo(0);
        refreshBulkUI();
        return;
      }

      for (const c of res.items) {
        const bens = (c.eligible_benefits || []).map(tagBenefit).join(" ");
        const benefitsCell = bens || emptyCell();

        const tr = document.createElement("tr");
        tr.className = "hover:bg-background-light dark:hover:bg-background-dark transition-colors";
        tr.innerHTML = `
          <td class="px-4 py-4">
            <input type="checkbox" class="client-select h-4 w-4" data-id="${c.id}">
          </td>
          <td class="px-6 py-4 whitespace-nowrap font-medium">${c.nome || emptyCell()}</td>
          <td class="px-6 py-4 whitespace-nowrap">${c.data_nasc || emptyCell()}</td>
          <td class="px-6 py-4 whitespace-nowrap">${c.profissao || emptyCell()}</td>
          <td class="px-6 py-4 whitespace-nowrap">${c.natureza || emptyCell()}</td>
          <td class="px-6 py-4 whitespace-nowrap">${c.telefone || emptyCell()}</td>
          <td class="px-6 py-4 whitespace-nowrap">${c.responsavel || emptyCell()}</td>
          <td class="px-6 py-4 whitespace-nowrap"><div class="flex flex-wrap gap-1">${benefitsCell}</div></td>
          <td class="px-6 py-4 whitespace-nowrap text-right space-x-2">
            <button data-action="revisar" data-id="${c.id}" class="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded border border-primary text-primary hover:bg-primary-light">
              <span class="material-icons-outlined text-sm mr-1">rule</span>${c.reviewed ? "Marcar como pendente" : "Revisar Benefícios"}
            </button>
            <button data-action="incluir" data-id="${c.id}" class="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded bg-primary text-white hover:bg-primary-dark">
              <span class="material-icons-outlined text-sm mr-1">add_circle_outline</span>Incluir no Promad
            </button>
            <button data-action="ia" data-id="${c.id}" class="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded border border-primary text-primary hover:bg-primary-light">
              <span class="material-icons-outlined text-sm mr-1">autorenew</span>Atualizar IA
            </button>
          </td>`;
        tbody?.appendChild(tr);
      }

      restoreSelectionOnPage();
      updatePagerInfo(res.items.length);
    } catch (e) {
      console.error("list error", e);
      tbody && (tbody.innerHTML = `<tr><td colspan="9" class="px-6 py-6 text-center text-sm text-red-600">Erro ao carregar dados.</td></tr>`);
      updatePagerInfo(0);
      refreshBulkUI();
    }
  }

  async function loadDetails(id) {
    modalClientId = id;
    answersGrid && (answersGrid.innerHTML = `<div class="col-span-2 text-center text-text-light-secondary dark:text-dark-secondary">Carregando...</div>`);
    benefitsList && (benefitsList.innerHTML = "");
    const d = await api.details(id);

    reviewHeader && (reviewHeader.textContent = `${d.client?.nome || ""} • ${d.client?.email || ""} • Resp.: ${d.client?.responsavel || "-"}`);

    answersGrid && (answersGrid.innerHTML = "");
    (d.answers || []).forEach((a) => {
      const div = document.createElement("div");
      div.className = "rounded border border-border-light dark:border-border-dark p-3";
      div.innerHTML = `<div class="text-xs text-text-light-secondary dark:text-dark-secondary">${a.label}</div>
                       <div class="text-sm">${a.value || "—"}</div>`;
      answersGrid?.appendChild(div);
    });

    const list = d.client?.eligible_benefits || [];
    benefitsList &&
      (benefitsList.innerHTML =
        list.length
          ? list
              .map(
                (b) => `<div class="rounded border border-border-light dark:border-border-dark p-3">
                   <div class="font-medium">${b.name} ${
                     b.score != null
                       ? `<span class="text-xs text-text-light-secondary">(${Math.round((b.score || 0) * 100)}%)</span>`
                       : ""
                   }</div>
                   <div class="text-sm text-text-light-secondary dark:text-dark-secondary">${b.reason || ""}</div>
                 </div>`
              )
              .join("")
          : `<div class="text-text-light-secondary dark:text-dark-secondary text-sm">Sem sugestões ainda.</div>`);

    btnToggleReviewed && (btnToggleReviewed.textContent = d.client?.reviewed ? "Marcar como pendente" : "Marcar como revisado");
    openModal();
  }

  /* =========================
     EVENTOS
     ========================= */
  // Filtros e busca
  btnFilter?.addEventListener("click", () => { currentPage = 1; loadTable(); });
  [searchInput, naturezaSelect, beneficioSelect].forEach((el) => {
    el?.addEventListener("change", () => { currentPage = 1; loadTable(); });
  });
  searchInput?.addEventListener("keyup", (e) => {
    if (e.key === "Enter") { currentPage = 1; loadTable(); }
  });

  // paginação
  btnPrev?.addEventListener("click", () => { if (currentPage > 1) { currentPage--; loadTable(); } });
  btnNext?.addEventListener("click", () => { currentPage++; loadTable(); });

  // seleção
  document.addEventListener("change", (e) => {
    const cb = e.target && e.target.closest?.('input.client-select[data-id]');
    if (!cb) return;
    setCheckboxChecked(cb, cb.checked);
    refreshBulkUI();
  });
  masterSelect?.addEventListener("change", () => {
    const boxes = getAllClientCheckboxes();
    const target = !!masterSelect.checked;
    boxes.forEach((cb) => setCheckboxChecked(cb, target));
    refreshBulkUI();
  });

  // Ações por linha: revisar / IA / incluir (NOVO fluxo /include)
  document.addEventListener("click", async (e) => {
    const btn = e.target && e.target.closest?.("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    if (!action || !id) return;

    try {
      if (action === "revisar") {
        await loadDetails(id);
      } else if (action === "ia") {
        btn.disabled = true; btn.classList.add("opacity-70");
        await api.refreshEligibility(id);
        btn.disabled = false; btn.classList.remove("opacity-70");
        await loadTable();
      } else if (action === "incluir") {
        // ↓↓↓ NOVO: details → normaliza row → /api/promad/include (dispara webhook na hora)
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = `<span class="material-icons-outlined text-sm mr-1">hourglass_top</span>Incluindo...`;
        try {
          const details = await api.details(id);
          const row = normalizeSheetRowFromDetails(details);
          const resp = await api.promadIncludeRow(row);
          const jobId = parseJobId(resp);
          if (jobId) {
            alert("Cliente enfileirado para inclusão no Promad. Job: " + jobId);
            // polling opcional até concluir (fila do RPA)
            let tries = 0;
            const poll = async () => {
              try {
                const st = await api.jobStatus(jobId);
                const status = st?.data?.job?.status || st?.job?.status || st?.status;
                if (status === "done") { alert("Inclusão no Promad concluída!"); return; }
                if (status === "error") { alert("Falha no Promad: " + (st?.data?.job?.error || st?.job?.error || "")); return; }
                if (tries++ < 20) setTimeout(poll, 2000);
              } catch { if (tries++ < 20) setTimeout(poll, 2000); }
            };
            poll();
          } else {
            alert("Cliente enfileirado. (Sem job_id na resposta)");
          }
        } catch (err) {
          console.error(err);
          alert("Falha ao incluir no Promad: " + (err?.message || err));
        } finally {
          btn.disabled = false;
          btn.innerHTML = old;
        }
      }
    } catch (err) {
      console.error(err);
      alert("Ocorreu um erro. Tente novamente.");
    }
  });

  // Lote (selecionados) → usa também /include (detalhes → row → include)
  btnIncludeSelected?.addEventListener("click", async () => {
    const ids = Array.from(selectedClientIds);
    if (ids.length === 0) return;

    btnIncludeSelected.disabled = true;
    const oldLabel = btnIncludeSelected.innerHTML;
    btnIncludeSelected.innerHTML = `<span class="material-icons-outlined text-sm mr-1">hourglass_top</span>Enfileirando...`;

    try {
      let ok = 0, fail = 0;
      const concurrency = 4;
      let idx = 0;

      async function worker() {
        while (idx < ids.length) {
          const i = idx++;
          const id = ids[i];
          try {
            const details = await api.details(id);
            const row = normalizeSheetRowFromDetails(details);
            const resp = await api.promadIncludeRow(row);
            const jobId = parseJobId(resp);
            if (jobId) ok++; else fail++;
          } catch (e) {
            console.error(e);
            fail++;
          }
        }
      }
      await Promise.all(Array.from({ length: concurrency }, () => worker()));

      alert(`Promad: ${ok} enfileirado(s) com sucesso, ${fail} falha(s).`);

      // limpar seleção
      selectedClientIds.clear();
      restoreSelectionOnPage();
      refreshBulkUI();
    } catch (e) {
      console.error(e);
      alert("Falha ao enfileirar no Promad.");
    } finally {
      btnIncludeSelected.innerHTML = oldLabel;
      btnIncludeSelected.disabled = selectedClientIds.size === 0;
    }
  });

  // Modal
  btnCloseModal?.addEventListener("click", closeModal);
  modal?.addEventListener("click", (e) => { if (e.target && e.target.getAttribute("data-close")) closeModal(); });
  btnIaRefresh?.addEventListener("click", async () => {
    if (!modalClientId) return;
    btnIaRefresh.disabled = true; btnIaRefresh.classList.add("opacity-70");
    await api.refreshEligibility(modalClientId);
    await loadDetails(modalClientId);
    btnIaRefresh.disabled = false; btnIaRefresh.classList.remove("opacity-70");
  });
  btnToggleReviewed?.addEventListener("click", async () => {
    if (!modalClientId) return;
    await api.toggleReview(modalClientId);
    await loadStats();
    await loadTable();
    await loadDetails(modalClientId);
  });

  /* =========================
     BOOT
     ========================= */
  (async function boot() {
    await loadStats();
    await loadTable();
  })();
})();
