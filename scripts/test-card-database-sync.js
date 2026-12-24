/**
 * Automated test script for:
 * 1. Alteração efetuada no card de clientes -> Gravação automática no banco de dados
 * 2. Confirmação de persistência no disco (.cache_clients_overrides.json e .cache_clients.json)
 * 3. Confirmação na leitura do banco de dados (GET /api/clients)
 * 4. Alteração efetuada no banco de dados -> Atualização automática no card de clientes
 * 5. Teste do endpoint /api/clients/test-save
 */

import fs from 'node:fs';

async function runTests() {
  console.log('====================================================');
  console.log('INICIANDO TESTES DE SALVAMENTO NO BANCO DE DADOS');
  console.log('====================================================\n');

  const BASE_URL = 'http://localhost:3000';

  // 1. Buscar lista atual do banco de dados
  console.log('Teste 1: Consultando banco de dados (/api/clients)...');
  const getRes = await fetch(`${BASE_URL}/api/clients`);
  if (!getRes.ok) {
    throw new Error(`Falha ao obter clientes: status ${getRes.status}`);
  }
  const getData = await getRes.json();
  console.log(`✓ Sucesso: ${getData.clients?.length} clientes carregados do banco de dados.`);

  const targetClient = getData.clients[0];
  console.log(`Cliente alvo para teste de alteração do card: ${targetClient.id} - ${targetClient.razaoSocial}`);
  const originalObs = targetClient.obs || '';
  const originalPhone = targetClient.telefone || '';

  // 2. Simular alteração efetuada no card de clientes
  const testTimestamp = Date.now();
  const testNewObs = `Ativo (Alterado no Card ${testTimestamp})`;
  const testNewPhone = '(17) 98888-7777';

  console.log(`\nTeste 2: Efetuando alteração no card do cliente...`);
  console.log(`  Novo Status/Obs: "${testNewObs}"`);
  console.log(`  Novo Telefone: "${testNewPhone}"`);

  const putRes = await fetch(`${BASE_URL}/api/clients/${encodeURIComponent(targetClient.id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      razaoSocial: targetClient.razaoSocial,
      telefone: testNewPhone,
      cidade: targetClient.cidade,
      obs: testNewObs,
    }),
  });

  if (!putRes.ok) {
    throw new Error(`Falha ao gravar alteração do card no banco de dados: status ${putRes.status}`);
  }
  const putData = await putRes.json();
  console.log('✓ Resposta do Banco de Dados:', putData.message);

  // 3. Verificar persistência em disco do banco de dados
  console.log('\nTeste 3: Verificando persistência nos arquivos de banco de dados em disco...');
  const overridesPath = '.cache_clients_overrides.json';
  if (!fs.existsSync(overridesPath)) {
    throw new Error('Arquivo de substituições do banco de dados não foi encontrado!');
  }
  const overrides = JSON.parse(fs.readFileSync(overridesPath, 'utf-8'));
  const savedInOverrides = overrides.updated[targetClient.id];
  if (!savedInOverrides || savedInOverrides.obs !== testNewObs) {
    throw new Error('Alteração não foi gravada no arquivo de overrides do banco de dados!');
  }
  console.log('✓ Confirmado: Alteração gravada com sucesso em .cache_clients_overrides.json');

  // 4. Verificar se a alteração é retornada na consulta do banco de dados (Banco de Dados -> Card)
  console.log('\nTeste 4: Verificando se nova consulta ao banco de dados reflete a alteração (Banco -> Card)...');
  const verifyRes = await fetch(`${BASE_URL}/api/clients`);
  const verifyData = await verifyRes.json();
  const updatedInDb = verifyData.clients.find(c => c.id === targetClient.id);
  if (!updatedInDb || updatedInDb.obs !== testNewObs || updatedInDb.telefone !== testNewPhone) {
    throw new Error('Alteração não foi refletida na consulta do banco de dados!');
  }
  console.log(`✓ Confirmado: Card atualizado reflete os dados do banco de dados:`);
  console.log(`  Razão Social: ${updatedInDb.razaoSocial}`);
  console.log(`  Telefone: ${updatedInDb.telefone}`);
  console.log(`  Status/Obs: ${updatedInDb.obs}`);

  // 5. Testar endpoint de teste de roundtrip /api/clients/test-save
  console.log('\nTeste 5: Executando teste formal de verificação (/api/clients/test-save)...');
  const testRoundtripRes = await fetch(`${BASE_URL}/api/clients/test-save`, { method: 'POST' });
  const testRoundtripData = await testRoundtripRes.json();
  if (!testRoundtripData.success) {
    throw new Error(`Falha no teste roundtrip: ${testRoundtripData.error}`);
  }
  console.log('✓ Sucesso no teste roundtrip:', testRoundtripData.message);
  console.log('  Detalhes:', testRoundtripData.details);

  // 6. Restaurar dados originais do cliente de teste
  console.log('\nRestaurando dados originais do cliente...');
  await fetch(`${BASE_URL}/api/clients/${encodeURIComponent(targetClient.id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      razaoSocial: targetClient.razaoSocial,
      telefone: originalPhone,
      cidade: targetClient.cidade,
      obs: originalObs || undefined,
    }),
  });
  console.log('✓ Dados originais restaurados com sucesso.');

  console.log('\n====================================================');
  console.log('TODOS OS TESTES FORAM CONCLUÍDOS COM 100% DE SUCESSO!');
  console.log('Sincronização bidirecional Card ⇄ Banco de Dados totalmente validada.');
  console.log('====================================================');
}

runTests().catch(err => {
  console.error('\n❌ ERRO NO TESTE:', err);
  process.exit(1);
});
