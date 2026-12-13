import { isAtLeastAge, isValidKycDate, validateKycDocument } from '../lib/kycValidation';

describe('KYC validation', () => {
  it('requires an exact ISO date', () => {
    expect(isValidKycDate('1990-01-01')).toBe(true);
    expect(isValidKycDate('01/01/1990')).toBe(false);
  });

  it('enforces the 18 year minimum', () => {
    expect(isAtLeastAge('2000-01-01', 18)).toBe(true);
    expect(isAtLeastAge('2020-01-01', 18)).toBe(false);
  });

  it('rejects oversize and unsupported documents', () => {
    expect(validateKycDocument({ type: 'text/plain', size: 1 }).isValid).toBe(false);
    expect(validateKycDocument({ type: 'image/jpeg', size: 5 * 1024 * 1024 + 1 }).isValid).toBe(false);
    expect(validateKycDocument({ type: 'application/pdf', size: 1024 }).isValid).toBe(true);
  });
});
