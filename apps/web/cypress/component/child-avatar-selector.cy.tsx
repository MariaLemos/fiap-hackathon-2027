/// <reference types="cypress" />
import React from 'react';
import { mount } from 'cypress/react';
import 'cypress-axe';
import { UIProvider } from '@hackathon/ui';
import { ChildAvatarSelector } from '@hackathon/presentation';

function Fixture(){
 const [value,setValue]=React.useState<React.ComponentProps<typeof ChildAvatarSelector>['value']>('star');
 return <UIProvider><main><ChildAvatarSelector value={value} onChange={setValue}/></main></UIProvider>;
}
describe('Seletor de ícone do perfil',()=>{
 it('oito opções, uma escolha, teclado e alvos de toque em 320px',()=>{
  cy.viewport(320,640);
  mount(<Fixture/>);
  cy.get('[data-testid="child-avatar-selector"]').should(selector=>{
   const rect=selector[0].getBoundingClientRect(),main=selector[0].closest('main')!.getBoundingClientRect();
   expect(rect.left).to.be.at.least(main.left);
   expect(rect.right).to.be.at.most(main.right);
   expect(selector[0].scrollWidth).to.be.at.most(selector[0].clientWidth+1);
  });
  cy.get('[data-testid="child-avatar-selector"] button').should(buttons=>{
   expect(Array.from(buttons).map(button=>button.getAttribute('data-testid'))).to.deep.eq(['child-avatar-star','child-avatar-heart','child-avatar-book','child-avatar-sports','child-avatar-sleep','child-avatar-cat','child-avatar-butterfly','child-avatar-crown']);
  }).should('have.length',8).each(button=>{
   const rect=button[0].getBoundingClientRect();
   expect(button[0].textContent?.trim()).to.eq('');
   expect(rect.width).to.be.at.least(48);expect(rect.height).to.be.at.least(48);
   expect(rect.left).to.be.at.least(0);expect(rect.right).to.be.at.most(320);
  });
  cy.get('[data-testid="child-avatar-selector"] [aria-pressed="true"]').should('have.length',1).should('have.attr','aria-label','Estrela');
  cy.get('[data-testid$="-selected-mark"]').should('have.length',1).should('be.visible').should('have.attr','data-testid','child-avatar-star-selected-mark');
  cy.get('button[aria-label="Gato"]').focus().should('be.focused');
  cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('[data-testid="child-avatar-selector"] [aria-pressed="true"]').should('have.length',1).should('have.attr','aria-label','Gato');
  cy.get('[data-testid$="-selected-mark"]').should('have.length',1).should('be.visible').should('have.attr','data-testid','child-avatar-cat-selected-mark');
  cy.contains('Escolhido:').should('not.exist');
  cy.get('button[aria-label="Gato"]').should('be.focused');
  cy.get('button[aria-label="Coroa"]').focus();
  cy.press(Cypress.Keyboard.Keys.SPACE);
  cy.get('[data-testid="child-avatar-selector"] [aria-pressed="true"]').should('have.length',1).should('have.attr','aria-label','Coroa');
  cy.get('button[aria-label="Borboleta"]').click();
  cy.get('[data-testid="child-avatar-selector"] [aria-pressed="true"]').should('have.length',1).should('have.attr','aria-label','Borboleta');
  cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  cy.injectAxe();cy.checkA11y('main');
 });
});
