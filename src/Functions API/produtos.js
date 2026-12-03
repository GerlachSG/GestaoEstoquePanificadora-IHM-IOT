const { CosmosClient } = require("@azure/cosmos");
const crypto = require("crypto");
const client = new CosmosClient({ connectionString: process.env.COSMOS_DB_CONNECTION_STRING });
const container = client.database("default").container("produtos");

module.exports = async function (context, req) {
    try {
        if (req.method === "GET") {
            const categoria = req.query.categoria;
            if (categoria) {
                // Busca barata usando a PK
                const { resources } = await container.items.query(
                    { query: "SELECT * FROM c WHERE c.categoria = @cat", parameters: [{ name: "@cat", value: categoria }] },
                    { partitionKey: categoria }
                ).fetchAll();
                return context.res = { status: 200, body: resources };
            }
            // Busca varrendo tudo para popular a tela do mobile
            const { resources } = await container.items.query("SELECT * FROM c", { enableCrossPartitionQuery: true }).fetchAll();
            return context.res = { status: 200, body: resources };
        }

        if (req.method === "POST") {
            const produto = req.body;
            if (!produto.categoria) return context.res = { status: 400, body: "A 'categoria' é obrigatória." };
            produto.id = produto.id || crypto.randomUUID();
            
            const { resource } = await container.items.upsert(produto);
            return context.res = { status: 201, body: resource };
        }

        if (req.method === "DELETE") {
            const id = req.query.id || req.body?.id;
            const categoria = req.query.categoria || req.body?.categoria;
            if (!id || !categoria) return context.res = { status: 400, body: "ID e categoria obrigatórios para deletar." };
            
            await container.item(id, categoria).delete();
            return context.res = { status: 200, body: { message: "Produto deletado." } };
        }

        context.res = { status: 405, body: "Método não permitido." };
    } catch (error) {
        context.res = { status: 500, body: "Erro interno: " + error.message };
    }
};