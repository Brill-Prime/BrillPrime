import { getGuardDestination, getGuardRedirect } from '../features/auth/routeGuard';
import {
  normalizeEmail,
  validateEmail,
  validatePasswordResetForm,
  validateSignInForm,
  validateSignUpForm,
  validateSignupOtp,
} from '../features/auth/authValidation';
import {
  normalizeSupabaseAnonKey,
  normalizeSupabaseUrl,
} from '../lib/supabaseConfig';
import { resolveProfileRole } from '../features/auth/authRole';
import { logAuthError, mapAuthError } from '../features/auth/authErrors';
import { isPasswordRecoveryRedirect } from '../features/auth/authRecovery';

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
        verificationStatus: 'approved',
      }),
    ).toBe('/app-entry');
  });

  it('does not trust a session that has no database role', () => {
    expect(
      getGuardDestination({
        hasSession: true,
        onboardingCompleted: true,
        role: null,
        verificationStatus: null,
      }),
    ).toBe('/auth/role-selection');
  });

  it.each(['consumer', 'merchant', 'driver'] as const)(
    'routes a valid %s session to app entry',
    (role) => {
      const verificationStatus = role === 'consumer' ? 'not_required' : 'approved';
      expect(
        getGuardDestination({
          hasSession: true,
          onboardingCompleted: true,
          role,
          verificationStatus,
        }),
      ).toBe('/app-entry');
    },
  );

  it.each(['merchant', 'driver'] as const)(
    'routes a pending %s account to app entry',
    (role) => {
      expect(
        getGuardDestination({
          hasSession: true,
          onboardingCompleted: true,
          role,
          verificationStatus: 'pending',
        }),
      ).toBe('/app-entry');
    },
  );

  it.each([
    ['merchant', '/home/merchant'],
    ['merchant', '/dashboard/merchant'],
    ['merchant', '/merchant/inventory'],
    ['driver', '/home/driver'],
    ['driver', '/dashboard/driver'],
    ['driver', '/orders/driver-orders'],
  ] as const)(
    'allows a pending %s account to access %s',
    (role, path) => {
      expect(
        getGuardRedirect(path, {
          hasSession: true,
          onboardingCompleted: true,
          role,
          verificationStatus: 'pending',
        }),
      ).toBeNull();
    },
  );

  it.each(['merchant', 'driver'] as const)(
    'sends a pending %s account from auth and onboarding routes to app entry',
    (role) => {
      const state = {
        hasSession: true,
        onboardingCompleted: true,
        role,
        verificationStatus: 'pending',
      } as const;

      expect(getGuardRedirect('/auth/signin', state)).toBe('/app-entry');
      expect(getGuardRedirect('/onboarding/screen1', state)).toBe('/app-entry');
      expect(getGuardRedirect('/auth/reset-password', state)).toBeNull();
    },
  );

  it.each(['merchant', 'driver'] as const)(
    'keeps a %s account with unknown verification status gated',
    (role) => {
      expect(
        getGuardDestination({
          hasSession: true,
          onboardingCompleted: true,
          role,
          verificationStatus: null,
        }),
      ).toBe('/auth/verification-pending');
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

  it.each([
    '/home/consumer',
    '/home/merchant',
    '/home/driver',
    '/dashboard/consumer',
    '/dashboard/merchant',
    '/dashboard/driver',
  ])('keeps an authorized user on the role experience route %s', (path) => {
    expect(
      getGuardRedirect(path, {
        hasSession: true,
        onboardingCompleted: true,
        role: 'consumer',
        verificationStatus: 'not_required',
      }),
    ).toBeNull();
  });

  it.each(['/cart', '/commodity/123'])(
    'allows a consumer to access shopping route %s',
    (path) => {
      expect(
        getGuardRedirect(path, {
          hasSession: true,
          onboardingCompleted: true,
          role: 'consumer',
          verificationStatus: 'not_required',
        }),
      ).toBeNull();
    },
  );

  it.each(['merchant', 'driver'] as const)(
    'keeps %s users out of consumer shopping routes',
    (role) => {
      expect(
        getGuardRedirect('/cart', {
          hasSession: true,
          onboardingCompleted: true,
          role,
          verificationStatus: 'approved',
        }),
      ).toBe('/app-entry');
    },
  );

  it.each([
    '/support',
    '/support/tickets',
    '/support/tickets/new',
    '/messages',
    '/messages/new-chat',
    '/chat',
    '/chat/conversation-id',
  ])('allows an authorized user to open support/chat route %s', (path) => {
    expect(
      getGuardRedirect(path, {
        hasSession: true,
        onboardingCompleted: true,
        role: 'consumer',
        verificationStatus: 'not_required',
      }),
    ).toBeNull();
  });

  it.each(['merchant', 'driver'] as const)(
    'keeps pending %s accounts out of support/chat routes',
    (role) => {
      expect(
        getGuardRedirect('/messages', {
          hasSession: true,
          onboardingCompleted: true,
          role,
          verificationStatus: 'pending',
        }),
      ).toBe('/app-entry');
    },
  );

  it('keeps pending merchant accounts out of consumer shopping routes', () => {
    expect(
      getGuardRedirect('/commodity/123', {
        hasSession: true,
        onboardingCompleted: true,
        role: 'merchant',
        verificationStatus: 'pending',
      }),
    ).toBe('/app-entry');
  });

  it('redirects signed-out users away from role experience routes', () => {
    expect(
      getGuardRedirect('/home/consumer', {
        hasSession: false,
        onboardingCompleted: true,
        role: null,
      }),
    ).toBe('/auth/role-selection');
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

  it('does not redirect away from the password recovery route', () => {
    expect(
      getGuardRedirect('/auth/reset-password', {
        hasSession: true,
        onboardingCompleted: true,
        role: 'consumer',
        verificationStatus: 'not_required',
      }),
    ).toBeNull();
  });

  it.each([
    ['consumer', 'not_required', '/profile'],
    ['consumer', 'not_required', '/profile/consumer-edit'],
    ['merchant', 'approved', '/profile'],
    ['merchant', 'approved', '/profile/edit'],
    ['driver', 'approved', '/profile'],
    ['driver', 'approved', '/profile/consumer-edit'],
  ] as const)('allows an authenticated %s user to open %s', (role, verificationStatus, path) => {
    expect(
      getGuardRedirect(path, {
        hasSession: true,
        onboardingCompleted: true,
        role,
        verificationStatus,
      }),
    ).toBeNull();
  });

  it('keeps profile routes protected from signed-out users', () => {
    expect(
      getGuardRedirect('/profile', {
        hasSession: false,
        onboardingCompleted: true,
        role: null,
      }),
    ).toBe('/auth/role-selection');
  });

  it.each([
    ['consumer', 'not_required', '/profile/edit'],
    ['driver', 'approved', '/profile/edit'],
    ['merchant', 'approved', '/profile/consumer-edit'],
  ] as const)('returns a mismatched %s edit route to the profile screen', (role, verificationStatus, path) => {
    expect(
      getGuardRedirect(path, {
        hasSession: true,
        onboardingCompleted: true,
        role,
        verificationStatus,
      }),
    ).toBe('/profile');
  });
});

describe('auth error mapping', () => {
  it.each([
    [{ code: 'invalid_credentials' }, 'invalid_credentials'],
    [{ code: 'user_already_exists' }, 'already_registered'],
    [{ code: 'invalid_otp' }, 'verification_code_invalid'],
    [{ code: 'otp_expired' }, 'verification_expired'],
    [{ code: 'weak_password' }, 'weak_password'],
    [{ code: 'email_address_invalid' }, 'invalid_email'],
    [{ name: 'AuthRetryableFetchError', message: 'fetch failed' }, 'network'],
    [{ message: 'Request timed out' }, 'timeout'],
    [{ status: 503, message: 'temporary failure' }, 'server'],
    [{ message: 'sensitive internal implementation detail' }, 'unknown'],
  ] as const)('maps failures to safe category %s', (error, category) => {
    expect(mapAuthError(error).category).toBe(category);
  });

  it('never exposes raw server error text in the user-facing message', () => {
    const failure = mapAuthError({ status: 503, message: 'postgres password=secret' });
    expect(failure.message).not.toContain('postgres');
    expect(failure.message).not.toContain('secret');
  });

  it('logs only a safe error category, never raw auth details', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const sensitiveError = {
      code: 'unexpected_error',
      message: 'email=person@example.com token=secret password=hunter2',
    };

    try {
      logAuthError('Sign in failed', sensitiveError);
      expect(consoleError).toHaveBeenCalledWith('[Auth] Sign in failed', 'unknown');
      expect(consoleError).not.toHaveBeenCalledWith(
        expect.anything(),
        sensitiveError,
      );
    } finally {
      consoleError.mockRestore();
    }
  });
});

describe('sign-in profile role recovery', () => {
  it.each(['consumer', 'merchant', 'driver'] as const)(
    'keeps the existing %s role without invoking signup completion',
    async (role) => {
      const completeSignup = jest.fn();

      await expect(resolveProfileRole(role, completeSignup)).resolves.toBe(role);
      expect(completeSignup).not.toHaveBeenCalled();
    },
  );

  it('completes signup when the authenticated profile has no role', async () => {
    const completeSignup = jest.fn().mockResolvedValue({ role: 'merchant' });

    await expect(resolveProfileRole(null, completeSignup)).resolves.toBe('merchant');
    expect(completeSignup).toHaveBeenCalledTimes(1);
  });

  it('does not overwrite an unsupported non-null role', async () => {
    const completeSignup = jest.fn();

    await expect(resolveProfileRole('unexpected', completeSignup)).rejects.toThrow(
      'Your account role is not available. Please contact support.',
    );
    expect(completeSignup).not.toHaveBeenCalled();
  });

  it('rejects signup completion responses without a supported role', async () => {
    await expect(
      resolveProfileRole(null, async () => ({ role: 'unexpected' })),
    ).rejects.toThrow('Your account role is not available. Please contact support.');
  });
});

describe('auth form validation', () => {
  const validSignUp = {
    fullName: 'Taylor Example',
    email: 'taylor@example.com',
    phone: '1234567890',
    password: 'StrongPass1!',
    confirmPassword: 'StrongPass1!',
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
      'Password must be at least 12 characters',
    );
    expect(validateSignUpForm({ ...validSignUp, confirmPassword: 'different' })).toBe(
      'Passwords do not match',
    );
  });

  it('normalizes email casing and whitespace and rejects input beyond limits', () => {
    expect(normalizeEmail('  Taylor@Example.com ')).toBe('taylor@example.com');
    expect(validateSignInForm('  Taylor@Example.com ', 'password')).toBeNull();
    expect(validateSignUpForm({ ...validSignUp, fullName: 'x'.repeat(101) })).toBe(
      'Your name must be 100 characters or fewer',
    );
    expect(validateSignInForm('taylor@example.com', 'x'.repeat(129))).toBe(
      'Password must be 128 characters or fewer',
    );
  });

  it('accepts only six numeric signup verification digits', () => {
    expect(validateSignupOtp('123456')).toBeNull();
    expect(validateSignupOtp('')).toBe('Please enter the 6-digit verification code');
    expect(validateSignupOtp('12345')).toBe('Please enter the 6-digit verification code');
    expect(validateSignupOtp('12345x')).toBe('Please enter the 6-digit verification code');
    expect(validateSignupOtp('1234567')).toBe('Please enter the 6-digit verification code');
  });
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

describe('auth form validation', () => {
  it('validates sign-in credentials and password-reset email', () => {
    expect(validateSignInForm('taylor@example.com', 'password')).toBeNull();
    expect(validateSignInForm('invalid', 'password')).toBe(
      'Please enter a valid email address',
    );
    expect(validateSignInForm('', '')).toBe('Please fill in all fields');
    expect(validateEmail('taylor@example.com')).toBeNull();
    expect(validateEmail('')).toBe('Please enter your email address');
  });

  it('validates password-reset rules and confirmation', () => {
    expect(validatePasswordResetForm('StrongPass1!', 'StrongPass1!')).toBeNull();
    expect(validatePasswordResetForm('', '')).toBe('Please enter a new password');
    expect(validatePasswordResetForm('short', 'short')).toBe(
      'Password must be at least 12 characters',
    );
    expect(validatePasswordResetForm('StrongPass1!', 'Different1!')).toBe(
      'Passwords do not match',
    );
    expect(validatePasswordResetForm('x'.repeat(129), 'x'.repeat(129))).toBe(
      'Password must be 128 characters or fewer',
    );
  });
});

describe('password recovery redirects', () => {
  it.each([
    'brillprime://auth/reset-password?flow=password-reset&code=abc',
    'brillprime://auth/reset-password?token_hash=abc&type=recovery',
    'brillprime://auth/reset-password#access_token=abc&refresh_token=def&type=recovery',
    'brillprime://auth/reset-password?error=access_denied',
  ])('recognizes recovery callback %s', (url) => {
    expect(isPasswordRecoveryRedirect(url)).toBe(true);
  });

  it('does not classify a sign-in link as a password recovery callback', () => {
    expect(isPasswordRecoveryRedirect('brillprime://auth/signin?code=abc')).toBe(
      false,
    );
  });
});
