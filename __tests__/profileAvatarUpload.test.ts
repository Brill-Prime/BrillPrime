import { ImageManipulator } from 'expo-image-manipulator';
import { supabase } from '../lib/supabase';
import { uploadCurrentAvatar } from '../lib/profileData';

jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: jest.fn() },
  SaveFormat: { JPEG: 'jpeg' },
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getSession: jest.fn() },
    storage: { from: jest.fn() },
  },
}));

describe('profile avatar upload', () => {
  const storageBucket = { upload: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    (supabase!.auth.getSession as jest.Mock).mockResolvedValue({
      data: { session: { user: { id: 'user-id' } } },
      error: null,
    });
    (supabase!.storage.from as jest.Mock).mockReturnValue(storageBucket);

    const saveAsync = jest.fn().mockResolvedValue({ uri: 'file:///compressed.jpg' });
    (ImageManipulator.manipulate as jest.Mock).mockReturnValue({
      renderAsync: jest.fn().mockResolvedValue({ saveAsync }),
    });
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(new Blob(['image'], { type: 'text/plain' })),
    );
    storageBucket.upload.mockResolvedValue({ data: { path: 'user-id/avatar.jpg' }, error: null });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('uploads the compressed avatar with a normalized JPEG Blob type', async () => {
    await expect(uploadCurrentAvatar('file:///original.png')).resolves.toMatch(
      /^user-id\/\d+-[a-z0-9]+\.jpg$/,
    );

    expect(storageBucket.upload).toHaveBeenCalledWith(
      expect.stringMatching(/^user-id\/\d+-[a-z0-9]+\.jpg$/),
      expect.objectContaining({ type: 'image/jpeg' }),
      { contentType: 'image/jpeg', upsert: false },
    );
  });
});
