import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { useAlert } from '../components/AlertProvider';
import OrderPreview from '../app/checkout/order-preview';
import { cartService } from '../services/cartService';

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
}));

jest.mock('../components/AlertProvider', () => ({
  useAlert: jest.fn(),
}));

jest.mock('../services/cartService', () => ({
  cartService: { getCartItems: jest.fn() },
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

const mockUseRouter = jest.mocked(useRouter);
const mockUseAlert = jest.mocked(useAlert);
const mockGetCartItems = jest.mocked(cartService.getCartItems);

describe('order preview cart integration', () => {
  const router = {
    push: jest.fn(),
    back: jest.fn(),
  };
  const showError = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseRouter.mockReturnValue(router as ReturnType<typeof useRouter>);
    mockUseAlert.mockReturnValue({
      showAlert: jest.fn(),
      hideAlert: jest.fn(),
      showSuccess: jest.fn(),
      showError,
      showWarning: jest.fn(),
      showInfo: jest.fn(),
      showConfirmDialog: jest.fn(),
    });
  });

  it('renders catalog fields from the cart service and allows valid checkout navigation', async () => {
    mockGetCartItems.mockResolvedValue([
      {
        id: 'cart-row-1',
        commodityId: 'product-1',
        commodityName: 'Rice',
        merchantId: 'merchant-1',
        merchantName: 'Market',
        price: 120,
        quantity: 2,
        unit: 'kg',
        category: 'groceries',
        image: null,
        isAvailable: true,
      },
    ]);

    const screen = await render(<OrderPreview />);

    await waitFor(() => {
      expect(screen.getByText('Rice')).toBeTruthy();
    });
    expect(screen.getByText('₦120 × 2')).toBeTruthy();
    expect(screen.getByText('Service Fee')).toBeTruthy();
    expect(screen.getByText('₦200')).toBeTruthy();
    expect(screen.getByText('₦940')).toBeTruthy();
    expect(screen.queryByText('Tax (7.5%)')).toBeNull();

    const instructionsInput = screen.getByPlaceholderText(
      'e.g., Ring doorbell twice, leave at gate...',
    );
    fireEvent.changeText(instructionsInput, 'Leave at reception');
    await waitFor(() => {
      expect(instructionsInput.props.value).toBe('Leave at reception');
    });
    fireEvent.press(screen.getByText('Proceed to Payment'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/checkout',
      params: { deliveryNotes: 'Leave at reception' },
    });
  });

  it('shows unavailable cart items and prevents proceeding with them', async () => {
    mockGetCartItems.mockResolvedValue([
      {
        id: 'cart-row-1',
        commodityId: 'product-1',
        commodityName: 'Rice',
        merchantId: 'merchant-1',
        merchantName: 'Market',
        price: null,
        quantity: 2,
        unit: 'kg',
        category: 'groceries',
        image: null,
        isAvailable: false,
      },
    ]);

    const screen = await render(<OrderPreview />);
    await waitFor(() => {
      expect(screen.getByText('Rice')).toBeTruthy();
    });

    expect(screen.getAllByText('Unavailable')).toHaveLength(2);
    fireEvent.press(screen.getByText('Proceed to Payment'));
    expect(router.push).not.toHaveBeenCalled();
  });

  it('reports cart-load failures without leaving an unhandled rejection', async () => {
    const error = new Error('network unavailable');
    mockGetCartItems.mockRejectedValue(error);
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await render(<OrderPreview />);

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith(
        'Cart Unavailable',
        'Your cart could not be loaded. Please try again.',
      );
    });
    expect(consoleError).toHaveBeenCalledWith(
      'Unable to load cart for order preview:',
      error,
    );
    consoleError.mockRestore();
  });
});
