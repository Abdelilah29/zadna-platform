# دليل ربط الفرونت اند: PanierLocal x ZADNA OS API v1

هذا الملف مولد من كود الباكند بعد الإصلاحات (تاريخ 2026-12-21). عدد المسارات: 78.

## 0. تغييرات يجب معرفتها

- تعيين الموصل يستعمل الحقل `delivery_agent_id` (وليس `agent_id`).
- طلب لا يخصك في `GET /orders/{order_id}` يعيد `404 NOT_FOUND` وليس `403`.
- هذه التغييرات موجودة في النسخة المصلحة من الباكند، فتأكد أن السيرفر الذي تتصل به يشغلها.

## 1. التشغيل والإعداد

- محليا: `http://localhost:8000`، والمسارات تحت `/api/v1`.
- توثيق تفاعلي: `http://localhost:8000/docs`.
- فحص الحياة: `GET /health` (خارج `/api/v1`).
- في مشروع Vite: `VITE_API_URL=http://localhost:8000` (دون `/` في الآخر).
- CORS يسمح افتراضيا بـ `http://localhost:5173` و`http://127.0.0.1:5173`. لأي عنوان آخر يضيفه صاحب الباكند إلى `CORS_ORIGINS`.

## 2. المصادقة

1. `POST /auth/login` أو `POST /auth/register` يعيدان `access_token` و`user`.
2. أرسل `Authorization: Bearer <access_token>`.
3. مدة التوكن الافتراضية 120 دقيقة ولا يوجد refresh token. عند `401 TOKEN_EXPIRED` أو `401 NOT_AUTHENTICATED` احذف التوكن وارجع إلى `/login`. أما `401 INVALID_CREDENTIALS` فيُعرض داخل نموذج الدخول.

| الدور | الصفحة الرئيسية |
|---|---|
| CUSTOMER | `/` |
| SUPPLIER | `/supplier` |
| LOCAL_MGR | `/warehouse` |
| REGIONAL_MGR | `/rdc` |
| DELIVERY_AGENT | `/delivery` |
| ADMIN | `/admin` |

## 3. قواعد عامة

- المبالغ والكميات في الردود **نصوص** مثل `"120.00"`. لا تحسب بها بأعداد float، واعرض المجاميع كما تأتي من الباكند.
- التواريخ ISO 8601 بتوقيت UTC، وتُعرض بتوقيت `Africa/Algiers`.
- التقسيم إلى صفحات: `{ items, page, page_size, total }`. بعض القوائم تعيد مصفوفة مباشرة (انظر نوع الرد لكل مسار).
- العربية: استعمل حقول `name_ar` واتجاه RTL عندما `preferred_lang === "ar"`.
- `204` لا يحتوي جسما.

## 4. الأخطاء

الشكل: `{ "error": { "code", "message", "details" } }`. اعتمد على `error.code` لا على `message`.

| HTTP | code | التصرف |
|---|---|---|
| 400 | BAD_REQUEST | JSON غير صالح أو `Idempotency-Key` مفقود |
| 401 | NOT_AUTHENTICATED / TOKEN_EXPIRED | العودة إلى الدخول |
| 401 | INVALID_CREDENTIALS | خطأ في نموذج الدخول |
| 403 | FORBIDDEN | دور غير مسموح، أو مورد غير موثق |
| 404 | NOT_FOUND | غير موجود أو لا يخصك |
| 409 | INSUFFICIENT_STOCK | `details[]` فيه `product_id` و`requested` و`available` |
| 409 | ILLEGAL_TRANSITION / STATE_CONFLICT | أعد جلب العنصر |
| 409 | CART_EMPTY / DUPLICATE | رسالة للمستخدم |
| 422 | VALIDATION_ERROR / INVALID_QUANTITY | `details[]` فيه `field` و`message` غالبا، وقد يكون `null` |
| 422 | INVALID_DELIVERY_CODE / WILAYA_NOT_SERVED | رسالة مناسبة |
| 429 | RATE_LIMITED | انتظر `details.retry_after_seconds` |
| 500 | INTERNAL_ERROR | رسالة عامة مع ترويسة `X-Request-ID` |

## 5. العميل الجاهز للاستعمال

```ts
const BASE = `${import.meta.env.VITE_API_URL}/api/v1`;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details: unknown) {
    super(message);
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = localStorage.getItem("pl_token");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");

  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new ApiError(res.status, data?.error?.code ?? "INTERNAL_ERROR",
      data?.error?.message ?? res.statusText, data?.error?.details);
    if (err.code === "TOKEN_EXPIRED" || err.code === "NOT_AUTHENTICATED") {
      localStorage.removeItem("pl_token");
      window.location.assign("/login");
    }
    throw err;
  }
  return data as T;
}
```

مثال إنشاء طلب (أنشئ المفتاح مرة واحدة لكل محاولة شراء، وأعد استعماله عند إعادة المحاولة):

```ts
const key = crypto.randomUUID();
await apiFetch<CheckoutResponse>("/orders", {
  method: "POST",
  headers: { "Idempotency-Key": key },
  body: JSON.stringify({ address_id, payment_method: "COD" }),
});
```

## 6. دورة الطلب

`PENDING → CONFIRMED → PREPARING → READY → OUT_FOR_DELIVERY → DELIVERED`

| الانتقال | من يقوم به |
|---|---|
| PENDING → CONFIRMED / REJECTED | المورد |
| PENDING أو CONFIRMED → CANCELLED | العميل أو ADMIN |
| CONFIRMED → PREPARING → READY | المورد أو المدير المحلي |
| تعيين الموصل | المدير المحلي أو ADMIN |
| READY → OUT_FOR_DELIVERY → DELIVERED | الموصل عبر `/deliveries` |

الطلب يُقسم إلى طلب فرعي لكل مورد، وحالة الطلب هي أقل حالة بين الطلبات الفرعية النشطة.

## 7. الإشعارات

لا يوجد WebSocket. استعلم `GET /notifications?unread=true` كل 30 إلى 60 ثانية.

## 8. نواقص معروفة في الباكند (ناقشها مع صاحب الباكند)

- **لا يوجد مسار يعطي المورد أو المديرين قائمة المستودعات.** `GET /admin/warehouses` خاص بـ ADMIN، و`/auth/me` لا يعيد `parent_rdc_id`. لذلك لا يمكن بناء قائمة اختيار `dest_warehouse_id` (طلب التوريد)، ولا `target_rdc_id` (المنتج الجديد)، ولا `source_warehouse_id` (التحويل) دون مسار جديد. لا تكتب المعرفات ثابتة في الكود.
- `GET /alerts` يحتاج `is_resolved` صراحة.
- بعض محاولات الوصول إلى عناصر الآخرين تعيد `403` بدل `404` (التقييم، التوصيل، تعيين الموصل، وبعض عمليات التوريد والتحويل)، فعالج الاثنين.

### حسابات تجريبية

بعد تشغيل سكربت البذر، حسب توثيق المشروع، كلمة السر `DemoPass123!`: `customer@demo.dz`، `supplier1@demo.dz`، `supplier2@demo.dz`، `supplier3@demo.dz` (غير موثق)، `local.alger@demo.dz`، `regional.north@demo.dz`، `agent@demo.dz`، `admin@demo.dz`.


## 9. مرجع المسارات

كل المسارات تبدأ بـ `/api/v1` ما عدا `/health`.

### Health

#### `GET /health`
- الصلاحية: عام (دون توكن)
- الرد: `200` ← `Record<string, string>`

### Auth

#### `POST /auth/register`
- الصلاحية: عام (دون توكن)
- جسم الطلب: `RegisterRequest`
- الرد: `201` ← `AuthResponse`
- ملاحظة: للعميل أو المورد فقط. المورد يجب أن يرسل `supplier_profile` ويبقى غير موثق حتى يوافق المدير.

