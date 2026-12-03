const { CosmosClient } = require("@azure/cosmos");
const client = new CosmosClient({ connectionString: process.env.COSMOS_DB_CONNECTION_STRING });
const database = client.database("default");

module.exports = async function (context, req) {
    try {
        if (req.method !== "GET") return context.res = { status: 405, body: "Apenas GET permitido." };
        
        const { resources: catalogo } = await database.container("catalogo").items.query(
            { query: "SELECT * FROM c WHERE c.tipoItem = 'produto'" }, 
            { partitionKey: "produto" }
        ).fetchAll();
        
        const { resources: lotesAtivos } = await database.container("lotes").items.query(
            { query: "SELECT * FROM c WHERE c.status = 'ativo'" },
            { enableCrossPartitionQuery: true }
        ).fetchAll();

        const inventarioProcessado = catalogo.map(produto => {
            const lotesDesteProduto = lotesAtivos.filter(l => l.item === produto.id);
            const pesoTotal = lotesDesteProduto.reduce((acc, lote) => acc + (lote.pesoKg || 0), 0);
            
            let statusCalculado = 'normal';
            if (pesoTotal < produto.min) statusCalculado = 'vencido';
            else if (pesoTotal <= (produto.min * 1.15)) statusCalculado = 'urgente';
            else if (pesoTotal <= (produto.min * 1.30)) statusCalculado = 'alerta';

            return {
                id: produto.id, nome: produto.displayName, quantidadeAtualKg: pesoTotal,
                capacidadeMinKg: produto.min, capacidadeMaxKg: produto.max, status: statusCalculado, 
                lotesAtivos: lotesDesteProduto.length, progresso: produto.max > 0 ? (pesoTotal / produto.max) * 100 : 0
            };
        });
        
        const pesosStatus = { vencido: 1, urgente: 2, alerta: 3, normal: 4 };
        inventarioProcessado.sort((a, b) => pesosStatus[a.status] - pesosStatus[b.status]);
        return context.res = { status: 200, body: inventarioProcessado };
    } catch (error) {
        context.res = { status: 500, body: "Erro interno: " + error.message };
    }
};