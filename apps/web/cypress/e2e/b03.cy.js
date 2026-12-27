describe('B03 — navegação real e identidade', () => {
  it('permite navegar por teclado, abrir detalhe, substituir rota e rejeitar ID inválido', () => {
    cy.viewport(320, 640);
    cy.visit('/');
    cy.contains('Pequenos passos, grandes conquistas').should('be.visible').should(($heading) => {
      const style = getComputedStyle($heading[0]);
      expect(parseFloat(style.lineHeight)).to.be.within(32, 40);
      expect(style.fontFamily).to.include('Manrope');
      expect(style.fontWeight).to.equal('700');
      expect($heading[0].getBoundingClientRect().height).to.be.below(120);
    });
    cy.document().then(async (doc) => {
      await doc.fonts.ready;
      expect(doc.fonts.check('400 16px Manrope')).to.equal(true);
      expect(doc.fonts.check('700 28px Manrope')).to.equal(true);
    });
    cy.injectAxe();
    cy.checkA11y('main');
    cy.get('a[aria-label="Área das crianças"]').focus().should('be.focused');
    cy.press(Cypress.Keyboard.Keys.ENTER);
    cy.location('pathname').should('eq', '/crianca');
    cy.contains('Meu dia').should('be.visible');
    cy.get('body').then(($body) => expect($body[0].scrollWidth).to.be.at.most(320));
    cy.injectAxe();
    cy.checkA11y('main');
    cy.screenshot('b03-crianca-320');
    cy.contains('button, [role="button"]', 'Ver atividade de exemplo').click();
    cy.location('pathname').should('eq', '/crianca/tarefas/demo-1');
    cy.contains('Preparar o material escolar').should('be.visible');
    cy.contains('button, [role="button"]', 'Voltar para Meu dia').click();
    cy.location('pathname').should('eq','/crianca');
    cy.visit('/crianca/tarefas/desconhecido');
    cy.contains('Não foi possível carregar').should('be.visible');
  });
  it('exibe contexto dos responsáveis e estado vazio sem dados inventados', () => {
    cy.viewport(1280, 900);
    cy.visit('/');
    cy.get('a[aria-label="Área dos responsáveis"]').click();
    cy.location('pathname').should('eq','/adulto');
    cy.contains('Visão da família').should('be.visible');
    cy.contains('Nada por aqui ainda').should('be.visible');
    cy.injectAxe();
    cy.checkA11y('main');
    cy.screenshot('b03-adulto-1280');
    cy.get('a[aria-label="Configurações"]').click();
    cy.location('pathname').should('eq','/adulto/configuracoes');
  });
});
