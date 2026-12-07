export interface SignUpFormValues {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}

export function validateSignUpForm(values: SignUpFormValues): string | null {
  if (!values.fullName.trim()) {
    return 'Please enter your full name';
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    return 'Please enter a valid email address';
  }

  if (values.phone.trim().length < 10) {
    return 'Please enter a valid phone number';
  }

  if (values.password.length < 6) {
    return 'Password must be at least 6 characters';
  }

  if (values.password !== values.confirmPassword) {
    return 'Passwords do not match';
  }

  return null;
}

export function validateSignInForm(email: string, password: string): string | null {
  if (!email.trim() || !password) {
    return 'Please fill in all fields';
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return 'Please enter a valid email address';
  }

  return null;
}

export function validateEmail(email: string): string | null {
  if (!email.trim()) {
    return 'Please enter your email address';
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return 'Please enter a valid email address';
  }

  return null;
}
