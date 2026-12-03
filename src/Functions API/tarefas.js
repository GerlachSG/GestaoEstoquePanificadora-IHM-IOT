const { CosmosClient } = require("@azure/cosmos");
const crypto = require("crypto");
const client = new CosmosClient({ connectionString: process.env.COSMOS_DB_CONNECTION_STRING });
const container = client.database("default").container("tarefas");

module.exports = async function (context, req) {
    try {
        if (req.method === "GET") {
            const tipo = req.query.tipo;
            if (tipo) {
                const { resources } = await container.items.query({ query: "SELECT * FROM c WHERE c.tipo = @tipo", parameters: [{ name: "@tipo", value: tipo }] }, { partitionKey: tipo }).fetchAll();
                return context.res = { status: 200, body: resources };
            }
            const { resources } = await container.items.query(
                "SELECT * FROM c", 
                { enableCrossPartitionQuery: true },
            ).fetchAll();
            return context.res = { status: 200, body: resources };
        }
        
        if (req.method === "POST") {
            const tarefa = req.body;
            if (!tarefa.tipo) return context.res = { status: 400, body: "O campo 'tipo' é obrigatório." };
            tarefa.id = crypto.randomUUID();
            tarefa.criadoEm = new Date().toISOString();
            const { resource } = await container.items.create(tarefa);
            return context.res = { status: 201, body: resource };
        }
        
        if (req.method === "PUT") {
            const id = req.query.id || req.body?.id;
            const tipo = req.query.tipo || req.body?.tipo;
            if (!id || !tipo) return context.res = { status: 400, body: "ID e Tipo obrigatórios." };
            
            const { resource: tarefaAtual } = await container.item(id, tipo).read();
            if (!tarefaAtual) return context.res = { status: 404, body: "Tarefa não encontrada." };
            
            const tarefaAtualizada = { ...tarefaAtual, ...req.body, id: tarefaAtual.id, tipo: tarefaAtual.tipo };
            const { resource } = await container.items.upsert(tarefaAtualizada);
            return context.res = { status: 200, body: resource };
        }
        
        if (req.method === "DELETE") {
            const id = req.query.id || req.body?.id;
            const tipo = req.query.tipo || req.body?.tipo;
            if (!id || !tipo) return context.res = { status: 400, body: "ID e Tipo obrigatórios." };
            await container.item(id, tipo).delete();
            return context.res = { status: 200, body: { message: "Tarefa deletada." } };
        }
        context.res = { status: 405, body: "Método HTTP não permitido." };
    } catch (error) {
        context.res = { status: 500, body: "Erro interno: " + error.message };
    }
};