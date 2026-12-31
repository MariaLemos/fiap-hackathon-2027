import type { ReactNode,KeyboardEvent } from 'react';
import { Button, Text, XStack, YStack, ScrollView, isWeb } from 'tamagui';
import { useWindowDimensions } from 'react-native';
import { brand,taskStatusColors } from './brand';
import { BrandCanvas } from './brand-backdrop';

export const routineTone={line:'#DDD7EA',mint:'#E8F6F0',honey:'#FFF3D8',lavender:'#F4F0FF',violet:'#5040B0'} as const;
type RoutineColor=typeof brand[keyof typeof brand]|typeof routineTone[keyof typeof routineTone]|(typeof taskStatusColors)[keyof typeof taskStatusColors]['fill'|'text']|'transparent';
export function useRoutineWide(){const {width,fontScale}=useWindowDimensions();return width>=768&&(fontScale??1)<=1.3;}
export function useRoutineCompactScale(){const {fontScale}=useWindowDimensions();return (fontScale??1)>1.3;}
export function RoutineText({children,size=16,bold=false,color=brand.ink,heading=false,testID,center=false}:{children:ReactNode;size?:number;bold?:boolean;color?:RoutineColor;heading?:boolean;testID?:string;center?:boolean}){
 return <Text testID={testID} accessibilityRole={heading?'header':undefined} fontFamily="brand" fontSize={size} lineHeight={1.4} fontWeight={bold?'700':'400'} color={color} flexShrink={1} maxWidth="100%" textAlign={center?'center':'left'}>{children}</Text>;
}
export function RoutineBox({children,testID,fill=brand.surface,outlined=true,padding=12,stretch=false}:{children:ReactNode;testID?:string;fill?:RoutineColor;outlined?:boolean;padding?:number;stretch?:boolean}){
 return <YStack testID={testID} flexGrow={stretch?1:undefined} minWidth={0} backgroundColor={fill} borderRadius={16} padding={padding} gap={8} borderWidth={outlined?1:0} borderColor={routineTone.line}>{children}</YStack>;
}
export function RoutineStack({children,gap=12,testID,fullWidth=false}:{children:ReactNode;gap?:number;testID?:string;fullWidth?:boolean}){return <YStack minWidth={0} width={fullWidth?'100%':undefined} maxWidth={fullWidth?'100%':undefined} flexShrink={fullWidth?1:undefined} gap={gap} testID={testID}>{children}</YStack>;}
export function RoutineRow({children,gap=12,testID,wrap=false}:{children:ReactNode;gap?:number;testID?:string;wrap?:boolean}){return <XStack gap={gap} minWidth={0} alignItems="center" flexWrap={wrap?'wrap':'nowrap'} testID={testID}>{children}</XStack>;}
export function RoutineFlex({children,grow=1,basis=0,testID}:{children?:ReactNode;grow?:number;basis?:number;testID?:string}){return <YStack flexGrow={grow} flexBasis={basis} flexShrink={1} minWidth={0} gap={4} testID={testID}>{children}</YStack>;}
export function RoutineFrame({logo,action,children,quiet=false}:{logo:ReactNode;action?:ReactNode;children:ReactNode;quiet?:boolean}){
 const wide=useRoutineWide();
 return <BrandCanvas quiet={quiet}><ScrollView flex={1} width="100%" backgroundColor="transparent" position="relative" zIndex={1} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
  <YStack backgroundColor={brand.surface} borderBottomWidth={1} borderColor={routineTone.line}>
   <XStack width="100%" maxWidth={980} alignSelf="center" paddingHorizontal={wide?28:16} paddingVertical={12} alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={8}>{logo}{action}</XStack>
  </YStack>
  <YStack width="100%" maxWidth={980} alignSelf="center" paddingHorizontal={wide?28:16} paddingVertical={wide?24:16} gap={16}>{children}</YStack>
 </ScrollView></BrandCanvas>;
}
/** Small line drawings are built from layout primitives on both platforms.
 * Decorative only: the adjacent label is the accessible information. */
