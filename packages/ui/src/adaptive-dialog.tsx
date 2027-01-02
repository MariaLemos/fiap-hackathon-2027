'use client';
import { useEffect,useRef,type KeyboardEvent,type ReactNode } from 'react';
import { Modal,View,KeyboardAvoidingView,ScrollView,Platform,AccessibilityInfo } from 'react-native';
import { isWeb } from 'tamagui';
import { brand } from './tokens';
import { useRoutineWide } from './routine-responsive';

type DialogProps={
 open:boolean;label:string;children:ReactNode;background:ReactNode;
 dismissDisabled?:boolean;onDismiss:()=>void;onInitialFocus:()=>void;testID?:string;
};
function focusable(panel:HTMLElement){
 return Array.from(panel.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]'))
  .filter(node=>node.tabIndex>=0&&!node.matches(':disabled')&&node.getClientRects().length>0);
}
/** Keep the Web dialog inside the authorized subtree; a portal could escape foreground concealment. */
export function AdaptiveDialog({open,label,children,background,dismissDisabled=false,onDismiss,onInitialFocus,testID}:DialogProps){
 const wide=useRoutineWide();
 const panel=useRef<HTMLDivElement>(null);
 const isOpen=useRef(open);isOpen.current=open;
 useEffect(()=>{isOpen.current=open;return()=>{isOpen.current=false;};},[open]);
 const onNativeShow=()=>{onInitialFocus();void AccessibilityInfo.isScreenReaderEnabled().then(enabled=>{if(enabled&&isOpen.current)AccessibilityInfo.announceForAccessibility(label);}).catch(()=>{});};
 useEffect(()=>{
  if(!isWeb||!open)return;
  const node=panel.current;
  if(!node)return;
  const containFocus=(event:FocusEvent)=>{
   if(node.getClientRects().length===0||node.contains(event.target as Node))return;
   (focusable(node)[0]??node).focus();
  };
  document.addEventListener('focusin',containFocus);
  onInitialFocus();
  if(!node.contains(document.activeElement))node.focus();
  return ()=>document.removeEventListener('focusin',containFocus);
 },[open,onInitialFocus]);
 useEffect(()=>{
  if(!isWeb||!open||!dismissDisabled)return;
  const node=panel.current;
  if(node&&node.getClientRects().length&&(!node.contains(document.activeElement)||(document.activeElement as HTMLElement|null)?.matches(':disabled')))node.focus();
 },[open,dismissDisabled]);
 const dismiss=()=>{if(!dismissDisabled)onDismiss();};
 const keyboard=(event:KeyboardEvent<HTMLDivElement>)=>{
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dismiss();return;}
  if(event.key!=='Tab')return;
  const node=panel.current;if(!node)return;
  const controls=focusable(node),first=controls[0],last=controls[controls.length-1];
  if(!first){event.preventDefault();node.focus();return;}
  if(event.shiftKey?(document.activeElement===first||document.activeElement===node):(document.activeElement===last||document.activeElement===node)){
   event.preventDefault();(event.shiftKey?last:first).focus();
  }
 };
 if(isWeb)return <>
  <div inert={open||undefined} style={{display:'contents'}}>{background}</div>
  {open&&<div style={{position:'fixed',inset:0,zIndex:1000,display:'flex',justifyContent:'center',alignItems:wide?'center':'flex-end',padding:wide?16:0,backgroundColor:'rgba(37,35,67,0.28)'}}>
   <div ref={panel} role="dialog" aria-modal="true" aria-label={label} data-testid={testID} tabIndex={-1} onKeyDown={keyboard}
    style={{boxSizing:'border-box',width:'100%',maxWidth:wide?440:undefined,maxHeight:'100%',overflowY:'auto',overscrollBehavior:'contain',borderRadius:wide?20:'20px 20px 0 0',backgroundColor:brand.surface,padding:wide?24:16,outline:'none'}}>
    {children}
   </div>
  </div>}
 </>;
 return <>
  <View style={{flex:1}} accessibilityElementsHidden={open} importantForAccessibility={open?'no-hide-descendants':'auto'}>{background}</View>
  {open&&<Modal transparent visible animationType="none" presentationStyle="overFullScreen" onRequestClose={dismiss} onShow={onNativeShow}>
   <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1}}>
    <View style={{flex:1,justifyContent:wide?'center':'flex-end',alignItems:'center',padding:wide?16:0,backgroundColor:'rgba(37,35,67,0.28)'}}>
     <View testID={testID} accessibilityViewIsModal onAccessibilityEscape={dismiss}
      style={{width:'100%',maxWidth:wide?440:undefined,maxHeight:'100%',backgroundColor:brand.surface,overflow:'hidden',borderTopLeftRadius:20,borderTopRightRadius:20,borderBottomLeftRadius:wide?20:0,borderBottomRightRadius:wide?20:0}}>
      <ScrollView style={{flexGrow:0}} contentContainerStyle={{padding:wide?24:16}} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
       {children}
      </ScrollView>
     </View>
    </View>
   </KeyboardAvoidingView>
  </Modal>}
 </>;
}
