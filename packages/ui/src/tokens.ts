export const brand = {
  ink: '#252343', paper: '#FBF9FF', surface: '#FFFFFF', primary: '#5040B0',
  muted: '#625C76', border: '#7A718E', honey: '#FFCA65', mint: '#A8E5CF',
  coral: '#F59285', lavender: '#F4F0FF', panelLavender: '#F0EBFB', iconLavender: '#E4DCFA', warningInk: '#72500D', error: '#A5324D', errorSurface: '#FCE7E8',
} as const;

/** Approved task status palette. The label always conveys the actual state. */
export const taskStatusColors = {
 pending: { fill: brand.surface, text: brand.primary, outlined: true },
 in_progress: { fill: brand.iconLavender, text: brand.primary, outlined: false },
 awaiting_approval: { fill: '#E8F0FC', text: '#284D8A', outlined: false },
 completed: { fill: '#E8F6F0', text: '#20604D', outlined: false },
 overdue: { fill: '#FFF3D8', text: brand.warningInk, outlined: false },
 returned: { fill: brand.errorSurface, text: brand.error, outlined: false },
 cancelled: { fill: '#666A75', text: brand.surface, outlined: false },
} as const;

export const routineTone={line:'#DDD7EA',mint:'#E8F6F0',honey:'#FFF3D8',lavender:'#F4F0FF',violet:'#5040B0'} as const;
export type RoutineColor=typeof brand[keyof typeof brand]|typeof routineTone[keyof typeof routineTone]|(typeof taskStatusColors)[keyof typeof taskStatusColors]['fill'|'text']|'transparent';
