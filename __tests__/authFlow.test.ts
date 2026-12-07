import { getGuardDestination, getGuardRedirect } from '../lib/routeGuard';
import {
  validateEmail,
  validateSignInForm,
  validateSignUpForm,
} from '../lib/authValidation';
import {
  normalizeSupabaseAnonKey,
  normalizeSupabaseUrl,
} from '../lib/supabaseConfig';

describe('startup route guard', () => {
  it('shows onboarding for a fresh install', () => {
    expect(
      getGuardDestination({
        hasSession: false,
        onboardingCompleted: false,
        role: null,
      }),
    ).toBe('/onboarding/screen1');
  });

  it('sends a completed onboarding flow without a session to role selection', () => {
    expect(
      getGuardDestination({
        hasSession: false,
        onboardingCompleted: true,
        role: null,
      }),
    ).toBe('/auth/role-selection');
  });

  it('sends a valid session with a database role to the app entry', () => {
    expect(
      getGuardDestination({
        hasSession: true,
        onboardingCompleted: false,
        role: 'merchant',
      }),
    ).toBe('/app-entry');
  });

  it('does not trust a session that has no database role', () => {
    expect(
      getGuardDestination({
        hasSession: true,
        onboardingCompleted: true,
        role: null,
      }),
    ).toBe('/auth/role-selection');
  });

  it.each(['consumer', 'merchant', 'driver'] as const)(
    'routes a valid %s session to app entry',
    (role) => {
      expect(
        getGuardDestination({
          hasSession: true,
          onboardingCompleted: true,
          role,
        }),
      ).toBe('/app-entry');
    },
  );

  it('allows auth routes after onboarding but redirects app routes without a session', () => {
    const state = {
      hasSession: false,
      onboardingCompleted: true,
      role: null,
    } as const;

    expect(getGuardRedirect('/auth/signin', state)).toBeNull();
    expect(getGuardRedirect('/app-entry', state)).toBe('/auth/role-selection');
  });

  it('keeps the splash route mounted until its startup decision is ready', () => {
    expect(
      getGuardRedirect('/index', {
        hasSession: false,
        onboardingCompleted: false,
        role: null,
      }),
    ).toBeNull();
  });
});

describe('auth form validation', () => {
  const validSignUp = {
    fullName: 'Taylor Example',
    email: 'taylor@example.com',
    phone: '1234567890',
    password: 'strongpass',
    confirmPassword: 'strongpass',
  };

  it('accepts a complete signup form and rejects invalid required fields', () => {
    expect(validateSignUpForm(validSignUp)).toBeNull();
    expect(validateSignUpForm({ ...validSignUp, fullName: ' ' })).toBe(
      'Please enter your full name',
    );
    expect(validateSignUpForm({ ...validSignUp, email: 'invalid' })).toBe(
      'Please enter a valid email address',
    );
    expect(validateSignUpForm({ ...validSignUp, phone: '123' })).toBe(
      'Please enter a valid phone number',
    );
    expect(validateSignUpForm({ ...validSignUp, password: '12345' })).toBe(
      'Password must be at least 6 characters',
    );
    expect(validateSignUpForm({ ...validSignUp, confirmPassword: 'different' })).toBe(
      'Passwords do not match',
    );
  });

  describe('Supabase public configuration normalization', () => {
    it('accepts a quoted HTTPS URL and trims its trailing slash', () => {
      expect(normalizeSupabaseUrl(' "https://project.supabase.co/" ')).toBe(
        'https://project.supabase.co',
      );
    });

    it('rejects invalid URLs and non-local insecure URLs', () => {
      expect(normalizeSupabaseUrl('not-a-url')).toBeNull();
      expect(normalizeSupabaseUrl('http://project.supabase.co')).toBeNull();
    });

    it('trims whitespace and surrounding quotes from the anonymous key', () => {
      expect(normalizeSupabaseAnonKey(' "public-key" ')).toBe('public-key');
      expect(normalizeSupabaseAnonKey('  ')).toBeNull();
    });
  });

  it('validates sign-in credentials and password-reset email', () => {
    expect(validateSignInForm('taylor@example.com', 'password')).toBeNull();
    expect(validateSignInForm('invalid', 'password')).toBe(
      'Please enter a valid email address',
    );
    expect(validateSignInForm('', '')).toBe('Please fill in all fields');
    expect(validateEmail('taylor@example.com')).toBeNull();
    expect(validateEmail('')).toBe('Please enter your email address');
  });
});
