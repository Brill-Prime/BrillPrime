export interface SignUpFormValues {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}

export const MAX_AUTH_NAME_LENGTH = 100;
export const MAX_AUTH_EMAIL_LENGTH = 254;
export const MAX_AUTH_PASSWORD_LENGTH = 128;
export const MAX_AUTH_PHONE_LENGTH = 11;
export const MIN_AUTH_PASSWORD_LENGTH = 12;
export const SIGNUP_OTP_LENGTH = 6;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateSignUpForm(values: SignUpFormValues): string | null {
  const fullName = values.fullName.trim();
  const email = normalizeEmail(values.email);
  const phone = values.phone.trim();

  if (!fullName) {
    return 'Please enter your full name';
  }

  if (fullName.length > MAX_AUTH_NAME_LENGTH) {
    return `Your name must be ${MAX_AUTH_NAME_LENGTH} characters or fewer`;
  }

  const emailError = validateEmail(email);
  if (emailError) {
    return emailError;
  }

  if (!/^\d{10,11}$/.test(phone)) {
    return 'Please enter a valid phone number';
  }

  if (values.password.length < MIN_AUTH_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_AUTH_PASSWORD_LENGTH} characters`;
  }

  if (values.password.length > MAX_AUTH_PASSWORD_LENGTH) {
    return `Password must be ${MAX_AUTH_PASSWORD_LENGTH} characters or fewer`;
  }

  if (
    !/[a-z]/.test(values.password) ||
    !/[A-Z]/.test(values.password) ||
    !/\d/.test(values.password) ||
    !/[^A-Za-z0-9]/.test(values.password)
  ) {
    return 'Password must include uppercase, lowercase, number, and symbol';
  }

  if (values.password !== values.confirmPassword) {
    return 'Passwords do not match';
  }

  return null;
}

export function validateSignInForm(email: string, password: string): string | null {
  if (!normalizeEmail(email) || !password) {
    return 'Please fill in all fields';
  }

  const emailError = validateEmail(email);
  if (emailError) {
    return emailError;
  }

  if (password.length > MAX_AUTH_PASSWORD_LENGTH) {
    return `Password must be ${MAX_AUTH_PASSWORD_LENGTH} characters or fewer`;
  }

  return null;
}

export function validatePasswordResetForm(
  password: string,
  confirmPassword: string,
): string | null {
  if (!password) {
    return 'Please enter a new password';
  }

  if (password.length < MIN_AUTH_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_AUTH_PASSWORD_LENGTH} characters`;
  }

  if (password.length > MAX_AUTH_PASSWORD_LENGTH) {
    return `Password must be ${MAX_AUTH_PASSWORD_LENGTH} characters or fewer`;
  }

  if (
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/\d/.test(password) ||
    !/[^A-Za-z0-9]/.test(password)
  ) {
    return 'Password must include uppercase, lowercase, number, and symbol';
  }

  if (password !== confirmPassword) {
    return 'Passwords do not match';
  }

  return null;
}

export function validateEmail(email: string): string | null {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) {
    return 'Please enter your email address';
  }

  if (normalizedEmail.length > MAX_AUTH_EMAIL_LENGTH) {
    return `Email must be ${MAX_AUTH_EMAIL_LENGTH} characters or fewer`;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return 'Please enter a valid email address';
  }

  return null;
}

export function validateSignupOtp(token: string): string | null {
  if (token.length !== SIGNUP_OTP_LENGTH || !/^\d+$/.test(token)) {
    return `Please enter the ${SIGNUP_OTP_LENGTH}-digit verification code`;
  }

  return null;
}
