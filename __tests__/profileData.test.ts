import {
  joinFullName,
  mapProfileRow,
  splitFullName,
  validateProfileFields,
  type ProfileRow,
} from '../lib/profileMapping';

const profileRow: ProfileRow = {
  id: 'user-123',
  full_name: 'Taylor Example',
  phone: '+1 (555) 123-4567',
  role: 'consumer',
  verification_status: 'not_required',
  date_of_birth: '1990-02-14',
  gender: 'prefer_not_to_say',
  avatar_path: 'user-123/avatar.jpg',
  social_links: {},
  created_at: '2026-01-01T00:00:00.000Z',
};

describe('profile data mapping', () => {
  it('splits and rejoins the existing full_name field without losing multiword surnames', () => {
    const names = splitFullName('Taylor Example Person');
    expect(names).toEqual({ firstName: 'Taylor', lastName: 'Example Person' });
    expect(joinFullName(names.firstName, names.lastName)).toBe('Taylor Example Person');
  });

  it('maps database profile values and the authenticated email to the screen model', () => {
    expect(mapProfileRow(profileRow, 'taylor@example.com', 'https://signed/avatar')).toEqual({
      id: 'user-123',
      full_name: 'Taylor Example',
      phone: '+1 (555) 123-4567',
      role: 'consumer',
      verification_status: 'not_required',
      date_of_birth: '1990-02-14',
      gender: 'prefer_not_to_say',
      avatar_path: 'user-123/avatar.jpg',
      avatar_url: 'https://signed/avatar',
      social_links: {},
      created_at: '2026-01-01T00:00:00.000Z',
      email: 'taylor@example.com',
    });
  });
});

describe('profile validation', () => {
  const validProfile = {
    firstName: 'Taylor',
    lastName: 'Example',
    email: 'taylor@example.com',
    phone: '+1 (555) 123-4567',
    dateOfBirth: '14/02/1990',
    gender: 'female',
  };

  it('accepts valid details and an optional empty date of birth', () => {
    expect(validateProfileFields(validProfile)).toBeNull();
    expect(validateProfileFields({ ...validProfile, dateOfBirth: '' })).toBeNull();
  });

  it.each([
    [{ ...validProfile, firstName: ' ' }],
    [{ ...validProfile, lastName: ' ' }],
    [{ ...validProfile, email: 'not-an-email' }],
    [{ ...validProfile, phone: '12' }],
    [{ ...validProfile, dateOfBirth: '31/02/1990' }],
    [{ ...validProfile, firstName: 'x'.repeat(101), lastName: 'y' }],
  ])('rejects invalid profile data', (profile) => {
    expect(validateProfileFields(profile)).toEqual(expect.any(String));
  });
});
