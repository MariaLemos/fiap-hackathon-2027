import React from 'react';
import { render,screen,fireEvent } from '@testing-library/react-native';
import { UIProvider,Button,SegmentOption,Card,Heading,FormField,AccessAction,AccessChoiceGrid,RoutineText,BrandText,ChoiceGroup,navigationLinkStyle,navigationLinkTextColor } from '@hackathon/ui';

test('ações compartilhadas mantêm nome, estado e callback nativos',async()=>{
 const press=jest.fn(),disabled=jest.fn(),focus=jest.fn();
 await render(<UIProvider><Card><Heading>CresceDia</Heading>
  <Button onPress={press}>Continuar</Button>
  <Button variant="secondary" onPress={press}>Cancelar</Button>
  <Button variant="icon" label="Configurações" icon="settings" onPress={press}/>
  <Button variant="link" onPress={press}>Voltar</Button>
  <Button onPress={disabled} disabled>Indisponível</Button>
  <Button onPress={press} expanded={true} focusRef={focus}>Adicionar criança</Button>
  <SegmentOption label="Selecionado" selected onPress={press}/>
  <SegmentOption label="Outra opção" selected={false} onPress={press}/>
  <FormField label="Exemplo" field={{value:'',onChange:()=>{},error:'Preencha o campo'}} required/>
 </Card></UIProvider>);
 for(const label of ['Continuar','Cancelar','Configurações','Voltar']){
  const action=screen.getByRole('button',{name:label});expect(action).toBeEnabled();await fireEvent.press(action);
 }
 expect(press).toHaveBeenCalledTimes(4);
 const blocked=screen.getByRole('button',{name:'Indisponível'});expect(blocked).toBeDisabled();
 await fireEvent.press(blocked);expect(disabled).not.toHaveBeenCalled();
 expect(screen.getByRole('button',{name:'Adicionar criança',expanded:true})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Selecionado',selected:true})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Outra opção',selected:false})).toBeTruthy();
 expect(screen.getByLabelText('Exemplo')).toBeTruthy();expect(screen.getByText('Preencha o campo')).toBeTruthy();
});

test('opção de formulário B06 mantém rótulo composto e selecionado nativo',async()=>{
 const press=jest.fn();
 function Fixture(){
  const [selected,setSelected]=React.useState(false);
  return <UIProvider><AccessChoiceGrid label="Dias da semana">
   <AccessAction testID="ds-outline-choice" selected={selected} secondary={!selected}
    onPress={()=>{press();setSelected(value=>!value);}}>{selected?'Selecionado: ':''}{'Quarta'}</AccessAction>
  </AccessChoiceGrid></UIProvider>;
 }
 await render(<Fixture/>);
 const option=screen.getByRole('button',{name:'Quarta',selected:false});
 await fireEvent.press(option);
 expect(screen.getByRole('button',{name:/Selecionado:.*Quarta/,selected:true})).toBeTruthy();
 await fireEvent.press(screen.getByTestId('ds-outline-choice'));
 expect(screen.getByRole('button',{name:'Quarta',selected:false})).toBeTruthy();
 expect(press).toHaveBeenCalledTimes(2);
});


test('nível visual não altera o papel de cabeçalho no Android',async()=>{
 await render(<UIProvider><Card>
  <Heading size={22} level={1}>Título compacto</Heading>
  <RoutineText heading size={38} level={2}>Seção ampliada</RoutineText>
  <BrandText title size={18} level={1}>Título do formulário</BrandText>
 </Card></UIProvider>);
 for(const name of ['Título compacto','Seção ampliada','Título do formulário'])expect(screen.getByRole('header',{name})).toBeTruthy();
});

test('grupo compartilhado preserva estados de escolha, rótulos e bloqueio',async()=>{
 const select=jest.fn(),values=['a','b'],labels={a:'Primeira',b:'Segunda'};
 const view=await render(<UIProvider><ChoiceGroup label="Tarefa" values={values} labels={labels} selected="a" onChange={select} pending={false}/></UIProvider>);
 expect(screen.getByRole('button',{name:'Primeira',selected:true})).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Segunda',selected:false}));
 expect(select).toHaveBeenCalledWith('b');
 await view.rerender(<UIProvider><ChoiceGroup label="Grupo" values={values} labels={labels} selected="b" onChange={select} appearance="segment" pending/></UIProvider>);
 expect(screen.getByRole('button',{name:'Segunda',selected:true})).toBeDisabled();
 await fireEvent.press(screen.getByRole('button',{name:'Primeira',selected:false}));
 expect(select).toHaveBeenCalledTimes(1);
});

test.each([
 [undefined,'#FFFFFF','#252343',16,10,16,2,16,10,16,2],
 ['home','#5040B0','#FFFFFF',16,12,14,2,12,12,16,0],
 ['agenda','#E8F6F0','#252343',12,12,16,0,12,12,16,0],
 ['rewards','#FFF3D8','#252343',12,12,16,0,12,12,16,0],
 ['section-action','#F4F0FF','#5040B0',16,10,14,1,12,12,16,1],
])('receita de navegação %s preserva o contrato visual das duas plataformas',(tone,backgroundColor,textColor,wh,wv,wr,wb,nh,nv,nr,nb)=>{
 const expected=(paddingHorizontal,paddingVertical,borderRadius,borderWidth)=>({minHeight:48,paddingHorizontal,paddingVertical,borderRadius,borderWidth,borderColor:'#5040B0',backgroundColor});
 expect(navigationLinkStyle(tone,'web')).toEqual(expected(wh,wv,wr,wb));
 expect(navigationLinkStyle(tone,'native')).toEqual(expected(nh,nv,nr,nb));
 expect(navigationLinkTextColor(tone)).toBe(textColor);
});
