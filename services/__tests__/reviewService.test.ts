jest.mock('../../lib/supabase', () => ({
  supabase: { rpc: jest.fn() },
}));

import { supabase } from '../../lib/supabase';
import { reviewService } from '../reviewService';

const mockRpc = supabase?.rpc as jest.Mock;

describe('reviewService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('maps public review fields without exposing reviewer identifiers', async () => {
    mockRpc.mockResolvedValue({
      data: [{
        id: 'review-id',
        rating: 4,
        comment: 'Good quality',
        reviewer_first_name: 'Alex',
        created_at: '2026-12-13T10:00:00Z',
      }],
      error: null,
    });

    await expect(reviewService.getReviews({ type: 'product', id: 'product-id' })).resolves.toEqual([
      {
        id: 'review-id',
        rating: 4,
        comment: 'Good quality',
        reviewerFirstName: 'Alex',
        createdAt: '2026-12-13T10:00:00Z',
      },
    ]);
    expect(mockRpc).toHaveBeenCalledWith('get_reviews', {
      p_target_type: 'product',
      p_target_id: 'product-id',
      p_limit: 20,
      p_offset: 0,
    });
  });

  it('submits a trimmed review without accepting a client-supplied reviewer ID', async () => {
    mockRpc.mockResolvedValue({ data: 'review-id', error: null });

    await expect(reviewService.submitReview(
      { type: 'merchant', id: 'merchant-id' },
      { rating: 5, comment: '  Great service  ' },
    )).resolves.toBe('review-id');

    expect(mockRpc).toHaveBeenCalledWith('submit_review', {
      p_target_type: 'merchant',
      p_target_id: 'merchant-id',
      p_rating: 5,
      p_comment: 'Great service',
    });
  });

  it('loads aggregate and current-user review data through the safe RPCs', async () => {
    mockRpc
      .mockResolvedValueOnce({
        data: [{ average_rating: 4.25, review_count: 12 }],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [{
          id: 'my-review-id',
          rating: 5,
          comment: 'Excellent',
          updated_at: '2026-12-13T11:00:00Z',
        }],
        error: null,
      });

    await expect(reviewService.getSummary({ type: 'merchant', id: 'merchant-id' }))
      .resolves.toEqual({ averageRating: 4.25, reviewCount: 12 });
    await expect(reviewService.getMyReview({ type: 'merchant', id: 'merchant-id' }))
      .resolves.toEqual({
        id: 'my-review-id',
        rating: 5,
        comment: 'Excellent',
        updatedAt: '2026-12-13T11:00:00Z',
      });
    expect(mockRpc).toHaveBeenNthCalledWith(1, 'get_review_summary', {
      p_target_type: 'merchant',
      p_target_id: 'merchant-id',
    });
    expect(mockRpc).toHaveBeenNthCalledWith(2, 'get_my_review', {
      p_target_type: 'merchant',
      p_target_id: 'merchant-id',
    });
  });

  it('surfaces database errors instead of returning empty review data', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'not authenticated' } });

    await expect(reviewService.getReviews({ type: 'merchant', id: 'merchant-id' }))
      .rejects.toThrow('not authenticated');
  });

  it('rejects invalid ratings before making a request', async () => {
    await expect(reviewService.submitReview(
      { type: 'product', id: 'product-id' },
      { rating: 5.5, comment: 'Good' },
    )).rejects.toThrow('Choose a rating from 1 to 5.');

    expect(mockRpc).not.toHaveBeenCalled();
  });
});
