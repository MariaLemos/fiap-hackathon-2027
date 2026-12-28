/// <reference types="cypress" />
import React from 'react';
import { mount } from 'cypress/react';
import 'cypress-axe';
import { UIProvider, BrandText } from '@hackathon/ui';
import { useGuardianAccessForm, GuardianAccessView, FamilyOverviewView, PairingAuthorizationView, ChildPairingView, ChildSessionBlockedView } from '@hackathon/presentation';

const logo = <BrandText>CresceDia</BrandText>;
const noop = () => {};
function Fixture({ onSubmit }: { onSubmit: (email: string) => void }) {
  const fields = useGuardianAccessForm({
    execute: async input => { onSubmit(input.email); return { ok: false, error: 'unavailable' }; },
    onSuccess: () => { throw new Error('A fixture rejected submission cannot show success.'); },
  });
  return <GuardianAccessView logo={logo} mode="signup" {...fields} onSwitchMode={noop} />;
}
describe('B04 — componentes de acesso familiar com fixtures explícitas', () => {
  it('campo identificado, senha protegida, feedback e teclado em largura compacta', () => {
    cy.viewport(390, 844);
    const submit = cy.stub().as('submit');
    mount(<UIProvider><main><Fixture onSubmit={submit} /></main></UIProvider>);
    cy.contains('button, [role="button"]', 'Criar conta').click();
    cy.get('@submit').should('not.have.been.called');
    cy.get('input[aria-label="E-mail"]').should('have.attr', 'aria-invalid', 'true').should('be.focused');
    cy.contains('Informe um e-mail válido.').should('be.visible');
    cy.get('input[aria-label="E-mail"]').type('fixture@example.test').should('have.value', 'fixture@example.test');
    cy.get('input[aria-label="Senha"]').should('have.attr', 'type', 'password').type('fixture-password').should('have.value', 'fixture-password');
    cy.get('input[aria-label="E-mail"]').should('have.attr', 'aria-invalid', 'false');
    cy.get('input[aria-label="Senha"]').should('have.attr', 'aria-invalid', 'false');
    cy.injectAxe();
    cy.checkA11y('main');
    cy.contains('button[type="button"]', 'Criar conta').focus().should('be.focused');
    cy.press(Cypress.Keyboard.Keys.ENTER);
    cy.get('@submit').should('have.been.calledOnceWith', 'fixture@example.test');
    cy.contains('Não foi possível concluir agora.').should('be.visible');
    cy.contains('Confirme seu e-mail').should('not.exist');
    cy.screenshot('b04-fixture-cadastro');
    cy.get('input[aria-label="Senha"]').focus().should('be.focused');
    cy.press(Cypress.Keyboard.Keys.ENTER);
    cy.get('@submit').should('have.been.calledTwice');
    cy.contains('button[type="button"]', 'Criar conta').focus().should('be.focused');
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.get('@submit').should('have.been.calledThrice');
    cy.contains('button[type="button"]', 'Criar conta').click();
    cy.get('@submit').should('have.callCount', 4);
  });
  it('adulto escolhe filho certo, código e revogação não são simulados', () => {
    cy.viewport(1280, 900);
    const open = cy.stub().as('open');
    mount(<UIProvider><main><FamilyOverviewView logo={logo} familyName="Família exemplo" guardianName="Responsável exemplo"
      children={[{ id: 'a', displayName: 'Criança A' }, { id: 'b', displayName: 'Criança B' }]}
      childName={{ value: '', onChange: noop }} onSubmit={noop} onOpenPairing={open} onSignOut={noop} /></main></UIProvider>);
    cy.contains('button, [role="button"]', 'Acesso de Criança B').click();
    cy.get('@open').should('have.been.calledWith', 'b');
    cy.injectAxe();
    cy.checkA11y('main');
    cy.screenshot('b04-fixture-familia');
    const revoke = cy.stub().as('revoke');
    mount(<UIProvider><main><PairingAuthorizationView logo={logo} childName="Criança A"
      code={{ id: 'fake-code', code: 'EXEMPLO', expiresAtLabel: '20:00 (exemplo)' }}
      devices={[{ id: 'fake-device', label: 'Aparelho exemplo', createdAtLabel: '27/12/2026', revokedAtLabel: null }]}
      selectedAccessId="fake-device" onGenerate={noop} onRevokeCode={noop} onSelectDevice={noop}
      onConfirmRevocation={revoke} onCancelRevocation={noop} onBack={noop} /></main></UIProvider>);
    cy.contains('EXEMPLO').should('be.visible');
    cy.contains('Revogar acesso deste aparelho?').should('be.visible');
    cy.get('@revoke').should('not.have.been.called');
    cy.contains('button, [role="button"]', 'Confirmar revogação').click();
    cy.get('@revoke').should('have.been.calledWith', 'fake-device');
  });
  it('pareamento infantil e revogação não exibem ações administrativas', () => {
    cy.viewport(320, 640);
    mount(<UIProvider><main><ChildPairingView logo={logo} code={{ value: '', onChange: noop }} onSubmit={noop} errorCode="invalid_code" /></main></UIProvider>);
    cy.get('input[aria-label="Código de acesso"]').should('be.visible');
    cy.contains('Esse código não permite entrar.').should('be.visible');
    cy.get('input[aria-label="E-mail"], input[aria-label="Senha"]').should('not.exist');
    cy.contains('button, [role="button"]', 'Criar família').should('not.exist');
    cy.injectAxe();
    cy.checkA11y('main');
    cy.screenshot('b04-fixture-parear');
    mount(<UIProvider><main><ChildSessionBlockedView logo={logo} reason="revoked" onPairAgain={noop} /></main></UIProvider>);
    cy.contains('O acesso deste aparelho terminou').should('be.visible');
    cy.contains('Área dos responsáveis').should('not.exist');
    cy.contains('Meu dia').should('not.exist');
  });
});
