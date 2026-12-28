describe('B03 — identidade e navegação real, sem atalho de autenticação', () => {
  it('mantém tipografia, logo, escala e teclado e exige acesso infantil', () => {
    cy.viewport(320, 640);
    cy.visit('/');
    cy.contains('Pequenos passos, grandes conquistas').should('be.visible').should(($heading) => {
      const style = getComputedStyle($heading[0]);
      expect(parseFloat(style.lineHeight)).to.be.within(32, 40);
      expect(style.fontFamily).to.include('Manrope');
      expect(style.fontWeight).to.equal('700');
      expect($heading[0].getBoundingClientRect().height).to.be.below(120);
    });
    cy.document().then(async doc => {
      await doc.fonts.ready;
      expect(doc.fonts.check('400 16px Manrope')).to.equal(true);
      expect(doc.fonts.check('700 28px Manrope')).to.equal(true);
    });
    cy.injectAxe(); cy.checkA11y('main');
    cy.get('a[aria-label="Área das crianças"]').focus().should('be.focused');
    cy.press(Cypress.Keyboard.Keys.ENTER);
    cy.location('pathname').should('eq', '/parear');
    cy.contains('Vamos começar?').should('be.visible');
    cy.get('body').then($body => expect($body[0].scrollWidth).to.be.at.most(320));
    cy.injectAxe(); cy.checkA11y('main');
    cy.screenshot('b03-entrada-crianca-320');
    cy.visit('/crianca/tarefas/desconhecido');
    cy.location('pathname').should('eq', '/parear');
    cy.contains('Meu dia').should('not.exist');
  });
  it('responsáveis entram por login e o acesso direto não revela família', () => {
    cy.viewport(1280, 900); cy.visit('/');
    cy.get('a[aria-label="Área dos responsáveis"]').click();
    cy.location('pathname').should('eq', '/entrar');
    cy.contains('Bem-vindo de volta').should('be.visible');
    cy.injectAxe(); cy.checkA11y('main');
    cy.visit('/adulto/configuracoes');
    cy.location('pathname').should('eq','/entrar');
    cy.contains('Perfis das crianças').should('not.exist');
  });
});
