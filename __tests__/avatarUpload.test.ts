import { ImageManipulator } from 'expo-image-manipulator';
import { supabase } from '../lib/supabase';
import { uploadCurrentAvatar } from '../lib/profileData';

jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn().mockResolvedValue({
        data: { session: { user: { id: 'user-123' } } },
        error: null,
      }),
    },
    storage: {
      from: jest.fn().mockReturnValue({
        upload: jest.fn().mockResolvedValue({ error: null }),
      }),
    },
  },
}));

jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: jest.fn() },
  SaveFormat: { JPEG: 'jpeg' },
}));

const mockedSupabase = supabase as NonNullable<typeof supabase>;
const mockManipulate = jest.mocked(ImageManipulator.manipulate);
const mockStorageFrom = mockedSupabase.storage.from as jest.Mock;
const mockGetSession = mockedSupabase.auth.getSession as jest.Mock;

describe('profile avatar upload', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('resizes and compresses a selected photo before uploading it as JPEG', async () => {
    const saveAsync = jest.fn().mockResolvedValue({ uri: 'file://compressed.jpg' });
    const upload = jest.fn().mockResolvedValue({ error: null });
    mockManipulate.mockReturnValue({
      renderAsync: jest.fn().mockResolvedValue({ saveAsync }),
    } as ReturnType<typeof ImageManipulator.manipulate>);
    mockStorageFrom.mockReturnValue({ upload });
    global.fetch = jest.fn().mockResolvedValue({
      blob: jest.fn().mockResolvedValue(new Blob(['compressed-image'])),
    }) as typeof fetch;

    await uploadCurrentAvatar('file://large-photo.jpg');

    expect(mockGetSession).toHaveBeenCalled();
    expect(mockManipulate).toHaveBeenCalledWith('file://large-photo.jpg', {
      maxWidth: 1024,
      maxHeight: 1024,
    });
    expect(saveAsync).toHaveBeenCalledWith({ compress: 0.7, format: 'jpeg' });
    expect(upload).toHaveBeenCalledWith(
      expect.stringMatching(/^user-123\/.+\.jpg$/),
      expect.any(Blob),
      { contentType: 'image/jpeg', upsert: false },
    );
  });

  it('rejects compressed images that still exceed the storage limit', async () => {
    const saveAsync = jest.fn().mockResolvedValue({ uri: 'file://compressed.jpg' });
    mockManipulate.mockReturnValue({
      renderAsync: jest.fn().mockResolvedValue({ saveAsync }),
    } as ReturnType<typeof ImageManipulator.manipulate>);
    global.fetch = jest.fn().mockResolvedValue({
      blob: jest.fn().mockResolvedValue(new Blob([new Uint8Array(5 * 1024 * 1024 + 1)])),
    }) as typeof fetch;

    await expect(uploadCurrentAvatar('file://large-photo.jpg')).rejects.toThrow(
      'Choose an image smaller than 5 MB.',
    );
    expect(mockStorageFrom).not.toHaveBeenCalled();
  });
});
