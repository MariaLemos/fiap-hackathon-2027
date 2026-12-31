import { Children, useId, type PropsWithChildren, type KeyboardEvent } from 'react';
import { Button, Input, Text, XStack, YStack, isWeb } from 'tamagui';
import { brand } from './brand';

/** Controlled UI field. RHF/controller owns values, touched and validation. */
export type FieldControl = {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  inputRef?: (instance: unknown) => void;
  error?: string;
};
type FieldKind = 'text' | 'email' | 'password' | 'new-password' | 'code' | 'numeric';
export function AccessField({ label, hint, field, kind = 'text', disabled = false, onSubmit, testID, required = false, autoFocus = false }: {
  label: string; hint?: string; field: FieldControl; kind?: FieldKind; disabled?: boolean; onSubmit?: () => void; testID?: string; required?: boolean; autoFocus?: boolean;
}) {
  const id = useId();
  const labelId = id + '-label';
  const hintId = id + '-hint';
  const errorId = id + '-error';
  const password = kind === 'password' || kind === 'new-password';
  const autocomplete = kind === 'email' ? 'email' : kind === 'password' ? 'current-password' :
    kind === 'new-password' ? 'new-password' : kind === 'code' ? 'one-time-code' : 'off';
  return <YStack gap={6}>
    <Text id={labelId} fontFamily="brand" fontSize={16} lineHeight={1.5} fontWeight="700" color={brand.ink}>{label}</Text>
    {hint && <Text id={hintId} fontFamily="brand" fontSize={14} lineHeight={1.5} color={brand.muted}>{hint}</Text>}
    <Input
      testID={testID} ref={field.inputRef} autoFocus={autoFocus} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur}
      type={password ? 'password' : kind === 'email' ? 'email' : 'text'}
      onSubmitEditing={onSubmit && !disabled ? onSubmit : undefined} enterKeyHint={onSubmit ? 'done' : undefined}
      disabled={disabled} secureTextEntry={password} autoComplete={autocomplete}
      autoCapitalize={kind === 'text' ? 'sentences' : 'none'} autoCorrect={kind === 'text'}
      keyboardType={kind === 'email' ? 'email-address' : kind === 'numeric' ? 'number-pad' : 'default'}
      inputMode={kind === 'numeric' ? 'numeric' : undefined}
      {...(isWeb ? {
        'aria-label': label, 'aria-labelledby': labelId, 'aria-invalid': Boolean(field.error), 'aria-required': required || undefined,
        'aria-describedby': [hint && hintId, field.error && errorId].filter(Boolean).join(' ') || undefined,
      } : {
        accessibilityLabel: label, accessibilityHint: [required && 'Campo obrigatório', hint, field.error].filter(Boolean).join('. ') || undefined,
      })}
      minHeight={48} paddingHorizontal={14} paddingVertical={10} width="100%" fontFamily="brand"
      fontSize={16} lineHeight={1.5} backgroundColor={brand.surface} color={brand.ink}
      borderRadius={12} borderWidth={2}
      borderColor={{ default: field.error ? brand.error : brand.border, 'focus-visible': brand.primary }}
    />
    {field.error && <Text id={errorId} role="alert" accessibilityLiveRegion="polite"
      fontFamily="brand" fontSize={14} lineHeight={1.5} color={brand.error}>{field.error}</Text>}
  </YStack>;
}

/** Pending actions remain visible and cannot be submitted twice. */
export function AccessAction({ children, onPress, disabled = false, secondary = false, testID, selected, focusRef, expanded }: PropsWithChildren<{
  onPress: () => void; disabled?: boolean; secondary?: boolean; testID?: string; selected?: boolean; focusRef?: (instance: unknown) => void; expanded?: boolean;
}>) {
  return <Button testID={testID} ref={focusRef} onPress={onPress} disabled={disabled}
    {...(isWeb ? {...(selected===undefined?{}:{'aria-pressed':selected}),...(expanded===undefined?{}:{'aria-expanded':expanded})} : (selected===undefined&&expanded===undefined?{}:{accessibilityState:{...(selected===undefined?{}:{selected}),...(expanded===undefined?{}:{expanded}),disabled}}))}
    {...(isWeb ? { render: <button type="button" />, onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      // Explicit Enter activation also supports keyboard-only access in embedded views.
      // Prevent the browser's default click so the action cannot be submitted twice.
      if (event.key === 'Enter') {
        event.preventDefault();
        if (!disabled && !event.repeat) onPress();
      }
    } } : {})} minHeight={48} height="auto"
    paddingVertical={12} paddingHorizontal={16} fontFamily="brand" fontWeight="700" fontSize={16}
    backgroundColor={secondary ? brand.surface : brand.primary} color={secondary ? brand.primary : brand.surface}
    borderRadius={16} borderWidth={2} borderColor={{ default: brand.primary, 'focus-visible': brand.ink }}
    opacity={{ default: 1, press: 0.85, disabled: 0.65 }}>{children}</Button>;
}

export function AccessNotice({ kind, children }: PropsWithChildren<{ kind: 'error' | 'info' | 'success' }>) {
  const background = kind === 'error' ? brand.errorSurface : kind === 'success' ? '#E8F6F0' : brand.lavender;
  return <YStack role={kind === 'error' ? 'alert' : 'status'} accessibilityLiveRegion="polite"
    backgroundColor={background} borderRadius={16} padding={14} gap={8}>
    <Text fontFamily="brand" fontSize={16} lineHeight={1.5} color={brand.ink}>{children}</Text>
  </YStack>;
}
export function AccessPanel({ children, wide=false }: PropsWithChildren<{wide?:boolean}>) {
  return <YStack width="100%" maxWidth={wide?900:560} alignSelf="center" gap={16} minWidth={0}>
    {children}
  </YStack>;
}

/** Compact selectable options preserve 48px touch targets and individual focus. */
export function AccessChoiceGrid({ label, error, compact = true, children }: PropsWithChildren<{ label: string; error?: string; compact?: boolean }>) {
 const id=useId()+'-selection-error';
 const items=Children.map(children,child=><YStack flexGrow={1} flexBasis={100} minWidth={0} maxWidth="100%">{child}</YStack>);
 return <YStack gap={8} {...(isWeb?{role:'group' as const,'aria-label':label,'aria-invalid':Boolean(error),'aria-describedby':error?id:undefined}:{})}>
  {compact?<XStack gap={8} flexWrap="wrap" width="100%">{items}</XStack>:<YStack gap={8}>{children}</YStack>}
  {error&&<Text id={id} role="alert" accessibilityLiveRegion="polite" fontFamily="brand" fontSize={14} lineHeight={1.5} color={brand.error}>{error}</Text>}
 </YStack>;
}