#### `POST /auth/login`
- الصلاحية: عام (دون توكن)
- جسم الطلب: `LoginRequest`
- الرد: `200` ← `AuthResponse`
- ملاحظة: الحساب المعطل أو كلمة السر الخاطئة: `401 INVALID_CREDENTIALS`. الحد الافتراضي 5 محاولات في الدقيقة لكل (IP, email).

#### `GET /auth/me`
- الصلاحية: أي مستخدم مسجل
- الرد: `200` ← `UserOut`

### Public Catalog

#### `GET /wilayas`
- الصلاحية: عام (دون توكن)
- معاملات الرابط: `region`: `Region`؛ `served`: `boolean`
- الرد: `200` ← `WilayaOut[]`

#### `GET /categories`
- الصلاحية: عام (دون توكن)
- الرد: `200` ← `CategoryOut[]`

#### `GET /catalog`
- الصلاحية: عام (دون توكن)
- معاملات الرابط: `wilaya`: `number` (إلزامي، ge 1، le 58)؛ `q`: `string`؛ `category`: `string`؛ `antigaspi`: `boolean` (الافتراضي False)؛ `in_season`: `boolean` (الافتراضي False)؛ `available_only`: `boolean` (الافتراضي False)؛ `supplier_id`: `string`؛ `sort`: `string` (الافتراضي newest، pattern ^(price_asc|price_desc|newest|name)$)؛ `page`: `number` (الافتراضي 1، ge 1)؛ `page_size`: `number` (الافتراضي 20، ge 1، le 100)
- الرد: `200` ← `PaginationEnvelope<ProductCatalogOut>`
- ملاحظة: `wilaya` إلزامي. `category` هو slug. `antigaspi` و`in_season` و`available_only` للتصفية.

#### `GET /catalog/{product_id}`
- الصلاحية: عام (دون توكن)
- معاملات الرابط: `wilaya`: `number` (إلزامي، ge 1، le 58)
- الرد: `200` ← `ProductCatalogOut`

#### `GET /catalog/{product_id}/alternatives`
- الصلاحية: عام (دون توكن)
- معاملات الرابط: `wilaya`: `number` (إلزامي، ge 1، le 58)؛ `limit`: `number` (الافتراضي 4، ge 1، le 12)
- الرد: `200` ← `AlternativesResponse`

### Cart

#### `GET /cart`
- الصلاحية: `CUSTOMER`
- معاملات الرابط: `wilaya_code`: `number` (ge 1، le 58)
- الرد: `200` ← `CartOut`
- ملاحظة: مرر `wilaya_code` لحساب التوفر حسب الولاية.

#### `PUT /cart/items`
- الصلاحية: `CUSTOMER`
- جسم الطلب: `CartItemUpsertRequest`
- الرد: `200` ← `CartOut`
- ملاحظة: `quantity` هي الكمية الجديدة (تستبدل ولا تُجمع). يجب أن تحترم `min_order_qty` و`qty_step` وإلا `422 INVALID_QUANTITY`.

#### `DELETE /cart/items/{product_id}`
- الصلاحية: `CUSTOMER`
- الرد: `200` ← `CartOut`

#### `DELETE /cart`
- الصلاحية: `CUSTOMER`
- الرد: `204` ← `void`

### Addresses

#### `GET /addresses`
- الصلاحية: `CUSTOMER`
- الرد: `200` ← `AddressOut[]`

#### `POST /addresses`
- الصلاحية: `CUSTOMER`
- جسم الطلب: `AddressCreate`
- الرد: `201` ← `AddressOut`

#### `PATCH /addresses/{address_id}`
- الصلاحية: `CUSTOMER`
- جسم الطلب: `AddressUpdate`
- الرد: `200` ← `AddressOut`

#### `DELETE /addresses/{address_id}`
- الصلاحية: `CUSTOMER`
- الرد: `204` ← `void`

### Orders & Sub-Orders

#### `POST /orders`
- الصلاحية: `CUSTOMER`
- ترويسات: `Idempotency-Key`
- جسم الطلب: `CheckoutRequest`
- الرد: `201` ← `CheckoutResponse`
- ملاحظة: ترويسة `Idempotency-Key` إلزامية (1-64 حرفا). أرسل `address_id`، أو `delivery_address` مع `delivery_phone` (عندها تُستعمل ولاية السلة). `201` للطلب الجديد و`200` عند تكرار نفس المفتاح. أخطاء: `CART_EMPTY`، `INSUFFICIENT_STOCK`، `WILAYA_NOT_SERVED` (422).

#### `GET /orders/my`
- الصلاحية: `CUSTOMER`
- معاملات الرابط: `status`: `OrderStatus`؛ `page`: `number` (الافتراضي 1، ge 1)؛ `page_size`: `number` (الافتراضي 20، ge 1، le 100)
- الرد: `200` ← `PaginationEnvelope<OrderOut>`

#### `GET /orders/{order_id}`
- الصلاحية: أي مستخدم مسجل
- الرد: `200` ← `OrderOut`
- ملاحظة: لمن له علاقة بالطلب فقط، وإلا `404`. المدير الجهوي يرى طلبات المستودعات التابعة لمركزه فقط. `delivery_code` يظهر للعميل صاحب الطلب وللمدير `ADMIN` فقط.

#### `POST /sub-orders/{sub_order_id}/transitions`
- الصلاحية: أي مستخدم مسجل
- جسم الطلب: `TransitionRequest`
- الرد: `200` ← `TransitionResponse`
- ملاحظة: اعرض الأزرار من `allowed_transitions` فقط. أما بدء التوصيل وتأكيده فيكونان من مسارات `/deliveries`. خطأ الانتقال: `409 ILLEGAL_TRANSITION`.

#### `POST /orders/{order_id}/rating`
- الصلاحية: `CUSTOMER`
- جسم الطلب: `OrderRatingCreate`
- الرد: `201` ← `OrderRatingOut`
- ملاحظة: بعد `DELIVERED` فقط.

### Supplier Portal

#### `GET /suppliers/dashboard`
- الصلاحية: `SUPPLIER`
- الرد: `200` ← `SupplierDashboardOut`

#### `GET /suppliers/products`
- الصلاحية: `SUPPLIER`
- معاملات الرابط: `q`: `string`؛ `category`: `string`؛ `is_active`: `boolean`؛ `page`: `number` (الافتراضي 1، ge 1)؛ `page_size`: `number` (الافتراضي 20، ge 1، le 100)
- الرد: `200` ← `PaginationEnvelope<SupplierProductOut>`

#### `POST /suppliers/products`
- الصلاحية: `SUPPLIER`
- جسم الطلب: `SupplierProductCreate`
- الرد: `201` ← `SupplierProductOut`

#### `PATCH /suppliers/products/{product_id}`
- الصلاحية: `SUPPLIER`
- جسم الطلب: `SupplierProductUpdate`
- الرد: `200` ← `SupplierProductOut`

#### `DELETE /suppliers/products/{product_id}`
- الصلاحية: `SUPPLIER`
- الرد: `204` ← `void`

#### `GET /suppliers/sub-orders`
- الصلاحية: `SUPPLIER`
- معاملات الرابط: `status`: `SubOrderStatus`؛ `page`: `number` (الافتراضي 1، ge 1)؛ `page_size`: `number` (الافتراضي 20، ge 1، le 100)
- الرد: `200` ← `PaginationEnvelope<SupplierSubOrderOut>`

### Warehouse Orders & Dispatch

#### `GET /warehouse/orders`
- الصلاحية: `ADMIN`، `LOCAL_MGR`
- معاملات الرابط: `status`: `OrderStatus`؛ `unassigned`: `boolean`؛ `page`: `number` (الافتراضي 1، ge 1)؛ `page_size`: `number` (الافتراضي 20، ge 1، le 100)
- الرد: `200` ← `PaginationEnvelope<WarehouseOrderOut>`

