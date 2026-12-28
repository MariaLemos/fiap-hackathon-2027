import { useId, type PropsWithChildren, type KeyboardEvent } from 'react';
import { Button, Input, Text, YStack, isWeb } from 'tamagui';
import { brand } from './brand';

/** Controlled UI field. RHF/controller owns values, touched and validation. */
export type FieldControl = {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  inputRef?: (instance: unknown) => void;
  error?: string;
};
type FieldKind = 'text' | 'email' | 'password' | 'new-password' | 'code';
export function AccessField({ label, hint, field, kind = 'text', disabled = false, onSubmit, testID }: {
  label: string; hint?: string; field: FieldControl; kind?: FieldKind; disabled?: boolean; onSubmit?: () => void; testID?: string;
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
      testID={testID} ref={field.inputRef} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur}
      type={password ? 'password' : kind === 'email' ? 'email' : 'text'}
      onSubmitEditing={onSubmit && !disabled ? onSubmit : undefined} enterKeyHint={onSubmit ? 'done' : undefined}
      disabled={disabled} secureTextEntry={password} autoComplete={autocomplete}
      autoCapitalize={kind === 'text' ? 'sentences' : 'none'} autoCorrect={kind === 'text'}
      keyboardType={kind === 'email' ? 'email-address' : 'default'}
      {...(isWeb ? {
        'aria-label': label, 'aria-labelledby': labelId, 'aria-invalid': Boolean(field.error),
        'aria-describedby': [hint && hintId, field.error && errorId].filter(Boolean).join(' ') || undefined,
      } : {
        accessibilityLabel: label, accessibilityHint: [hint, field.error].filter(Boolean).join('. ') || undefined,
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
export function AccessAction({ children, onPress, disabled = false, secondary = false, testID }: PropsWithChildren<{
  onPress: () => void; disabled?: boolean; secondary?: boolean; testID?: string;
}>) {
  return <Button testID={testID} onPress={onPress} disabled={disabled}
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
  const background = kind === 'error' ? brand.errorSurface : kind === 'success' ? brand.mint : brand.lavender;
  return <YStack role={kind === 'error' ? 'alert' : 'status'} accessibilityLiveRegion="polite"
    backgroundColor={background} borderRadius={16} padding={14} gap={8}>
    <Text fontFamily="brand" fontSize={16} lineHeight={1.5} color={brand.ink}>{children}</Text>
  </YStack>;
}
export function AccessPanel({ children }: PropsWithChildren) {
  return <YStack width="100%" maxWidth={560} alignSelf="center" gap={16}>
    {children}
  </YStack>;
}
