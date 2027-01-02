import React from 'react';
import { render,screen,fireEvent,waitFor } from '@testing-library/react-native';
import { UIProvider, RoutineText, AccessField, AccessAction } from '@hackathon/ui';
import { ChildAvatarSelector, useChildCreationForm } from '@hackathon/presentation';

test('ícone escolhido segue com cadastro real do formulário, erro preserva, cancelar e sucesso restauram estrela',async()=>{
 let fail=true;
 const execute=jest.fn(async input=>fail?{ok:false,error:'unavailable'}:{ok:true,data:{id:'fixture-child',displayName:input.displayName,avatarKey:input.avatarKey}});
 const success=jest.fn();
 function Fixture(){
  const form=useChildCreationForm({execute,onSuccess:success});
  return <UIProvider>
   <AccessField label="Nome da criança" field={form.childName}/>
   <ChildAvatarSelector value={form.avatarKey} onChange={form.onAvatarChange} disabled={form.pending}/>
   {form.errorCode&&<RoutineText>Erro de teste</RoutineText>}
   <AccessAction onPress={form.onSubmit} disabled={form.pending}>Cadastrar criança</AccessAction>
   <AccessAction onPress={form.resetForm} disabled={form.pending}>Cancelar</AccessAction>
  </UIProvider>;
 }
 await render(<Fixture/>);
 for(const [key,label] of [['star','Estrela'],['heart','Coração'],['book','Livro'],['sports','Esportes'],['sleep','Lua'],['cat','Gato'],['butterfly','Borboleta'],['crown','Coroa']]){
  expect(screen.getByRole('button',{name:label})).toHaveProp('testID','child-avatar-'+key);
 }
 expect(screen.queryByText('Escolhido: Estrela')).toBeNull();
 expect(screen.getByRole('button',{name:'Estrela',selected:true})).toBeTruthy();
 for(const name of ['Coração','Livro','Esportes','Lua','Gato','Borboleta','Coroa'])expect(screen.getByRole('button',{name,selected:false})).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Gato'}));
 expect(screen.queryByText('Escolhido: Gato')).toBeNull();
 expect(screen.getByRole('button',{name:'Gato',selected:true})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Estrela',selected:false})).toBeTruthy();
 await fireEvent.changeText(screen.getByLabelText('Nome da criança'),'Criança A');
 await fireEvent.press(screen.getByText('Cadastrar criança'));
 expect(await screen.findByText('Erro de teste')).toBeTruthy();
 expect(execute).toHaveBeenCalledWith({displayName:'Criança A',avatarKey:'cat'});
 expect(screen.getByRole('button',{name:'Gato',selected:true})).toBeTruthy();
 expect(success).not.toHaveBeenCalled();
 await fireEvent.press(screen.getByText('Cancelar'));
 expect(screen.getByRole('button',{name:'Estrela',selected:true})).toBeTruthy();
 expect(screen.getByLabelText('Nome da criança').props.value).toBe('');
 expect(screen.queryByText('Erro de teste')).toBeNull();
 fail=false;
 await fireEvent.changeText(screen.getByLabelText('Nome da criança'),'Criança B');
 await fireEvent.press(screen.getByRole('button',{name:'Borboleta'}));
 await fireEvent.press(screen.getByText('Cadastrar criança'));
 await waitFor(()=>expect(success).toHaveBeenCalledWith({id:'fixture-child',displayName:'Criança B',avatarKey:'butterfly'}));
 expect(execute).toHaveBeenLastCalledWith({displayName:'Criança B',avatarKey:'butterfly'});
 expect(screen.getByRole('button',{name:'Estrela',selected:true})).toBeTruthy();
});
