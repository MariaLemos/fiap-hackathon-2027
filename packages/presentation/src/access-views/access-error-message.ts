import type { AccessError } from '@hackathon/core';
export function accessErrorMessage(code: AccessError): string {
  switch (code) {
    case 'email_confirmation_required': return 'Confirme seu e-mail antes de entrar.';
    case 'invalid_credentials': return 'E-mail ou senha incorretos. Use a conta que recebeu o convite.';
    case 'unauthorized': return 'Não foi possível confirmar seu acesso. Entre novamente.';
    case 'forbidden': return 'Você não tem acesso a esta ação.';
    case 'validation_error': return 'Revise as informações e tente novamente.';
    case 'conflict': return 'Não foi possível concluir com essas informações. Revise e tente novamente.';
    case 'invalid_state': return 'Seu acesso mudou. Volte e tente novamente.';
    case 'invalid_code': return 'Esse código não permite entrar. Confira com seu responsável e peça um novo código se precisar.';
    case 'insufficient_points': return 'Você ainda não tem pontos suficientes para essa recompensa.';
    case 'rate_limited': return 'Muitas tentativas. Aguarde antes de tentar novamente.';
    case 'unavailable': default: return 'Não foi possível concluir agora. Confira sua conexão e tente novamente.';
  }
}
