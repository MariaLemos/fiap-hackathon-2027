/// <reference types="cypress" />
import React from 'react';
import { mount } from 'cypress/react';
import { UIProvider, Feedback } from '@hackathon/ui';
describe('B03 — feedback universal', () => {
  it('exibe texto de carregamento/vazio e ação de recuperação', () => {
    mount(<UIProvider><Feedback state="loading" /></UIProvider>);
    cy.contains('Carregando…').should('be.visible');
    mount(<UIProvider><Feedback state="empty" /></UIProvider>);
    cy.contains('Nada por aqui ainda').should('be.visible');
    const retry = cy.stub().as('retry');
    mount(<UIProvider><Feedback state="error" retry={retry} /></UIProvider>);
    cy.contains('Não foi possível carregar').should('be.visible');
    cy.contains('button, [role="button"]', 'Tentar novamente').click();
    cy.get('@retry').should('have.been.calledOnce');
  });
});
