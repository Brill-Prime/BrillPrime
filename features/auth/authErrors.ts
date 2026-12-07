export type AuthErrorCategory =
  | 'already_registered'
  | 'email_not_confirmed'
  | 'verification_code_invalid'
  | 'verification_expired'
  | 'invalid_credentials'
  | 'invalid_email'
  | 'weak_password'
  | 'network'
  | 'timeout'
  | 'rate_limited'
  | 'server'
  | 'unknown';

export interface AuthErrorPresentation {
  category: AuthErrorCategory;
  title: string;
  message: string;
}

interface ErrorDetails {
  code?: unknown;
  message?: unknown;
  name?: unknown;
  status?: unknown;
}

export function mapAuthError(error: unknown): AuthErrorPresentation {
  const details = (typeof error === 'object' && error !== null
    ? error
    : {}) as ErrorDetails;
  const code = typeof details.code === 'string' ? details.code.toLowerCase() : '';
  const name = typeof details.name === 'string' ? details.name.toLowerCase() : '';
  const message =
    typeof details.message === 'string' ? details.message.toLowerCase() : '';
  const status = typeof details.status === 'number' ? details.status : 0;
  const searchable = `${code} ${name} ${message}`;

  if (
    /already registered|already exists|user_already_exists|email_exists/.test(
      searchable,
    )
  ) {
    return {
      category: 'already_registered',
      title: 'Account Exists',
      message: 'An account with this email already exists. Sign in instead or use a different email.',
    };
  }

  if (/email not confirmed|email_not_confirmed/.test(searchable)) {
    return {
      category: 'email_not_confirmed',
      title: 'Verify Your Email',
      message: 'Please verify your email using the link we sent before signing in.',
    };
  }

  if (
    /otp_expired|token_expired|expired.*(otp|token)|otp.*expired/.test(searchable)
  ) {
    return {
      category: 'verification_expired',
      title: 'Verification Expired',
      message: 'This verification code or link has expired. Request a new one and try again.',
    };
  }

  if (
    /invalid_otp|otp_invalid|token_hash_invalid|invalid.*(otp|token_hash)/.test(
      searchable,
    )
  ) {
    return {
      category: 'verification_code_invalid',
      title: 'Verification Failed',
      message: 'That verification code is incorrect. Check it and try again.',
    };
  }

  if (
    /invalid login credentials|invalid credentials|invalid_credentials/.test(
      searchable,
    )
  ) {
    return {
      category: 'invalid_credentials',
      title: 'Sign In Failed',
      message: 'That email and password do not match. Check them and try again.',
    };
  }

  if (/email_address_invalid|invalid email|email is invalid/.test(searchable)) {
    return {
      category: 'invalid_email',
      title: 'Check Your Email',
      message: 'Enter a valid email address and try again.',
    };
  }

  if (status === 429 || /rate.?limit|too many requests/.test(searchable)) {
    return {
      category: 'rate_limited',
      title: 'Please Wait',
      message: 'There have been too many attempts. Wait a little and try again.',
    };
  }

  if (status >= 500 || /server error|internal server|unexpected_failure/.test(searchable)) {
    return {
      category: 'server',
      title: 'Service Temporarily Unavailable',
      message: 'We could not complete your request right now. Please try again shortly.',
    };
  }

  if (
    /weak_password|password.*(weak|short|at least)|password should/.test(
      searchable,
    )
  ) {
    return {
      category: 'weak_password',
      title: 'Choose a Stronger Password',
      message: 'Your password does not meet the requirements. Use at least 6 characters and try again.',
    };
  }

  if (
    /timeout|timed out|aborterror|aborted/.test(searchable) ||
    name.includes('timeout')
  ) {
    return {
      category: 'timeout',
      title: 'Request Timed Out',
      message: 'The request took too long. Check your connection and try again.',
    };
  }

  if (
    /fetch failed|network|connection|unable to resolve host|dns|offline/.test(
      searchable,
    ) ||
    name.includes('retryablefetch')
  ) {
    return {
      category: 'network',
      title: 'Connection Problem',
      message: 'We could not reach the service. Check your internet connection and try again.',
    };
  }

  return {
    category: 'unknown',
    title: 'Something Went Wrong',
    message: 'We could not complete your request. Please try again. If the problem continues, contact support.',
  };
}

export function logAuthError(context: string, error: unknown): void {
  if (__DEV__) {
    console.error(`[Auth] ${context}`, mapAuthError(error).category);
  }
}