#### `GET /warehouse/agents`
- الصلاحية: `ADMIN`، `LOCAL_MGR`
- معاملات الرابط: `available`: `boolean`
- الرد: `200` ← `WarehouseAgentOut[]`

#### `POST /orders/{order_id}/assign-agent`
- الصلاحية: `ADMIN`، `LOCAL_MGR`
- جسم الطلب: `AssignAgentRequest`
- الرد: `200` ← `AssignAgentResponse`
- ملاحظة: الحقل `delivery_agent_id`. الموصل من نفس المستودع المحلي ومتاح (`is_available`). معرفه من `GET /warehouse/agents`.

### Inventory & Alerts

#### `GET /warehouse/inventory`
- الصلاحية: `ADMIN`، `LOCAL_MGR`، `REGIONAL_MGR`
- معاملات الرابط: `status`: `InventoryStatus`؛ `q`: `string`؛ `warehouse_id`: `string`؛ `page`: `number` (الافتراضي 1، ge 1)؛ `page_size`: `number` (الافتراضي 20، ge 1، le 100)
- الرد: `200` ← `PaginationEnvelope<InventoryRowOut>`

#### `POST /warehouse/inventory/adjust`
- الصلاحية: `ADMIN`، `LOCAL_MGR`، `REGIONAL_MGR`
- جسم الطلب: `InventoryAdjustRequest`
- الرد: `200` ← `InventoryRowOut`

#### `GET /alerts`
- الصلاحية: `ADMIN`، `LOCAL_MGR`، `REGIONAL_MGR`
- معاملات الرابط: `is_resolved`: `boolean`؛ `alert_type`: `AlertType`؛ `page`: `number` (الافتراضي 1، ge 1)؛ `page_size`: `number` (الافتراضي 20، ge 1، le 100)
- الرد: `200` ← `PaginationEnvelope<AlertOut>`
- ملاحظة: **أرسل دائما `is_resolved=false` أو `true`**. بدونه تعود القائمة فارغة (خلل معروف في الباكند).

### Supply Requests & RDC Reception

#### `GET /suppliers/supply-requests`
- الصلاحية: `SUPPLIER`
- معاملات الرابط: `status`: `SupplyStatus`؛ `origin`: `SupplyOrigin`؛ `page`: `number` (الافتراضي 1، ge 1)؛ `page_size`: `number` (الافتراضي 20، ge 1، le 100)
- الرد: `200` ← `PaginationEnvelope<SupplyRequestOut>`

#### `POST /suppliers/supply-requests`
- الصلاحية: `SUPPLIER`
- جسم الطلب: `SupplyRequestCreate`
- الرد: `201` ← `SupplyRequestOut`
- ملاحظة: المورد موثق، والمنتج من منتجاته، و`dest_warehouse_id` مركز جهوي.

#### `POST /suppliers/supply-requests/{supply_id}/dispatch`
- الصلاحية: `SUPPLIER`
- جسم الطلب: `SupplyRequestDispatch`
- الرد: `200` ← `SupplyRequestOut`

#### `GET /rdc/supplies`
- الصلاحية: `ADMIN`، `REGIONAL_MGR`
- معاملات الرابط: `status`: `SupplyStatus`؛ `origin`: `SupplyOrigin`؛ `page`: `number` (الافتراضي 1، ge 1)؛ `page_size`: `number` (الافتراضي 20، ge 1، le 100)
- الرد: `200` ← `PaginationEnvelope<SupplyRequestOut>`

#### `POST /rdc/supplies/{supply_id}/approve`
- الصلاحية: `ADMIN`، `REGIONAL_MGR`
- الرد: `200` ← `SupplyRequestOut`

#### `POST /rdc/supplies/{supply_id}/reject`
- الصلاحية: `ADMIN`، `REGIONAL_MGR`
- جسم الطلب: `SupplyRequestReject`
- الرد: `200` ← `SupplyRequestOut`

#### `POST /rdc/supplies/{supply_id}/receive`
- الصلاحية: `REGIONAL_MGR`
- جسم الطلب: `SupplyRequestReceive`
- الرد: `200` ← `SupplyRequestOut`

### Stock Transfers

#### `GET /transfers`
- الصلاحية: `ADMIN`، `LOCAL_MGR`، `REGIONAL_MGR`
- معاملات الرابط: `status`: `TransferStatus`؛ `transfer_type`: `TransferType`؛ `direction`: `string` (pattern ^(inbound|outbound)$)؛ `page`: `number` (الافتراضي 1، ge 1)؛ `page_size`: `number` (الافتراضي 20، ge 1، le 100)
- الرد: `200` ← `PaginationEnvelope<TransferOut>`

#### `POST /transfers`
- الصلاحية: `LOCAL_MGR`، `REGIONAL_MGR`
- جسم الطلب: `TransferCreate`
- الرد: `201` ← `TransferOut`
- ملاحظة: المحلي: الوجهة هي مستودعه. `RDC_TO_LOCAL` من مركز جهوي إلى محلي، و`RDC_TO_RDC` بين مركزين. المدير `ADMIN` يستعمل `/admin/transfers/override`.

#### `PATCH /transfers/{transfer_id}/approve`
- الصلاحية: `ADMIN`، `REGIONAL_MGR`
- الرد: `200` ← `TransferOut`
- ملاحظة: مدير المركز المصدر أو `ADMIN`.

#### `PATCH /transfers/{transfer_id}/dispatch`
- الصلاحية: `ADMIN`، `REGIONAL_MGR`
- جسم الطلب: `TransferDispatchRequest`
- الرد: `200` ← `TransferOut`
- ملاحظة: مدير المركز المصدر أو `ADMIN`.

#### `PATCH /transfers/{transfer_id}/receive`
- الصلاحية: `ADMIN`، `LOCAL_MGR`، `REGIONAL_MGR`
- جسم الطلب: `TransferReceiveRequest`
- الرد: `200` ← `TransferOut`
- ملاحظة: مدير الوجهة أو `ADMIN`.

#### `PATCH /transfers/{transfer_id}/reject`
- الصلاحية: `ADMIN`، `REGIONAL_MGR`
- جسم الطلب: `TransferRejectRequest`
- الرد: `200` ← `TransferOut`
- ملاحظة: مدير المركز المصدر أو `ADMIN`.

#### `PATCH /transfers/{transfer_id}/cancel`
- الصلاحية: `ADMIN`، `LOCAL_MGR`، `REGIONAL_MGR`
- الرد: `200` ← `TransferOut`
- ملاحظة: من أنشأ التحويل أو `ADMIN` فقط.

### Delivery Agent

#### `GET /deliveries/assigned`
- الصلاحية: `DELIVERY_AGENT`
- معاملات الرابط: `status`: `OrderStatus`
- الرد: `200` ← `DeliveryAssignedOut[]`
- ملاحظة: دون `status` تعود الطلبات `READY` و`OUT_FOR_DELIVERY`.

#### `POST /deliveries/{order_id}/start`
- الصلاحية: `DELIVERY_AGENT`
- الرد: `200` ← `DeliveryStartOut`
- ملاحظة: يشترط أن تكون كل الطلبات الفرعية النشطة `READY`.

#### `POST /deliveries/{order_id}/confirm`
- الصلاحية: `DELIVERY_AGENT`
- جسم الطلب: `DeliveryConfirmRequest`
- الرد: `200` ← `DeliveryConfirmOut`
- ملاحظة: `delivery_code` من 6 خانات يعطيه العميل للموصل. الخطأ: `422 INVALID_DELIVERY_CODE`.

#### `POST /deliveries/{order_id}/fail`
- الصلاحية: `DELIVERY_AGENT`
- جسم الطلب: `DeliveryFailRequest`
- الرد: `200` ← `DeliveryFailOut`
- ملاحظة: فقط وهو `OUT_FOR_DELIVERY`. تبقى الحالة كما هي.

