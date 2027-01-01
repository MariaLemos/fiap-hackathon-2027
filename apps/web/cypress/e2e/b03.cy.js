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
    cy.get('[data-testid="brand-backdrop-paper"]').should('have.length',1).should('have.attr','aria-hidden','true');
    cy.get('[data-testid="home-title"]').should('have.css','color','rgb(80, 64, 176)');
    cy.get('[data-testid="home-card-guardian"]').should(card=>{
      const a=card[0].getBoundingClientRect(),b=card[0].ownerDocument.querySelector('[data-testid="home-card-child"]').getBoundingClientRect();
      expect(a.bottom).to.be.lessThan(b.top);expect(a.width).to.be.at.most(320);expect(b.width).to.be.at.most(320);
    });
    cy.get('a.home-action').should('have.length',2).each(link=>{
      expect(link[0].getBoundingClientRect().height).to.be.at.least(48);
      const style=getComputedStyle(link[0]);
      expect(style.textDecorationLine).to.equal('none');
      expect(style.backgroundColor).to.equal('rgb(80, 64, 176)');
      expect(style.borderTopColor).to.equal('rgb(80, 64, 176)');
      expect(style.borderTopWidth).to.equal('2px');
      expect(style.borderTopLeftRadius).to.equal('14px');
      expect(style.paddingTop).to.equal('12px');expect(style.paddingLeft).to.equal('16px');
    });
    cy.get('[data-testid="home-art-guardian"]').should('exist');cy.get('[data-testid="home-art-child"]').should('exist');
    cy.get('body').then($body => expect($body[0].scrollWidth).to.be.at.most(320));
    cy.injectAxe(); cy.checkA11y('main');cy.screenshot('b03-home-320',{capture:'fullPage'});
    cy.get('a[aria-label="Sou criança"]').focus().should('be.focused');
    cy.press(Cypress.Keyboard.Keys.ENTER);
    cy.location('pathname').should('eq', '/parear');
    cy.contains('Vamos começar?').should('be.visible');cy.get('[data-testid="brand-backdrop-paper"]').should('have.length',1);
    cy.get('body').then($body => expect($body[0].scrollWidth).to.be.at.most(320));
    cy.injectAxe(); cy.checkA11y('main');
    cy.screenshot('b03-entrada-crianca-320');
    cy.visit('/crianca/tarefas/desconhecido');
    cy.location('pathname').should('eq', '/parear');
    cy.contains('Meu dia').should('not.exist');
  });
  it('responsáveis entram por login e o acesso direto não revela família', () => {
    cy.viewport(1280, 900); cy.visit('/');
    cy.document().then(doc=>doc.fonts.ready);
    cy.get('[data-testid="home-card-guardian"]').should(card=>{
      const a=card[0].getBoundingClientRect(),b=card[0].ownerDocument.querySelector('[data-testid="home-card-child"]').getBoundingClientRect();
      expect(Math.abs(a.top-b.top)).to.be.at.most(2);expect(Math.abs(a.height-b.height)).to.be.at.most(2);expect(b.left).to.be.greaterThan(a.right);
    });
    cy.get('a.home-action').should(links=>{
      const [a,b]=Array.from(links).map(link=>link.getBoundingClientRect());
      expect(Math.abs(a.top-b.top)).to.be.at.most(2);expect(a.height).to.be.at.least(48);
    });
    cy.injectAxe();cy.checkA11y('main');cy.screenshot('b03-home-1280');
    cy.get('a[aria-label="Sou responsável"]').click();
    cy.location('pathname').should('eq', '/entrar');
    cy.contains('Bem-vindo de volta').should('be.visible');cy.get('[data-testid="brand-backdrop-paper"]').should('have.length',1);
    cy.injectAxe(); cy.checkA11y('main');
    cy.visit('/adulto/configuracoes');
    cy.location('pathname').should('eq','/entrar');
    cy.contains('Perfis das crianças').should('not.exist');
  });
});
