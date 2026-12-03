const { CosmosClient } = require("@azure/cosmos");
const client = new CosmosClient({ connectionString: process.env.COSMOS_DB_CONNECTION_STRING });
const container = client.database("default").container("catalogo");

module.exports = async function (context, req) {
    try {
        const method = req.method;
        
        if (method === "GET") {
            const { resources } = await container.items.query(
                { query: "SELECT * FROM c WHERE c.tipoItem = 'produto'" },
                { partitionKey: "produto" }
            ).fetchAll();
            return context.res = { status: 200, body: resources };
        }
        
        if (method === "POST") {
            const produto = req.body;
            if (!produto || !produto.id) return context.res = { status: 400, body: "O atributo 'id' é obrigatório." };
            produto.tipoItem = "produto";
            const { resource } = await container.items.upsert(produto);
            return context.res = { status: 201, body: resource };
        }
        
        if (method === "DELETE") {
            const id = req.query.id || req.body?.id;
            if (!id) return context.res = { status: 400, body: "ID obrigatório." };
            await container.item(id, "produto").delete();
            return context.res = { status: 200, body: { message: `Produto ${id} deletado.` } };
        }
        
        context.res = { status: 405, body: "Método HTTP não permitido." };
    } catch (error) {
        context.res = { status: 500, body: "Erro interno: " + error.message };
    }
};