#### `PATCH /deliveries/availability`
- الصلاحية: `DELIVERY_AGENT`
- جسم الطلب: `DeliveryAvailabilityRequest`
- الرد: `200` ← `DeliveryAvailabilityOut`

#### `GET /deliveries/summary`
- الصلاحية: `DELIVERY_AGENT`
- الرد: `200` ← `DeliverySummaryOut`

### Notifications

#### `GET /notifications`
- الصلاحية: أي مستخدم مسجل
- معاملات الرابط: `unread`: `boolean`؛ `page`: `number` (الافتراضي 1، ge 1)؛ `page_size`: `number` (الافتراضي 20، ge 1، le 100)
- الرد: `200` ← `NotificationListOut`
- ملاحظة: `unread=true` لغير المقروءة. الرد يحتوي `unread_count`.

#### `PATCH /notifications/{notification_id}/read`
- الصلاحية: أي مستخدم مسجل
- الرد: `200` ← `NotificationOut`

### Admin

#### `GET /admin/users`
- الصلاحية: `ADMIN`
- معاملات الرابط: `role`: `UserRole`؛ `is_active`: `boolean`؛ `q`: `string`؛ `page`: `number` (الافتراضي 1، ge 1)؛ `page_size`: `number` (الافتراضي 20، ge 1، le 100)
- الرد: `200` ← `PaginationEnvelope<UserOut>`

#### `POST /admin/users`
- الصلاحية: `ADMIN`
- جسم الطلب: `AdminUserCreate`
- الرد: `201` ← `UserOut`

#### `PATCH /admin/users/{user_id}`
- الصلاحية: `ADMIN`
- جسم الطلب: `AdminUserUpdate`
- الرد: `200` ← `UserOut`

#### `POST /admin/suppliers/{supplier_id}/verify`
- الصلاحية: `ADMIN`
- جسم الطلب: `SupplierVerifyRequest`
- الرد: `200` ← `UserOut`

#### `POST /admin/seasonal-produce/import`
- الصلاحية: `ADMIN`
- جسم الطلب: `FormData (file)`
- الرد: `200` ← `SeasonalImportReport`
- ملاحظة: `multipart/form-data` بحقل `file` (CSV بترميز UTF-8). لا تضبط `Content-Type` يدويا.

#### `GET /admin/products`
- الصلاحية: `ADMIN`
- معاملات الرابط: `q`: `string`؛ `supplier_id`: `string`؛ `is_active`: `boolean`؛ `page`: `number` (الافتراضي 1، ge 1)؛ `page_size`: `number` (الافتراضي 20، ge 1، le 100)
- الرد: `200` ← `PaginationEnvelope<AdminProductOut>`

#### `PATCH /admin/products/{product_id}`
- الصلاحية: `ADMIN`
- جسم الطلب: `AdminProductUpdate`
- الرد: `200` ← `AdminProductOut`

#### `GET /admin/categories`
- الصلاحية: `ADMIN`
- الرد: `200` ← `CategoryOut[]`

#### `POST /admin/categories`
- الصلاحية: `ADMIN`
- جسم الطلب: `CategoryCreate`
- الرد: `201` ← `CategoryOut`

#### `PATCH /admin/categories/{category_id}`
- الصلاحية: `ADMIN`
- جسم الطلب: `CategoryUpdate`
- الرد: `200` ← `CategoryOut`

#### `DELETE /admin/categories/{category_id}`
- الصلاحية: `ADMIN`
- الرد: `204` ← `void`

#### `GET /admin/wilayas`
- الصلاحية: `ADMIN`
- معاملات الرابط: `region`: `Region`؛ `served`: `boolean`
- الرد: `200` ← `WilayaOut[]`

#### `PATCH /admin/wilayas/{code}`
- الصلاحية: `ADMIN`
- جسم الطلب: `WilayaUpdate`
- الرد: `200` ← `WilayaOut`

#### `GET /admin/warehouses`
- الصلاحية: `ADMIN`
- معاملات الرابط: `type`: `WarehouseType`؛ `region`: `Region`
- الرد: `200` ← `WarehouseOut[]`

#### `POST /admin/warehouses`
- الصلاحية: `ADMIN`
- جسم الطلب: `WarehouseCreate`
- الرد: `201` ← `WarehouseOut`

#### `PATCH /admin/warehouses/{warehouse_id}`
- الصلاحية: `ADMIN`
- جسم الطلب: `WarehouseUpdate`
- الرد: `200` ← `WarehouseOut`

#### `POST /admin/replenishment/run`
- الصلاحية: `ADMIN`
- الرد: `200` ← `ReplenishmentRunOut`

#### `GET /admin/settings`
- الصلاحية: `ADMIN`
- الرد: `200` ← `SystemSettingsOut`

#### `PATCH /admin/settings`
- الصلاحية: `ADMIN`
- جسم الطلب: `SystemSettingsPatch`
- الرد: `200` ← `SystemSettingsOut`

#### `POST /admin/orders/{order_id}/force-cancel`
- الصلاحية: `ADMIN`
- جسم الطلب: `ForceCancelRequest`
- الرد: `200` ← `OrderOut`

#### `POST /admin/transfers/override`
- الصلاحية: `ADMIN`
- جسم الطلب: `TransferOverrideRequest`
- الرد: `201` ← `TransferOut`

#### `GET /admin/analytics`
- الصلاحية: `ADMIN`
- معاملات الرابط: `from`: `string`؛ `to`: `string`
- الرد: `200` ← `AdminAnalyticsOut`
- ملاحظة: `from` و`to` بصيغة `YYYY-MM-DD`.

## 10. أنواع TypeScript

