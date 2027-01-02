import { useId } from 'react';
import { Input,Text,YStack,isWeb } from 'tamagui';
import { brand } from './tokens';

/** Controlled UI field. RHF/controller owns values, touched and validation. */
export type FieldControl = {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  inputRef?: (instance: unknown) => void;
  error?: string;
};
type FieldKind = 'text' | 'email' | 'password' | 'new-password' | 'code' | 'invitation-code' | 'numeric';
export function FormField({ label, hint, placeholder, field, kind = 'text', disabled = false, onSubmit, testID, required = false, autoFocus = false }: {
  label: string; hint?: string; placeholder?:string; field: FieldControl; kind?: FieldKind; disabled?: boolean; onSubmit?: () => void; testID?: string; required?: boolean; autoFocus?: boolean;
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
      testID={testID} placeholder={placeholder} ref={field.inputRef} autoFocus={autoFocus} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur}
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
    {field.error && <Text id={errorId} role="alert" {...(isWeb?{'aria-live':'polite' as const}:{accessibilityLiveRegion:'polite' as const})}
      fontFamily="brand" fontSize={14} lineHeight={1.5} color={brand.error}>{field.error}</Text>}
  </YStack>;
}
