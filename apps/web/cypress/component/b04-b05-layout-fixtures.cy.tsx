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
describe('B04/B05 — evidências visuais sintéticas de layout',()=>{
 it('configurações em duas colunas no desktop, empilhadas no celular',()=>{
  cy.viewport(1280,900);mount(<Frame><SectionScreen section="settings"/></Frame>);cy.get('[data-testid="settings-actions"]').should('exist');
  cy.injectAxe();cy.checkA11y('main');cy.screenshot('b04-configuracoes-fixture-1280');
  cy.viewport(320,640);cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(320));cy.checkA11y('main');cy.screenshot('b04-configuracoes-fixture-320');
 });
 it('coordenação usa dados inteiramente fictícios, sem convites nem códigos',()=>{
  cy.viewport(1280,900);mount(<Frame><GuardianCoordinationScreen/></Frame>);
  cy.contains('Nenhum convite registrado.').should('be.visible');
  cy.get('[data-testid="invite-email"]').should('have.value','');
  cy.get('[data-testid="coordination-footer-actions"]').should('exist');
  cy.injectAxe();cy.checkA11y('main');cy.screenshot('b05-coordenacao-fixture-1280');
  cy.viewport(320,640);cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(320));cy.checkA11y('main');cy.screenshot('b05-coordenacao-fixture-320');
 });
});