```ts
export type DecimalInput = string | number; // يُفضل string
export type AlertType = "LOW_STOCK" | "OUT_OF_STOCK" | "ANTIGASPI";
export type InventoryStatus = "AVAILABLE" | "LOW_STOCK" | "OUT_OF_STOCK";
export type MovementType = "SUPPLY_IN" | "TRANSFER_OUT" | "TRANSFER_IN" | "RESERVE" | "RELEASE" | "SALE_OUT" | "ADJUSTMENT" | "EXPIRED_WASTE";
export type OrderStatus = "PENDING" | "CONFIRMED" | "PREPARING" | "READY" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";
export type ProduceType = "FRUIT" | "VEGETABLE" | "OTHER";
export type ReferenceType = "ORDER" | "SUB_ORDER" | "STOCK_TRANSFER" | "SUPPLY_REQUEST" | "MANUAL";
export type Region = "NORTH" | "EAST" | "WEST" | "SOUTH";
export type SubOrderStatus = "PENDING" | "CONFIRMED" | "REJECTED" | "PREPARING" | "READY" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";
export type SupplyOrigin = "AUTO_REPLENISHMENT" | "SUPPLIER_PROPOSAL" | "MANUAL";
export type SupplyStatus = "REQUESTED" | "APPROVED" | "IN_TRANSIT" | "RECEIVED" | "REJECTED" | "CANCELLED";
export type TransferStatus = "REQUESTED" | "APPROVED" | "IN_TRANSIT" | "RECEIVED" | "REJECTED" | "CANCELLED";
export type TransferType = "RDC_TO_LOCAL" | "RDC_TO_RDC";
export type UnitType = "UNIT" | "WEIGHT_KG";
export type UserRole = "CUSTOMER" | "SUPPLIER" | "REGIONAL_MGR" | "LOCAL_MGR" | "DELIVERY_AGENT" | "ADMIN";
export type WarehouseType = "REGIONAL_DC" | "LOCAL_WILAYA";

export interface PaginationEnvelope<T> { items: T[]; page: number; page_size: number; total: number; }
export interface ErrorEnvelope { error: { code: string; message: string; details: unknown }; }

export interface RegisterRequest {
  full_name: string;  // min_length=2, max_length=120
  email: string;
  phone: string;  // min_length=8, max_length=20
  password: string;  // min_length=8, max_length=128
  role: "CUSTOMER" | "SUPPLIER";
  preferred_lang?: "fr" | "ar" | "FR" | "AR";
  supplier_profile?: SupplierProfileIn | null;
}

export interface SupplierProfileIn {
  farm_name_fr: string;  // min_length=1, max_length=150
  farm_name_ar: string;  // min_length=1, max_length=150
  wilaya_code: number;  // ge=1, le=58
  address?: string | null;
  description_fr?: string | null;
  description_ar?: string | null;
  logo_url?: string | null;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: UserOut;
}

export interface UserOut {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  preferred_lang: string;
  is_active: boolean;
  is_available: boolean | null;
  assigned_warehouse: AssignedWarehouseBrief | null;
  supplier_profile: SupplierProfileOut | null;
  created_at: string;
  last_login_at: string | null;
}

export interface AssignedWarehouseBrief {
  id: string;
  code: string;
  name_fr: string;
  type: WarehouseType;
}

export interface SupplierProfileOut {
  farm_name_fr: string;
  farm_name_ar: string;
  wilaya_code: number;
  address: string | null;
  description_fr: string | null;
  description_ar: string | null;
  logo_url: string | null;
  is_verified: boolean;
}

export interface LoginRequest {
  email: string;
  password: string;  // min_length=1
}

export interface WilayaOut {
  code: number;
  name_fr: string;
  name_ar: string;
  region: Region;
  is_served: boolean;
}

export interface CategoryOut {
  id: string;
  slug: string;
  name_fr: string;
  name_ar: string;
  parent_id: string | null;
  sort_order: number;
}

export interface ProductCatalogOut {
  id: string;
  sku: string;
  name_fr: string;
  name_ar: string;
  category: CategoryBrief;
  unit_type: UnitType;
  qty_step: string;
  min_order_qty: string;
  base_price_dzd: string;
  effective_price_dzd: string;
  antigaspi_active: boolean;
  antigaspi_discount_pct: string;
  is_in_season: boolean;
  availability: "IN_STOCK" | "COMING_SOON" | "UNAVAILABLE";
  stock_status: InventoryStatus;
  available_qty: string;
  image_url: string | null;
  supplier: SupplierBrief;
}

export interface CategoryBrief {
  id: string;
  slug: string;
  name_fr: string;
  name_ar: string;
}

export interface SupplierBrief {
  id: string;
  farm_name_fr: string;
  farm_name_ar: string;
  wilaya_code: number;
}

export interface AlternativesResponse {
  items: ProductCatalogOut[];
}

export interface CartOut {
  id: string;
  wilaya_code: number | null;
  items: CartItemOut[];
  subtotal_dzd: string;
  discount_total_dzd: string;
  delivery_fee_dzd: string;
  total_dzd: string;
}

export interface CartItemOut {
  product: ProductCatalogOut;
  quantity: string;
  unit_price: string;
  effective_price_dzd: string;
  line_total: string;
  is_antigaspi: boolean;
  problem: "INSUFFICIENT_STOCK" | "UNAVAILABLE" | null;
}

export interface CartItemUpsertRequest {
  product_id: string;
  quantity: DecimalInput;  // gt=0
  wilaya_code?: number | null;  // ge=1, le=58
}

export interface AddressOut {
  id: string;
  label: string;
  wilaya_code: number;
  address: string;
  phone: string;
  is_default: boolean;
  created_at: string;
}

export interface AddressCreate {
  label: string;  // min_length=1, max_length=50
  wilaya_code: number;  // ge=1, le=58
  address: string;  // min_length=3
  phone: string;  // min_length=8, max_length=20
  is_default?: boolean;
}

export interface AddressUpdate {
  label?: string | null;  // min_length=1, max_length=50
  wilaya_code?: number | null;  // ge=1, le=58
  address?: string | null;  // min_length=3
  phone?: string | null;  // min_length=8, max_length=20
  is_default?: boolean | null;
}

export interface CheckoutRequest {
  payment_method?: "COD";
  address_id?: string | null;
  delivery_address?: string | null;  // min_length=3
  delivery_phone?: string | null;  // min_length=8, max_length=20
  customer_note?: string | null;
}

export interface CheckoutResponse {
  order: OrderOut;
  sub_orders: SubOrderOut[];
}

export interface OrderOut {
  id: string;
  order_number: string;
  status: OrderStatus;
  subtotal_dzd: string;
  discount_total_dzd: string;
  delivery_fee_dzd: string;
  total_dzd: string;
  payment_method: string;
  delivery_address: string;
  delivery_phone: string;
  customer_note: string | null;
  delivery_code: string | null;
  delivery_agent: DeliveryAgentBrief | null;
  created_at: string;
  delivered_at: string | null;
  sub_orders: SubOrderOut[];
}

export interface DeliveryAgentBrief {
  full_name: string;
  phone: string;
}

export interface SubOrderOut {
  id: string;
  sub_order_number: string;
  supplier: SubOrderSupplierBrief;
  status: SubOrderStatus;
  subtotal_dzd: string;
  discount_total_dzd: string;
  total_dzd: string;
  confirmed_at: string | null;
  ready_at: string | null;
  delivered_at: string | null;
  rejection_reason: string | null;
  allowed_transitions: SubOrderStatus[];
  items: OrderItemOut[];
}

export interface SubOrderSupplierBrief {
  id: string;
  farm_name_fr: string;
}

export interface OrderItemOut {
  product_id: string;
  product_name_fr: string;
  unit_type: UnitType;
  quantity: string;
  unit_price: string;
  discount_pct: string;
  discount_applied: string;
  line_total: string;
  is_antigaspi: boolean;
}

export interface TransitionRequest {
  to_status: SubOrderStatus;
  reason?: string | null;
  delivery_code?: string | null;  // min_length=6, max_length=6
}

export interface TransitionResponse {
  sub_order: SubOrderOut;
  order_status: OrderStatus;
}

export interface OrderRatingCreate {
  stars: number;  // ge=1, le=5
  comment?: string | null;
}

export interface OrderRatingOut {
  id: string;
  order_id: string;
  stars: number;
  comment: string | null;
  created_at: string;
}

export interface SupplierDashboardOut {
  sub_orders: Record<string, number>;
  products_total: number;
  products_active: number;
  revenue_delivered_dzd: string;
  is_verified: boolean;
}

export interface SupplierProductOut {
  id: string;
  sku: string;
  name_fr: string;
  name_ar: string;
  description_fr: string | null;
  description_ar: string | null;
  category_id: string;
  unit_type: UnitType;
  base_price_dzd: string;
  qty_step: string;
  min_order_qty: string;
  is_fresh: boolean;
  antigaspi_stock_threshold: string;
  seasonal_produce_id: string | null;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupplierProductCreate {
  sku: string;  // min_length=1, max_length=40
  name_fr: string;  // min_length=1, max_length=150
  name_ar: string;  // min_length=1, max_length=150
  description_fr?: string | null;
  description_ar?: string | null;
  category_id: string;
  unit_type: UnitType;
  base_price_dzd: DecimalInput;  // gt=0
  qty_step: DecimalInput;  // gt=0
  min_order_qty: DecimalInput;  // gt=0
  is_fresh?: boolean;
  antigaspi_stock_threshold?: DecimalInput | null;  // ge=0
  image_url?: string | null;
  target_rdc_id?: string | null;
}

export interface SupplierProductUpdate {
  name_fr?: string | null;  // min_length=1, max_length=150
  name_ar?: string | null;  // min_length=1, max_length=150
  description_fr?: string | null;
  description_ar?: string | null;
  category_id?: string | null;
  base_price_dzd?: DecimalInput | null;  // gt=0
  qty_step?: DecimalInput | null;  // gt=0
  min_order_qty?: DecimalInput | null;  // gt=0
  is_fresh?: boolean | null;
  antigaspi_stock_threshold?: DecimalInput | null;  // ge=0
  image_url?: string | null;
  is_active?: boolean | null;
}

export interface SupplierSubOrderOut {
  id: string;
  sub_order_number: string;
  status: SubOrderStatus;
  created_at: string;
  customer: SupplierSubOrderCustomerBrief;
  items: OrderItemOut[];
  total_dzd: string;
  allowed_transitions: SubOrderStatus[];
}

export interface SupplierSubOrderCustomerBrief {
  full_name: string;
}

export interface WarehouseOrderOut {
  id: string;
  order_number: string;
  status: OrderStatus;
  customer: WarehouseOrderCustomerBrief;
  total_dzd: string;
  delivery_address: string;
  delivery_agent: DeliveryAgentAssignedBrief | null;
  sub_orders: SubOrderOut[];
}

export interface WarehouseOrderCustomerBrief {
  full_name: string;
  phone: string;
}

export interface DeliveryAgentAssignedBrief {
  id: string;
  full_name: string;
  phone: string;
}

export interface WarehouseAgentOut {
  id: string;
  full_name: string;
  phone: string;
  is_available: boolean;
  active_deliveries: number;
}

export interface AssignAgentRequest {
  delivery_agent_id: string;
}

export interface AssignAgentResponse {
  order_id: string;
  delivery_agent: DeliveryAgentAssignedBrief;
}

export interface InventoryRowOut {
  id: string;
  warehouse: InventoryWarehouseBrief;
  product: InventoryProductBrief;
  available_qty: string;
  reserved_qty: string;
  incoming_qty: string;
  min_threshold: string;
  reorder_qty: string;
  harvested_at: string | null;
  status: InventoryStatus;
  antigaspi_active: boolean;
  updated_at: string;
}

export interface InventoryWarehouseBrief {
  id: string;
  code: string;
  name_fr: string;
}

export interface InventoryProductBrief {
  id: string;
  sku: string;
  name_fr: string;
  unit_type: UnitType;
}

export interface InventoryAdjustRequest {
  product_id: string;
  qty_delta: DecimalInput;
  reason: string;  // min_length=2
  harvested_at?: string | null;
  warehouse_id?: string | null;
}

export interface AlertOut {
  id: string;
  warehouse_id: string;
  product: AlertProductBrief;
  alert_type: AlertType;
  message: string;
  is_resolved: boolean;
  created_at: string;
  resolved_at: string | null;
}

export interface AlertProductBrief {
  id: string;
  name_fr: string;
}

export interface SupplyRequestOut {
  id: string;
  request_number: string;
  origin: SupplyOrigin;
  status: SupplyStatus;
  product: SupplyProductBrief;
  supplier: SupplySupplierBrief;
  dest_warehouse: InventoryWarehouseBrief;
  qty_requested: string;
  proposed_qty: string | null;
  proposed_price_dzd: string | null;
  proposed_delivery_at: string | null;
  qty_received: string | null;
  quality_approved: boolean | null;
  qa_note: string | null;
  harvested_at: string | null;
  delivery_info: Record<string, unknown> | null;
  quality_photo_url: string | null;
  supplier_invoice_url: string | null;
  created_at: string;
  approved_at: string | null;
  shipped_at: string | null;
  received_at: string | null;
}

export interface SupplyProductBrief {
  id: string;
  name_fr: string;
  unit_type: UnitType;
}

export interface SupplySupplierBrief {
  id: string;
  farm_name_fr: string;
}

export interface SupplyRequestCreate {
  product_id: string;
  dest_warehouse_id: string;
  qty_requested: DecimalInput;  // gt=0
  harvested_at?: string | null;
  proposed_price_dzd?: DecimalInput | null;  // gt=0
  proposed_delivery_at?: string | null;
  delivery_info?: Record<string, unknown> | null;
}

export interface SupplyRequestDispatch {
  delivery_info?: Record<string, unknown> | null;
  supplier_invoice_url?: string | null;
}

export interface SupplyRequestReject {
  reason: string;  // min_length=2
}

export interface SupplyRequestReceive {
  qty_received: DecimalInput;  // ge=0
  quality_approved: boolean;
  qa_note?: string | null;
  quality_photo_url?: string | null;
}

export interface TransferOut {
  id: string;
  transfer_number: string;
  transfer_type: TransferType;
  status: TransferStatus;
  source_warehouse: InventoryWarehouseBrief;
  dest_warehouse: InventoryWarehouseBrief;
  items: TransferItemOut[];
  estimated_arrival_at: string | null;
  created_at: string;
  approved_at: string | null;
  shipped_at: string | null;
  received_at: string | null;
}

export interface TransferItemOut {
  product: TransferItemProductBrief;
  qty_requested: string;
  qty_shipped: string | null;
  qty_received: string | null;
}

export interface TransferItemProductBrief {
  id: string;
  name_fr: string;
}

export interface TransferCreate {
  transfer_type: TransferType;
  source_warehouse_id: string;
  dest_warehouse_id: string;
  items: TransferItemCreate[];  // min_length=1
}

export interface TransferItemCreate {
  product_id: string;
  qty_requested: DecimalInput;  // gt=0
}

export interface TransferDispatchRequest {
  items: TransferItemShip[];  // min_length=1
  estimated_arrival_at?: string | null;
}

export interface TransferItemShip {
  product_id: string;
  qty_shipped: DecimalInput;  // ge=0
}

export interface TransferReceiveRequest {
  items: TransferItemReceive[];  // min_length=1
}

export interface TransferItemReceive {
  product_id: string;
  qty_received: DecimalInput;  // ge=0
}

export interface TransferRejectRequest {
  reason: string;  // min_length=2
}

export interface DeliveryAssignedOut {
  order_id: string;
  order_number: string;
  status: OrderStatus;
  delivery_address: string;
  customer: DeliveryCustomerBrief;
  items_count: number;
  total_dzd: string;
  cod_amount_dzd: string;
  payment_method: string;
}

export interface DeliveryCustomerBrief {
  full_name: string;
  phone: string;
}

export interface DeliveryStartOut {
  order_id: string;
  status: OrderStatus;
}

export interface DeliveryConfirmRequest {
  delivery_code: string;  // min_length=6, max_length=6
  pod_photo_url?: string | null;
}

export interface DeliveryConfirmOut {
  order_id: string;
  status: OrderStatus;
  delivered_at: string;
}

export interface DeliveryFailRequest {
  reason: string;  // min_length=2
}

export interface DeliveryFailOut {
  order_id: string;
  delivery_failed: boolean;
}

export interface DeliveryAvailabilityRequest {
  is_available: boolean;
}

export interface DeliveryAvailabilityOut {
  is_available: boolean;
}

export interface DeliverySummaryOut {
  assigned: number;
  completed_today: number;
  failed_today: number;
  cod_total_dzd: string;
}

export interface NotificationListOut {
  items: NotificationOut[];
  page: number;
  page_size: number;
  total: number;
  unread_count: number;
}

export interface NotificationOut {
  id: string;
  type: string;
  title: string;
  body: string;
  reference_type: ReferenceType | null;
  reference_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AdminUserCreate {
  full_name: string;  // min_length=2, max_length=120
  email: string;
  phone: string;  // min_length=8, max_length=20
  password: string;  // min_length=8, max_length=128
  role: UserRole;
  assigned_warehouse_id?: string | null;
  preferred_lang?: "fr" | "ar" | "FR" | "AR";
}

export interface AdminUserUpdate {
  full_name?: string | null;  // min_length=2, max_length=120
  phone?: string | null;  // min_length=8, max_length=20
  is_active?: boolean | null;
  assigned_warehouse_id?: string | null;
  role?: UserRole | null;
  preferred_lang?: "fr" | "ar" | "FR" | "AR" | null;
}

export interface SupplierVerifyRequest {
  is_verified: boolean;
}

export interface SeasonalImportReport {
  rows_read: number;
  inserted: number;
  updated: number;
  unchanged: number;
  rejected: number;
  linked_products: number;
  rejected_rows: SeasonalImportRejectedRow[];
}

export interface SeasonalImportRejectedRow {
  line: number;
  raw: string;
  reason: string;
}

export interface AdminProductOut {
  id: string;
  sku: string;
  name_fr: string;
  name_ar: string;
  description_fr: string | null;
  description_ar: string | null;
  category_id: string;
  unit_type: UnitType;
  base_price_dzd: string;
  qty_step: string;
  min_order_qty: string;
  is_fresh: boolean;
  antigaspi_stock_threshold: string;
  seasonal_produce_id: string | null;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  supplier: SupplierBrief;
}

export interface AdminProductUpdate {
  name_fr?: string | null;  // min_length=1, max_length=150
  name_ar?: string | null;  // min_length=1, max_length=150
  description_fr?: string | null;
  description_ar?: string | null;
  category_id?: string | null;
  base_price_dzd?: DecimalInput | null;  // gt=0
  qty_step?: DecimalInput | null;  // gt=0
  min_order_qty?: DecimalInput | null;  // gt=0
  is_fresh?: boolean | null;
  antigaspi_stock_threshold?: DecimalInput | null;  // ge=0
  image_url?: string | null;
  is_active?: boolean | null;
  sku?: string | null;  // min_length=1, max_length=40
  unit_type?: UnitType | null;
}

export interface CategoryCreate {
  slug: string;  // min_length=1, max_length=100
  name_fr: string;  // min_length=1, max_length=100
  name_ar: string;  // min_length=1, max_length=100
  parent_id?: string | null;
  sort_order?: number;
}

export interface CategoryUpdate {
  slug?: string | null;  // min_length=1, max_length=100
  name_fr?: string | null;  // min_length=1, max_length=100
  name_ar?: string | null;  // min_length=1, max_length=100
  parent_id?: string | null;
  sort_order?: number | null;
}

export interface WilayaUpdate {
  name_fr?: string | null;  // min_length=1, max_length=80
  name_ar?: string | null;  // min_length=1, max_length=80
  region?: Region | null;
}

export interface WarehouseOut {
  id: string;
  code: string;
  name_fr: string;
  name_ar: string;
  type: WarehouseType;
  region: Region;
  wilaya_code: number;
  parent_rdc_id: string | null;
  address: string | null;
  latitude: string | null;
  longitude: string | null;
  is_active: boolean;
}

export interface WarehouseCreate {
  code: string;  // min_length=2, max_length=20
  name_fr: string;  // min_length=1, max_length=120
  name_ar: string;  // min_length=1, max_length=120
  type: WarehouseType;
  region: Region;
  wilaya_code: number;  // ge=1, le=58
  parent_rdc_id?: string | null;
  address?: string | null;
  latitude?: DecimalInput | null;
  longitude?: DecimalInput | null;
}

export interface WarehouseUpdate {
  name_fr?: string | null;  // min_length=1, max_length=120
  name_ar?: string | null;  // min_length=1, max_length=120
  parent_rdc_id?: string | null;
  address?: string | null;
  latitude?: DecimalInput | null;
  longitude?: DecimalInput | null;
  is_active?: boolean | null;
}

export interface ReplenishmentRunOut {
  inventories_checked: number;
  low_stock_found: number;
  transfers_created: number;
  supply_requests_created: number;
  alerts_created: number;
}

export interface SystemSettingsOut {
  antigaspi_hours: number;
  antigaspi_discount_pct: number;
  delivery_fee_dzd: number;
}

export interface SystemSettingsPatch {
  antigaspi_hours?: number | null;  // ge=1, le=720
  antigaspi_discount_pct?: number | null;  // ge=1, le=90
  delivery_fee_dzd?: number | null;  // ge=0, le=10000
}

export interface ForceCancelRequest {
  reason: string;  // min_length=2
}

export interface TransferOverrideRequest {
  transfer_type: TransferType;
  source_warehouse_id: string;
  dest_warehouse_id: string;
  items: TransferItemCreate[];  // min_length=1
  reason: string;  // min_length=2
}

export interface AdminAnalyticsOut {
  orders_by_status: Record<string, number>;
  revenue_dzd: string;
  antigaspi_discount_total_dzd: string;
  top_products: AnalyticsTopProduct[];
  low_stock_open_alerts: number;
}

export interface AnalyticsTopProduct {
  product_id: string;
  name_fr: string;
  quantity: string;
}
```

