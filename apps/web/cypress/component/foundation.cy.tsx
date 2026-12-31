/// <reference types="cypress" />
import React, { useState } from 'react';
import { mount } from 'cypress/react';
import { Theme } from 'tamagui';
import { UIProvider } from '@hackathon/ui';
import { FoundationScreen } from '@hackathon/presentation';

function Harness() {
  const [dark, setDark] = useState(false);
  return <UIProvider>
    <button onClick={() => setDark((value) => !value)}>Alternar tema</button>
    <Theme name={dark ? 'dark' : 'light'}><main><FoundationScreen /></main></Theme>
  </UIProvider>;
}

describe('Fundação — Tamagui real e providers', () => {
  it('mantém comportamento compartilhado após mudança de tema', () => {
    mount(<Harness />);
    cy.contains('Aguardando interação.').should('be.visible');
    cy.get('[data-testid="foundation-card"]').should('be.visible').then(($card) => {
      const color = getComputedStyle($card[0]).backgroundColor;
      cy.contains('button', 'Alternar tema').click();
      cy.get('[data-testid="foundation-card"]').should(($next) => {
        expect(getComputedStyle($next[0]).backgroundColor).not.to.equal(color);
      });
    });
    cy.contains('button, [role="button"]', 'Testar interação').click();
    cy.contains('Interação confirmada.').should('be.visible');
    cy.contains('Aguardando interação.').should('not.exist');
  });
});
