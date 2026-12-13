import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

export type ReviewTargetType = 'merchant' | 'product';

export interface ReviewTarget {
  type: ReviewTargetType;
  id: string;
}

export interface Review {
  id: string;
  rating: number;
  comment: string;
  reviewerFirstName: string;
  createdAt: string;
}

export interface ReviewSummary {
  averageRating: number;
  reviewCount: number;
}

export interface MyReview {
  id: string;
  rating: number;
  comment: string;
  updatedAt: string;
}

function getClient(): SupabaseClient {
  if (!supabase) {
    throw new Error('Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.');
  }
  return supabase;
}

function validateTarget(target: ReviewTarget): void {
  if (!target.id.trim()) throw new Error('A review target ID is required.');
}

function getRows(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error('The review service returned an invalid response.');
  return value;
}

function getRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('The review service returned an invalid row.');
  }
  return value as Record<string, unknown>;
}

function getString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== 'string') throw new Error('The review service returned an invalid row.');
  return value;
}

function getNumber(record: Record<string, unknown>, key: string): number {
  const rawValue = record[key];
  if (typeof rawValue !== 'number' && typeof rawValue !== 'string') {
    throw new Error('The review service returned an invalid row.');
  }
  const value = Number(rawValue);
  if (!Number.isFinite(value)) throw new Error('The review service returned an invalid row.');
  return value;
}

export const reviewService = {
  async getReviews(target: ReviewTarget, limit = 20, offset = 0): Promise<Review[]> {
    validateTarget(target);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new Error('Review page size must be between 1 and 100.');
    }
    if (!Number.isInteger(offset) || offset < 0) {
      throw new Error('Review offset must be a non-negative whole number.');
    }

    const { data, error } = await getClient().rpc('get_reviews', {
      p_target_type: target.type,
      p_target_id: target.id,
      p_limit: limit,
      p_offset: offset,
    });
    if (error) throw new Error(error.message);

    return getRows(data).map((row) => {
      const review = getRecord(row);
      return {
        id: getString(review, 'id'),
        rating: getNumber(review, 'rating'),
        comment: getString(review, 'comment'),
        reviewerFirstName: getString(review, 'reviewer_first_name'),
        createdAt: getString(review, 'created_at'),
      };
    });
  },

  async getSummary(target: ReviewTarget): Promise<ReviewSummary> {
    validateTarget(target);
    const { data, error } = await getClient().rpc('get_review_summary', {
      p_target_type: target.type,
      p_target_id: target.id,
    });
    if (error) throw new Error(error.message);

    const summaryRow = getRows(data)[0];
    if (!summaryRow) throw new Error('Review target is unavailable.');
    const summary = getRecord(summaryRow);

    return {
      averageRating: getNumber(summary, 'average_rating'),
      reviewCount: getNumber(summary, 'review_count'),
    };
  },

  async getMyReview(target: ReviewTarget): Promise<MyReview | null> {
    validateTarget(target);
    const { data, error } = await getClient().rpc('get_my_review', {
      p_target_type: target.type,
      p_target_id: target.id,
    });
    if (error) throw new Error(error.message);

    const reviewRow = getRows(data)[0];
    if (!reviewRow) return null;
    const review = getRecord(reviewRow);
    return {
      id: getString(review, 'id'),
      rating: getNumber(review, 'rating'),
      comment: getString(review, 'comment'),
      updatedAt: getString(review, 'updated_at'),
    };
  },

  async submitReview(
    target: ReviewTarget,
    review: { rating: number; comment: string },
  ): Promise<string> {
    validateTarget(target);
    const comment = review.comment.trim();
    if (!Number.isInteger(review.rating) || review.rating < 1 || review.rating > 5) {
      throw new Error('Choose a rating from 1 to 5.');
    }
    if (comment.length < 1 || comment.length > 1000) {
      throw new Error('Review comments must be between 1 and 1000 characters.');
    }

    const { data, error } = await getClient().rpc('submit_review', {
      p_target_type: target.type,
      p_target_id: target.id,
      p_rating: review.rating,
      p_comment: comment,
    });
    if (error) throw new Error(error.message);
    if (typeof data !== 'string') throw new Error('The review could not be saved.');
    return data;
  },
};
