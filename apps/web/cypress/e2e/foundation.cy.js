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
});
