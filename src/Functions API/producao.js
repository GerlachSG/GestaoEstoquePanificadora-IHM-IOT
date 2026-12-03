const { CosmosClient } = require("@azure/cosmos");
const client = new CosmosClient({ connectionString: process.env.COSMOS_DB_CONNECTION_STRING });
const database = client.database("default");
const containerTurnos = database.container("turnos");
const containerEventos = database.container("producao_eventos");

module.exports = async function (context, req) {
    try {
        const method = req.method;
        
        if (method === "GET") {
            const { turnoId, anoMes, operador, status } = req.query;
            
            if (status === "aberto" && operador) {
                const mesAtual = anoMes || new Date().toISOString().slice(0, 7);
                const querySpec = {
                    query: "SELECT * FROM c WHERE c.anoMes = @anoMes AND c.operadorEmail = @operador AND c.status = 'aberto'",
                    parameters: [{ name: "@anoMes", value: mesAtual }, { name: "@operador", value: operador }]
                };
                const { resources } = await containerTurnos.items.query(querySpec, { partitionKey: mesAtual }).fetchAll();
                return context.res = resources.length > 0 ? { status: 200, body: resources[0] } : { status: 404, body: { message: "Nenhum turno aberto." } };
            }
            
            if (turnoId && anoMes) {
                const { resource: turno } = await containerTurnos.item(turnoId, anoMes).read();
                if (!turno) return context.res = { status: 404, body: { message: "Turno não encontrado." } };
                
                const queryEventos = { query: "SELECT * FROM c WHERE c.turnoId = @turnoId ORDER BY c.dataHora ASC", parameters: [{ name: "@turnoId", value: turnoId }] };
                const { resources: eventos } = await containerEventos.items.query(queryEventos, { partitionKey: turnoId }).fetchAll();
                
                const fornadas = eventos.filter(e => e.tipo === "fornada");
                const consumos = eventos.filter(e => e.tipo === "consumo_ingrediente");
                const perdas = eventos.filter(e => e.tipo === "perda_quebra");
                
                return context.res = {
                    status: 200, body: {
                        ...turno,
                        totalFornadas: fornadas.length,
                        totalProduzidoKg: fornadas.reduce((a, c) => a + (c.unidade === 'kg' ? c.quantidade : 0), 0),
                        totalIngredientesKg: consumos.reduce((a, c) => a + (c.quantidade || 0), 0),
                        totalPerdasKg: perdas.reduce((a, c) => a + (c.unidade === 'kg' ? c.quantidade : 0), 0),
                        eventos
                    }
                };
            }
            return context.res = { status: 400, body: "Informe turnoId e anoMes, ou status e operador." };
        }
        
        if (method === "POST") {
            const body = req.body;
            if (!body || !body.acao) return context.res = { status: 400, body: "Ação obrigatória." };
            
            if (body.acao === "iniciar_turno") {
                const dataInicio = body.dataInicio || new Date().toISOString();
                const novoTurno = {
                    id: body.id, operadorEmail: body.operadorEmail, dataInicio, dataFim: null, status: "aberto",
                    anoMes: body.anoMes || new Date(dataInicio).toISOString().slice(0, 7),
                    resumo: { totalFornadas: 0, totalProduzidoKg: 0, totalIngredientesKg: 0, totalPerdasKg: 0 }
                };
                const { resource } = await containerTurnos.items.upsert(novoTurno);
                return context.res = { status: 201, body: resource };
            }
            
            if (["registrar_fornada", "registrar_consumo", "registrar_perda"].includes(body.acao)) {
                if (!body.turnoId) return context.res = { status: 400, body: "turnoId é obrigatório." };
                const tipos = { registrar_fornada: "fornada", registrar_consumo: "consumo_ingrediente", registrar_perda: "perda_quebra" };
                const evento = {
                    id: body.id || `EVT-${Date.now()}`, turnoId: body.turnoId, tipo: tipos[body.acao],
                    item: body.item, itemNome: body.itemNome, quantidade: body.quantidade, unidade: body.unidade || "kg",
                    loteId: body.loteId, motivo: body.motivo, observacao: body.observacao,
                    dataHora: body.dataHora || new Date().toISOString(), operadorEmail: body.operadorEmail
                };
                const { resource } = await containerEventos.items.upsert(evento);
                return context.res = { status: 201, body: resource };
            }
            
            if (body.acao === "fechar_turno") {
                if (!body.turnoId || !body.anoMes) return context.res = { status: 400, body: "turnoId e anoMes são obrigatórios." };
                const { resource: turnoAtual } = await containerTurnos.item(body.turnoId, body.anoMes).read();
                if (!turnoAtual) return context.res = { status: 404, body: "Turno não encontrado." };
                
                turnoAtual.status = "fechado";
                turnoAtual.dataFim = body.dataFim || new Date().toISOString();
                if (body.resumo) turnoAtual.resumo = body.resumo;
                
                const { resource } = await containerTurnos.items.upsert(turnoAtual);
                return context.res = { status: 200, body: resource };
            }
        }
        context.res = { status: 405, body: "Método não permitido." };
    } catch (error) {
        context.res = { status: 500, body: "Erro interno: " + error.message };
    }
};