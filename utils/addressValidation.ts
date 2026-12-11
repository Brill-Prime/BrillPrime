import * as Location from 'expo-location';

interface AddressSuggestion {
  place_id: string;
  structured_formatting: {
    main_text: string;
    secondary_text: string;
  };
}

const addressBySuggestion = new Map<string, string>();

function formatAddress(parts: Array<string | null | undefined>): string {
  return parts.map((part) => part?.trim()).filter(Boolean).join(', ');
}

export async function getAddressSuggestions(query: string): Promise<AddressSuggestion[]> {
  const locations = await Location.geocodeAsync(query);
  const suggestions = await Promise.all(
    locations.slice(0, 5).map(async (location, index) => {
      const placeId = `${location.latitude},${location.longitude},${index}`;
      const [address] = await Location.reverseGeocodeAsync({
        latitude: location.latitude,
        longitude: location.longitude,
      });
      const formattedAddress = address
        ? formatAddress([
            address.name,
            address.street,
            address.city,
            address.region,
            address.postalCode,
            address.country,
          ])
        : query.trim();
      const [mainText, ...secondaryParts] = formattedAddress.split(', ');
      addressBySuggestion.set(placeId, formattedAddress);
      return {
        place_id: placeId,
        structured_formatting: {
          main_text: mainText,
          secondary_text: secondaryParts.join(', '),
        },
      };
    }),
  );
  return suggestions;
}

export async function getPlaceDetails(placeId: string): Promise<{
  isValid: boolean;
  formattedAddress?: string;
}> {
  const formattedAddress = addressBySuggestion.get(placeId);
  return formattedAddress
    ? { isValid: true, formattedAddress }
    : { isValid: false };
}

export async function validateAddress(address: string): Promise<{
  isValid: boolean;
  error?: string;
}> {
  const query = address.trim();
  if (query.length < 5 || query.length > 500) {
    return { isValid: false, error: 'Enter an address between 5 and 500 characters.' };
  }
  const locations = await Location.geocodeAsync(query);
  return locations.length > 0
    ? { isValid: true }
    : { isValid: false, error: 'The address could not be verified.' };
}
