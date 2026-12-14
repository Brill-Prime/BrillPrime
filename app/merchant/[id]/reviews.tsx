import React, { useCallback, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  Platform,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { reviewService, type Review } from '../../../services/reviewService';

interface NewReview {
  rating: number;
  comment: string;
}

const REVIEW_PAGE_SIZE = 20;

export default function MerchantReviewsScreen() {
  const router = useRouter();
  const { id: merchantIdParam } = useLocalSearchParams();
  const merchantId = Array.isArray(merchantIdParam) ? merchantIdParam[0] : merchantIdParam ?? '';
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [averageRating, setAverageRating] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);
  const [myReview, setMyReview] = useState<{ rating: number; comment: string } | null>(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [newReview, setNewReview] = useState<NewReview>({ rating: 0, comment: '' });
  const [isLoading, setIsLoading] = useState(false);

  const loadReviews = useCallback(async () => {
    if (!merchantId) return;

    try {
      const target = { type: 'merchant' as const, id: merchantId };
      const [reviewRows, summary, ownReview] = await Promise.all([
        reviewService.getReviews(target, REVIEW_PAGE_SIZE, 0),
        reviewService.getSummary(target),
        reviewService.getMyReview(target),
      ]);
      setReviews(reviewRows);
      setAverageRating(summary.averageRating);
      setReviewCount(summary.reviewCount);
      setMyReview(ownReview);
      setLoadError(null);
      setLoadMoreError(null);
    } catch (error) {
      console.error('Error loading reviews:', error);
      setLoadError(error instanceof Error ? error.message : 'Reviews could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [merchantId]);

  const loadMoreReviews = async () => {
    if (!merchantId || loadingMore || reviews.length >= reviewCount) return;

    try {
      setLoadingMore(true);
      setLoadMoreError(null);
      const nextPage = await reviewService.getReviews(
        { type: 'merchant', id: merchantId },
        REVIEW_PAGE_SIZE,
        reviews.length,
      );
      setReviews((currentReviews) => {
        const existingIds = new Set(currentReviews.map((review) => review.id));
        return [
          ...currentReviews,
          ...nextPage.filter((review) => !existingIds.has(review.id)),
        ];
      });
    } catch (error) {
      console.error('Error loading more reviews:', error);
      setLoadMoreError(error instanceof Error ? error.message : 'More reviews could not be loaded.');
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (!merchantId) return;
    void loadReviews();
  }, [loadReviews, merchantId]);

  const renderStars = (rating: number) => {
    return (
      <View style={styles.starsContainer}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Ionicons
            key={star}
            name={star <= rating ? 'star' : 'star-outline'}
            size={16}
            color="#FFD700"
          />
        ))}
      </View>
    );
  };

  const handleStarPress = (rating: number) => {
    setNewReview((prev) => ({ ...prev, rating }));
  };

  const handleSubmitReview = async () => {
    if (!newReview.rating) {
      Alert.alert('Error', 'Please select a rating');
      return;
    }
    if (!newReview.comment.trim()) {
      Alert.alert('Error', 'Please enter a review');
      return;
    }

    try {
      setIsLoading(true);
      await reviewService.submitReview({ type: 'merchant', id: merchantId }, {
        rating: newReview.rating,
        comment: newReview.comment.trim(),
      });
      Alert.alert('Success', 'Review saved successfully.');
      setShowReviewModal(false);
      await loadReviews();
    } catch (error) {
      console.error('Error submitting review:', error);
      Alert.alert('Error', error instanceof Error ? error.message : 'Failed to save review.');
    } finally {
      setIsLoading(false);
    }
  };


  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color="#0c1a2a" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Reviews</Text>
        <TouchableOpacity
          onPress={() => {
            setNewReview(myReview ?? { rating: 0, comment: '' });
            setShowReviewModal(true);
          }}
          style={styles.addButton}
          accessibilityLabel={myReview ? 'Edit your review' : 'Add a review'}
        >
          <Ionicons name={myReview ? 'create' : 'add-circle'} size={28} color="#4682B4" />
        </TouchableOpacity>
      </View>

      {!merchantId ? (
        <View style={styles.loadingContainer}>
          <Text style={styles.emptyText}>Merchant ID is unavailable.</Text>
        </View>
      ) : loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4682B4" />
        </View>
      ) : loadError ? (
        <View style={styles.loadingContainer}>
          <Text style={styles.emptyText}>{loadError}</Text>
          <TouchableOpacity
            onPress={() => {
              setLoadError(null);
              setLoading(true);
              void loadReviews();
            }}
            style={styles.submitButton}
          >
            <Text style={styles.submitButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryCard}>
            <Text style={styles.averageRating}>{averageRating.toFixed(1)}</Text>
            {renderStars(Math.round(averageRating))}
            <Text style={styles.reviewCount}>
              Based on {reviewCount} review{reviewCount !== 1 ? 's' : ''}
            </Text>
          </View>

          {reviews.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="chatbubbles-outline" size={64} color="#ccc" />
              <Text style={styles.emptyText}>No reviews yet</Text>
            </View>
          ) : (
            reviews.map((review) => (
              <View key={review.id} style={styles.reviewCard}>
                <View style={styles.reviewHeader}>
                  <View style={styles.avatar}>
                    <Ionicons name="person" size={20} color="#666" />
                  </View>
                  <View style={styles.reviewInfo}>
                    <Text style={styles.userName}>{review.reviewerFirstName}</Text>
                    <Text style={styles.reviewDate}>{new Date(review.createdAt).toLocaleDateString()}</Text>
                  </View>
                  {renderStars(review.rating)}
                </View>
                <Text style={styles.reviewComment}>{review.comment}</Text>
              </View>
            ))
          )}
          {loadMoreError ? <Text style={styles.loadMoreError}>{loadMoreError}</Text> : null}
          {reviews.length < reviewCount ? (
            <TouchableOpacity
              style={styles.submitButton}
              onPress={() => void loadMoreReviews()}
              disabled={loadingMore}
              accessibilityRole="button"
            >
              {loadingMore ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitButtonText}>
                  {loadMoreError ? 'Retry' : 'Load more reviews'}
                </Text>
              )}
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      )}

      <Modal
        animationType="slide"
        transparent={true}
        visible={showReviewModal}
        onRequestClose={() => {
          setShowReviewModal(false);
          setNewReview({ rating: 0, comment: '' });
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{myReview ? 'Edit Your Review' : 'Add a Review'}</Text>
            <View style={styles.modalStarsContainer}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity key={star} onPress={() => handleStarPress(star)}>
                  <Ionicons
                    name={star <= newReview.rating ? 'star' : 'star-outline'}
                    size={30}
                    color={star <= newReview.rating ? '#FFD700' : '#ccc'}
                  />
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.modalTextInput}
              placeholder="Enter your review..."
              multiline
              maxLength={1000}
              value={newReview.comment}
              onChangeText={(text) => setNewReview((prev) => ({ ...prev, comment: text }))}
            />
            {isLoading ? (
              <ActivityIndicator size="large" color="#4682B4" />
            ) : (
              <TouchableOpacity style={styles.submitButton} onPress={handleSubmitReview}>
                <Text style={styles.submitButtonText}>{myReview ? 'Save Review' : 'Submit Review'}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => {
                setShowReviewModal(false);
                setNewReview({ rating: 0, comment: '' });
              }}
            >
              <Ionicons name="close-circle" size={30} color="#ccc" />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'ios' ? 60 : 15,
    paddingBottom: 15,
    paddingHorizontal: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  backButton: {
    padding: 8,
  },
  addButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0c1a2a',
    flex: 1,
    textAlign: 'center',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
    padding: 20,
  },
  summaryCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    marginBottom: 20,
    boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
    elevation: 3,
  },
  averageRating: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#0c1a2a',
    marginBottom: 8,
  },
  starsContainer: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  reviewCount: {
    fontSize: 14,
    color: '#666',
  },
  reviewCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    boxShadow: '0px 1px 2px rgba(0, 0, 0, 0.1)',
    elevation: 2,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  reviewInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0c1a2a',
    marginBottom: 2,
  },
  reviewDate: {
    fontSize: 12,
    color: '#999',
  },
  reviewComment: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
  },
  loadMoreError: {
    fontSize: 14,
    color: '#b00020',
    textAlign: 'center',
    marginBottom: 12,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
    marginTop: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '90%',
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.25)',
    elevation: 5,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0c1a2a',
    marginBottom: 20,
  },
  modalStarsContainer: {
    flexDirection: 'row',
    marginBottom: 20,
  },
  modalTextInput: {
    width: '100%',
    height: 100,
    borderColor: '#ddd',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#666',
    textAlignVertical: 'top',
    marginBottom: 20,
  },
  submitButton: {
    backgroundColor: '#4682B4',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    width: '100%',
  },
  submitButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  closeButton: {
    position: 'absolute',
    top: 10,
    right: 10,
  },
});