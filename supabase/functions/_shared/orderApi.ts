import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export async function authenticateRequest(request: Request) {
  const authorization = request.headers.get('Authorization') ?? '';
  const token = authorization.replace(/^Bearer\s+/i, '');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!token || !supabaseUrl || !anonKey || !serviceRoleKey) {
    return { error: jsonResponse({ error: 'Authentication is required.' }, 401) };
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await authClient.auth.getUser(token);

  if (error || !data.user) {
    return { error: jsonResponse({ error: 'Authentication is required.' }, 401) };
  }

  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  return { user: data.user, serviceClient };
}

export function rpcErrorResponse(error: { message?: string; code?: string }, action: 'checkout' | 'command') {
  const code = error.message ?? '';
  const errors: Record<string, { status: number; message: string }> = {
    INVALID_CHECKOUT_INPUT: { status: 400, message: 'Check the delivery details and try again.' },
    CONSUMER_ACCESS_REQUIRED: { status: 403, message: 'Orders are available to consumer accounts only.' },
    CART_EMPTY: { status: 400, message: 'Your cart is empty.' },
    SINGLE_ITEM_CHECKOUT_REQUIRED: { status: 409, message: 'Please use cart checkout for multiple items.' },
    CART_ITEM_UNAVAILABLE: { status: 409, message: 'An item is unavailable or its stock changed. Refresh your cart and try again.' },
    IDEMPOTENCY_KEY_REUSED: { status: 409, message: 'This checkout request cannot be reused. Please try again.' },
    IDEMPOTENT_CHECKOUT_INCOMPLETE: { status: 409, message: 'The previous checkout could not be confirmed. Refresh your orders.' },
    INVALID_ORDER_TRANSITION: { status: 400, message: 'That order update is not valid.' },
    ORDER_NOT_FOUND: { status: 404, message: 'Order not found.' },
    ORDER_TRANSITION_NOT_ALLOWED: { status: 403, message: 'This order cannot be updated by your account.' },
    APPROVED_DRIVER_REQUIRED: { status: 403, message: 'An approved driver account is required.' },
    ORDER_ALREADY_CLAIMED: { status: 409, message: 'Another driver has already claimed this order.' },
    INVALID_ORDER_ID: { status: 400, message: 'Order not found.' },
    INVALID_CANCELLATION_INPUT: { status: 400, message: 'Check the cancellation details and try again.' },
    ORDER_CANNOT_BE_CANCELLED: { status: 409, message: 'This order can no longer be cancelled.' },
    INVALID_DELIVERY_ADDRESS: { status: 400, message: 'Enter a valid delivery address.' },
    ORDER_ADDRESS_CANNOT_BE_CHANGED: { status: 409, message: 'The delivery address can no longer be changed.' },
    INVALID_ORDER_NOTES: { status: 400, message: 'Delivery notes are too long.' },
    ORDER_NOTES_CANNOT_BE_CHANGED: { status: 409, message: 'Delivery notes can no longer be changed.' },
  };
  const known = errors[code];

  if (known) return jsonResponse({ error: known.message, code }, known.status);

  console.error(`Order ${action} RPC failed`, error.code ?? 'unknown');
  return jsonResponse(
    { error: action === 'checkout' ? 'Unable to place your order. Please try again.' : 'Unable to update this order. Please try again.' },
    500,
  );
}
