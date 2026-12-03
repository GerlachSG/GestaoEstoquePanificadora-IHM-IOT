const { CosmosClient } = require("@azure/cosmos");
const client = new CosmosClient({ connectionString: process.env.COSMOS_DB_CONNECTION_STRING });
const database = client.database("default");
const containerLotes = database.container("lotes");
const containerCatalogo = database.container("catalogo");

function calcularDiasRestantes(dataValidadeStr) {
    if (!dataValidadeStr) return null;
    let dataVal;
    if (String(dataValidadeStr).includes("/")) {
        const partes = dataValidadeStr.split('/');
        if (partes.length !== 3) return null;
        dataVal = new Date(parseInt(partes[2]), parseInt(partes[1]) - 1, parseInt(partes[0]));
    } else {
        dataVal = new Date(dataValidadeStr);
    }
    if (isNaN(dataVal.getTime())) return null;
    dataVal.setHours(0, 0, 0, 0);
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    return Math.ceil((dataVal.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24));
}

module.exports = async function (context, req) {
    try {
        const method = req.method;

        if (method === "GET") {
            const id = req.query.id;
            const item = req.query.item;
            const isAlertas = req.query.alertas === "true";

            if (id && item) {
                try {
                    const { resource } = await containerLotes.item(id, item).read();
                    if (resource) {
                        return context.res = { status: 200, body: { existe: true, data: resource, status: resource.status } };
                    }
                } catch (readErr) {
                    if (readErr.code !== 404) throw readErr;
                }
            }

            if (id) {
                const { resources } = await containerLotes.items.query(
                    { query: "SELECT * FROM c WHERE c.id = @id", parameters: [{ name: "@id", value: id }] },
                    { enableCrossPartitionQuery: true }
                ).fetchAll();
                const found = resources && resources[0];
                return context.res = found
                    ? { status: 200, body: { existe: true, data: found, status: found.status } }
                    : { status: 404, body: { existe: false } };
            }

            if (isAlertas) {
                const { resources: catalogo } = await containerCatalogo.items.query({ query: "SELECT * FROM c WHERE c.tipoItem = 'produto'" }, { partitionKey: "produto" }).fetchAll();
                const mapaProdutos = {};
                catalogo.forEach(p => { mapaProdutos[p.id] = p.displayName || p.id; });

                const { resources: lotesAtivos } = await containerLotes.items.query({ query: "SELECT * FROM c WHERE c.status = 'ativo'" }, { enableCrossPartitionQuery: true }).fetchAll();
                const alertasCalculados = [];

                for (const lote of lotesAtivos) {
                    const dias = calcularDiasRestantes(lote.validade);
                    if (dias === null) continue;
                    let status = 'normal', mensagem = '';
                    if (dias < 0) { status = 'vencido'; mensagem = dias === -1 ? 'VENCEU ONTEM' : `VENCIDO HÁ ${Math.abs(dias)} DIAS`; }
                    else if (dias === 0) { status = 'vencido'; mensagem = 'VENCE HOJE'; }
                    else if (dias <= 7) { status = 'urgente'; mensagem = `VENCE EM ${dias} DIA${dias > 1 ? 'S' : ''}`; }
                    else if (dias <= 30) { status = 'alerta'; mensagem = `VENCE EM ${dias} DIAS`; }

                    if (status !== 'normal') {
                        alertasCalculados.push({
                            id: lote.id,
                            idLote: lote.id,
                            produtoId: lote.item,
                            item: mapaProdutos[lote.item] || lote.item,
                            origem: lote.origem || 'externo',
                            validade: lote.validade,
                            pesoKg: lote.pesoKg,
                            diasRestantes: dias,
                            status,
                            mensagem
                        });
                    }
                }
                const prioridade = { vencido: 1, urgente: 2, alerta: 3 };
                alertasCalculados.sort((a, b) => prioridade[a.status] !== prioridade[b.status] ? prioridade[a.status] - prioridade[b.status] : a.diasRestantes - b.diasRestantes);
                return context.res = { status: 200, body: alertasCalculados };
            }

            const { resources } = await containerLotes.items.query({ query: "SELECT * FROM c WHERE c.status = 'ativo'" }).fetchAll();
            return context.res = { status: 200, body: resources };
        }

        if (method === "POST") {
            const lotes = req.body;
            if (Array.isArray(lotes)) {
                const resultados = [];
                for (const lote of lotes) {
                    if (!lote.item) return context.res = { status: 400, body: "Todo lote precisa do campo 'item'." };
                    await containerLotes.items.upsert(lote);
                    resultados.push(lote.id);
                }
                return context.res = { status: 201, body: { message: "Lotes registrados", lotes: resultados } };
            }
            if (!lotes.item) return context.res = { status: 400, body: "O lote precisa do campo 'item'." };
            const { resource } = await containerLotes.items.upsert(lotes);
            return context.res = { status: 201, body: resource };
        }

        if (method === "PUT") {
            const id = req.query.id || req.body?.id;
            const item = req.query.item || req.body?.item;
            if (!id || !item) return context.res = { status: 400, body: "ID e Item são obrigatórios para atualizar." };

            const { resource: loteAtual } = await containerLotes.item(id, item).read();
            if (!loteAtual) return context.res = { status: 404, body: "Lote não encontrado." };

            const novoStatus = req.body?.status;
            const novoPesoKg = req.body?.pesoKg;

            if (novoStatus === "excluido") {
                loteAtual.status = "excluido";
                loteAtual.dataExclusao = new Date().toISOString();
            } else if (novoPesoKg !== undefined) {
                loteAtual.pesoKg = novoPesoKg;
                loteAtual.dataAtualizacao = new Date().toISOString();
            } else {
                return context.res = { status: 400, body: "Informe 'status' ou 'pesoKg'." };
            }

            const { resource } = await containerLotes.items.upsert(loteAtual);
            return context.res = { status: 200, body: resource };
        }
        context.res = { status: 405, body: "Método não permitido." };
    } catch (error) {
        context.res = { status: 500, body: "Erro interno: " + error.message };
    }
};