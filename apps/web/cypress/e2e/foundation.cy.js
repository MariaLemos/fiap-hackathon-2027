describe('Fundação — navegador na aplicação executável', () => {
  it('carrega, confirma a interação e verifica acessibilidade automatizada', () => {
    cy.visit('/foundation');
    cy.contains('Hackathon 2027').should('be.visible');
    cy.contains('Aguardando interação.').should('be.visible');
    cy.injectAxe();
    cy.checkA11y('main');
    cy.contains('button, [role="button"]', 'Testar interação').click();
    cy.contains('Interação confirmada.').should('be.visible');
    cy.contains('Aguardando interação.').should('not.exist');
  });
  it('verifica o RPC real no Supabase local e recupera de indisponibilidade', () => {
    cy.visit('/foundation');
    let outage = false;
    cy.intercept('POST', 'http://127.0.0.1:54321/rest/v1/rpc/backend_readiness', request => {
      request.alias = outage ? 'outage' : 'readiness';
      if (outage) request.destroy();
      else request.continue();
    });
    cy.contains('button, [role="button"]', 'Verificar conexão').click();
    cy.wait('@readiness').its('response.statusCode').should('eq', 200);
    cy.contains('Backend local ou de demonstração respondeu.').should('be.visible');
    // Deliberate network fault, never a stubbed successful backend.
    cy.then(() => { outage = true; });
    cy.contains('button, [role="button"]', 'Verificar conexão').click();
    cy.wait('@outage');
    cy.contains('Backend indisponível. Tente novamente.', { timeout: 12000 }).should('be.visible');
    cy.then(() => { outage = false; });
    cy.contains('button, [role="button"]', 'Verificar conexão').click();
    cy.wait('@readiness').its('response.statusCode').should('eq', 200);
    cy.contains('Backend local ou de demonstração respondeu.').should('be.visible');
    cy.injectAxe();
    cy.checkA11y('main');
  });
});
