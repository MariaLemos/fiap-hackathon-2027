/// <reference types="cypress" />
import React, {useLayoutEffect} from 'react';
import {hydrateRoot, type Root} from 'react-dom/client';
import {renderToString} from 'react-dom/server';
import {useRoutineWide} from '@hackathon/ui';

describe('Responsive layout server rendering and hydration',()=>{
 let root:Root|undefined;
 let container:HTMLDivElement|undefined;
 afterEach(()=>{
  root?.unmount();
  container?.remove();
  root=undefined;
  container=undefined;
 });
 it('hydrates compact server markup without mismatch before updating to wide desktop',()=>{
  const commits:string[]=[],recoverableErrors:unknown[]=[];
  function LayoutProbe(){
   const layout=useRoutineWide()?'wide':'compact';
   useLayoutEffect(()=>{commits.push(layout);},[layout]);
   return <div data-testid="hydration-layout" data-layout={layout}>{layout}</div>;
  }
  cy.viewport(1280,900);
  cy.window().its('innerWidth').should('eq',1280);
  let serverNode:Element|null=null;
  cy.document().then(doc=>{
   // Use React's real server renderer (not mount or a mocked snapshot).
   container=doc.createElement('div');
   doc.body.appendChild(container);
   container.innerHTML=renderToString(<LayoutProbe/>);
   serverNode=container.querySelector('[data-testid="hydration-layout"]');
   expect(serverNode?.getAttribute('data-layout'),'SSR snapshot').to.equal('compact');
   expect(serverNode?.textContent).to.equal('compact');
   expect(commits,'SSR does not commit client effects').to.deep.equal([]);
   root=hydrateRoot(container,<LayoutProbe/>,{
    onRecoverableError(error){recoverableErrors.push(error);},
   });
  });
  cy.get('[data-testid="hydration-layout"]').should('have.attr','data-layout','wide').and('have.text','wide').then(nodes=>{
   expect(nodes[0],'hydrate retains server DOM node').to.equal(serverNode);
   expect(commits,'first hydrated commit was compact, then actual viewport').to.deep.equal(['compact','wide']);
   expect(recoverableErrors,'no hydration fallback or recoverable errors').to.deep.equal([]);
  });
 });
});
