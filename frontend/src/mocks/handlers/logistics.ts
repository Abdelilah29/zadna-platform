import Decimal from 'decimal.js';
import { http } from 'msw';
import type { SupplyStatus, Transfer, TransferStatus } from '@/api/types';
import type {
  CreateSupplyRequestInput,
  CreateTransferRequest,
  DispatchSupplyRequestInput,
  ReceiveSupplyRequest,
} from '@/api/logistics';
import { getDb, updateDb } from '@/mocks/db';
import { getAuthenticatedUser, jsonError, jsonOk } from '@/mocks/helpers';

function getLogisticsUser(request: Request, roles: string[]) {
  const auth = getAuthenticatedUser(request);
  if (auth.error) return { error: auth.error };
  if (!roles.includes(auth.user.role)) {
    return { error: jsonError(403, 'FORBIDDEN', 'Role not authorized for this resource') };
  }
  return { user: auth.user };
}

export const logisticsHandlers = [
  // SUPPLIER SUPPLY REQUESTS
  http.get('*/api/v1/suppliers/supply-requests', ({ request }) => {
    const sup = getLogisticsUser(request, ['SUPPLIER']);
    if (sup.error) return sup.error;

    const url = new URL(request.url);
    const status = url.searchParams.get('status') as SupplyStatus | null;
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('page_size') ?? 50) || 50));

    let items = getDb().supplyRequests.filter((s) => s.supplier.id === sup.user.id);
    if (status) items = items.filter((s) => s.status === status);

    const total = items.length;
    const paged = items
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice((page - 1) * pageSize, page * pageSize);
    return jsonOk({ items: paged, page, page_size: pageSize, total });
  }),

  http.post('*/api/v1/suppliers/supply-requests', async ({ request }) => {
    const sup = getLogisticsUser(request, ['SUPPLIER']);
    if (sup.error) return sup.error;
    if (!sup.user.supplier_profile?.is_verified) {
      return jsonError(403, 'FORBIDDEN', 'Supplier account must be verified to create supply requests');
    }

    let body: CreateSupplyRequestInput;
    try {
      body = (await request.json()) as CreateSupplyRequestInput;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const db = getDb();
    const product = db.products.find(
      (p) => p.id === body.product_id && p.supplier?.id === sup.user.id,
    );
    if (!product) return jsonError(404, 'NOT_FOUND', 'Product not found');

    const dest = db.warehouses.find(
      (w) => w.id === body.dest_warehouse_id && w.type === 'REGIONAL_DC',
    );
    if (!dest) return jsonError(404, 'NOT_FOUND', 'Destination RDC not found');

    let qty: Decimal;
    try {
      qty = new Decimal(body.qty_requested);
    } catch {
      return jsonError(422, 'INVALID_QUANTITY', 'Invalid quantity');
    }
    if (qty.lte(0)) {
      return jsonError(422, 'INVALID_QUANTITY', 'Quantity must be positive');
    }

    const formattedQty = product.unit_type === 'UNIT' ? qty.toFixed(0) : qty.toFixed(3);
    const created = {
      id: crypto.randomUUID(),
      request_number: `SUP-${String(db.nextSupplySeq).padStart(6, '0')}`,
      origin: 'SUPPLIER_PROPOSAL' as const,
      status: 'REQUESTED' as const,
      product: { id: product.id, name_fr: product.name_fr, unit_type: product.unit_type },
      supplier: {
        id: sup.user.id,
        farm_name_fr: sup.user.supplier_profile?.farm_name_fr ?? sup.user.full_name,
      },
      dest_warehouse: { id: dest.id, code: dest.code, name_fr: dest.name_fr },
      qty_requested: formattedQty,
      qty_received: null,
      quality_approved: null,
      qa_note: null,
      harvested_at: body.harvested_at ?? null,
      delivery_info: body.delivery_info ?? null,
      quality_photo_url: null,
      supplier_invoice_url: null,
      created_at: new Date().toISOString(),
      approved_at: null,
      shipped_at: null,
      received_at: null,
    };

    updateDb((draft) => {
      draft.supplyRequests.push(created);
      draft.nextSupplySeq += 1;
    });

    return jsonOk(created, 201);
  }),

  http.post('*/api/v1/suppliers/supply-requests/:id/dispatch', async ({ request, params }) => {
    const sup = getLogisticsUser(request, ['SUPPLIER']);
    if (sup.error) return sup.error;

    const db = getDb();
    const sr = db.supplyRequests.find(
      (s) => s.id === params.id && s.supplier.id === sup.user.id,
    );
    if (!sr) return jsonError(404, 'NOT_FOUND', 'Supply request not found');
    if (sr.status !== 'APPROVED') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Only APPROVED supply requests can be dispatched');
    }

    let body: DispatchSupplyRequestInput | null = null;
    try {
      body = (await request.json()) as DispatchSupplyRequestInput;
    } catch {
      body = null;
    }
    if (!body?.delivery_info?.date?.trim() || !body?.delivery_info?.vehicle?.trim()) {
      return jsonError(422, 'VALIDATION_ERROR', 'Delivery date and vehicle are required');
    }

    updateDb((draft) => {
      const target = draft.supplyRequests.find((s) => s.id === sr.id);
      if (!target) return;
      target.status = 'IN_TRANSIT';
      target.shipped_at = new Date().toISOString();
      target.delivery_info = {
        date: body!.delivery_info.date.trim(),
        vehicle: body!.delivery_info.vehicle.trim(),
      };
    });

    return jsonOk(getDb().supplyRequests.find((s) => s.id === sr.id)!);
  }),

  // RDC SUPPLIES
  http.get('*/api/v1/rdc/supplies', ({ request }) => {
    const mgr = getLogisticsUser(request, ['REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    const url = new URL(request.url);
    const status = url.searchParams.get('status') as SupplyStatus | null;
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('page_size') ?? 50) || 50));

    let items = getDb().supplyRequests.slice();
    if (mgr.user.role === 'REGIONAL_MGR' && mgr.user.assigned_warehouse?.id) {
      items = items.filter((s) => s.dest_warehouse.id === mgr.user.assigned_warehouse?.id);
    }
    if (status) items = items.filter((s) => s.status === status);

    const total = items.length;
    const paged = items
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice((page - 1) * pageSize, page * pageSize);
    return jsonOk({ items: paged, page, page_size: pageSize, total });
  }),

  http.post('*/api/v1/rdc/supplies/:id/approve', ({ request, params }) => {
    const mgr = getLogisticsUser(request, ['REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    const db = getDb();
    const sr = db.supplyRequests.find((s) => s.id === params.id);
    if (!sr) return jsonError(404, 'NOT_FOUND', 'Supply request not found');
    if (sr.status !== 'REQUESTED') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Only REQUESTED supplies can be approved');
    }

    updateDb((draft) => {
      const target = draft.supplyRequests.find((s) => s.id === sr.id);
      if (!target) return;
      target.status = 'APPROVED';
      target.approved_at = new Date().toISOString();
    });

    return jsonOk(getDb().supplyRequests.find((s) => s.id === sr.id)!);
  }),

  http.post('*/api/v1/rdc/supplies/:id/reject', async ({ request, params }) => {
    const mgr = getLogisticsUser(request, ['REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    const db = getDb();
    const sr = db.supplyRequests.find((s) => s.id === params.id);
    if (!sr) return jsonError(404, 'NOT_FOUND', 'Supply request not found');
    if (sr.status !== 'REQUESTED') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Only REQUESTED supplies can be rejected');
    }

    let body: { reason?: string } = {};
    try {
      body = (await request.json()) as { reason?: string };
    } catch {
      body = {};
    }

    updateDb((draft) => {
      const target = draft.supplyRequests.find((s) => s.id === sr.id);
      if (!target) return;
      target.status = 'REJECTED';
      target.qa_note = body.reason?.trim() || null;
    });

    return jsonOk(getDb().supplyRequests.find((s) => s.id === sr.id)!);
  }),

  http.post('*/api/v1/rdc/supplies/:id/receive', async ({ request, params }) => {
    const mgr = getLogisticsUser(request, ['REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    const db = getDb();
    const sr = db.supplyRequests.find((s) => s.id === params.id);
    if (!sr) return jsonError(404, 'NOT_FOUND', 'Supply request not found');
    if (sr.status !== 'APPROVED' && sr.status !== 'IN_TRANSIT') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Supply cannot be received in current state');
    }

    let body: ReceiveSupplyRequest;
    try {
      body = (await request.json()) as ReceiveSupplyRequest;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    updateDb((draft) => {
      const target = draft.supplyRequests.find((s) => s.id === sr.id);
      if (!target) return;
      target.status = 'RECEIVED';
      target.qty_received = body.qty_received;
      target.quality_approved = Boolean(body.quality_approved);
      target.qa_note = body.qa_note?.trim() || null;
      target.quality_photo_url = body.quality_photo_url?.trim() || null;
      target.received_at = new Date().toISOString();

      // Only approved goods enter stock
      if (body.quality_approved) {
        const inv = draft.inventories.find(
          (i) => i.warehouse_id === target.dest_warehouse.id && i.product_id === target.product.id,
        );
        if (inv) {
          const next = new Decimal(inv.available_qty).plus(new Decimal(body.qty_received || '0'));
          inv.available_qty =
            inv.product.unit_type === 'UNIT' ? next.toFixed(0) : next.toFixed(3);
          const threshold = new Decimal(inv.min_threshold);
          inv.status = next.lte(0)
            ? 'OUT_OF_STOCK'
            : next.lte(threshold)
              ? 'LOW_STOCK'
              : 'AVAILABLE';
          inv.updated_at = new Date().toISOString();
        }
      }
    });

    return jsonOk(getDb().supplyRequests.find((s) => s.id === sr.id)!);
  }),

  // TRANSFERS
  http.get('*/api/v1/transfers', ({ request }) => {
    const mgr = getLogisticsUser(request, ['LOCAL_MGR', 'REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    const url = new URL(request.url);
    const status = url.searchParams.get('status') as TransferStatus | null;
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('page_size') ?? 50) || 50));

    let items = getDb().transfers.slice();
    if (mgr.user.role !== 'ADMIN' && mgr.user.assigned_warehouse?.id) {
      const wid = mgr.user.assigned_warehouse.id;
      items = items.filter((tr) => tr.source_warehouse.id === wid || tr.dest_warehouse.id === wid);
    }
    if (status) items = items.filter((tr) => tr.status === status);

    const total = items.length;
    const paged = items
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice((page - 1) * pageSize, page * pageSize);
    return jsonOk({ items: paged, page, page_size: pageSize, total });
  }),

  http.post('*/api/v1/transfers', async ({ request }) => {
    const mgr = getLogisticsUser(request, ['LOCAL_MGR', 'REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    let body: CreateTransferRequest;
    try {
      body = (await request.json()) as CreateTransferRequest;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const db = getDb();
    const src = db.warehouses.find((w) => w.id === body.source_warehouse_id);
    const dst = db.warehouses.find((w) => w.id === body.dest_warehouse_id);
    if (!src || !dst) return jsonError(404, 'NOT_FOUND', 'Warehouse not found');

    const transfer: Transfer = {
      id: crypto.randomUUID(),
      transfer_number: `TRF-${String(db.nextTransferSeq).padStart(6, '0')}`,
      transfer_type: dst.type === 'REGIONAL_DC' ? 'RDC_TO_RDC' : 'RDC_TO_LOCAL',
      status: 'REQUESTED',
      source_warehouse: { id: src.id, code: src.code, name_fr: src.name_fr },
      dest_warehouse: { id: dst.id, code: dst.code, name_fr: dst.name_fr },
      items: body.items.map((item) => {
        const prod = db.products.find((p) => p.id === item.product_id);
        return {
          product: { id: item.product_id, name_fr: prod?.name_fr ?? item.product_id },
          qty_requested: item.qty_requested,
          qty_shipped: null,
          qty_received: null,
        };
      }),
      estimated_arrival_at: null,
      created_at: new Date().toISOString(),
      approved_at: null,
      shipped_at: null,
      received_at: null,
    };

    updateDb((draft) => {
      draft.transfers.push(transfer);
      draft.nextTransferSeq += 1;
    });

    return jsonOk(transfer, 201);
  }),

  http.patch('*/api/v1/transfers/:id/approve', ({ request, params }) => {
    const mgr = getLogisticsUser(request, ['REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    const db = getDb();
    const tr = db.transfers.find((t) => t.id === params.id);
    if (!tr) return jsonError(404, 'NOT_FOUND', 'Transfer not found');
    if (tr.status !== 'REQUESTED') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Transfer must be REQUESTED');
    }

    updateDb((draft) => {
      const target = draft.transfers.find((t) => t.id === tr.id);
      if (!target) return;
      target.status = 'APPROVED';
      target.approved_at = new Date().toISOString();
    });

    return jsonOk(getDb().transfers.find((t) => t.id === tr.id)!);
  }),

  http.patch('*/api/v1/transfers/:id/reject', ({ request, params }) => {
    const mgr = getLogisticsUser(request, ['REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    const db = getDb();
    const tr = db.transfers.find((t) => t.id === params.id);
    if (!tr) return jsonError(404, 'NOT_FOUND', 'Transfer not found');
    if (tr.status !== 'REQUESTED') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Transfer must be REQUESTED');
    }

    updateDb((draft) => {
      const target = draft.transfers.find((t) => t.id === tr.id);
      if (!target) return;
      target.status = 'REJECTED';
    });

    return jsonOk(getDb().transfers.find((t) => t.id === tr.id)!);
  }),

  http.patch('*/api/v1/transfers/:id/dispatch', async ({ request, params }) => {
    const mgr = getLogisticsUser(request, ['REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    const db = getDb();
    const tr = db.transfers.find((t) => t.id === params.id);
    if (!tr) return jsonError(404, 'NOT_FOUND', 'Transfer not found');
    if (tr.status !== 'APPROVED') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Transfer must be APPROVED');
    }

    let body: {
      items?: Array<{ product_id: string; qty_shipped: string }>;
      estimated_arrival_at?: string | null;
    } = {};
    try {
      body = (await request.json()) as typeof body;
    } catch {
      body = {};
    }

    updateDb((draft) => {
      const target = draft.transfers.find((t) => t.id === tr.id);
      if (!target) return;
      target.status = 'IN_TRANSIT';
      target.shipped_at = new Date().toISOString();
      target.estimated_arrival_at = body.estimated_arrival_at ?? null;
      for (const item of target.items) {
        const match = body.items?.find((i) => i.product_id === item.product.id);
        item.qty_shipped = match?.qty_shipped ?? item.qty_requested;
      }
    });

    return jsonOk(getDb().transfers.find((t) => t.id === tr.id)!);
  }),

  http.patch('*/api/v1/transfers/:id/receive', async ({ request, params }) => {
    const mgr = getLogisticsUser(request, ['LOCAL_MGR', 'REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    const db = getDb();
    const tr = db.transfers.find((t) => t.id === params.id);
    if (!tr) return jsonError(404, 'NOT_FOUND', 'Transfer not found');
    if (tr.status !== 'IN_TRANSIT') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Transfer must be IN_TRANSIT');
    }

    let body: { items?: Array<{ product_id: string; qty_received: string }> } = {};
    try {
      body = (await request.json()) as typeof body;
    } catch {
      body = {};
    }

    updateDb((draft) => {
      const target = draft.transfers.find((t) => t.id === tr.id);
      if (!target) return;
      target.status = 'RECEIVED';
      target.received_at = new Date().toISOString();
      for (const item of target.items) {
        const match = body.items?.find((i) => i.product_id === item.product.id);
        const rec = match?.qty_received ?? item.qty_shipped ?? item.qty_requested;
        item.qty_received = rec;

        const inv = draft.inventories.find(
          (i) => i.warehouse_id === target.dest_warehouse.id && i.product_id === item.product.id,
        );
        if (inv) {
          const next = new Decimal(inv.available_qty).plus(new Decimal(rec || '0'));
          inv.available_qty =
            inv.product.unit_type === 'UNIT' ? next.toFixed(0) : next.toFixed(3);
          inv.updated_at = new Date().toISOString();
        }
      }
    });

    return jsonOk(getDb().transfers.find((t) => t.id === tr.id)!);
  }),

  http.patch('*/api/v1/transfers/:id/cancel', ({ request, params }) => {
    const mgr = getLogisticsUser(request, ['LOCAL_MGR', 'REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    const db = getDb();
    const tr = db.transfers.find((t) => t.id === params.id);
    if (!tr) return jsonError(404, 'NOT_FOUND', 'Transfer not found');
    if (tr.status !== 'REQUESTED') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Only REQUESTED transfers can be cancelled');
    }

    updateDb((draft) => {
      const target = draft.transfers.find((t) => t.id === tr.id);
      if (!target) return;
      target.status = 'CANCELLED';
    });

    return jsonOk(getDb().transfers.find((t) => t.id === tr.id)!);
  }),
];
