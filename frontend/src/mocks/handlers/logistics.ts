import Decimal from 'decimal.js';
import { http } from 'msw';
import type {
  SupplierProduct as ProductRecord,
  SupplyStatus,
  Transfer,
  TransferStatus,
} from '@/api/types';
import type {
  CreateSupplyRequestInput,
  CreateTransferRequest,
  DispatchSupplyRequestInput,
  ReceiveSupplyRequest,
} from '@/api/logistics';
import { getDb, updateDb } from '@/mocks/db';
import { getAuthenticatedUser, jsonError, jsonOk } from '@/mocks/helpers';
import { applyInventoryStockDelta, getOrCreateInventory } from '@/mocks/inventoryStock';

function getLogisticsUser(request: Request, roles: string[]) {
  const auth = getAuthenticatedUser(request);
  if (auth.error) return { error: auth.error };
  if (!roles.includes(auth.user.role)) {
    return { error: jsonError(403, 'FORBIDDEN', 'Role not authorized for this resource') };
  }
  if (auth.user.role === 'LOCAL_MGR' || auth.user.role === 'REGIONAL_MGR') {
    const expectedType = auth.user.role === 'LOCAL_MGR' ? 'LOCAL_WILAYA' : 'REGIONAL_DC';
    const warehouse = auth.user.assigned_warehouse;
    if (
      !warehouse ||
      warehouse.type !== expectedType ||
      !getDb().warehouses.some((item) => item.id === warehouse.id && item.type === expectedType)
    ) {
      return { error: jsonError(403, 'FORBIDDEN', 'Manager has no matching assigned warehouse') };
    }
  }
  return { user: auth.user };
}

function getSupplyScopeError(
  user: { role: string; assigned_warehouse: { id: string } | null },
  supply: { dest_warehouse: { id: string } },
) {
  if (user.role === 'ADMIN' || user.assigned_warehouse?.id === supply.dest_warehouse.id)
    return null;
  return jsonError(403, 'FORBIDDEN', 'Supply request belongs to another RDC');
}

function getTransferScopeError(
  user: { role: string; assigned_warehouse: { id: string } | null },
  transfer: Transfer,
  action: 'approve' | 'reject' | 'dispatch' | 'receive' | 'cancel',
) {
  if (user.role === 'ADMIN') return null;
  const assignedId = user.assigned_warehouse?.id;
  const allowed =
    (action === 'approve' || action === 'reject' || action === 'dispatch'
      ? user.role === 'REGIONAL_MGR' && assignedId === transfer.source_warehouse.id
      : false) ||
    (action === 'receive' && assignedId === transfer.dest_warehouse.id) ||
    (action === 'cancel' &&
      ((user.role === 'LOCAL_MGR' &&
        transfer.transfer_type === 'RDC_TO_LOCAL' &&
        assignedId === transfer.dest_warehouse.id) ||
        (user.role === 'REGIONAL_MGR' &&
          transfer.transfer_type === 'RDC_TO_RDC' &&
          assignedId === transfer.source_warehouse.id)));
  return allowed
    ? null
    : jsonError(403, 'FORBIDDEN', 'Transfer is outside the assigned warehouse scope');
}

function parseQuantity(value: unknown, product: ProductRecord, requireStep = true): Decimal | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  let quantity: Decimal;
  try {
    quantity = new Decimal(value);
  } catch {
    return null;
  }
  if (!quantity.isFinite() || !quantity.gt(0)) return null;
  if (
    (product.unit_type === 'UNIT' && !quantity.isInteger()) ||
    (product.unit_type === 'WEIGHT_KG' && quantity.decimalPlaces() > 3)
  ) {
    return null;
  }
  if (requireStep) {
    let step: Decimal;
    try {
      step = new Decimal(product.qty_step);
    } catch {
      return null;
    }
    if (!step.isFinite() || !step.gt(0) || !quantity.mod(step).isZero()) return null;
  }
  return quantity;
}

function parseReceivedQuantity(value: unknown, product: ProductRecord): Decimal | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  let quantity: Decimal;
  try {
    quantity = new Decimal(value);
  } catch {
    return null;
  }
  if (
    !quantity.isFinite() ||
    quantity.lt(0) ||
    (product.unit_type === 'UNIT' && !quantity.isInteger()) ||
    (product.unit_type === 'WEIGHT_KG' && quantity.decimalPlaces() > 3)
  ) {
    return null;
  }
  return quantity;
}

