describe('Web — revalidação de acesso ao retornar à mesma aba', () => {
  const password = 'FixtureOnly-2027!';
  const input = label => cy.get('input[aria-label="' + label + '"]');
  const button = label => cy.contains('button, [role="button"]', label);
  const contextRpc = '**/rest/v1/rpc/access_context';
  const fixture = (email, action, extra = {}) => cy.task('b04Fixture',{action,email,...extra},{log:false,timeout:60000});
  const prepare = (suffix) => {
    const email = 'b04-ui-visibility-'+suffix+'-'+Date.now()+'@example.com';
    return fixture(email,'prepare',{password,familyName:'Família visibilidade '+suffix,guardianName:'Responsável visibilidade',children:['Criança visibilidade']}).then(()=>email);
  };
  function login(email) {
    cy.visit('/entrar');
    input('E-mail').type(email);
    input('Senha').type(password,{log:false});
    button('Entrar').click();
    cy.location('pathname',{timeout:20000}).should('eq','/adulto/familia');
    cy.contains('Perfis das crianças',{timeout:20000}).should('be.visible');
  }
  // Synthetic browser event, real app provider and actual Supabase requests.
  function visibility(win, state) {
    Object.defineProperty(win.document,'visibilityState',{configurable:true,get:()=>state});
    Object.defineProperty(win.document,'hidden',{configurable:true,get:()=>state==='hidden'});
    win.document.dispatchEvent(new win.Event('visibilitychange',{bubbles:true}));
  }
  const setVisibility = state => cy.window().then(win=>{visibility(win,state);});
  function holdContext(ms=1600) {
    cy.intercept('POST',contextRpc,req=>{req.continue(res=>res.setDelay(ms));}).as('foregroundContext');
  }

  it('retorno curto mantém DOM e rascunho; retorno stale protege sem desmontar e revalida; pagehide retira acesso', () => {
    prepare('stable').then(login);
    const draft='Rascunho preservado';
    let node;
    button('Adicionar criança').click();
    input('Nome da criança').type(draft).then(elements=>{node=elements[0];});
    holdContext();
    setVisibility('hidden');
    input('Nome da criança').then(elements=>{expect(elements[0]).to.eq(node);});
    setVisibility('visible');
    input('Nome da criança').then(elements=>{
      expect(elements[0]).to.eq(node);
      expect(elements).to.be.visible;
      expect(elements.val()).to.eq(draft);
    });
    cy.contains('Carregando…').should('not.exist');
    cy.wait('@foregroundContext').its('response.statusCode').should('eq',200);
    input('Nome da criança').should('have.value',draft);

    setVisibility('hidden');
    // Age of the last server authorization exceeds the existing five-second freshness budget.
    cy.wait(5300);
    setVisibility('visible');
    cy.contains('Verificando acesso…').should('be.visible');
    input('Nome da criança').then(elements=>{
      expect(elements[0]).to.eq(node);
      expect(elements).not.to.be.visible;
      expect(elements.val()).to.eq(draft);
    });
    cy.wait('@foregroundContext').its('response.statusCode').should('eq',200);
    input('Nome da criança').should('be.visible').then(elements=>{
      expect(elements[0]).to.eq(node);expect(elements.val()).to.eq(draft);
    });
    cy.contains('Verificando acesso…').should('not.exist');
    // A real document-lifecycle event (unlike ordinary tab hide) must still retire access.
    cy.window().then(win=>win.dispatchEvent(new win.PageTransitionEvent('pagehide',{persisted:true})));
    cy.contains('Perfis das crianças').should('not.exist');
    input('Nome da criança').should('not.exist');
  });

  it('falha na revalidação stale não restaura conteúdo privado', () => {
    prepare('error').then(login);
    setVisibility('hidden');
    cy.wait(5300);
    cy.intercept('POST',contextRpc,{statusCode:503,body:{message:'fixture unavailable'},delay:1200}).as('foregroundError');
    setVisibility('visible');
    cy.contains('Verificando acesso…').should('be.visible');
    cy.contains('Perfis das crianças').should('not.be.visible');
    cy.wait('@foregroundError');
    cy.contains('Não foi possível verificar o acesso com segurança.').should('be.visible');
    cy.contains('Perfis das crianças').should('not.exist');
  });

  // This test deliberately holds a real response across the local revocation RPC.
  // Cypress applies defaultCommandTimeout to the interceptor's returned promise too.
  for (const releaseBeforeReturn of [false,true]) it(
    'sessão infantil revogada remotamente: resposta antiga '+(releaseBeforeReturn?'chega ainda na aba oculta':'chega após retornar'),
    { defaultCommandTimeout: 20000 }, () => {
    let email;
    prepare(releaseBeforeReturn?'revoked-hidden':'revoked-return').then(value=>{
      email=value;
      fixture(email,'issue',{password,childName:'Criança visibilidade'}).then(result=>{
        cy.visit('/parear');
        input('Código de acesso').type(result.code,{log:false});
        button('Entrar no meu perfil').click();
      });
    });
    cy.location('pathname',{timeout:20000}).should('eq','/crianca');
    cy.contains('Olá, Criança visibilidade!',{timeout:20000}).should('be.visible');
    let holdOld=false, holdRevoked=false, requestNumber=0;
    const oldResponses=[], revokedResponses=[];
    cy.intercept('POST',contextRpc,req=>{
      const old=holdOld, alias=old?'heldChildContext'+(++requestNumber):null;
      if(alias)req.alias=alias;
      req.continue(res=>{
        const kind=res.body?.data?.kind;
        if(old && kind==='child'){
          expect(res.statusCode).to.eq(200);
          expect(res.body?.ok).to.eq(true);
          return new Cypress.Promise(resolve=>{oldResponses.push({alias,release:resolve});});
        }
        if(holdRevoked && kind==='revoked'){
          return new Cypress.Promise(resolve=>{revokedResponses.push(resolve);});
        }
        res.setDelay(1600);
      });
    }).as('childContext');
    cy.then(()=>{holdOld=true;});
    setVisibility('hidden');
    setVisibility('visible');
    cy.wrap(null,{timeout:5000}).should(()=>expect(oldResponses.length).to.be.greaterThan(0));
    // Advance only Date; real networking/timeouts stay live. The captured old
    // successful response remains pending while the freshness window expires.
    cy.clock(Date.now(),['Date']);
    setVisibility('hidden');
    cy.tick(5300);
    cy.then(()=>{holdOld=false;holdRevoked=true;});
    cy.then(()=>fixture(email,'revoke',{password,childName:'Criança visibilidade',deviceLabel:'Navegador'}));
    if (releaseBeforeReturn) {
      // Authorization was evaluated before revocation, but the response is
      // delivered at the advanced clock time while hidden. Wait for its
      // actual network completion and React paint before returning.
      cy.then(()=>{
        const latest=oldResponses[oldResponses.length-1];
        oldResponses.forEach(response=>response.release());
        cy.wait('@'+latest.alias).its('response.body.data.kind').should('eq','child');
      });
      cy.window().then(win=>new Cypress.Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(resolve))));
      cy.contains('Olá, Criança visibilidade!').should('exist');
    }
    setVisibility('visible');
    // Hold the real post-revocation result until we've checked the fence,
    // independent of network speed. Neither a canceled nor a late old
    // response is allowed to reveal the child profile.
    cy.wrap(null,{timeout:10000}).should(()=>expect(revokedResponses.length).to.be.greaterThan(0));
    cy.contains('Verificando acesso…',{timeout:4000}).should('be.visible');
    cy.contains('Olá, Criança visibilidade!',{timeout:4000}).should('not.be.visible');
    if (!releaseBeforeReturn) {
      cy.then(()=>oldResponses.forEach(response=>response.release()));
      cy.window().then(win=>new Cypress.Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(resolve))));
      cy.contains('Verificando acesso…').should('be.visible');
      cy.contains('Olá, Criança visibilidade!').should('not.be.visible');
    }
    cy.then(()=>{holdRevoked=false;revokedResponses.forEach(release=>release());});
    cy.contains('O acesso deste aparelho terminou',{timeout:20000}).should('be.visible');
    cy.contains('Olá, Criança visibilidade!').should('not.exist');
    cy.contains('Meu dia').should('not.exist');
    cy.location('pathname').should('eq','/parear');
  });
});
