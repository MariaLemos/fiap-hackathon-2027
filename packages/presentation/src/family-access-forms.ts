'use client';

import { useEffect, useRef, useState } from 'react';
import { useController, useForm, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CHILD_AVATAR_KEYS, type ChildAvatarKey, type AccessError, type Result, type GuardianCredentials, type CreateFamilyInput } from '@hackathon/core';
import type { FieldControl } from '@hackathon/ui';

// UI validation mirrors the public input guard; domain authorization remains in the use cases/server.
const nonempty = (label: string, max: number) => z.string().trim()
  .min(1, `Informe ${label}.`).max(max, `Use até ${max} caracteres.`);
const credentialsSchema = z.object({
  email: z.string().trim().max(254, 'Use até 254 caracteres.').regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Informe um e-mail válido.'),
  password: z.string().min(6, 'Use pelo menos 6 caracteres.').max(1024, 'Use até 1024 caracteres.'),
});
const familySchema = z.object({
  name: nonempty('o nome da família', 100),
  guardianName: nonempty('seu nome', 100),
  timezone: nonempty('o fuso horário da família', 64),
});
type ChildFormInput={displayName:string;avatarKey:ChildAvatarKey};
const childSchema = z.object({ displayName: nonempty('o nome da criança', 100), avatarKey:z.enum(CHILD_AVATAR_KEYS) });
// The server determines code validity/rate limits: never validate a guessed format on the client.
const pairingSchema = z.object({ code: z.string().trim().min(1, 'Informe o código de acesso.') });

export const suggestedFamilyTimezone = 'America/Sao_Paulo';

type Submission<TInput, TOutput> = {
  execute: (input: TInput) => Promise<Result<TOutput>>;
  onSuccess: (value: TOutput) => void;
};

function useField<T extends FieldValues>(control: Control<T>, name: FieldPath<T>): FieldControl {
  const { field, fieldState } = useController({ control, name });
  return {
    value: String(field.value ?? ''),
    onChange: field.onChange,
    onBlur: field.onBlur,
    inputRef: field.ref,
    error: fieldState.error?.message,
  };
}

/**
 * Form state is local, not part of identity/cache state. Mount each form per validated
 * identity/route; late results are ignored after unmount. Domain-confirmed results only.
 */
function useSubmission<TInput, TOutput>({ execute, onSuccess }: Submission<TInput, TOutput>) {
  const busy = useRef(false);
  const mounted = useRef(false);
  const [pending, setPending] = useState(false);
  const [errorCode, setError] = useState<AccessError>();
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  async function submit(input: TInput) {
    if (busy.current || !mounted.current) return;
    busy.current = true;
    setPending(true);
    setError(undefined);
    let result: Result<TOutput>;
    try {
      result = await execute(input);
    } catch {
      result = { ok: false, error: 'unavailable' };
    } finally {
      busy.current = false;
      if (mounted.current) setPending(false);
    }
    if (!mounted.current) return;
    if (result.ok) onSuccess(result.data);
    else setError(result.error);
  }
  return { pending, errorCode, submit, resetError:()=>{if(!busy.current)setError(undefined);} };
}

export function useGuardianAccessForm<T>(submission: Submission<GuardianCredentials, T>) {
  const form = useForm<GuardianCredentials>({
    resolver: zodResolver(credentialsSchema), defaultValues: { email: '', password: '' }, mode: 'onTouched',
  });
  const email = useField(form.control, 'email');
  const password = useField(form.control, 'password');
  const action = useSubmission(submission);
  return { email, password, pending: action.pending, errorCode: action.errorCode,
    onSubmit: () => { void form.handleSubmit(action.submit)(); } };
}

export function useFamilyCreationForm<T>(submission: Submission<CreateFamilyInput, T>) {
  const form = useForm<CreateFamilyInput>({
    resolver: zodResolver(familySchema), defaultValues: { name: '', guardianName: '', timezone: suggestedFamilyTimezone }, mode: 'onTouched',
  });
  const name = useField(form.control, 'name');
  const guardianName = useField(form.control, 'guardianName');
  const timezone = useField(form.control, 'timezone');
  const action = useSubmission(submission);
  return { name, guardianName, timezone, pending: action.pending, errorCode: action.errorCode,
    onSubmit: () => { void form.handleSubmit(action.submit)(); } };
}

export function useChildCreationForm<T>(submission: Submission<ChildFormInput, T>) {
  const form = useForm<ChildFormInput>({
    resolver: zodResolver(childSchema), defaultValues: { displayName: '', avatarKey:'star' }, mode: 'onSubmit', reValidateMode: 'onChange',
  });
  const childName = useField(form.control, 'displayName');
  const {field:avatar}=useController({control:form.control,name:'avatarKey'});
  const action = useSubmission({ execute: submission.execute, onSuccess: (value: T) => {
    form.reset();
    submission.onSuccess(value);
  } });
  return { childName, avatarKey:avatar.value, onAvatarChange:(value:ChildAvatarKey)=>{if(!action.pending)avatar.onChange(value);}, pending: action.pending, errorCode: action.errorCode,
    resetForm:()=>{if(!action.pending){form.reset();action.resetError();}},
    onSubmit: () => { void form.handleSubmit(action.submit)(); } };
}

export function useChildPairingForm<T>(submission: Submission<{ code: string }, T>) {
  const form = useForm<{ code: string }>({
    resolver: zodResolver(pairingSchema), defaultValues: { code: '' }, mode: 'onTouched',
  });
  const code = useField(form.control, 'code');
  const action = useSubmission(submission);
  return { code, pending: action.pending, errorCode: action.errorCode,
    onSubmit: () => { void form.handleSubmit(action.submit)(); } };
}
