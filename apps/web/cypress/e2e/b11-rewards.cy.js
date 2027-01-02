// Real local Supabase + browser journey. No mock responses; fixture only sets
// up B04 auth and the actual B10 task, which earns points through public RPCs.
describe('B11 — recompensas, carteira e histórico real',()=>{
 const email='b04-ui-b11-web-'+Date.now()+'@example.com',password='FixtureOnly-2027!';
 const childA='Criança B11 A',childB='Criança B11 B';
 const original='Escolher o filme',edited='Escolher outro filme';
 const tid=id=>cy.get('[data-testid="'+id+'"]',{timeout:20000});
 const input=label=>cy.get('input[aria-label="'+label+'"]');
 const button=label=>cy.get('button[aria-label="'+label+'"]');
 const balance=value=>tid('points-wallet-balance').should('have.text',value+' pontos');
 // On compact screens the flex columns must size by content height, never
 // overlay the wallet. On desktop both remain side by side.
 const rewardColumns=width=>{
  tid('reward-catalog-heading').should('exist');
  tid('points-wallet').should(wallet=>{
   const element=wallet[0],doc=element.ownerDocument;
   const heading=doc.querySelector('[data-testid="reward-catalog-heading"]');
   const toggle=doc.querySelector('[data-testid="points-history-toggle"]');
   expect(heading,'catalog heading').to.exist;expect(toggle,'history toggle').to.exist;
   const w=element.getBoundingClientRect(),h=heading.getBoundingClientRect(),t=toggle.getBoundingClientRect();
   expect(w.height,'wallet content height').to.be.greaterThan(48);
   expect(t.height,'history target height').to.be.at.least(48);
   expect(t.top,'history within wallet').to.be.at.least(w.top-1);
   expect(t.bottom,'history within wallet').to.be.at.most(w.bottom+1);
   if(width<768)expect(w.bottom,'wallet above rewards').to.be.at.most(h.top);
   else expect(w.right,'wallet beside rewards').to.be.at.most(h.left);
  });
 };
 const screenshot=(name,width)=>{
  cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(width));
  cy.injectAxe();cy.checkA11y('main');cy.screenshot(name);
 };
 function signIn(){
  cy.viewport(1280,900);cy.visit('/entrar');input('E-mail').type(email,{log:false});input('Senha').type(password,{log:false});cy.contains('button','Entrar').click();
  cy.location('pathname',{timeout:20000}).should('eq','/adulto/familia');
 }
 function adultOut(){
  cy.visit('/adulto/familia');tid('family-signout').click();cy.location('pathname',{timeout:20000}).should('eq','/entrar');
 }
 function pair(name,width){
  cy.task('b04Fixture',{action:'issue',email,password,childName:name},{log:false,timeout:60000}).then(({code})=>{
   cy.viewport(width,640);cy.visit('/parear');input('Código de acesso').type(code,{log:false});cy.contains('button','Entrar no meu perfil').click();
  });
  cy.location('pathname',{timeout:20000}).should('eq','/crianca');
 }
 function childOut(){
  cy.visit('/crianca');button('Sair do meu perfil').click();cy.location('pathname',{timeout:20000}).should('eq','/parear');
 }
 it('cria, resgata, edita, entrega e arquiva sem alterar o histórico nem acessar saldo de irmão',()=>{
  let rewardId,redemptionId,childId,operationKey;
  cy.task('b04Fixture',{action:'prepare',email,password,familyName:'Família B11',guardianName:'Responsável B11',children:[childA,childB]},{log:false,timeout:60000});
  cy.task('b10CompletionFixture',{email,password,childA,childB},{log:false,timeout:60000}).then(({selfId})=>{
   signIn();
   tid('family-rewards').click();cy.location('pathname').should('eq','/adulto/recompensas');
   cy.intercept('POST','**/rest/v1/rpc/save_reward').as('saveReward');
   tid('new-reward').should('not.be.disabled').click();
   tid('reward-editor').within(()=>{
    tid('reward-title').type(original);tid('reward-description').type('Sessão em família');
    tid('reward-cost').type('2');
    tid('reward-editor-save').click();
   });
   cy.wait('@saveReward').then(({request,response})=>{
    expect(response.body.ok).to.eq(true);
    rewardId=response.body.data.id;
    expect(request.body.p_reward_id).to.eq(rewardId);
    expect(response.body.data).to.include({title:original,cost:'2',version:'1'});
   });
   cy.then(()=>tid('reward-card-'+rewardId).should('contain.text',original).and('contain.text','2 pontos'));
   screenshot('b11-catalogo-1280',1280);
   adultOut();
   pair(childA,320);
   cy.visit('/crianca/tarefas/'+selfId);tid('guided-main-title').should('have.text','Leitura autônoma');
   tid('guided-start').click();tid('guided-step-done').click();
   cy.intercept('POST','**/rest/v1/rpc/submit_my_task_attempt').as('earnPoints');
   tid('guided-submit').click();
   cy.wait('@earnPoints').its('response.body.data.status').should('eq','completed');
   cy.visit('/crianca/recompensas');balance(3);rewardColumns(320);
   cy.intercept('POST','**/rest/v1/rpc/redeem_reward').as('redeemReward');
   cy.then(()=>tid('redeem-reward-'+rewardId).should('not.be.disabled').click());
   tid('reward-redeem-confirmation').should('contain.text',original).and('contain.text','2 pontos').and('contain.text',childA);
   tid('reward-redeem-confirmation').contains('button','Cancelar').click();
   balance(3);tid('reward-redeem-confirmation').should('not.exist');
   cy.then(()=>tid('redeem-reward-'+rewardId).click());
   rewardColumns(320);screenshot('b11-confirmar-resgate-320',320);
   tid('confirm-reward-redemption').click();
   cy.wait('@redeemReward').then(({request,response})=>{
    expect(response.body.ok).to.eq(true);
    childId=request.body.p_child_id;operationKey=request.body.p_operation_key;
    expect(operationKey).to.match(/^[0-9a-f-]{36}$/i);
    expect(response.body.data.balance).to.eq('1');
    const redemption=response.body.data.redemption;
    redemptionId=redemption.id;
    expect(redemption).to.include({rewardId,childId,actorId:childId,title:original,cost:'2',status:'redeemed'});
   });
   balance(1);rewardColumns(320);
   cy.then(()=>{
    tid('redeem-reward-'+rewardId).should('be.disabled');
    tid('redemption-card-'+redemptionId).should('contain.text','Aguardando entrega').and('contain.text','2 pontos usados').and('contain.text','Resgatado por você');
   });
   cy.intercept('POST','**/rest/v1/rpc/get_points_movements').as('movements');
   tid('points-history-toggle').click();
   cy.wait('@movements').its('response.body').should(result=>{
    expect(result.ok).to.eq(true);
    expect(result.data.entries.map(e=>[e.kind,e.amount])).to.deep.equal([['debit','-2'],['credit','3']]);
    expect(result.data.entries[0]).to.include({redemptionId,actorId:childId,title:original});
    expect(result.data.entries[1].occurrenceId).to.eq(selfId);
   });
   tid('points-history-list').should('contain.text','-2 pontos').and('contain.text','+3 pontos').and('contain.text','Resgatado por você');
   tid('points-history-list').scrollIntoView();screenshot('b11-historico-320',320);
   cy.reload();balance(1);
   cy.then(()=>tid('redemption-card-'+redemptionId).should('exist'));
   childOut();
   signIn();tid('family-rewards').click();
   cy.then(()=>tid('edit-reward-'+rewardId).should('not.be.disabled').click());
   tid('reward-editor').within(()=>{
    tid('reward-title').clear().type(edited);tid('reward-cost').clear().type('1');tid('reward-editor-save').click();
   });
   cy.wait('@saveReward').then(({request,response})=>{
    expect(request.body).to.include({p_reward_id:rewardId,p_expected_version:'1'});
    expect(response.body.ok).to.eq(true);expect(response.body.data).to.include({id:rewardId,title:edited,cost:'1',version:'2'});
   });
   cy.then(()=>tid('reward-card-'+rewardId).should('contain.text',edited));
   button('Resgates').click();button(childA).click();balance(1);rewardColumns(1280);
   cy.then(()=>tid('redemption-card-'+redemptionId).should('contain.text',original).and('contain.text','2 pontos usados').and('not.contain.text',edited));
   cy.intercept('POST','**/rest/v1/rpc/fulfill_reward').as('fulfillReward');
   cy.then(()=>tid('fulfill-reward-'+redemptionId).should('not.be.disabled').click());
   tid('confirm-reward-fulfillment').should('contain.text','Os pontos não serão alterados').contains('button','Confirmar entrega').click();
   cy.wait('@fulfillReward').its('response.body').should(result=>{
    expect(result.ok).to.eq(true);expect(result.data).to.include({id:redemptionId,status:'fulfilled',title:original,cost:'2'});
    expect(result.data.fulfilledById).not.to.eq(childId);
   });
   balance(1);
   cy.then(()=>tid('redemption-card-'+redemptionId).should('contain.text','Entregue').and('contain.text','Entregue por você'));
   button(childB).click();balance(0);
   cy.then(()=>{
    tid('redeem-reward-'+rewardId).should('be.disabled');
    cy.get('[data-testid="redemption-card-'+redemptionId+'"]').should('not.exist');
   });
   cy.intercept('POST','**/rest/v1/rpc/get_points_movements').as('guardianSiblingMovements');
   tid('points-history-toggle').click();
   cy.wait('@guardianSiblingMovements').its('response.body.data.entries').should('deep.equal',[]);
   button('Catálogo').click();
   cy.intercept('POST','**/rest/v1/rpc/archive_reward').as('archiveReward');
   cy.then(()=>tid('archive-reward-'+rewardId).should('not.be.disabled').click());
   tid('confirm-archive-reward').should('contain.text','O histórico será mantido').contains('button','Arquivar').click();
   cy.wait('@archiveReward').its('response.body.ok').should('eq',true);
   cy.then(()=>cy.get('[data-testid="reward-card-'+rewardId+'"]').should('not.exist'));
   adultOut();
   pair(childB,360);
   cy.intercept('POST','**/rest/v1/rpc/get_points_movements').as('siblingMovements');
   cy.visit('/crianca/recompensas');balance(0);rewardColumns(360);tid('points-history-toggle').click();
   cy.wait('@siblingMovements').then(({request,response})=>{
    expect(response.body.ok).to.eq(true);expect(response.body.data.entries).to.deep.equal([]);
    // Reuse the real, current synthetic child's request only against the exact
    // loopback RPC, changing child ID. No credential is logged or persisted.
    const target=new URL(request.url);
    expect(target.origin).to.be.oneOf(['http://localhost:54321','http://127.0.0.1:54321']);
    expect(target.pathname).to.eq('/rest/v1/rpc/get_points_movements');
    const headers=Object.fromEntries(Object.entries(request.headers).filter(([k])=>['authorization','apikey','content-type'].includes(k.toLowerCase())));
    cy.window({log:false}).then(win=>win.fetch(request.url,{method:'POST',headers,body:JSON.stringify({...request.body,p_child_id:childId})})
     .then(async denied=>({status:denied.status,result:await denied.json()}))).then(({status,result})=>{
     expect(status).to.eq(200);expect(result).to.deep.equal({ok:false,error:'forbidden'});
    });
   });
   cy.then(()=>cy.get('[data-testid="redemption-card-'+redemptionId+'"]').should('not.exist'));
   screenshot('b11-irmaos-isolados-360',360);
   childOut();pair(childA,360);cy.visit('/crianca/recompensas');balance(1);
   cy.then(()=>{
    cy.get('[data-testid="reward-card-'+rewardId+'"]').should('not.exist');
    tid('redemption-card-'+redemptionId).should('contain.text',original).and('contain.text','2 pontos usados').and('contain.text','Entregue').and('contain.text','Entregue por Responsável B11');
   });
   tid('points-history-toggle').click();
   tid('points-history-list').should('contain.text','-2 pontos').and('contain.text','+3 pontos');
   screenshot('b11-entregue-arquivada-360',360);
  });
 });
});
