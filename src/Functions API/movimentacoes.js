const { CosmosClient } = require("@azure/cosmos");
const crypto = require("crypto");
const client = new CosmosClient({ connectionString: process.env.COSMOS_DB_CONNECTION_STRING });
const container = client.database("default").container("movimentacoes");

module.exports = async function (context, req) {
    try {
        if (req.method === "GET") {
            const anoMes = req.query.anoMes || new Date().toISOString().slice(0, 7);
            const querySpec = {
                query: "SELECT * FROM c WHERE c.anoMes = @anoMes ORDER BY c.dataHora DESC OFFSET 0 LIMIT 50",
                parameters: [{ name: "@anoMes", value: anoMes }]
            };
            const { resources } = await container.items.query(querySpec, { partitionKey: anoMes }).fetchAll();
            return context.res = { status: 200, body: resources };
        }
        
        if (req.method === "POST") {
            const mov = req.body;
            mov.id = mov.id || crypto.randomUUID(); 
            mov.dataHora = mov.dataHora || new Date().toISOString();
            mov.anoMes = mov.anoMes || new Date(mov.dataHora).toISOString().slice(0, 7);
            
            const { resource } = await container.items.create(mov);
            return context.res = { status: 201, body: resource };
        }
        context.res = { status: 405, body: "Método HTTP não permitido." };
    } catch (error) {
        context.res = { status: 500, body: "Erro interno: " + error.message };
    }
};