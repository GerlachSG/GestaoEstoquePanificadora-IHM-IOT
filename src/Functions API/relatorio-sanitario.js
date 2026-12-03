const { CosmosClient } = require("@azure/cosmos");
const client = new CosmosClient({ connectionString: process.env.COSMOS_DB_CONNECTION_STRING });
const container = client.database("default").container("movimentacoes");

module.exports = async function (context, req) {
    try {
        if (req.method !== "GET") return context.res = { status: 405, body: "Apenas GET." };
        const anoMes = req.query.anoMes;
        if (!anoMes || !/^\d{4}-\d{2}$/.test(anoMes)) return context.res = { status: 400, body: "Informe anoMes (YYYY-MM)." };

        const { resources: movimentacoes } = await container.items.query(
            { query: "SELECT * FROM c WHERE c.anoMes = @anoMes AND c.tipoMov = 'descarte_vencimento'", parameters: [{ name: "@anoMes", value: anoMes }] }, 
            { partitionKey: anoMes }
        ).fetchAll();
        
        const itensOrdenados = movimentacoes.sort((a, b) => String(a.dataHora || "").localeCompare(String(b.dataHora || "")));

        const relatorio = itensOrdenados.map(m => ({
            idMovimentacao: m.id || null, loteId: m.loteId || m.idLote || null, item: m.item || m.produto || null,
            itemNome: m.itemNome || m.nomeItem || m.produtoNome || null, quantidadeKg: Number(m.quantidade) || 0,
            dataDescarte: m.dataHora || null, responsavel: m.operadorEmail || m.responsavel || m.criadoPor || null,
            motivo: m.motivo || null, tipoMov: m.tipoMov || null, anoMes: m.anoMes || null
        }));
        
        return context.res = { status: 200, body: relatorio };
    } catch (error) {
        context.res = { status: 500, body: "Erro: " + error.message };
    }
};