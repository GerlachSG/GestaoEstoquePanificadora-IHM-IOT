const { CosmosClient } = require("@azure/cosmos");
const client = new CosmosClient({ connectionString: process.env.COSMOS_DB_CONNECTION_STRING });
const database = client.database("default");
const containerMovimentacoes = database.container("movimentacoes");
const containerTurnos = database.container("turnos");
const containerEventos = database.container("producao_eventos");

async function obterTotalQuebraKgDoTurno(turnoId) {
    const { resources } = await containerEventos.items.query(
        { query: "SELECT c.quantidade, c.unidade FROM c WHERE c.turnoId = @turnoId AND c.tipo = 'perda_quebra'", parameters: [{ name: "@turnoId", value: turnoId }] }, 
        { partitionKey: turnoId }
    ).fetchAll();
    return resources.reduce((acc, evento) => acc + (!evento.unidade || String(evento.unidade).toLowerCase() === "kg" ? (Number(evento.quantidade) || 0) : 0), 0);
}

module.exports = async function (context, req) {
    try {
        if (req.method !== "GET") return context.res = { status: 405, body: "Apenas GET." };
        const anoMes = req.query.anoMes;
        if (!anoMes || !/^\d{4}-\d{2}$/.test(anoMes)) return context.res = { status: 400, body: "Informe anoMes (YYYY-MM)." };

        const { resources: descartes } = await containerMovimentacoes.items.query(
            { query: "SELECT c.quantidade FROM c WHERE c.anoMes = @anoMes AND c.tipoMov = 'descarte_vencimento'", parameters: [{ name: "@anoMes", value: anoMes }] }, 
            { partitionKey: anoMes }
        ).fetchAll();
        const totalDescarteKg = descartes.reduce((acc, mov) => acc + (Number(mov.quantidade) || 0), 0);

        const { resources: turnosDoMes } = await containerTurnos.items.query(
            { query: "SELECT c.id FROM c WHERE c.anoMes = @anoMes", parameters: [{ name: "@anoMes", value: anoMes }] }, 
            { partitionKey: anoMes }
        ).fetchAll();
        
        let totalQuebraKg = 0;
        for (let i = 0; i < turnosDoMes.length; i += 5) {
            const bloco = turnosDoMes.slice(i, i + 5);
            const resultados = await Promise.all(bloco.map(turno => obterTotalQuebraKgDoTurno(turno.id)));
            totalQuebraKg += resultados.reduce((acc, v) => acc + v, 0);
        }
        
        return context.res = { status: 200, body: { anoMes, totalDescarteKg: Number(totalDescarteKg.toFixed(2)), totalQuebraKg: Number(totalQuebraKg.toFixed(2)) } };
    } catch (error) {
        context.res = { status: 500, body: "Erro: " + error.message };
    }
};