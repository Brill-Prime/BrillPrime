import { fireEvent, render } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import CartScreen from '../app/cart';
import { useFeatureData } from '../contexts/FeatureDataContext';

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  useFocusEffect: jest.fn(),
}));

jest.mock('../contexts/FeatureDataContext', () => ({
  useFeatureData: jest.fn(),
}));

jest.mock('../services/cartService', () => ({
  MAX_CART_QUANTITY: 99,
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

const mockUseRouter = jest.mocked(useRouter);
const mockUseFeatureData = jest.mocked(useFeatureData);

describe('cart checkout navigation', () => {
  const router = {
    push: jest.fn(),
    back: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseRouter.mockReturnValue(router as ReturnType<typeof useRouter>);
    mockUseFeatureData.mockReturnValue({
      cartItems: [{
        id: 'cart-row-1',
        commodityId: 'product-1',
        commodityName: 'Rice',
        merchantId: 'merchant-1',
        merchantName: 'Market',
        price: 120,
        quantity: 1,
        unit: 'kg',
        category: 'groceries',
        image: null,
        isAvailable: true,
      }],
      cartLoading: false,
      cartLoadError: null,
      refreshCart: jest.fn(),
      updateCartItemQuantity: jest.fn(),
      removeCartItem: jest.fn(),
      clearCartItems: jest.fn(),
    } as ReturnType<typeof useFeatureData>);
  });

  it('opens the order preview when making payment', async () => {
    const screen = await render(<CartScreen />);

    fireEvent.press(screen.getByText('Make Payment'));

    expect(router.push).toHaveBeenCalledWith('/checkout/order-preview');
  });
});
