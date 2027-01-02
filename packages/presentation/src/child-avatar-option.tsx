'use client';
import type { ChildAvatarKey } from '@hackathon/core';
import { RoutineFlex,SegmentOption } from '@hackathon/ui';

export function ChildAvatarOption({avatar,label,testID,value,onChange,disabled}:{avatar:ChildAvatarKey;label:string;testID:`child-avatar-${ChildAvatarKey}`;value:ChildAvatarKey;onChange:(value:ChildAvatarKey)=>void;disabled:boolean}){
 return <RoutineFlex basis={48}><SegmentOption testID={testID} icon={avatar} iconSize={26} label={label} display=""
  selected={avatar===value} disabled={disabled} onPress={()=>onChange(avatar)}/></RoutineFlex>;
}
