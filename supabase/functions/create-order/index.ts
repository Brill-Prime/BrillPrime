import { authenticateRequest, corsHeaders, jsonResponse, rpcErrorResponse } from '../_shared/orderApi.ts';

const KEY_PATTERN = /^[A-Za-z0-9._:-]{16,128}$/;

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const context = await authenticateRequest(request);
  if (context.error) return context.error;

  try {
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ error: 'Invalid checkout request.' }, 400);
    }

    const payload = body as Record<string, unknown>;
    if ('items' in payload || 'productId' in payload || 'unitPrice' in payload || 'price' in payload) {
      return jsonResponse({ error: 'Checkout reads items and prices from your saved cart.' }, 400);
    }
    if (
      typeof payload.idempotencyKey !== 'string'
      || !KEY_PATTERN.test(payload.idempotencyKey)
      || typeof payload.deliveryAddress !== 'string'
      || (payload.notes !== undefined && typeof payload.notes !== 'string')
      || (payload.recipientName !== undefined && typeof payload.recipientName !== 'string')
      || (payload.recipientPhone !== undefined && typeof payload.recipientPhone !== 'string')
      || (payload.paymentMethod !== undefined && payload.paymentMethod !== 'cash')
      || (payload.requireSingleItem !== undefined && typeof payload.requireSingleItem !== 'boolean')
    ) {
      return jsonResponse({ error: 'Check the delivery details and try again.' }, 400);
    }

    const { data, error } = await context.serviceClient.rpc('create_orders_from_cart', {
      p_user_id: context.user.id,
      p_idempotency_key: payload.idempotencyKey,
      p_delivery_address: payload.deliveryAddress,
      p_notes: payload.notes ?? null,
      p_recipient_name: payload.recipientName ?? null,
      p_recipient_phone: payload.recipientPhone ?? null,
      p_require_single_item: payload.requireSingleItem ?? false,
    });

    if (error) return rpcErrorResponse(error, 'checkout');
    return jsonResponse(data);
  } catch (error) {
    console.error('Order checkout request failed', error instanceof Error ? error.name : 'unknown');
    return jsonResponse({ error: 'Unable to place your order. Please try again.' }, 500);
  }
});
