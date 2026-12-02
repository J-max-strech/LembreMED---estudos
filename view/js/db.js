/**
 * Camada de infraestrutura do front-end.
 * Em hospedagem PHP usa a API/SQLite; no GitHub Pages usa armazenamento local,
 * pois o Pages publica arquivos estáticos e não executa PHP.
 */

const dbName = "LembreMedSQLiteAPI";
const apiBaseUrl = "/api";
const isGitHubPages = window.location.hostname.endsWith("github.io");

async function iniciarBanco() {
    return true;
}

function usuarioAtual() {
    const user = JSON.parse(localStorage.getItem("lembremed_user") || "null");
    return user?.email || "anonimo";
}

async function apiRequest(tabela, options = {}) {
    if (isGitHubPages) {
        return localRequest(tabela, options);
    }

    const response = await fetch(`${apiBaseUrl}/${tabela}${options.id ? `/${options.id}` : ""}`, {
        method: options.method || "GET",
        headers: {
            "Content-Type": "application/json",
            "X-LembreMED-User": usuarioAtual()
        },
        body: options.body ? JSON.stringify(options.body) : undefined
    });

    // Também cobre GitHub Pages publicado em domínio personalizado.
    if (response.status === 404) {
        return localRequest(tabela, options);
    }

    const payload = await response.json();
    if (!response.ok) {
        throw new Error(payload.error || "Erro ao acessar a API.");
    }

    return payload.data;
}

function lerTabelaLocal(tabela) {
    const saved = localStorage.getItem(`${dbName}_${tabela}`);
    if (!saved) return [];

    try {
        const rows = JSON.parse(saved);
        return Array.isArray(rows) ? rows : [];
    } catch {
        return [];
    }
}

function salvarTabelaLocal(tabela, rows) {
    localStorage.setItem(`${dbName}_${tabela}`, JSON.stringify(rows));
}

async function localRequest(tabela, options = {}) {
    if (!["pacientes", "medicamentos", "historico"].includes(tabela)) {
        throw new Error("Recurso inválido para a API.");
    }

    const method = options.method || "GET";
    const userId = usuarioAtual();
    const rows = lerTabelaLocal(tabela);

    if (method === "GET") {
        return rows.filter(row => row.usuario_id === userId);
    }

    if (method === "POST") {
        const nextId = rows.reduce((maxId, row) => Math.max(maxId, Number(row.id) || 0), 0) + 1;
        const created = { ...options.body, id: nextId, usuario_id: userId };
        rows.push(created);
        salvarTabelaLocal(tabela, rows);
        return created;
    }

    const rowIndex = rows.findIndex(row => Number(row.id) === Number(options.id) && row.usuario_id === userId);
    if (rowIndex < 0) {
        if (method === "DELETE") return { deleted: false };
        throw new Error("Registro não encontrado.");
    }

    if (method === "PUT" || method === "PATCH") {
        rows[rowIndex] = { ...rows[rowIndex], ...options.body, id: rows[rowIndex].id, usuario_id: userId };
        salvarTabelaLocal(tabela, rows);
        return rows[rowIndex];
    }

    if (method === "DELETE") {
        rows.splice(rowIndex, 1);
        salvarTabelaLocal(tabela, rows);
        return { deleted: true };
    }

    throw new Error("Método HTTP não permitido.");
}

async function adicionarItem(tabela, item) {
    const created = await apiRequest(tabela, { method: "POST", body: item });
    return created.id;
}

async function buscarItens(tabela) {
    return await apiRequest(tabela);
}

async function deletarItem(tabela, id) {
    const result = await apiRequest(tabela, { method: "DELETE", id });
    return !!result.deleted;
}

async function atualizarItem(tabela, item) {
    const { id, ...body } = item;
    await apiRequest(tabela, { method: "PUT", id, body });
    return true;
}
