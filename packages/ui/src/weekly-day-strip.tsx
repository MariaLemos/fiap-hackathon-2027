'use client';
import { useEffect, useRef, useState, type ReactNode, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';
import { XStack,isWeb } from 'tamagui';
import { RoutineAction } from './routine-layout';

const GAP=8;

/** The actual content remains chronological; scrolling changes the viewport only. */
export function WeeklyDayStrip({days,initialIndex}:{days:readonly {date:string;content:ReactNode}[];initialIndex:number}){
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const [viewport,setViewport]=useState(0),[offset,setOffset]=useState(0);
 const available=viewport||260;
 const visibleCards=Math.max(1,Math.min(3,Math.floor((available+GAP)/(230+GAP))));
 const cardWidth=Math.max(1,Math.floor((available-GAP*(visibleCards-1))/visibleCards));
 const stride=cardWidth+GAP;
 // Leave room at the end so even Sunday can align at the start of the viewport.
 const endPadding=Math.max(0,viewport-cardWidth);
 const limit=Math.max(0,(days.length-1)*stride);
 const pending=useRef<number|null>(null);
 // RN Web dispatches scroll events asynchronously. At an interactive step
 // use the actual scroll node, not a potentially delayed React event state.
 const currentOffset=(fallback:number)=>{
  if(!isWeb)return fallback;
  const node:unknown=scroll.current?.getScrollableNode?.();
  return node!==null&&typeof node==='object'&&'scrollLeft' in node&&typeof node.scrollLeft==='number'&&Number.isFinite(node.scrollLeft)
   ?Math.max(0,Math.min(limit,node.scrollLeft)):fallback;
 };
 const jump=(x:number)=>{const target=Math.max(0,Math.min(limit,x));scroll.current?.scrollTo({x:target,y:0,animated:false});setOffset(currentOffset(target));};
 useEffect(()=>{
  if(!viewport)return;
  const target=Math.max(0,Math.min(limit,initialIndex*stride));
  pending.current=target;
  const frame=requestAnimationFrame(()=>{jump(target);pending.current=null;});
  return ()=>cancelAnimationFrame(frame);
 },[viewport,initialIndex,stride,limit]);
 const step=(direction:-1|1)=>{
  pending.current=null;
  const relative=currentOffset(offset)/stride;
  const index=direction<0?Math.ceil(relative-0.001)-1:Math.floor(relative+0.001)+1;
  jump(index*stride);
 };
 return <XStack testID="routine-calendar" gap={4} minWidth={0} alignItems="flex-start" width="100%">
  <RoutineAction kind="outline" label="Dias anteriores" display="" icon="left" testID="routine-calendar-prev" disabled={viewport===0||offset<1} onPress={()=>step(-1)}/>
  <View testID="routine-calendar-viewport" style={{flex:1,minWidth:0}} onLayout={event=>setViewport(event.nativeEvent.layout.width)}>
   <ScrollView ref={scroll} horizontal nestedScrollEnabled showsHorizontalScrollIndicator
    style={{width:'100%',flexGrow:0}}
    contentContainerStyle={{alignItems:'stretch',paddingRight:endPadding}}
    testID="routine-calendar-scroll" accessibilityLabel="Dias da semana" {...(isWeb?{tabIndex:0 as const}:{})}
    onContentSizeChange={()=>{if(pending.current!==null)jump(pending.current);}}
    scrollEventThrottle={16}
    onScroll={event=>setOffset(currentOffset(Math.max(0,Math.min(limit,event.nativeEvent.contentOffset.x))))}>
    {days.map((day,index)=><View key={day.date} style={{width:cardWidth,flexShrink:0,marginRight:index===days.length-1?0:GAP}}>{day.content}</View>)}
   </ScrollView>
  </View>
  <RoutineAction kind="outline" label="Dias seguintes" display="" icon="right" testID="routine-calendar-next" disabled={viewport===0||offset>=limit-1} onPress={()=>step(1)}/>
 </XStack>;
}