function isValidDate(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && Number.isFinite(Date.parse(value));
}

export const logisticsHandlers = [
  // SUPPLIER SUPPLY REQUESTS
  http.get('*/api/v1/suppliers/supply-requests', ({ request }) => {
    const sup = getLogisticsUser(request, ['SUPPLIER']);
    if (sup.error) return sup.error;

    const url = new URL(request.url);
    const status = url.searchParams.get('status') as SupplyStatus | null;
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('page_size') ?? 50) || 50),
    );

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
      return jsonError(
        403,
        'FORBIDDEN',
        'Supplier account must be verified to create supply requests',
      );
    }

    let body: CreateSupplyRequestInput;
    try {
      body = (await request.json()) as CreateSupplyRequestInput;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const db = getDb();
    const product = db.products.find(
      (p) => p.id === body.product_id && p.supplier?.id === sup.user.id && p.is_active,
    );
    if (!product) return jsonError(404, 'NOT_FOUND', 'Active product not found');

    const dest = db.warehouses.find(
      (w) => w.id === body.dest_warehouse_id && w.type === 'REGIONAL_DC' && w.is_active,
    );
    if (!dest) return jsonError(404, 'NOT_FOUND', 'Active destination RDC not found');

    const qty = parseQuantity(body.qty_requested, product);
    if (!qty || qty.lt(new Decimal(product.min_order_qty))) {
      return jsonError(422, 'INVALID_QUANTITY', 'Quantity must meet the product step and minimum');
    }
    if (
      body.harvested_at !== null &&
      body.harvested_at !== undefined &&
      !isValidDate(body.harvested_at)
    ) {
      return jsonError(422, 'VALIDATION_ERROR', 'Invalid harvest date');
    }
    if (
      body.delivery_info !== null &&
      body.delivery_info !== undefined &&
      (!isValidDate(body.delivery_info.date) || !body.delivery_info.vehicle?.trim())
    ) {
      return jsonError(422, 'VALIDATION_ERROR', 'Delivery date and vehicle must both be valid');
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
    const sr = db.supplyRequests.find((s) => s.id === params.id && s.supplier.id === sup.user.id);
    if (!sr) return jsonError(404, 'NOT_FOUND', 'Supply request not found');
    if (sr.status !== 'APPROVED') {
      return jsonError(
        409,
        'ILLEGAL_TRANSITION',
        'Only APPROVED supply requests can be dispatched',
      );
    }

    let body: DispatchSupplyRequestInput;
    try {
      body = (await request.json()) as DispatchSupplyRequestInput;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }
    if (!isValidDate(body.delivery_info?.date) || !body.delivery_info?.vehicle?.trim()) {
      return jsonError(422, 'VALIDATION_ERROR', 'Delivery date and vehicle are required');
    }

    const dest = db.warehouses.find((warehouse) => warehouse.id === sr.dest_warehouse.id);
    const product = db.products.find((item) => item.id === sr.product.id);
    if (!dest || !product) return jsonError(409, 'VALIDATION_ERROR', 'Supply data is incomplete');
    const incomingQty = new Decimal(sr.qty_requested);
    const currentIncoming =
      db.inventories.find((row) => row.warehouse_id === dest.id && row.product_id === product.id)
        ?.incoming_qty ?? '0';
    if (!new Decimal(currentIncoming).plus(incomingQty).isFinite()) {
      return jsonError(409, 'VALIDATION_ERROR', 'Destination incoming stock is invalid');
    }

    updateDb((draft) => {
      const target = draft.supplyRequests.find((s) => s.id === sr.id);
      if (!target) return;
      const warehouse = draft.warehouses.find((item) => item.id === target.dest_warehouse.id);
      const stockProduct = draft.products.find((item) => item.id === target.product.id);
      if (!warehouse || !stockProduct) return;
      const inventory = getOrCreateInventory(draft, warehouse, stockProduct);
      applyInventoryStockDelta(draft, inventory, new Decimal(0), incomingQty);
      target.status = 'IN_TRANSIT';
      target.shipped_at = new Date().toISOString();
      target.delivery_info = {
        date: body.delivery_info.date.trim(),
        vehicle: body.delivery_info.vehicle.trim(),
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
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('page_size') ?? 50) || 50),
    );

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
    const scopeError = getSupplyScopeError(mgr.user, sr);
    if (scopeError) return scopeError;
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
    const scopeError = getSupplyScopeError(mgr.user, sr);
    if (scopeError) return scopeError;
    if (sr.status !== 'REQUESTED') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Only REQUESTED supplies can be rejected');
    }

    let body: { reason?: string } = {};
    try {
      body = (await request.json()) as { reason?: string };
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }
    const reason = body.reason?.trim();
    if (!reason) {
      return jsonError(422, 'VALIDATION_ERROR', 'A rejection reason is required');
    }

    updateDb((draft) => {
      const target = draft.supplyRequests.find((s) => s.id === sr.id);
      if (!target) return;
      target.status = 'REJECTED';
      target.qa_note = reason;
    });

    return jsonOk(getDb().supplyRequests.find((s) => s.id === sr.id)!);
  }),

  http.post('*/api/v1/rdc/supplies/:id/receive', async ({ request, params }) => {
    const mgr = getLogisticsUser(request, ['REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    const db = getDb();
    const sr = db.supplyRequests.find((s) => s.id === params.id);
    if (!sr) return jsonError(404, 'NOT_FOUND', 'Supply request not found');
    const scopeError = getSupplyScopeError(mgr.user, sr);
    if (scopeError) return scopeError;
    if (sr.status !== 'IN_TRANSIT') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Only IN_TRANSIT supplies can be received');
    }

    let body: ReceiveSupplyRequest;
    try {
      body = (await request.json()) as ReceiveSupplyRequest;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const product = db.products.find((item) => item.id === sr.product.id);
    const dest = db.warehouses.find((warehouse) => warehouse.id === sr.dest_warehouse.id);
    if (!product || !dest) return jsonError(409, 'VALIDATION_ERROR', 'Supply data is incomplete');
    const receivedQty = parseReceivedQuantity(body.qty_received, product);
    if (
      !receivedQty ||
      typeof body.quality_approved !== 'boolean' ||
      (body.qa_note !== null && typeof body.qa_note !== 'string') ||
      (body.quality_photo_url !== null && typeof body.quality_photo_url !== 'string')
    ) {
      return jsonError(422, 'VALIDATION_ERROR', 'Invalid QA receipt details');
    }
    if (!body.quality_approved && !body.qa_note?.trim()) {
      return jsonError(422, 'VALIDATION_ERROR', 'A QA note is required when quality is rejected');
    }
    if (body.qa_note && body.qa_note.length > 2000) {
      return jsonError(422, 'VALIDATION_ERROR', 'QA note is too long');
    }
    if (body.quality_photo_url?.trim()) {
      try {
        const photoUrl = new URL(body.quality_photo_url);
        if (!['http:', 'https:'].includes(photoUrl.protocol)) {
          return jsonError(422, 'VALIDATION_ERROR', 'Quality photo URL must use HTTP or HTTPS');
        }
      } catch {
        return jsonError(422, 'VALIDATION_ERROR', 'Invalid quality photo URL');
      }
    }

    const sourceInventory = db.inventories.find(
      (row) => row.warehouse_id === dest.id && row.product_id === product.id,
    );
    const currentIncoming = sourceInventory?.incoming_qty ?? '0';
    let incomingAfterReceipt: Decimal;
    try {
      incomingAfterReceipt = new Decimal(currentIncoming).minus(new Decimal(sr.qty_requested));
    } catch {
      return jsonError(409, 'VALIDATION_ERROR', 'Destination incoming stock is invalid');
    }
    if (!incomingAfterReceipt.isFinite() || incomingAfterReceipt.lt(0)) {
      return jsonError(409, 'VALIDATION_ERROR', 'Receipt exceeds tracked incoming stock');
    }

    updateDb((draft) => {
      const target = draft.supplyRequests.find((s) => s.id === sr.id);
      if (!target) return;
      const warehouse = draft.warehouses.find((item) => item.id === target.dest_warehouse.id);
      const stockProduct = draft.products.find((item) => item.id === target.product.id);
      if (!warehouse || !stockProduct) return;
      const inventory = getOrCreateInventory(draft, warehouse, stockProduct);
      const stockUpdated = applyInventoryStockDelta(
        draft,
        inventory,
        body.quality_approved ? receivedQty : new Decimal(0),
        new Decimal(sr.qty_requested).negated(),
      );
      if (!stockUpdated) return;
      target.status = 'RECEIVED';
      target.qty_received =
        stockProduct.unit_type === 'UNIT' ? receivedQty.toFixed(0) : receivedQty.toFixed(3);
      target.quality_approved = body.quality_approved;
      target.qa_note = body.qa_note?.trim() || null;
      target.quality_photo_url = body.quality_photo_url?.trim() || null;
      target.received_at = new Date().toISOString();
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
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('page_size') ?? 50) || 50),
    );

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
    if (!src.is_active || !dst.is_active || src.id === dst.id) {
      return jsonError(422, 'VALIDATION_ERROR', 'Transfer warehouses must be active and different');
    }
    if (src.type !== 'REGIONAL_DC') {
      return jsonError(422, 'VALIDATION_ERROR', 'Transfers must originate at an RDC');
    }
    const transferType = dst.type === 'REGIONAL_DC' ? 'RDC_TO_RDC' : 'RDC_TO_LOCAL';
    if (
      (transferType === 'RDC_TO_LOCAL' && dst.parent_rdc_id !== src.id) ||
      (transferType === 'RDC_TO_RDC' && src.id === dst.id)
    ) {
      return jsonError(422, 'VALIDATION_ERROR', 'Invalid transfer warehouse topology');
    }
    if (
      mgr.user.role === 'LOCAL_MGR' &&
      (dst.id !== mgr.user.assigned_warehouse?.id ||
        transferType !== 'RDC_TO_LOCAL' ||
        !getDb().transfers.some(
          (transfer) =>
            transfer.source_warehouse.id === src.id && transfer.dest_warehouse.id === dst.id,
        ))
    ) {
      return jsonError(403, 'FORBIDDEN', 'Local managers may request only from a known parent RDC');
    }
    if (
      mgr.user.role === 'REGIONAL_MGR' &&
      (src.id !== mgr.user.assigned_warehouse?.id || transferType !== 'RDC_TO_RDC')
    ) {
      return jsonError(403, 'FORBIDDEN', 'Regional managers may request transfers from their RDC');
    }
    if (
      mgr.user.role === 'ADMIN' &&
      transferType === 'RDC_TO_LOCAL' &&
      dst.parent_rdc_id !== src.id
    ) {
      return jsonError(422, 'VALIDATION_ERROR', 'Local warehouse must belong to the source RDC');
    }
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return jsonError(422, 'VALIDATION_ERROR', 'At least one transfer item is required');
    }
    const seenProductIds = new Set<string>();
    const transferItems: Transfer['items'] = [];
    for (const item of body.items) {
      if (!item || typeof item.product_id !== 'string' || seenProductIds.has(item.product_id)) {
        return jsonError(422, 'VALIDATION_ERROR', 'Transfer items must use unique product IDs');
      }
      const product = db.products.find(
        (candidate) => candidate.id === item.product_id && candidate.is_active,
      );
      if (!product) return jsonError(404, 'NOT_FOUND', 'Active transfer product not found');
      const quantity = parseQuantity(item.qty_requested, product);
      if (!quantity || quantity.lt(new Decimal(product.min_order_qty))) {
        return jsonError(422, 'INVALID_QUANTITY', 'Transfer quantity is invalid for this product');
      }
      seenProductIds.add(item.product_id);
      transferItems.push({
        product: { id: product.id, name_fr: product.name_fr },
        qty_requested: product.unit_type === 'UNIT' ? quantity.toFixed(0) : quantity.toFixed(3),
        qty_shipped: null,
        qty_received: null,
      });
    }

    const transfer: Transfer = {
      id: crypto.randomUUID(),
      transfer_number: `TRF-${String(db.nextTransferSeq).padStart(6, '0')}`,
      transfer_type: transferType,
      status: 'REQUESTED',
      source_warehouse: { id: src.id, code: src.code, name_fr: src.name_fr },
      dest_warehouse: { id: dst.id, code: dst.code, name_fr: dst.name_fr },
      items: transferItems,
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
    const scopeError = getTransferScopeError(mgr.user, tr, 'approve');
    if (scopeError) return scopeError;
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

  http.patch('*/api/v1/transfers/:id/reject', async ({ request, params }) => {
    const mgr = getLogisticsUser(request, ['REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    const db = getDb();
    const tr = db.transfers.find((t) => t.id === params.id);
    if (!tr) return jsonError(404, 'NOT_FOUND', 'Transfer not found');
    const scopeError = getTransferScopeError(mgr.user, tr, 'reject');
    if (scopeError) return scopeError;
    if (tr.status !== 'REQUESTED') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Transfer must be REQUESTED');
    }

    let body: { reason?: string };
    try {
      body = (await request.json()) as { reason?: string };
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }
    if (!body.reason?.trim()) {
      return jsonError(422, 'VALIDATION_ERROR', 'A rejection reason is required');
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
    const scopeError = getTransferScopeError(mgr.user, tr, 'dispatch');
    if (scopeError) return scopeError;
    if (tr.status !== 'APPROVED') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Transfer must be APPROVED');
    }

    let body: {
      items?: Array<{ product_id: string; qty_shipped: string }>;
      estimated_arrival_at?: string | null;
    };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }
    if (!Array.isArray(body.items) || body.items.length !== tr.items.length) {
      return jsonError(422, 'VALIDATION_ERROR', 'Dispatch quantities are required for every item');
    }
    if (body.estimated_arrival_at != null && !isValidDate(body.estimated_arrival_at)) {
      return jsonError(422, 'VALIDATION_ERROR', 'Invalid estimated arrival date');
    }

    const sourceWarehouse = db.warehouses.find(
      (warehouse) => warehouse.id === tr.source_warehouse.id,
    );
    const destWarehouse = db.warehouses.find((warehouse) => warehouse.id === tr.dest_warehouse.id);
    if (!sourceWarehouse || !destWarehouse) {
      return jsonError(409, 'VALIDATION_ERROR', 'Transfer warehouse is missing');
    }
    const shipped = new Map<string, Decimal>();
    for (const transferItem of tr.items) {
      const bodyItem = body.items.find((item) => item.product_id === transferItem.product.id);
      const product = db.products.find((candidate) => candidate.id === transferItem.product.id);
      if (!bodyItem || !product || shipped.has(transferItem.product.id)) {
        return jsonError(422, 'VALIDATION_ERROR', 'Dispatch item list does not match the transfer');
      }
      const quantity = parseReceivedQuantity(bodyItem.qty_shipped, product);
      if (!quantity?.gt(0) || quantity.gt(new Decimal(transferItem.qty_requested))) {
        return jsonError(
          422,
          'INVALID_QUANTITY',
          'Shipped quantity must be positive and not exceed requested',
        );
      }
      const stock = db.inventories.find(
        (row) => row.warehouse_id === sourceWarehouse.id && row.product_id === product.id,
      );
      if (!stock || new Decimal(stock.available_qty).lt(quantity)) {
        return jsonError(409, 'INSUFFICIENT_STOCK', 'RDC does not have enough available stock');
      }
      const destinationStock = db.inventories.find(
        (row) => row.warehouse_id === destWarehouse.id && row.product_id === product.id,
      );
      const incoming = new Decimal(destinationStock?.incoming_qty ?? '0').plus(quantity);
      if (!incoming.isFinite()) {
        return jsonError(409, 'VALIDATION_ERROR', 'Destination incoming stock is invalid');
      }
      shipped.set(product.id, quantity);
    }
    if (body.items.some((item) => !shipped.has(item.product_id))) {
      return jsonError(422, 'VALIDATION_ERROR', 'Dispatch item list does not match the transfer');
    }

    updateDb((draft) => {
      const target = draft.transfers.find((t) => t.id === tr.id);
      if (!target) return;
      const source = draft.warehouses.find(
        (warehouse) => warehouse.id === target.source_warehouse.id,
      );
      const destination = draft.warehouses.find(
        (warehouse) => warehouse.id === target.dest_warehouse.id,
      );
      if (!source || !destination) return;
      for (const item of target.items) {
        const product = draft.products.find((candidate) => candidate.id === item.product.id);
        const quantity = shipped.get(item.product.id);
        if (!product || !quantity) return;
        const sourceInventory = draft.inventories.find(
          (row) => row.warehouse_id === source.id && row.product_id === product.id,
        );
        if (!sourceInventory) return;
        const destinationInventory = getOrCreateInventory(draft, destination, product);
        applyInventoryStockDelta(draft, sourceInventory, quantity.negated(), new Decimal(0));
        applyInventoryStockDelta(draft, destinationInventory, new Decimal(0), quantity);
        item.qty_shipped = product.unit_type === 'UNIT' ? quantity.toFixed(0) : quantity.toFixed(3);
      }
      target.status = 'IN_TRANSIT';
      target.shipped_at = new Date().toISOString();
      target.estimated_arrival_at = body.estimated_arrival_at ?? null;
    });

    return jsonOk(getDb().transfers.find((t) => t.id === tr.id)!);
  }),

  http.patch('*/api/v1/transfers/:id/receive', async ({ request, params }) => {
    const mgr = getLogisticsUser(request, ['LOCAL_MGR', 'REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    const db = getDb();
    const tr = db.transfers.find((t) => t.id === params.id);
    if (!tr) return jsonError(404, 'NOT_FOUND', 'Transfer not found');
    const scopeError = getTransferScopeError(mgr.user, tr, 'receive');
    if (scopeError) return scopeError;
    if (tr.status !== 'IN_TRANSIT') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Transfer must be IN_TRANSIT');
    }

    let body: { items?: Array<{ product_id: string; qty_received: string }> };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }
    if (!Array.isArray(body.items) || body.items.length !== tr.items.length) {
      return jsonError(422, 'VALIDATION_ERROR', 'Receipt quantities are required for every item');
    }

    const destWarehouse = db.warehouses.find((warehouse) => warehouse.id === tr.dest_warehouse.id);
    if (!destWarehouse)
      return jsonError(409, 'VALIDATION_ERROR', 'Destination warehouse is missing');
    const received = new Map<string, Decimal>();
    for (const transferItem of tr.items) {
      const bodyItem = body.items.find((item) => item.product_id === transferItem.product.id);
      const product = db.products.find((candidate) => candidate.id === transferItem.product.id);
      if (
        !bodyItem ||
        !product ||
        received.has(transferItem.product.id) ||
        !transferItem.qty_shipped
      ) {
        return jsonError(422, 'VALIDATION_ERROR', 'Receipt item list does not match the transfer');
      }
      const quantity = parseReceivedQuantity(bodyItem.qty_received, product);
      if (!quantity || quantity.gt(new Decimal(transferItem.qty_shipped))) {
        return jsonError(
          422,
          'INVALID_QUANTITY',
          'Received quantity must not exceed shipped quantity',
        );
      }
      const destinationStock = db.inventories.find(
        (row) => row.warehouse_id === destWarehouse.id && row.product_id === product.id,
      );
      if (
        !destinationStock ||
        new Decimal(destinationStock.incoming_qty).lt(new Decimal(transferItem.qty_shipped))
      ) {
        return jsonError(
          409,
          'VALIDATION_ERROR',
          'Transfer is not tracked in destination incoming stock',
        );
      }
      received.set(product.id, quantity);
    }
    if (body.items.some((item) => !received.has(item.product_id))) {
      return jsonError(422, 'VALIDATION_ERROR', 'Receipt item list does not match the transfer');
    }

    updateDb((draft) => {
      const target = draft.transfers.find((t) => t.id === tr.id);
      if (!target) return;
      const destination = draft.warehouses.find(
        (warehouse) => warehouse.id === target.dest_warehouse.id,
      );
      if (!destination) return;
      for (const item of target.items) {
        const product = draft.products.find((candidate) => candidate.id === item.product.id);
        const quantity = received.get(item.product.id);
        if (!product || !quantity || !item.qty_shipped) return;
        const inventory = draft.inventories.find(
          (row) => row.warehouse_id === destination.id && row.product_id === product.id,
        );
        if (!inventory) return;
        applyInventoryStockDelta(
          draft,
          inventory,
          quantity,
          new Decimal(item.qty_shipped).negated(),
        );
        item.qty_received =
          product.unit_type === 'UNIT' ? quantity.toFixed(0) : quantity.toFixed(3);
      }
      target.status = 'RECEIVED';
      target.received_at = new Date().toISOString();
    });

    return jsonOk(getDb().transfers.find((t) => t.id === tr.id)!);
  }),

  http.patch('*/api/v1/transfers/:id/cancel', ({ request, params }) => {
    const mgr = getLogisticsUser(request, ['LOCAL_MGR', 'REGIONAL_MGR', 'ADMIN']);
    if (mgr.error) return mgr.error;

    const db = getDb();
    const tr = db.transfers.find((t) => t.id === params.id);
    if (!tr) return jsonError(404, 'NOT_FOUND', 'Transfer not found');
    const scopeError = getTransferScopeError(mgr.user, tr, 'cancel');
    if (scopeError) return scopeError;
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