type Point=readonly [number,number];type Line=readonly [Point,Point];
const paths:Record<string,readonly (readonly Point[])[]>={
 morning:[[[12,1],[12,4]],[[12,20],[12,23]],[[1,12],[4,12]],[[20,12],[23,12]],[[4,4],[6,6]],[[18,18],[20,20]],[[4,20],[6,18]],[[18,6],[20,4]]],
 afternoon:[[[2,17],[22,17]],[[2,21],[22,21]],[[6,14],[7,10],[10,8],[14,8],[17,10],[18,14]],[[12,2],[12,5]],[[3,6],[6,8]],[[21,6],[18,8]]],
 evening:[[[15,2],[10,2],[6,5],[4,10],[5,16],[9,20],[15,21],[20,18],[22,14],[18,15],[13,13],[11,9],[12,5],[15,2]]],
 book:[[[12,5],[8,3],[2,3],[2,20],[8,20],[12,22],[16,20],[22,20],[22,3],[16,3],[12,5],[12,22]]],
 star:[[[12,2],[15,9],[23,9],[17,14],[19,22],[12,17],[5,22],[7,14],[1,9],[9,9],[12,2]]],
 tooth:[[[5,3],[9,2],[12,4],[15,2],[19,3],[21,7],[20,12],[17,21],[14,21],[13,14],[11,14],[10,21],[7,21],[4,12],[3,7],[5,3]]],
 home:[[[2,11],[12,2],[22,11]],[[5,10],[5,21],[19,21],[19,10]],[[10,21],[10,15],[14,15],[14,21]]],
 sports:[[[5,5],[19,19]],[[19,5],[5,19]],[[12,1],[12,23]]],
 sleep:[[[15,2],[10,2],[6,5],[4,10],[5,16],[9,20],[15,21],[20,18],[22,14],[18,15],[13,13],[11,9],[12,5],[15,2]]],
 meal:[[[4,2],[4,11],[8,11],[8,2]],[[6,2],[6,22]],[[17,2],[14,9],[17,13],[17,22]]],
 heart:[[[12,21],[3,12],[2,8],[4,4],[8,3],[12,7],[16,3],[20,4],[22,8],[21,12],[12,21]]],
 cat:[[[4,10],[3,3],[9,7],[15,7],[21,3],[20,10],[22,14],[20,19],[16,22],[8,22],[4,19],[2,14],[4,10]],[[7,13],[9,13]],[[15,13],[17,13]],[[11,16],[13,16],[12,18],[11,16]],[[12,18],[10,19]],[[12,18],[14,19]]],
 butterfly:[[[12,11],[8,4],[4,2],[1,5],[2,10],[6,13],[3,16],[4,20],[8,21],[12,15]],[[12,11],[16,4],[20,2],[23,5],[22,10],[18,13],[21,16],[20,20],[16,21],[12,15]],[[12,8],[12,21]],[[12,8],[9,4]],[[12,8],[15,4]]],
 crown:[[[2,7],[7,12],[12,3],[17,12],[22,7],[19,20],[5,20],[2,7]],[[5,17],[19,17]]],
 calendar:[[[3,5],[21,5],[21,21],[3,21],[3,5]],[[3,10],[21,10]],[[7,2],[7,7]],[[17,2],[17,7]],[[7,14],[9,14]],[[14,14],[16,14]],[[7,17],[9,17]]],
 gift:[[[3,9],[21,9],[21,21],[3,21],[3,9]],[[2,6],[22,6],[22,10],[2,10],[2,6]],[[12,6],[12,21]],[[12,6],[7,2],[4,2],[4,4],[12,6],[17,2],[20,2],[20,4],[12,6]]],
 refresh:[[[20,10],[18,5],[14,3],[8,3],[4,6],[2,12],[4,18],[9,21],[15,21],[19,17]],[[15,10],[20,10],[20,5]]],
 left:[[[15,4],[7,12],[15,20]]],right:[[[9,4],[17,12],[9,20]]],
 exit:[[[10,3],[3,3],[3,21],[10,21]],[[8,12],[21,12]],[[16,7],[21,12],[16,17]]],
 settings:[[[9,2],[15,2],[15,5],[18,6],[20,4],[22,7],[20,9],[21,12],[23,13],[21,17],[18,16],[16,18],[16,22],[9,22],[9,19],[6,18],[4,20],[2,16],[4,14],[3,11],[1,10],[3,6],[6,7],[9,5],[9,2]]],
 check:[[[4,12],[9,17],[20,6]]],clock:[[[12,5],[12,12],[17,15]]],
 hourglass:[[[4,3],[20,3]],[[4,21],[20,21]],[[6,3],[6,7],[18,17],[18,21]],[[18,3],[18,7],[6,17],[6,21]]],
};
const circles:Record<string,readonly [number,number,number][] >={morning:[[12,12,5]],sports:[[12,12,10]],clock:[[12,12,10]],settings:[[12,12,3]]};
function segments(name:string):Line[]{return (paths[name]??paths.star).flatMap(path=>path.slice(1).map((p,i)=>[path[i],p] as const));}
export function RoutineGlyph({name,size=24,color=brand.ink,testID,weight=1.8}:{name:string;size?:number;color?:RoutineColor;testID?:string;weight?:number}){
 const scale=size/24,stroke=weight*scale;
 return <YStack testID={testID} position="relative" width={size} height={size} flexShrink={0} {...(isWeb?{'aria-hidden':true}:{accessible:false,importantForAccessibility:'no-hide-descendants' as const})}>
  {segments(name).map(([[x1,y1],[x2,y2]],i)=>{
   const dx=(x2-x1)*scale,dy=(y2-y1)*scale,len=Math.hypot(dx,dy);
   return <YStack key={i} position="absolute" left={(x1+x2)*scale/2-len/2} top={(y1+y2)*scale/2-stroke/2} width={len} height={stroke} backgroundColor={color} borderRadius={stroke/2} style={{transform:[{rotate:(Math.atan2(dy,dx)+'rad') as `${number}rad`}]}}/>;
  })}
  {(circles[name]??[]).map(([cx,cy,r],i)=><YStack key={'c'+i} position="absolute" left={(cx-r)*scale} top={(cy-r)*scale} width={2*r*scale} height={2*r*scale} borderWidth={stroke} borderColor={color} borderRadius={r*scale}/>)}
 </YStack>;
}
export function RoutineIconTile({name,fill=routineTone.lavender,size=36,color=brand.ink,testID}:{name:string;fill?:RoutineColor;size?:number;color?:RoutineColor;testID?:string}){
 return <YStack testID={testID} flexShrink={0} width={size} height={size} backgroundColor={fill} borderRadius={12} alignItems="center" justifyContent="center"><RoutineGlyph name={name} size={Math.round(size*.56)} color={color}/></YStack>;
}
export function RoutineSparkles(){return <XStack gap={4} alignItems="center" flexShrink={0} {...(isWeb?{'aria-hidden':true}:{accessible:false,importantForAccessibility:'no-hide-descendants' as const})}><Text color={brand.mint} fontSize={18}>✦</Text><Text color={brand.honey} fontSize={36}>✦</Text><Text color={brand.coral} fontSize={14}>✦</Text></XStack>;}
export function RoutineAction({label,display=label,icon,onPress,disabled=false,kind='outline',selected,testID,flex=false}:{label:string;display?:string;icon?:string;onPress:()=>void;disabled?:boolean;kind?:'outline'|'soft'|'plain'|'segment'|'primary'|'banner-icon';selected?:boolean;testID?:string;flex?:boolean}){
 const banner=kind==='banner-icon',chosen=selected===true||kind==='primary',fg=chosen||banner?brand.surface:brand.primary;
 return <Button testID={testID} onPress={onPress} disabled={disabled}
  {...(isWeb?{'aria-label':label,...(selected===undefined?{}:{'aria-pressed':selected}),render:<button type="button"/>,onKeyDown:(e:KeyboardEvent<HTMLElement>)=>{if(e.key==='Enter'){e.preventDefault();if(!disabled&&!e.repeat)onPress();}}}:{accessibilityLabel:label,accessibilityRole:'button' as const,accessibilityState:{disabled,...(selected===undefined?{}:{selected})}})}
  minHeight={48} minWidth={48} height="auto" flexGrow={flex?1:0} flexBasis={flex?100:undefined} flexShrink={1} maxWidth="100%" paddingVertical={8} paddingHorizontal={12}
  borderRadius={12} backgroundColor={chosen?brand.primary:kind==='soft'||kind==='segment'?routineTone.lavender:kind==='plain'||banner?'transparent':brand.surface}
  borderWidth={banner?2:kind==='outline'?1:0} borderColor={{default:banner?'transparent':brand.primary,'focus-visible':banner?brand.surface:brand.ink}} opacity={{default:1,press:.85,disabled:.55}} alignItems="center" justifyContent="center">
  <XStack gap={8} alignItems="center" justifyContent="center" minWidth={0} flexShrink={1}>
   {icon&&<RoutineGlyph name={icon} size={banner?23:17} color={fg} weight={banner?2.4:1.8}/>}
   {display!==''&&<YStack minWidth={0} flexShrink={1}><RoutineText size={14} bold color={fg} center testID={testID?testID+'-label':undefined}>{display}</RoutineText></YStack>}
  </XStack>
 </Button>;
}
export function RoutineStatus({label,kind,overdue=false,compact=false}:{label:string;kind:Exclude<keyof typeof taskStatusColors,'overdue'>;overdue?:boolean;compact?:boolean}){
 const state=overdue?'overdue':kind,{fill,text,outlined}=taskStatusColors[state];
 return <YStack testID={'routine-status-'+state} alignSelf="flex-start" maxWidth="100%" backgroundColor={fill} borderRadius={20} borderWidth={outlined?1:0} borderColor={text} paddingHorizontal={compact?8:10} paddingVertical={compact?2:4}>
  <RoutineText size={12} bold color={text}>{label}</RoutineText>
 </YStack>;
}
export function RoutineHero({children,wide}:{children:ReactNode;wide:boolean}){return <YStack testID="routine-hero" minWidth={0} flexGrow={1} backgroundColor={brand.primary} borderRadius={20} padding={16} gap={12}><RoutineText size={12} bold color={brand.surface}>Seu próximo passo</RoutineText><XStack alignItems="center" gap={12} minWidth={0}>{children}{wide&&<RoutineSparkles/>}</XStack></YStack>;}
export function RoutinePeriodHeader({name,label}:{name:string;label:string}){
 const fill=name==='afternoon'?routineTone.mint:routineTone.lavender;
 return <RoutineRow gap={12} testID={'routine-period-'+name+'-header'}><RoutineIconTile name={name} fill={fill} testID={'routine-period-'+name+'-icon'}/><RoutineFlex><RoutineText size={18} bold heading testID={'routine-period-'+name+'-label'}>{label}</RoutineText></RoutineFlex></RoutineRow>;
}
export function RoutineSegment({children}:{children:ReactNode}){return <XStack alignSelf="flex-start" width="100%" maxWidth={440} minWidth={0} backgroundColor={routineTone.lavender} borderRadius={14} padding={3} gap={4} flexWrap="wrap">{children}</XStack>;}
export function RoutineCountCard({value,label,testID,tone='neutral',wide=false}:{value:number;label:string;testID:string;tone?:'neutral'|'support'|'waiting';wide?:boolean}){
 const large=useRoutineCompactScale();
 const name=tone==='support'?'check':tone==='waiting'?'hourglass':'clock',palette=taskStatusColors[tone==='support'?'completed':tone==='waiting'?'awaiting_approval':'pending'];
 return <YStack flexGrow={1} flexBasis={large?280:tone==='waiting'&&!wide?250:128} minWidth={128} maxWidth="100%" testID={testID} backgroundColor={brand.surface} borderColor={routineTone.line} borderWidth={1} padding={12} gap={6} borderRadius={14}>
  {wide||tone==='waiting'?<RoutineRow gap={10}><RoutineIconTile name={name} fill={palette.fill} color={palette.text}/><RoutineFlex><RoutineText size={25} bold>{value}</RoutineText><RoutineText size={14} bold color={brand.muted}>{label}</RoutineText></RoutineFlex></RoutineRow>:<><RoutineRow gap={8}><RoutineIconTile name={name} fill={palette.fill} color={palette.text} size={30}/><RoutineText size={25} bold>{value}</RoutineText></RoutineRow><RoutineText size={14} bold color={brand.muted}>{label}</RoutineText></>}
 </YStack>;
}
export function RoutineCountRow({children}:{children:ReactNode}){return <XStack gap={8} flexWrap="wrap" width="100%">{children}</XStack>;}
export function RoutineShortcutsLayout({children,wide}:{children:ReactNode;wide:boolean}){return <YStack gap={12} width={wide?'100%':undefined}>{children}</YStack>;}
export function RoutineShortcutContent({name,label,wide}:{name:string;label:string;wide:boolean}){
 return <YStack flexGrow={1} minWidth={0} gap={8}>{wide?<RoutineRow gap={12}><RoutineIconTile name={name} color={brand.primary} fill={brand.surface}/><RoutineFlex><RoutineText bold>{label}</RoutineText></RoutineFlex><RoutineGlyph name="right" color={brand.primary} size={18}/></RoutineRow>:<><RoutineRow><RoutineIconTile name={name} color={brand.primary} fill={brand.surface}/><RoutineFlex/><RoutineGlyph name="right" color={brand.primary} size={18}/></RoutineRow><RoutineText size={14} bold>{label}</RoutineText></>}</YStack>;
}
export function RoutineColumns({children,wide=false,testID}:{children:ReactNode;wide?:boolean;testID?:string}){return wide?<XStack gap={12} alignItems="stretch" testID={testID}>{children}</XStack>:<YStack gap={12} testID={testID}>{children}</YStack>;}
export function RoutineWrap({children,gap=12,testID}:{children:ReactNode;gap?:number;testID?:string}){return <XStack gap={gap} flexWrap="wrap" width="100%" alignItems="stretch" testID={testID}>{children}</XStack>;}
export function RoutineCell({children,basis=128,testID}:{children:ReactNode;basis?:number;testID?:string}){return <YStack flexGrow={1} flexShrink={1} flexBasis={basis} minWidth={0} maxWidth="100%" testID={testID}>{children}</YStack>;}

