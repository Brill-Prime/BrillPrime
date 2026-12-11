import { authenticateRequest, corsHeaders, jsonResponse, rpcErrorResponse } from '../_shared/orderApi.ts';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TRANSITIONS = new Set(['accepted', 'preparing', 'ready', 'in_transit', 'delivered']);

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
      return jsonResponse({ error: 'Invalid order request.' }, 400);
    }

    const payload = body as Record<string, unknown>;
    if (typeof payload.orderId !== 'string' || !UUID_PATTERN.test(payload.orderId)) {
      return jsonResponse({ error: 'Order not found.' }, 400);
    }

    let functionName: string;
    let parameters: Record<string, unknown>;

    switch (payload.action) {
      case 'transition':
        if (
          typeof payload.status !== 'string'
          || !TRANSITIONS.has(payload.status)
          || (payload.notes !== undefined && typeof payload.notes !== 'string')
          || (typeof payload.notes === 'string' && payload.notes.length > 1000)
        ) {
          return jsonResponse({ error: 'That order update is not valid.' }, 400);
        }
        functionName = 'transition_order';
        parameters = {
          p_actor_id: context.user.id,
          p_order_id: payload.orderId,
          p_target_status: payload.status,
          p_notes: payload.notes ?? null,
        };
        break;
      case 'claim':
        functionName = 'claim_order';
        parameters = {
          p_actor_id: context.user.id,
          p_order_id: payload.orderId,
        };
        break;
      case 'cancel':
        if (typeof payload.reason !== 'string' || payload.reason.length > 1000) {
          return jsonResponse({ error: 'Check the cancellation details and try again.' }, 400);
        }
        functionName = 'cancel_order';
        parameters = {
          p_actor_id: context.user.id,
          p_order_id: payload.orderId,
          p_reason: payload.reason,
        };
        break;
      case 'change_address':
        if (typeof payload.address !== 'string') {
          return jsonResponse({ error: 'Enter a valid delivery address.' }, 400);
        }
        functionName = 'change_order_delivery_address';
        parameters = {
          p_actor_id: context.user.id,
          p_order_id: payload.orderId,
          p_address: payload.address,
        };
        break;
      case 'change_notes':
        if (typeof payload.notes !== 'string' || payload.notes.length > 1000) {
          return jsonResponse({ error: 'Delivery notes are too long.' }, 400);
        }
        functionName = 'change_order_notes';
        parameters = {
          p_actor_id: context.user.id,
          p_order_id: payload.orderId,
          p_notes: payload.notes,
        };
        break;
      default:
        return jsonResponse({ error: 'Invalid order action.' }, 400);
    }

    const { data, error } = await context.serviceClient.rpc(functionName, parameters);
    if (error) return rpcErrorResponse(error, 'command');
    return jsonResponse(data);
  } catch (error) {
    console.error('Order command request failed', error instanceof Error ? error.name : 'unknown');
    return jsonResponse({ error: 'Unable to update this order. Please try again.' }, 500);
  }
});