## 11. أمثلة حقيقية

التُقطت من تشغيل الباكند ببيانات الاختبار، فالمعرفات والأسعار للتوضيح فقط. التوكن مختصر.

### تسجيل الدخول

`POST /api/v1/auth/login` ← `200`

الطلب:
```json
{
  "email": "customer@demo.dz",
  "password": "DemoPass123!"
}
```
الرد:
```json
{
  "access_token": "eyJ...",
  "token_type": "bearer",
  "expires_in": 7200,
  "user": {
    "id": "b2b9b2ed-7df9-4434-884d-c74277b6284f",
    "full_name": "Amine Benali",
    "email": "customer@demo.dz",
    "phone": "0550000009",
    "role": "CUSTOMER",
    "preferred_lang": "fr",
    "is_active": true,
    "is_available": null,
    "assigned_warehouse": null,
    "supplier_profile": null,
    "created_at": "2026-12-21T12:37:42Z",
    "last_login_at": "2026-12-21T12:37:42Z"
  }
}
```

### الكتالوج (عنصر واحد)

`GET /api/v1/catalog?wilaya=16&page_size=1` ← `200`

الرد:
```json
{
  "items": [
    {
      "id": "e3530086-7cb8-4314-9172-32ba3b6a6604",
      "sku": "COURG-AG",
      "name_fr": "Courgette Anti-Gaspi",
      "name_ar": "كوسة",
      "category": {
        "id": "4c1e9d26-d4f0-460c-a84f-b9a9c9cff12f",
        "slug": "legumes",
        "name_fr": "Légumes",
        "name_ar": "خضر"
      },
      "unit_type": "WEIGHT_KG",
      "qty_step": "0.500",
      "min_order_qty": "0.500",
      "base_price_dzd": "100.00",
      "effective_price_dzd": "60.00",
      "antigaspi_active": true,
      "antigaspi_discount_pct": "40.00",
      "is_in_season": false,
      "availability": "IN_STOCK",
      "stock_status": "AVAILABLE",
      "available_qty": "15.000",
      "image_url": null,
      "supplier": {
        "id": "dda7dbb9-546e-46ca-9f7f-348c6f6df2d8",
        "farm_name_fr": "Ferme Mitidja",
        "farm_name_ar": "مزرعة متيجة",
        "wilaya_code": 9
      }
    }
  ],
  "page": 1,
  "page_size": 1,
  "total": 3
}
```

