import { supabase } from '../../lib/supabase';
import { commodityService, isValidCommodityId } from '../commodityService';

jest.mock('../../lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    auth: { getSession: jest.fn() },
    storage: { from: jest.fn() },
  },
}));

jest.mock('../authService', () => ({
  authService: {},
}));

describe('commodity UUID validation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each(['1', '3', 'sample_1', 'merchant_1'])('rejects placeholder ID %s before querying Supabase', async (id) => {
    expect(isValidCommodityId(id)).toBe(false);
    await expect(commodityService.getCommodityById(id)).resolves.toEqual({
      success: false,
      error: 'A valid commodity ID is required',
    });
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('accepts a UUID-shaped commodity ID', () => {
    expect(isValidCommodityId('123e4567-e89b-12d3-a456-426614174000')).toBe(true);
  });
});

describe('commodity creation', () => {
  const merchantQuery = {
    select: jest.fn(),
    eq: jest.fn(),
    single: jest.fn(),
  };
  const productQuery = {
    insert: jest.fn(),
    select: jest.fn(),
    single: jest.fn(),
  };
  const storageBucket = {
    upload: jest.fn(),
    getPublicUrl: jest.fn(),
    remove: jest.fn(),
  };
  const formData = {
    name: 'Rice',
    description: 'Long grain rice',
    category: 'groceries',
    unit: 'kg',
    price: '10',
    availableQuantity: '5',
    minOrderQuantity: '1',
    images: ['file:///rice.jpg'],
    imageMimeType: 'image/jpeg',
    specifications: {},
    tags: [],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    merchantQuery.select.mockReturnValue(merchantQuery);
    merchantQuery.eq.mockReturnValue(merchantQuery);
    merchantQuery.single.mockResolvedValue({ data: { id: 'merchant-id' }, error: null });
    productQuery.insert.mockReturnValue(productQuery);
    productQuery.select.mockReturnValue(productQuery);
    productQuery.single.mockResolvedValue({ data: null, error: { message: 'Insert denied' } });
    (supabase?.from as jest.Mock).mockImplementation((table: string) => (
      table === 'merchants' ? merchantQuery : productQuery
    ));
    (supabase?.auth.getSession as jest.Mock).mockResolvedValue({
      data: { session: { user: { id: 'user-id' } } },
      error: null,
    });
    storageBucket.upload.mockResolvedValue({ data: { path: 'user-id/commodities/rice.jpg' }, error: null });
    storageBucket.getPublicUrl.mockImplementation((path: string) => ({
      data: {
        publicUrl: `https://example.test/storage/v1/object/public/product-images/${path}`,
      },
    }));
    storageBucket.remove.mockResolvedValue({ data: [], error: null });
    (supabase?.storage.from as jest.Mock).mockReturnValue(storageBucket);
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(new Blob(['image'], { type: 'image/jpeg' })));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('does not create a product when a selected image cannot be uploaded', async () => {
    storageBucket.upload.mockResolvedValueOnce({
      data: null,
      error: { message: 'Bucket not found' },
    });

    await expect(commodityService.createCommodity(formData)).resolves.toEqual({
      success: false,
      error: 'Bucket not found',
    });
    expect(supabase?.from).not.toHaveBeenCalledWith('products');
  });

  it('normalizes a text/plain image blob using the picker MIME type', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(new Blob(['image'], { type: 'text/plain' }), {
        headers: { 'content-type': 'text/plain' },
      }),
    );

    await expect(
      commodityService.uploadImage('file:///rice.jpg', 'commodity-id', 'image/jpeg'),
    ).resolves.toEqual({
      success: true,
      url: expect.stringContaining('/product-images/'),
    });

    expect(storageBucket.upload).toHaveBeenCalledWith(
      expect.stringMatching(/^user-id\/commodities\/commodity-id_\d+\.jpg$/),
      expect.objectContaining({ type: 'image/jpeg' }),
      { contentType: 'image/jpeg', upsert: false },
    );
  });

  it('rejects unsupported image MIME types before attempting storage upload', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(new Blob(['text'], { type: 'text/plain' }), {
        headers: { 'content-type': 'text/plain' },
      }),
    );

    await expect(
      commodityService.uploadImage('file:///document.txt', 'commodity-id', 'text/plain'),
    ).resolves.toEqual({
      success: false,
      error: 'Unsupported image format. Select a JPEG, PNG, WebP, or HEIC image.',
    });
    expect(storageBucket.upload).not.toHaveBeenCalled();
  });

  it('explains merchant eligibility when Storage RLS rejects an image upload', async () => {
    storageBucket.upload.mockResolvedValueOnce({
      data: null,
      error: { message: 'new row violates row-level security policy' },
    });

    await expect(
      commodityService.uploadImage('file:///rice.jpg', 'commodity-id', 'image/jpeg'),
    ).resolves.toEqual({
      success: false,
      error: 'Storage denied this image upload. The signed-in account must have an active merchant profile and approved verification. If it is already approved, sign out and back in to refresh the session.',
    });
  });

  it('removes an uploaded image when product insertion fails', async () => {
    await expect(commodityService.createCommodity(formData)).resolves.toEqual({
      success: false,
      error: 'Insert denied',
    });

    expect(storageBucket.upload).toHaveBeenCalledWith(
      expect.stringMatching(/^user-id\/commodities\/commodity_\d+_\d+\.jpg$/),
      expect.any(Blob),
      { contentType: 'image/jpeg', upsert: false },
    );
    expect(storageBucket.remove).toHaveBeenCalledWith([
      expect.stringMatching(/^user-id\/commodities\/commodity_\d+_\d+\.jpg$/),
    ]);
  });
});
