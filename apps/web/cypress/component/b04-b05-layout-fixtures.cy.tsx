/// <reference types="cypress" />
import React from 'react';
import {mount} from 'cypress/react';
import 'cypress-axe';
import {BrandText,UIProvider} from '@hackathon/ui';
import {FamilyAccessProvider,GuardianCoordinationScreen,NavigationProvider,SectionScreen,useFamilyAccess} from '@hackathon/presentation';
import {RouteLink} from '../../app/route-link';
const id=(n:number)=>'00000000-0000-4000-8000-00000000000'+n;
const family={id:id(1),name:'Família exemplo',timezone:'America/Sao_Paulo',children:[]};
const unavailable=async()=>({ok:false,error:'unavailable'} as const);
type FixturePort=NonNullable<React.ComponentProps<typeof FamilyAccessProvider>['port']>&NonNullable<ReturnType<typeof useFamilyAccess>['guardianInvites']>;
const port:FixturePort={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:{kind:'guardian',profile:{id:id(2),displayName:'Responsável exemplo'},families:[family]}}),
 signUpGuardian:unavailable,loginGuardian:unavailable,signOut:unavailable,createFamily:unavailable,createChild:unavailable,generatePairingCode:unavailable,pairChildDevice:unavailable,listChildDevices:unavailable,revokeProfileAccess:unavailable,revokePairingCode:unavailable,
 listGuardianInvites:async()=>({ok:true,data:{members:[{id:id(3),profileId:id(2),displayName:'Responsável exemplo',isSelf:true}],invitations:[]}}),issueGuardianInvite:unavailable,resendGuardianInvite:unavailable,revokeGuardianInvite:unavailable,revokeGuardianMembership:unavailable,acceptGuardianInvite:unavailable};
const nav:React.ComponentProps<typeof NavigationProvider>['navigation']={logo:<BrandText>CresceDia</BrandText>,push:()=>{},replace:()=>{},back:()=>{},Link:RouteLink};
function Frame({children}:React.PropsWithChildren){return <UIProvider><style>{'.route-link{display:inline-flex;align-items:center;max-width:100%;text-decoration:underline;font-weight:700}.route-link.section-action{display:flex;width:100%;justify-content:center;text-align:center;text-decoration:none}'}</style><main><NavigationProvider navigation={nav}><FamilyAccessProvider port={port} deviceLabel="Fixture">{children}</FamilyAccessProvider></NavigationProvider></main></UIProvider>;}
function assertColumns(selector:string,firstSelector:string,secondSelector:string,width:number){
 cy.get(selector).should(group=>{
  const doc=group[0].ownerDocument;
  const first=doc.querySelector(firstSelector),second=doc.querySelector(secondSelector);
  if(!first||!second)throw Error('Expected both column controls');
  const a=first.getBoundingClientRect(),b=second.getBoundingClientRect();
  expect(a.left).to.be.at.least(0);expect(b.left).to.be.at.least(0);
  expect(a.right).to.be.at.most(width);expect(b.right).to.be.at.most(width);
  expect(a.height).to.be.at.least(48);expect(b.height).to.be.at.least(48);
  if(width>=768){expect(Math.abs(a.top-b.top)).to.be.at.most(2);expect(a.right).to.be.lessThan(b.left);expect(Math.abs(a.width-b.width)).to.be.at.most(2);}
  else{expect(b.top).to.be.greaterThan(a.bottom);expect(Math.abs(a.width-b.width)).to.be.at.most(2);expect(Math.abs(a.left-b.left)).to.be.at.most(2);}
 });
}
const settingsColumns=(width:number)=>assertColumns('[data-testid="settings-actions"]','a[aria-label="Gerenciar responsáveis"]','a[aria-label="Aceitar convite"]',width);
function coordinationColumns(width:number){
 assertColumns('[data-testid="coordination-footer-actions"]','[data-testid="coordination-refresh"]','[data-testid="coordination-back"]',width);
 assertColumns('[data-testid="coordination-lists"]','[data-testid="coordination-lists"] > :first-child','[data-testid="coordination-lists"] > :last-child',width);
 cy.get('[data-testid="coordination-lists"]').should(group=>{
  const columns=Array.from(group[0].children);
  expect(columns).to.have.length(2);
  for(const column of columns){
   const card=column.firstElementChild;
   if(!card)throw Error('Expected coordination card');
   expect(card.getBoundingClientRect().bottom).to.be.at.most(column.getBoundingClientRect().bottom+1);
  }
 });
}
describe('B04/B05 — evidências visuais sintéticas de layout',()=>{
 it('configurações em duas colunas no desktop, empilhadas no celular',()=>{
  cy.viewport(1280,900);mount(<Frame><SectionScreen section="settings"/></Frame>);cy.get('[data-testid="settings-actions"]').should('exist');settingsColumns(1280);
  cy.injectAxe();cy.checkA11y('main');cy.screenshot('b04-configuracoes-fixture-1280');
  cy.viewport(360,640);settingsColumns(360);cy.viewport(320,640);settingsColumns(320);cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(320));cy.checkA11y('main');cy.screenshot('b04-configuracoes-fixture-320');
 });
 it('coordenação usa dados inteiramente fictícios, sem convites nem códigos',()=>{
  cy.viewport(1280,900);mount(<Frame><GuardianCoordinationScreen/></Frame>);
  cy.contains('Nenhum convite registrado.').should('be.visible');
  cy.get('[data-testid="invite-email"]').should('have.value','');
  cy.get('[data-testid="coordination-footer-actions"]').should('exist');coordinationColumns(1280);
  cy.injectAxe();cy.checkA11y('main');cy.screenshot('b05-coordenacao-fixture-1280');
  cy.viewport(360,640);coordinationColumns(360);cy.viewport(320,640);coordinationColumns(320);cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(320));cy.checkA11y('main');cy.screenshot('b05-coordenacao-fixture-320');
 });
});
