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

// Compute actual browser contrast, not only token equivalence.
function contrast(a:string,b:string){
  const luminance=(value:string)=>{
    const channels=value.match(/\d+(?:\.\d+)?/g);
    if(!channels||channels.length<3)throw Error('Cor computada inválida');
    const linear=channels.slice(0,3).map(v=>{const s=Number(v)/255;return s<=0.04045?s/12.92:Math.pow((s+0.055)/1.055,2.4);});
    return linear[0]*0.2126+linear[1]*0.7152+linear[2]*0.0722;
  };
  const x=luminance(a),y=luminance(b);
  return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);
}
function checkCardContrast(){
  cy.get('[data-testid="foundation-card"]').should(card=>{
    const element=card[0],win=element.ownerDocument.defaultView!;
    const background=win.getComputedStyle(element).backgroundColor;
    for(const id of ['foundation-title','foundation-description']){
      const text=element.querySelector('[data-testid="'+id+'"]');
      if(!text)throw Error('Texto ausente '+id);
      expect(contrast(background,win.getComputedStyle(text).color),id+' AA').to.be.at.least(4.5);
    }
  });
}

describe('Fundação — Tamagui real e providers', () => {
  it('mantém comportamento compartilhado após mudança de tema', () => {
    mount(<Harness />);
    cy.contains('Aguardando interação.').should('be.visible');
    checkCardContrast();
    cy.get('[data-testid="foundation-card"]').should('be.visible').then(($card) => {
      const color = getComputedStyle($card[0]).backgroundColor;
      cy.contains('button', 'Alternar tema').click();
      cy.get('[data-testid="foundation-card"]').should(($next) => {
        expect(getComputedStyle($next[0]).backgroundColor).not.to.equal(color);
      });
    });
    checkCardContrast();
    cy.contains('button, [role="button"]', 'Testar interação').click();
    cy.contains('Interação confirmada.').should('be.visible');
    cy.contains('Aguardando interação.').should('not.exist');
  });
});
