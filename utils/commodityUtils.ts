export interface CommodityFormData {
  name: string;
  description: string;
  category: string;
  unit: string;
  price: string;
  availableQuantity: string;
  minOrderQuantity: string;
  images: string[];
  imageMimeType?: string;
  specifications: Record<string, string>;
  tags: string[];
}

export const COMMODITY_CATEGORIES = [
  { value: 'electronics', label: 'Electronics' },
  { value: 'fashion', label: 'Fashion' },
  { value: 'groceries', label: 'Groceries' },
  { value: 'food_drinks', label: 'Food & Drinks' },
  { value: 'health_beauty', label: 'Health & Beauty' },
  { value: 'home_garden', label: 'Home & Garden' },
] as const;

export const COMMODITY_UNITS = [
  { value: 'piece', label: 'Piece' },
  { value: 'kg', label: 'Kilogram' },
  { value: 'g', label: 'Gram' },
  { value: 'litre', label: 'Litre' },
  { value: 'pack', label: 'Pack' },
] as const;

export function validateCommodityForm(form: CommodityFormData): {
  isValid: boolean;
  errors: Partial<Record<'name' | 'description' | 'price', string>>;
} {
  const errors: Partial<Record<'name' | 'description' | 'price', string>> = {};

  if (form.name.trim().length < 1) {
    errors.name = 'Name is required';
  } else if (form.name.trim().length > 200) {
    errors.name = 'Name must be 200 characters or fewer';
  }

  if (form.description.length > 2000) {
    errors.description = 'Description must be 2000 characters or fewer';
  }

  const price = Number(form.price);
  if (form.price.trim() === '' || !Number.isFinite(price) || price < 0) {
    errors.price = 'Enter a valid non-negative price';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}