/** Quiet visual clock: decorative marks, essential readable text independent of color. */
export function RoutineClockFace({label,remainingRatio}:{label:string;remainingRatio:number}){
 const large=useRoutineCompactScale(),wide=useRoutineWide(),size=wide?160:120,radius=size/2-12,marks=24,active=Math.ceil(Math.max(0,Math.min(1,remainingRatio))*marks);
 return <YStack alignItems="center" gap={8} testID="guided-clock-face">
  {!large&&label.length<=(wide?8:6)?<YStack width={size} height={size} position="relative" alignItems="center" justifyContent="center">
   <YStack position="absolute" width={size} height={size} {...(isWeb?{'aria-hidden':true}:{accessible:false,importantForAccessibility:'no-hide-descendants' as const})}>
    {Array.from({length:marks},(_,i)=>{const theta=i*Math.PI*2/marks;return <YStack key={i} position="absolute" width={4} height={12} borderRadius={2} left={size/2-2+radius*Math.sin(theta)} top={size/2-6-radius*Math.cos(theta)} backgroundColor={i<active?brand.primary:routineTone.line} style={{transform:[{rotate:(theta+'rad') as `${number}rad`}]}}/>;})}
   </YStack>
   <RoutineText size={28} bold center testID="guided-clock-value">{label}</RoutineText>
  </YStack>:<><RoutineText size={large?22:28} bold center testID="guided-clock-value">{label}</RoutineText><YStack width="100%" backgroundColor={routineTone.line} height={10} borderRadius={5} {...(isWeb?{'aria-hidden':true}:{accessible:false,importantForAccessibility:'no-hide-descendants' as const})}><YStack backgroundColor={brand.primary} height={10} borderRadius={5} width={Math.max(0,Math.min(100,remainingRatio*100))+'%' as `${number}%`}/></YStack></>}
 </YStack>;
}

