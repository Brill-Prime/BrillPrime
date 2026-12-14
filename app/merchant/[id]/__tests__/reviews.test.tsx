import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import MerchantReviewsScreen from '../reviews';
import { reviewService } from '../../../../services/reviewService';

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'merchant-id' }),
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

jest.mock('../../../../services/reviewService', () => ({
  reviewService: {
    getReviews: jest.fn(),
    getSummary: jest.fn(),
    getMyReview: jest.fn(),
    submitReview: jest.fn(),
  },
}));

const mockGetReviews = jest.mocked(reviewService.getReviews);
const mockGetSummary = jest.mocked(reviewService.getSummary);
const mockGetMyReview = jest.mocked(reviewService.getMyReview);

function createReview(index: number) {
  return {
    id: `review-${index}`,
    rating: 5,
    comment: `Review ${index}`,
    reviewerFirstName: 'Alex',
    createdAt: '2026-12-13T10:00:00Z',
  };
}

describe('MerchantReviewsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('loads subsequent review pages until the full review list is available', async () => {
    mockGetReviews
      .mockResolvedValueOnce(Array.from({ length: 20 }, (_, index) => createReview(index)))
      .mockResolvedValueOnce(Array.from({ length: 5 }, (_, index) => createReview(index + 20)));
    mockGetSummary.mockResolvedValue({ averageRating: 4.5, reviewCount: 25 });
    mockGetMyReview.mockResolvedValue(null);

    const { getByText, queryByText } = await render(<MerchantReviewsScreen />);
    const target = { type: 'merchant', id: 'merchant-id' } as const;

    await waitFor(() => expect(getByText('Review 19')).toBeTruthy());
    expect(mockGetReviews).toHaveBeenNthCalledWith(1, target, 20, 0);

    fireEvent.press(getByText('Load more reviews'));

    await waitFor(() => expect(getByText('Review 24')).toBeTruthy());
    expect(mockGetReviews).toHaveBeenNthCalledWith(2, target, 20, 20);
    expect(queryByText('Load more reviews')).toBeNull();
  });
});
