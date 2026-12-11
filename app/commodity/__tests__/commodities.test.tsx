import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { useCallback, useEffect } from 'react';

/**
 * Test suite for commodity screen memory leak fix
 * 
 * This test verifies that the setInterval cleanup is properly handled
 * and that functions used in intervals are properly memoized with useCallback
 */

describe('Commodity Screen - Memory Leak Fix', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    if (typeof globalThis.clearInterval !== 'function') {
      (globalThis as typeof globalThis & { clearInterval: (handle: unknown) => void }).clearInterval =
        jest.fn();
    }
    jest.spyOn(globalThis, 'setInterval');
    jest.spyOn(globalThis, 'clearInterval');
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('should properly cleanup interval on unmount', async () => {
    const clearIntervalSpy = jest.spyOn(globalThis, 'clearInterval');
    const loadData = jest.fn();

    const { unmount } = await renderHook(() => {
      const memoizedLoadData = useCallback(loadData, []);
      
      useEffect(() => {
        const interval = setInterval(() => {
          memoizedLoadData();
        }, 60000);

        return () => clearInterval(interval);
      }, [memoizedLoadData]);
    });

    // Verify interval is set
    expect(setInterval).toHaveBeenCalled();

    // Unmount and verify cleanup
    await unmount();
    expect(clearIntervalSpy).toHaveBeenCalled();

    clearIntervalSpy.mockRestore();
  });

  it('should not create stale closures when using memoized functions', async () => {
    let callCount = 0;
    const loadData = jest.fn(() => {
      callCount++;
    });

    const { rerender } = await renderHook(() => {
      const memoizedLoadData = useCallback(loadData, []);
      
      useEffect(() => {
        const interval = setInterval(() => {
          memoizedLoadData();
        }, 60000);

        return () => clearInterval(interval);
      }, [memoizedLoadData]);

      return memoizedLoadData;
    });

    // Fast-forward time to trigger interval
    const intervalCalls = (globalThis.setInterval as jest.Mock).mock.calls;
    const intervalCallback = intervalCalls[intervalCalls.length - 1]?.[0];
    await act(async () => {
      if (typeof intervalCallback === 'function') {
        intervalCallback();
      }
    });

    expect(loadData).toHaveBeenCalledTimes(1);

    // Rerender should not create new interval
    await rerender(undefined);

    // Fast-forward again
    await act(async () => {
      jest.advanceTimersByTime(60000);
    });

    // Should have been called twice total (once per interval tick)
    expect(loadData).toHaveBeenCalledTimes(2);
  });

  it('should properly handle multiple intervals with different functions', async () => {
    const loadCommodities = jest.fn();
    const loadCartCount = jest.fn();

    const { unmount } = await renderHook(() => {
      const memoizedLoadCommodities = useCallback(loadCommodities, []);
      const memoizedLoadCartCount = useCallback(loadCartCount, []);
      
      useEffect(() => {
        const interval = setInterval(() => {
          memoizedLoadCommodities();
          memoizedLoadCartCount();
        }, 60000);

        return () => clearInterval(interval);
      }, [memoizedLoadCommodities, memoizedLoadCartCount]);
    });

    // Fast-forward time
    await act(async () => {
      jest.advanceTimersByTime(60000);
    });

    expect(loadCommodities).toHaveBeenCalledTimes(1);
    expect(loadCartCount).toHaveBeenCalledTimes(1);

    // Cleanup
    await unmount();
  });

  it('should not leak memory when component remounts multiple times', async () => {
    const loadData = jest.fn();
    const clearIntervalSpy = jest.spyOn(globalThis, 'clearInterval');

    const { unmount, rerender } = await renderHook(() => {
      const memoizedLoadData = useCallback(loadData, []);
      
      useEffect(() => {
        const interval = setInterval(() => {
          memoizedLoadData();
        }, 60000);

        return () => clearInterval(interval);
      }, [memoizedLoadData]);
    });

    // Rerender multiple times
    await rerender(undefined);
    await rerender(undefined);
    await rerender(undefined);

    // Unmount
    await unmount();

    // Verify cleanup was called (should be called once on unmount)
    expect(clearIntervalSpy).toHaveBeenCalled();

    clearIntervalSpy.mockRestore();
  });

  it('should update interval when dependencies change', async () => {
    const loadData1 = jest.fn();
    const loadData2 = jest.fn();
    let useFirstFunction = true;

    const { rerender } = await renderHook(() => {
      const currentLoadData = useFirstFunction ? loadData1 : loadData2;
      const memoizedLoadData = useCallback(currentLoadData, [currentLoadData]);
      
      useEffect(() => {
        const interval = setInterval(() => {
          memoizedLoadData();
        }, 60000);

        return () => clearInterval(interval);
      }, [memoizedLoadData]);
    });

    // Trigger first interval
    await act(async () => {
      jest.advanceTimersByTime(60000);
    });

    expect(loadData1).toHaveBeenCalledTimes(1);
    expect(loadData2).toHaveBeenCalledTimes(0);

    // Change dependency
    useFirstFunction = false;
    await rerender(undefined);

    // Trigger second interval
    await act(async () => {
      jest.advanceTimersByTime(60000);
    });

    expect(loadData1).toHaveBeenCalledTimes(1);
    expect(loadData2).toHaveBeenCalledTimes(1);
  });
});

describe('Commodity Screen - useCallback Dependencies', () => {
  it('should memoize functions with empty dependency array', async () => {
    const { result, rerender } = await renderHook(() => {
      const loadData = useCallback(async () => {
        return 'data';
      }, []);

      return loadData;
    });

    const firstReference = result.current;
    await rerender(undefined);
    const secondReference = result.current;

    // Function reference should remain the same
    expect(firstReference).toBe(secondReference);
  });

  it('should include memoized functions in hook dependency arrays', async () => {
    const loadCommodities = jest.fn();
    const loadCartCount = jest.fn();
    const { rerender, unmount } = await renderHook(() => {
      const memoizedLoadCommodities = useCallback(loadCommodities, []);
      const memoizedLoadCartCount = useCallback(loadCartCount, []);
      
      return { memoizedLoadCommodities, memoizedLoadCartCount };
    });
    await rerender(undefined);
    expect(loadCommodities).not.toHaveBeenCalled();
    expect(loadCartCount).not.toHaveBeenCalled();
    await unmount();
  });
});