export function GuidedProgress({done,total,current}:{done:number;total:number;current:number}){return <YStack gap={4}><XStack gap={4} width="100%" {...(isWeb?{'aria-hidden':true}:{accessible:false,importantForAccessibility:'no-hide-descendants' as const})}>{Array.from({length:total},(_,i)=><YStack key={i} flexGrow={1} flexBasis={0} minWidth={0} height={5} borderRadius={3} backgroundColor={i<done?brand.mint:i===current?brand.surface:brand.lavender} opacity={i>current?0.45:1}/>)}</XStack><RoutineText size={12} color={brand.surface}>{done} de {total} etapas feitas</RoutineText></YStack>;}

/** Align the icon with the first text line, not the whole instruction/status block. */
export function GuidedStepRow({icon,children,first,last,testID}:{icon:ReactNode;children:ReactNode;first:boolean;last:boolean;testID:string}){
 return <XStack testID={testID} minWidth={0} alignItems="flex-start" gap={12} paddingTop={first?4:12} paddingBottom={last?4:12} borderTopWidth={first?0:1} borderColor={routineTone.line}>
  <YStack paddingTop={3} flexShrink={0}>{icon}</YStack><YStack flexGrow={1} flexBasis={0} flexShrink={1} minWidth={0} gap={2}>{children}</YStack>
 </XStack>;
}

/** Optically align the task icon to the title's first line, not the status badge. */
export function GuidedTaskHeading({icon,children,wide}:{icon:ReactNode;children:ReactNode;wide:boolean}){
 return <XStack minWidth={0} alignItems="flex-start" gap={12}>
  <YStack paddingTop={wide?6:4} flexShrink={0}>{icon}</YStack><RoutineFlex>{children}</RoutineFlex>
 </XStack>;
}