### إضافة إلى السلة

`PUT /api/v1/cart/items` ← `200`

الطلب:
```json
{
  "product_id": "25855d6b-19b2-4832-8b2b-1683f7d5bc3d",
  "quantity": "1.000",
  "wilaya_code": 16
}
```
الرد:
```json
{
  "id": "71ff1155-bb32-4407-b49b-770458065a9c",
  "wilaya_code": 16,
  "items": [
    {
      "product": {
        "id": "25855d6b-19b2-4832-8b2b-1683f7d5bc3d",
        "sku": "TOM-001",
        "name_fr": "Tomate Grappe",
        "name_ar": "طماطم",
        "category": {
          "id": "4c1e9d26-d4f0-460c-a84f-b9a9c9cff12f",
          "slug": "legumes",
          "name_fr": "Légumes",
          "name_ar": "خضر"
        },
        "unit_type": "WEIGHT_KG",
        "qty_step": "0.250",
        "min_order_qty": "0.500",
        "base_price_dzd": "120.00",
        "effective_price_dzd": "120.00",
        "antigaspi_active": false,
        "antigaspi_discount_pct": "0.00",
        "is_in_season": false,
        "availability": "IN_STOCK",
        "stock_status": "AVAILABLE",
        "available_qty": "50.000",
        "image_url": null,
        "supplier": {
          "id": "dda7dbb9-546e-46ca-9f7f-348c6f6df2d8",
          "farm_name_fr": "Ferme Mitidja",
          "farm_name_ar": "مزرعة متيجة",
          "wilaya_code": 9
        }
      },
      "quantity": "1.000",
      "unit_price": "120.00",
      "effective_price_dzd": "120.00",
      "line_total": "120.00",
      "is_antigaspi": false,
      "problem": null
    }
  ],
  "subtotal_dzd": "120.00",
  "discount_total_dzd": "0.00",
  "delivery_fee_dzd": "300.00",
  "total_dzd": "420.00"
}
```

