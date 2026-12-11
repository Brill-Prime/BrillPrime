import * as Location from 'expo-location';

export interface HomeLocation {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  heading: number | null;
  speed: number | null;
  isMoving: boolean;
  coords: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    heading: number | null;
    speed: number | null;
  };
}

interface RouteStop {
  latitude: number;
  longitude: number;
  priority?: number;
}

function toHomeLocation(location: Location.LocationObject): HomeLocation {
  const { latitude, longitude, accuracy, speed } = location.coords;
  const heading = location.coords.heading !== null && location.coords.heading >= 0
    ? location.coords.heading
    : null;
  return {
    latitude,
    longitude,
    accuracy,
    heading,
    speed,
    isMoving: (speed ?? 0) > 0.5,
    coords: { latitude, longitude, accuracy, heading, speed },
  };
}

function calculateDistance(
  latitude1: number,
  longitude1: number,
  latitude2: number,
  longitude2: number,
): number {
  const radians = (value: number) => value * Math.PI / 180;
  const deltaLatitude = radians(latitude2 - latitude1);
  const deltaLongitude = radians(longitude2 - longitude1);
  const haversine =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(radians(latitude1)) *
    Math.cos(radians(latitude2)) *
    Math.sin(deltaLongitude / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

class HomeLocationService {
  private watcher: Location.LocationSubscription | null = null;
  private listeners = new Set<(location: HomeLocation) => void>();

  async requestLocationPermission(): Promise<boolean> {
    const { status } = await Location.requestForegroundPermissionsAsync();
    return status === 'granted';
  }

  async getCurrentLocation(): Promise<HomeLocation | null> {
    if (!(await this.requestLocationPermission())) return null;
    return toHomeLocation(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  }

  async startLiveTracking(intervalMs = 5000): Promise<void> {
    if (!(await this.requestLocationPermission())) {
      throw new Error('Location permission was denied.');
    }

    this.watcher?.remove();
    this.watcher = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: intervalMs,
        distanceInterval: 10,
      },
      (location) => {
        const homeLocation = toHomeLocation(location);
        this.listeners.forEach((listener) => listener(homeLocation));
      },
    );
  }

  onLocationUpdate(listener: (location: HomeLocation) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  stopLiveTracking(): void {
    this.watcher?.remove();
    this.watcher = null;
    this.listeners.clear();
  }

  calculateDistance = calculateDistance;

  async reverseGeocode(latitude: number, longitude: number): Promise<string | null> {
    const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
    if (!place) return null;
    return [place.name, place.street, place.city, place.region, place.country]
      .filter(Boolean)
      .join(', ');
  }

  async optimizeRoute(stops: RouteStop[], startingPoint?: Pick<RouteStop, 'latitude' | 'longitude'>): Promise<{
    optimizedOrder: number[];
    totalDistance: number;
    estimatedTime: number;
  }> {
    const remaining = stops.map((stop, index) => ({ ...stop, index }));
    if (remaining.length === 0) return { optimizedOrder: [], totalDistance: 0, estimatedTime: 0 };
    let current: Pick<RouteStop, 'latitude' | 'longitude'>;
    const optimizedOrder: number[] = [];
    if (startingPoint) {
      current = startingPoint;
    } else {
      const first = remaining.shift();
      if (!first) return { optimizedOrder: [], totalDistance: 0, estimatedTime: 0 };
      current = first;
      optimizedOrder.push(first.index);
    }
    let totalDistance = 0;

    while (remaining.length > 0) {
      let nearestIndex = 0;
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (let index = 0; index < remaining.length; index += 1) {
        const candidate = remaining[index];
        const distance = calculateDistance(current.latitude, current.longitude, candidate.latitude, candidate.longitude);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestIndex = index;
        }
      }

      const [next] = remaining.splice(nearestIndex, 1);
      totalDistance += calculateDistance(current.latitude, current.longitude, next.latitude, next.longitude);
      optimizedOrder.push(next.index);
      current = next;
    }

    const roundedDistance = Math.round(totalDistance * 10) / 10;
    return {
      optimizedOrder,
      totalDistance: roundedDistance,
      estimatedTime: Math.ceil((totalDistance / 30) * 60),
    };
  }
}

export const homeLocationService = new HomeLocationService();