### إنشاء الطلب

`POST /api/v1/orders` ← `201`

الطلب:
```json
{
  "delivery_address": "Birkhadem, Alger",
  "delivery_phone": "0550000009",
  "payment_method": "COD"
}
```
الرد:
```json
{
  "order": {
    "id": "5ba68d7b-9109-49dc-91aa-7fddbf1edead",
    "order_number": "PL-20261221-10AF8F",
    "status": "PENDING",
    "subtotal_dzd": "120.00",
    "discount_total_dzd": "0.00",
    "delivery_fee_dzd": "300.00",
    "total_dzd": "420.00",
    "payment_method": "COD",
    "delivery_address": "Birkhadem, Alger",
    "delivery_phone": "0550000009",
    "customer_note": null,
    "delivery_code": "WTUV7G",
    "delivery_agent": null,
    "created_at": "2026-12-21T12:37:42Z",
    "delivered_at": null,
    "sub_orders": [
      {
        "id": "a27a76a7-6def-4051-a89a-cb97efd4d4b4",
        "sub_order_number": "PL-20261221-10AF8F-S1",
        "supplier": {
          "id": "dda7dbb9-546e-46ca-9f7f-348c6f6df2d8",
          "farm_name_fr": "Ferme Mitidja"
        },
        "status": "PENDING",
        "subtotal_dzd": "120.00",
        "discount_total_dzd": "0.00",
        "total_dzd": "120.00",
        "confirmed_at": null,
        "ready_at": null,
        "delivered_at": null,
        "rejection_reason": null,
        "allowed_transitions": [
          "CANCELLED"
        ],
        "items": [
          {
            "product_id": "25855d6b-19b2-4832-8b2b-1683f7d5bc3d",
            "product_name_fr": "Tomate Grappe",
            "unit_type": "WEIGHT_KG",
            "quantity": "1.000",
            "unit_price": "120.00",
            "discount_pct": "0.00",
            "discount_applied": "0.00",
            "line_total": "120.00",
            "is_antigaspi": false
          }
        ]
      }
    ]
  },
  "sub_orders": [
    {
      "id": "a27a76a7-6def-4051-a89a-cb97efd4d4b4",
      "sub_order_number": "PL-20261221-10AF8F-S1",
      "supplier": {
        "id": "dda7dbb9-546e-46ca-9f7f-348c6f6df2d8",
        "farm_name_fr": "Ferme Mitidja"
      },
      "status": "PENDING",
      "subtotal_dzd": "120.00",
      "discount_total_dzd": "0.00",
      "total_dzd": "120.00",
      "confirmed_at": null,
      "ready_at": null,
      "delivered_at": null,
      "rejection_reason": null,
      "allowed_transitions": [
        "CANCELLED"
      ],
      "items": [
        {
          "product_id": "25855d6b-19b2-4832-8b2b-1683f7d5bc3d",
          "product_name_fr": "Tomate Grappe",
          "unit_type": "WEIGHT_KG",
          "quantity": "1.000",
          "unit_price": "120.00",
          "discount_pct": "0.00",
          "discount_applied": "0.00",
          "line_total": "120.00",
          "is_antigaspi": false
        }
      ]
    }
  ]
}
```

### خطأ: كمية غير صالحة

`PUT /api/v1/cart/items` ← `422`

الطلب:
```json
{
  "product_id": "25855d6b-19b2-4832-8b2b-1683f7d5bc3d",
  "quantity": "0.300",
  "wilaya_code": 16
}
```
الرد:
```json
{
  "error": {
    "code": "INVALID_QUANTITY",
    "message": "Quantity must be at least 0.500",
    "details": [
      {
        "field": "quantity",
        "message": "Quantity must be at least 0.500"
      }
    ]
  }
}
```

### خطأ: التحقق من الحقول

`POST /api/v1/orders/5ba68d7b-9109-49dc-91aa-7fddbf1edead/assign-agent` ← `422`

الرد:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [
      {
        "field": "delivery_agent_id",
        "message": "Field required"
      }
    ]
  }
}
```

### المورد يؤكد الطلب الفرعي

`POST /api/v1/sub-orders/a27a76a7-6def-4051-a89a-cb97efd4d4b4/transitions` ← `200`

الطلب:
```json
{
  "to_status": "CONFIRMED"
}
```
الرد:
```json
{
  "sub_order": {
    "id": "a27a76a7-6def-4051-a89a-cb97efd4d4b4",
    "sub_order_number": "PL-20261221-10AF8F-S1",
    "supplier": {
      "id": "dda7dbb9-546e-46ca-9f7f-348c6f6df2d8",
      "farm_name_fr": "Ferme Mitidja"
    },
    "status": "CONFIRMED",
    "subtotal_dzd": "120.00",
    "discount_total_dzd": "0.00",
    "total_dzd": "120.00",
    "confirmed_at": "2026-12-21T12:37:43Z",
    "ready_at": null,
    "delivered_at": null,
    "rejection_reason": null,
    "allowed_transitions": [
      "PREPARING"
    ],
    "items": [
      {
        "product_id": "25855d6b-19b2-4832-8b2b-1683f7d5bc3d",
        "product_name_fr": "Tomate Grappe",
        "unit_type": "WEIGHT_KG",
        "quantity": "1.000",
        "unit_price": "120.00",
        "discount_pct": "0.00",
        "discount_applied": "0.00",
        "line_total": "120.00",
        "is_antigaspi": false
      }
    ]
  },
  "order_status": "CONFIRMED"
}
```

### تعيين الموصل

`POST /api/v1/orders/5ba68d7b-9109-49dc-91aa-7fddbf1edead/assign-agent` ← `200`

الطلب:
```json
{
  "delivery_agent_id": "2d7713ee-b323-4a3c-8f51-23bdcdb4a6c7"
}
```
الرد:
```json
{
  "order_id": "5ba68d7b-9109-49dc-91aa-7fddbf1edead",
  "delivery_agent": {
    "id": "2d7713ee-b323-4a3c-8f51-23bdcdb4a6c7",
    "full_name": "Youssef Livreur",
    "phone": "0550000005"
  }
}
```

### طلبات الموصل

`GET /api/v1/deliveries/assigned` ← `200`

الرد:
```json
[
  {
    "order_id": "5ba68d7b-9109-49dc-91aa-7fddbf1edead",
    "order_number": "PL-20261221-10AF8F",
    "status": "READY",
    "delivery_address": "Birkhadem, Alger",
    "customer": {
      "full_name": "Amine Benali",
      "phone": "0550000009"
    },
    "items_count": 1,
    "total_dzd": "420.00",
    "cod_amount_dzd": "420.00",
    "payment_method": "COD"
  }
]
```
